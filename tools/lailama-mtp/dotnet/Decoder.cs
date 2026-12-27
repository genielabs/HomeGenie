using static Native;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

internal sealed unsafe class Decoder : IDisposable
{
    readonly nint ctx, batch, mem;
    readonly int width;
    internal Decoder(nint model, bool draft, int depth, bool fixture, bool nextN = true)
    {
        var p = context_default_params();
        p.Context = fixture ? 2048u : 32768u;
        p.Batch = p.MicroBatch = fixture ? 32u : 512u;
        p.Threads = fixture ? 2 : 8;
        p.BatchThreads = fixture ? 2 : 20;
        p.Flash = 0;
        p.TypeK = 8; // GGML_TYPE_Q8_0
        p.TypeV = 1; // GGML_TYPE_F16
        p.Kind = draft ? 1 : 0;
        p.Rollback = draft ? 0u : (uint)depth;
        p.MaxOutputsPerSequence = (uint)depth + 1;
        width = model_n_embd_out(model);
        ctx = init_from_model(model, p);
        if (ctx == 0) throw new Exception($"Context creation failed (MTP={draft}).");
        try
        {
            if (n_rs_seq(ctx) < p.Rollback) throw new Exception("Insufficient recurrent rollback capacity.");
            if (nextN) set_embeddings_nextn(ctx, 1, (byte)(draft ? 1 : 0));
            mem = get_memory(ctx);
            batch = batch_ext_init(ctx);
            if (batch == 0 || mem == 0) throw new Exception("Missing batch or KV memory.");
        }
        catch { Dispose(); throw; }
    }

    internal void Decode(ReadOnlySpan<int> tokens, int start, ReadOnlySpan<float> states, bool all = false)
    {
        if (!states.IsEmpty && states.Length != width * tokens.Length) throw new ArgumentException("State length");
        batch_ext_clear(batch);
        fixed (float* h = states)
        {
            for (int i = 0; i < tokens.Length; i++)
            {
                int pos = start + i;
                byte output = (byte)(all || i == tokens.Length - 1 ? 1 : 0);
                if (batch_ext_add_token(batch, 0, tokens[i]) != i ||
                    batch_ext_set_pos(batch, i, &pos) == 0 ||
                    batch_ext_set_output_logits(batch, i, output) == 0 ||
                    (h != null && batch_ext_set_embd_state(batch, i, new(h + width*i, (nuint)width)) == 0))
                    throw new Exception($"Invalid batch row at {pos}.");
            }
            int rc = process(ctx, 1, batch);
            if (rc != 0) throw new Exception($"llama_process returned {rc} at position {start}.");
            synchronize(ctx);
        }
    }

    internal void ReadStates(Span<float> rows)
    {
        float* h = get_embeddings_nextn(ctx);
        if (h == null) throw new Exception("Missing NextN states.");
        new ReadOnlySpan<float>(h, rows.Length).CopyTo(rows);
    }

    internal ReadOnlySpan<float> Logits(int row, int size)
    {
        float* values = get_logits_ith(ctx, row);
        if (values == null) throw new Exception($"Missing raw logits for row {row}.");
        return new ReadOnlySpan<float>(values, size);
    }

    internal void Trim(int start)
    {
        if (memory_seq_rm(mem, 0, start, -1) == 0 || memory_seq_pos_max(mem, 0) != start - 1)
            throw new Exception($"Rollback to {start} failed.");
    }

    internal int Sample(nint sampler, int row)
    {
        int token = sampler_sample(sampler, ctx, row);
        return token >= 0 ? token : throw new Exception("Invalid token.");
    }

    public void Dispose()
    {
        if (batch != 0) batch_ext_free(batch);
        if (ctx != 0) free(ctx);
    }
}

internal sealed class Sampler : IDisposable
{
    internal readonly nint Handle;
    internal Sampler(int vocab, uint seed, bool greedy)
    {
        Handle = sampler_chain_init(1);
        if (Handle == 0) throw new Exception("Sampler allocation failed.");
        void Add(nint item)
        {
            if (item == 0) throw new Exception("Sampler initialization failed.");
            sampler_chain_add(Handle, item);
        }
        if (greedy) Add(sampler_init_greedy());
        else
        {
            Add(sampler_init_penalties(vocab, 64, 1, 0, 1.5f));
            Add(sampler_init_top_k(20));
            Add(sampler_init_top_p(.8f, 1));
            Add(sampler_init_temp(.4f));
            Add(sampler_init_dist(seed));
        }
    }
    public void Dispose() => sampler_free(Handle);
}

internal record Sample(int Depth, uint Seed, int PromptTokens, int Tokens, double InitMs, double PrefillMs,
    double DecodeMs, int Drafted, int Accepted, int Rollbacks, int Partial, long ActiveRss, string TokenHash)
{
    public double TokensPerSecond => (Tokens-1)*1000.0/DecodeMs;
    public double? Acceptance => Drafted == 0 ? null : (double)Accepted/Drafted;
}

internal static class Matrix
{
    internal static Sample Run(nint model, int[] prompt, Profile profile, int limit, uint seed, bool fixture, bool greedy, Trace trace)
    {
        int depth = profile.Depth;
        var timer = Stopwatch.StartNew();
        using var target = new Decoder(model, false, profile.Rollback, fixture, profile.NextN);
        using var draft = depth == 0 ? null : new Decoder(model, true, depth, fixture);
        var vocab = model_get_vocab(model);
        using var main = new Sampler(vocab_n_tokens(vocab), seed, greedy);
        using var proposal = new Sampler(vocab_n_tokens(vocab), seed, true);
        int width = model_n_embd_out(model), chunk = fixture ? 32 : 512;
        float[] history = new float[(chunk+1)*width], step = new float[width];
        int[] output = new int[limit], batch = new int[depth+1];
        // history[0] holds h(pos-1). The first prompt token gets an all-zero state.
        void CatchUp(ReadOnlySpan<int> tokens, int start)
        {
            if (draft == null) return;
            int n = tokens.Length * width;
            target.ReadStates(history.AsSpan(width, n));
            draft.Decode(tokens, start, history.AsSpan(0, n));
            history.AsSpan(n, width).CopyTo(history);
        }

        double initMs = timer.Elapsed.TotalMilliseconds;
        timer.Restart();
        for (int i = 0; i < prompt.Length; i += chunk)
        {
            var part = prompt.AsSpan(i, Math.Min(prompt.Length-i, chunk));
            target.Decode(part, i, default);
            CatchUp(part, i);
        }
        int last = output[0] = target.Sample(main.Handle, -1);
        timer.Stop();
        trace.Observe(target, -1, 0, last);
        double prefill = timer.Elapsed.TotalMilliseconds;
        int pos = prompt.Length, count = 1, drafted = 0, accepted = 0, rollbacks = 0, partials = 0;
        timer.Restart();
        while (count < limit && (fixture || vocab_is_eog(vocab, last) == 0))
        {
            int n = Math.Min(depth, limit-count-1);
            batch[0] = last;
            for (int i = 0; i < n; i++)
            {
                draft!.Decode(batch.AsSpan(i, 1), pos+i, i == 0 ? history.AsSpan(0,width) : step);
                batch[i+1] = draft.Sample(proposal.Handle, -1);
                if (i+1 < n) draft.ReadStates(step);
            }
            drafted += n;
            target.Decode(batch.AsSpan(0,n+1), pos, default, true);
            // Only the target sampler advances the output stream. A mismatch emits
            // the target's correction. All matches earn one extra target token.
            int matched = 0;
            while (true)
            {
                last = output[count++] = target.Sample(main.Handle, matched);
                timer.Stop();
                trace.Observe(target, matched, count-1, last);
                timer.Start();
                if (matched == n || last != batch[matched+1]) break;
                matched++;
                if (!fixture && vocab_is_eog(vocab, last) != 0) break;
            }
            accepted += matched;
            int keep = matched+1;
            if (matched < n)
            {
                target.Trim(pos+keep);
                rollbacks++;
                if (matched > 0) partials++;
            }
            if (n > 0)
            {
                // The first input used the true preceding state. Only later
                // draft inputs used speculative hidden states and need replay.
                if (n > 1) draft!.Trim(pos+1);
                target.ReadStates(history.AsSpan(0,keep*width));
                if (matched > 0)
                    draft!.Decode(batch.AsSpan(1,matched),pos+1,history.AsSpan(0,matched*width));
                history.AsSpan(matched*width,width).CopyTo(history);
            }
            pos += keep;
        }
        double decode = timer.Elapsed.TotalMilliseconds;
        using var self = Process.GetCurrentProcess();
        return new(depth, seed, prompt.Length, count, initMs, prefill, decode, drafted, accepted,
            rollbacks, partials, self.WorkingSet64, Convert.ToHexString(SHA256.HashData(MemoryMarshal.AsBytes(output.AsSpan(0,count)))));
    }
}
