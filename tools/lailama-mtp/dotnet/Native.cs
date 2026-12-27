using System.Runtime.InteropServices;

// llama.cpp 1579b025, x64 only. Keep untouched fields from the native defaults.
// Offsets also checked against LLamaSharp 1.1.2. Never bind an arbitrary system DLL.
internal static unsafe class Native
{
    [StructLayout(LayoutKind.Explicit, Size=80)]
    internal struct ModelParams
    {
        [FieldOffset(16)] public int GpuLayers;
        [FieldOffset(24)] public int LoadMode;
        [FieldOffset(77)] public byte LoadMtp;
    }

    [StructLayout(LayoutKind.Explicit, Size=176)]
    internal struct ContextParams
    {
        [FieldOffset(0)] public uint Context;
        [FieldOffset(4)] public uint Batch;
        [FieldOffset(8)] public uint MicroBatch;
        [FieldOffset(16)] public uint Rollback;
        [FieldOffset(24)] public uint MaxOutputsPerSequence;
        [FieldOffset(28)] public int Threads;
        [FieldOffset(32)] public int BatchThreads;
        [FieldOffset(36)] public int Kind;
        [FieldOffset(52)] public int Flash;
        [FieldOffset(104)] public int TypeK;
        [FieldOffset(108)] public int TypeV;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct Embedding(float* ptr, nuint width)
    {
        public float* Data = ptr;
        public nuint Rows = 1;
        public nuint Width = width;
    }

    [DllImport("llama", EntryPoint="llama_backend_init")]
    internal static extern void backend_init();
    [DllImport("llama", EntryPoint="llama_backend_free")]
    internal static extern void backend_free();
    [DllImport("llama", EntryPoint="llama_model_default_params")]
    internal static extern ModelParams model_default_params();
    [DllImport("llama", EntryPoint="llama_context_default_params")]
    internal static extern ContextParams context_default_params();
    [DllImport("llama", EntryPoint="llama_model_load_from_file")]
    internal static extern nint model_load_from_file(byte* path, ModelParams p);
    [DllImport("llama", EntryPoint="llama_model_free")]
    internal static extern void model_free(nint model);
    [DllImport("llama", EntryPoint="llama_model_get_vocab")]
    internal static extern nint model_get_vocab(nint model);
    [DllImport("llama", EntryPoint="llama_model_n_embd_out")]
    internal static extern int model_n_embd_out(nint model);
    [DllImport("llama", EntryPoint="llama_model_n_layer_nextn")]
    internal static extern int model_n_layer_nextn(nint model);
    [DllImport("llama", EntryPoint="llama_vocab_n_tokens")]
    internal static extern int vocab_n_tokens(nint vocab);
    [DllImport("llama", EntryPoint="llama_vocab_is_eog")]
    internal static extern byte vocab_is_eog(nint vocab,int token);
    [DllImport("llama", EntryPoint="llama_tokenize")]
    internal static extern int tokenize(nint vocab,byte* text,int size,int* tokens,int max,byte special,byte parse);
    [DllImport("llama", EntryPoint="llama_init_from_model")]
    internal static extern nint init_from_model(nint model,ContextParams p);
    [DllImport("llama", EntryPoint="llama_free")]
    internal static extern void free(nint ctx);
    [DllImport("llama", EntryPoint="llama_n_rs_seq")]
    internal static extern uint n_rs_seq(nint ctx);
    [DllImport("llama", EntryPoint="llama_synchronize")]
    internal static extern void synchronize(nint ctx);
    [DllImport("llama", EntryPoint="llama_get_memory")]
    internal static extern nint get_memory(nint ctx);
    [DllImport("llama", EntryPoint="llama_memory_seq_rm")]
    internal static extern byte memory_seq_rm(nint mem,int seq,int start,int end);
    [DllImport("llama", EntryPoint="llama_memory_seq_pos_max")]
    internal static extern int memory_seq_pos_max(nint mem,int seq);
    [DllImport("llama", EntryPoint="llama_set_embeddings_nextn")]
    internal static extern void set_embeddings_nextn(nint ctx,byte enabled,byte masked);
    [DllImport("llama", EntryPoint="llama_get_embeddings_nextn")]
    internal static extern float* get_embeddings_nextn(nint ctx);
    [DllImport("llama", EntryPoint="llama_batch_ext_init")]
    internal static extern nint batch_ext_init(nint ctx);
    [DllImport("llama", EntryPoint="llama_batch_ext_free")]
    internal static extern void batch_ext_free(nint batch);
    [DllImport("llama", EntryPoint="llama_batch_ext_clear")]
    internal static extern void batch_ext_clear(nint batch);
    [DllImport("llama", EntryPoint="llama_batch_ext_add_token")]
    internal static extern int batch_ext_add_token(nint batch,int seq,int token);
    [DllImport("llama", EntryPoint="llama_batch_ext_set_pos")]
    internal static extern byte batch_ext_set_pos(nint batch,int i,int* pos);
    [DllImport("llama", EntryPoint="llama_batch_ext_set_output_logits")]
    internal static extern byte batch_ext_set_output_logits(nint batch,int i,byte output);
    [DllImport("llama", EntryPoint="llama_batch_ext_set_embd_state")]
    internal static extern byte batch_ext_set_embd_state(nint batch,int i,Embedding state);
    [DllImport("llama", EntryPoint="llama_process")]
    internal static extern int process(nint ctx,int mode,nint batch);
    [DllImport("llama", EntryPoint="llama_sampler_chain_init")]
    internal static extern nint sampler_chain_init(byte noPerf);
    [DllImport("llama", EntryPoint="llama_sampler_chain_add")]
    internal static extern void sampler_chain_add(nint chain,nint item);
    [DllImport("llama", EntryPoint="llama_sampler_init_penalties")]
    internal static extern nint sampler_init_penalties(int vocab,int history,float repeat,float freq,float presence);
    [DllImport("llama", EntryPoint="llama_sampler_init_top_k")]
    internal static extern nint sampler_init_top_k(int k);
    [DllImport("llama", EntryPoint="llama_sampler_init_top_p")]
    internal static extern nint sampler_init_top_p(float p,nuint min);
    [DllImport("llama", EntryPoint="llama_sampler_init_temp")]
    internal static extern nint sampler_init_temp(float temp);
    [DllImport("llama", EntryPoint="llama_sampler_init_dist")]
    internal static extern nint sampler_init_dist(uint seed);
    [DllImport("llama", EntryPoint="llama_sampler_init_greedy")]
    internal static extern nint sampler_init_greedy();
    [DllImport("llama", EntryPoint="llama_sampler_sample")]
    internal static extern int sampler_sample(nint sampler,nint context,int index);
    [DllImport("llama", EntryPoint="llama_sampler_free")]
    internal static extern void sampler_free(nint sampler);
    [DllImport("llama", EntryPoint="llama_get_logits_ith")]
    internal static extern float* get_logits_ith(nint ctx, int row);
    [DllImport("llama", EntryPoint="llama_log_set")]
    internal static extern void log_set(delegate* unmanaged[Cdecl]<int,nint,nint,void> fn,nint user);
}
