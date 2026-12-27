using static Native;
using System.Text.Json;

internal record Profile(string Name, int Depth, int Rollback, bool NextN)
{
    internal static readonly Profile Off = new("OFF", 0, 0, false);
    internal static readonly Profile Control = new("RS", 0, 6, false);
    internal static readonly Profile[] Timed = [Off, Control,
        .. Enumerable.Range(1,6).Select(d => new Profile($"MTP{d}",d,d,true))];
}

internal record Delta(double MaxAbs, double Rms, int TopA, int TopB, float MarginA, float MarginB,
    int TokenA, int TokenB, float AatA, float BatA, float AatB, float BatB)
{
    internal static Delta Compare(ReadOnlySpan<float> a, ReadOnlySpan<float> b, int ta=-1, int tb=-1)
    {
        if (a.Length != b.Length) throw new ArgumentException("Vocabulary mismatch.");
        double max=0, sum=0;
        int ia=0, ib=0;
        float secondA=float.NegativeInfinity, secondB=float.NegativeInfinity;
        for(int i=0; i<a.Length; i++)
        {
            if (!float.IsFinite(a[i]) || !float.IsFinite(b[i]))
                throw new Exception($"Non-finite logit at vocabulary index {i}.");
            double diff=(double)a[i]-b[i];
            max=Math.Max(max,Math.Abs(diff));
            sum+=diff*diff;
            if (i==0) continue;
            if (a[i]>a[ia]) { secondA=a[ia]; ia=i; }
            else secondA=Math.Max(secondA,a[i]);
            if (b[i]>b[ib]) { secondB=b[ib]; ib=i; }
            else secondB=Math.Max(secondB,b[i]);
        }
        if (ta<0) ta=ia;
        if (tb<0) tb=ib;
        return new(max,Math.Sqrt(sum/a.Length),ia,ib,a[ia]-secondA,b[ib]-secondB,
                   ta,tb,a[ta],b[ta],a[tb],b[tb]);
    }
}

// Reuse the two reference buffers across all seeds. No vocabulary-sized disk dumps.
internal sealed class Reference(Profile profile, int limit, int size)
{
    public readonly Profile Profile = profile;
    public readonly int[] Tokens = new int[limit];
    public readonly float[][] Rows = new float[limit][];
    public int Count;

    public void Save(int index, int token, ReadOnlySpan<float> logits)
    {
        Tokens[index]=token;
        logits.CopyTo(Rows[index] ??= GC.AllocateUninitializedArray<float>(size));
        Count=index+1;
    }
}

internal sealed class Trace(string folder, string phase, uint seed, Profile profile, int size,
                            Reference off, Reference rs)
{
    readonly HashSet<string> reported = new();
    int count;

    public void Observe(Decoder target, int row, int index, int token)
    {
        count=index+1;
        if (profile == Profile.Off) { off.Save(index,token,target.Logits(row,size)); return; }
        Compare(off,target,row,index,token);
        if (profile == Profile.Control) rs.Save(index,token,target.Logits(row,size));
        else Compare(rs,target,row,index,token);
    }

    void Compare(Reference baseline, Decoder target, int row, int index, int token)
    {
        if (index >= baseline.Count || token == baseline.Tokens[index] ||
            !reported.Add(baseline.Profile.Name)) return;
        // Only the first mismatch follows an identical prefix.
        var delta=Delta.Compare(baseline.Rows[index],target.Logits(row,size),baseline.Tokens[index],token);
        Write(baseline,index+1,delta);
        Console.WriteLine($"  {profile.Name} vs {baseline.Profile.Name}: token #{index+1} {delta.TokenA}->{token}, max |delta|={delta.MaxAbs:G4}, RMS={delta.Rms:G4}");
    }

    void Write(Reference baseline, int? firstToken, Delta? delta)
    {
        var entry=new {phase,seed,profile=profile.Name,reference=baseline.Profile.Name,
            firstToken,compared=firstToken ?? Math.Min(count,baseline.Count),delta};
        File.AppendAllText(Path.Combine(folder,"divergence.jsonl"),JsonSerializer.Serialize(entry)+"\n");
    }

    public void Finish()
    {
        if (profile!=Profile.Off && !reported.Contains(off.Profile.Name)) Write(off,null,null);
        if (profile!=Profile.Off && profile!=Profile.Control && !reported.Contains(rs.Profile.Name)) Write(rs,null,null);
    }
}

internal static class RollbackCheck
{
    // Force a partial match even when the real draft happens to be perfect.
    // Compare the correction and two later tokens with a fresh, clean decode.
    public static void Run(nint model, int[] tokens, bool fixture, string folder)
    {
        int size=vocab_n_tokens(model_get_vocab(model));
        const int prefix=24;
        for (int d=2; d<=6; d++)
        {
            float[][] Replay(int keep, int discard)
            {
                using var decoder=new Decoder(model,false,d,fixture);
                decoder.Decode(tokens.AsSpan(0,prefix),0,default);
                decoder.Decode(tokens.AsSpan(prefix,keep+discard),prefix,default,true);
                if (discard>0) decoder.Trim(prefix+keep);
                var result=new float[3][];
                for(int i=0;i<result.Length;i++)
                {
                    int pos=prefix+keep+i;
                    decoder.Decode(tokens.AsSpan(48+i,1),pos,default,true);
                    result[i]=decoder.Logits(0,size).ToArray();
                }
                return result;
            }

            foreach(int matched in new[]{1,d-1}.Distinct())
            {
                int keep=matched+1;
                var clean=Replay(keep,0);
                var trimmed=Replay(keep,d-matched);
                var deltas=clean.Select((values,i)=>Delta.Compare(values,trimmed[i])).ToArray();
                string status=deltas.All(x=>x.MaxAbs==0) ? "exact" :
                    deltas.All(x=>x.TopA==x.TopB) ? "same top-1, inspect deltas" : "WARNING top-1 differs";
                Console.WriteLine($"Rollback depth={d} accepted={matched}: {status}, max |delta|={deltas.Max(x=>x.MaxAbs):G4}");
                File.AppendAllText(Path.Combine(folder,"rollback.jsonl"),
                    JsonSerializer.Serialize(new{depth=d,matched,discarded=d-matched,status,deltas})+"\n");
            }
        }
    }
}
