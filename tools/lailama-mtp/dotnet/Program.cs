using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using static Native;

internal static unsafe class Program
{
    static StreamWriter? log;
    static readonly object gate = new();

    [UnmanagedCallersOnly(CallConvs = new[] { typeof(CallConvCdecl) })]
    static void Log(int level, nint message, nint user)
    {
        try
        {
            if (level != 1) lock (gate) log?.Write(Marshal.PtrToStringUTF8(message));
        }
        catch { /* No exceptions across the unmanaged callback boundary. */ }
    }

    static object Memory()
    {
        using var self = Process.GetCurrentProcess();
        long mapped = 0, resident = 0, available = 0;
        if (OperatingSystem.IsLinux())
        {
            bool inTable = false;
            foreach (var line in File.ReadLines("/proc/self/smaps"))
            {
                if (line.Contains(".gguf") || Regex.IsMatch(line, "^[0-9a-f]+-"))
                    inTable = line.Contains("00002-of-00002.gguf");
                if (!inTable) continue;
                if (line.StartsWith("Size:")) mapped += long.Parse(line.Split(' ',StringSplitOptions.RemoveEmptyEntries)[1]);
                if (line.StartsWith("Rss:")) resident += long.Parse(line.Split(' ',StringSplitOptions.RemoveEmptyEntries)[1]);
            }
            var mem = File.ReadLines("/proc/meminfo").First(l=>l.StartsWith("MemAvailable:"));
            available = long.Parse(mem.Split(' ',StringSplitOptions.RemoveEmptyEntries)[1]);
        }
        return new { rssBytes=self.WorkingSet64, peakBytes=self.PeakWorkingSet64,
                     availableKiB=available, engramMappedKiB=mapped, engramRssKiB=resident };
    }

    static int Main(string[] args)
    {
        try
        {
            if (args.Length != 5) throw new ArgumentException("Expected native directory, GGUF, prompt, output directory, mode.");
            var (native, file, prompt, folder, mode) = (args[0],args[1],args[2],args[3],args[4]);
            bool fixture = mode == "fixture" && OperatingSystem.IsWindows();
            if (!fixture && mode is not ("full" or "smoke" or "long")) throw new Exception("Unknown benchmark mode.");
            string binary = Path.GetFullPath(Path.Combine(native, fixture ? "llama.dll" : "libllama.so"));
            string hash = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(binary))).ToLowerInvariant();
            if (!fixture && hash != "b1703fda26f400319165d100f09f43acbe59ef5ea6b538112f9d63df03ac0b63")
                throw new Exception("Different libllama.so. Check the ABI against Lailama 1.1.2 before running.");
            if (RuntimeInformation.ProcessArchitecture != Architecture.X64) throw new Exception("Expected x64.");
            nint library = NativeLibrary.Load(binary);
            NativeLibrary.SetDllImportResolver(typeof(Program).Assembly, (name,_,_)=>name=="llama" ? library : 0);
            Directory.CreateDirectory(folder);
            string nativeLog = Path.Combine(folder,"native.log");
            using var writer = new StreamWriter(nativeLog, false) { AutoFlush = true };
            log = writer;
            log_set(&Log,0);
            backend_init();
            nint model = 0;
            try
            {
                Console.WriteLine($"Loading {file} (MTP weights enabled) ...");
                var start = Stopwatch.StartNew();
                var p = model_default_params();
                p.LoadMtp = 1;
                p.LoadMode = 1;
                p.GpuLayers = fixture ? 0 : -1;
                fixed (byte* path = Encoding.UTF8.GetBytes(file + "\0")) model = model_load_from_file(path, p);
                if (model == 0) throw new Exception("Model load failed, see native.log.");
                double loadMs = start.Elapsed.TotalMilliseconds;
                int width = model_n_embd_out(model);
                if (model_n_layer_nextn(model) != 1 || width != (fixture ? 512 : 8192))
                    throw new Exception("Unexpected NextN layers or hidden width.");
                using var reader = new StreamReader(new FileStream(nativeLog,FileMode.Open,FileAccess.Read,FileShare.ReadWrite));
                string logs = reader.ReadToEnd();
                bool lazy = logs.Split('\n').Any(s=>s.Contains("per_layer_token_embd") && s.Contains("lazy read enabled"));
                if (!fixture && !Regex.IsMatch(logs,@"Vulkan0\s+model buffer size\s*=\s*[1-9]"))
                    throw new Exception("No Vulkan0 model buffer. Refusing CPU fallback.");
                byte[] text = Encoding.UTF8.GetBytes(File.ReadAllText(prompt).TrimEnd());
                int[] tokens = new int[text.Length+32];
                int n;
                fixed (byte* input = text)
                fixed (int* output = tokens)
                    n = tokenize(model_get_vocab(model), input, text.Length, output, tokens.Length, 1, 1);
                if (n <= 0 || (!fixture && n != 2397)) throw new Exception($"Unexpected prompt length: {n}.");
                tokens = fixture ? tokens[..70] : tokens[..n];
                var stages = new List<(string Name,int Limit,int Repeats)>();
                if (mode=="smoke") stages.Add(("smoke",64,1));
                else
                {
                    if (mode!="long") stages.Add(("short",256,3));
                    stages.Add(("long",1024,1));
                }
                var setup = new { revision="HG57.36", mode, binary, hash, file, loadMs, lazyLog=lazy, memory=Memory(),
                    width, promptTokens=tokens.Length, promptSha256=Convert.ToHexString(SHA256.HashData(text)),
                    stages=stages.Select(x=>new {x.Name,x.Limit,x.Repeats}), profiles=Profile.Timed };
                Console.WriteLine(JsonSerializer.Serialize(setup));
                File.WriteAllText(Path.Combine(folder,"setup.json"),JsonSerializer.Serialize(setup));
                int size=vocab_n_tokens(model_get_vocab(model));
                int capacity=stages.Max(x=>x.Limit);
                var off=new Reference(Profile.Off,capacity,size);
                var rs=new Reference(Profile.Control,capacity,size);
                Sample Measure(Profile p, string phase, int[] input, int limit, uint seed, bool greedy)
                {
                    var trace=new Trace(folder,phase,seed,p,size,off,rs);
                    var sample=Matrix.Run(model,input,p,limit,seed,fixture,greedy,trace);
                    trace.Finish();
                    return sample;
                }

                Console.WriteLine("Greedy diagnostic (64 prompt tokens)");
                Profile[] diagnostic = [Profile.Off, Profile.Control, new("NextN",0,0,true),
                    new("RS+NextN",0,6,true), .. Profile.Timed.Skip(2)];
                foreach (var ptest in diagnostic)
                {
                    var warm=Measure(ptest,"greedy",tokens[..64],16,0,true);
                    Console.WriteLine($"{ptest.Name}: {warm.TokenHash[..12]}, accepted {warm.Accepted}/{warm.Drafted}");
                }
                RollbackCheck.Run(model,tokens,fixture,folder);
                foreach (var stage in stages)
                {
                    var samples=new List<(Profile Profile,Sample Value)>();
                    for (int i=0;i<stage.Repeats;i++)
                    {
                        var depths=Profile.Timed.Skip(2).ToArray();
                        if (i==1) Array.Reverse(depths);
                        foreach(var cfg in Profile.Timed.Take(2).Concat(depths))
                        {
                            Console.WriteLine($"{stage.Name} {cfg.Name}, run {i+1}/{stage.Repeats}...");
                            var s=Measure(cfg,stage.Name,tokens,stage.Limit,(uint)(5735+i),false);
                            bool complete=s.Tokens==stage.Limit;
                            var row=new {phase=stage.Name,profile=cfg.Name,cfg.Rollback,cfg.NextN,
                                requested=stage.Limit,complete,sample=s,afterRun=Memory()};
                            File.AppendAllText(Path.Combine(folder,"samples.jsonl"),JsonSerializer.Serialize(row)+"\n");
                            if (s.Accepted>s.Drafted || (complete && (s.Drafted>0)!=(cfg.Depth>0)))
                                throw new Exception("Inconsistent draft counts.");
                            if (complete) samples.Add((cfg,s));
                            Console.WriteLine($"  {s.Tokens} tokens, {s.TokensPerSecond:F2} t/s, accepted {s.Accepted}/{s.Drafted}, rollback {s.Rollbacks}, partial {s.Partial}, hash {s.TokenHash[..12]}");
                            if (!complete) Console.Error.WriteLine("Early EOG. Excluded from fixed-length results.");
                        }
                    }
                    double? Median(Profile cfg, Func<Sample,double> metric)
                    {
                        var values=samples.Where(s=>s.Profile==cfg).Select(s=>metric(s.Value)).Order().ToArray();
                        return values.Length==stage.Repeats ? values[values.Length/2] : null;
                    }
                    var baseline=Median(Profile.Off,s=>s.TokensPerSecond);
                    foreach(var cfg in Profile.Timed)
                    {
                        var rate=Median(cfg,s=>s.TokensPerSecond);
                        var total=Median(cfg,s=>(s.PrefillMs+s.DecodeMs)/1000);
                        string summary=$"{stage.Name} {cfg.Name}: "+(rate.HasValue
                            ? $"{rate:F2} t/s, {total:F2}s incl. prefill" : "incomplete");
                        if (baseline.HasValue && rate.HasValue)
                            summary+=$" ({rate.Value/baseline.Value-1:+0.0%;-0.0%;0%})";
                        Console.WriteLine(summary);
                        File.AppendAllText(Path.Combine(folder,"summary.txt"),summary+"\n");
                    }
                }
                return 0;
            }
            finally
            {
                if (model!=0) model_free(model);
                backend_free();
            }
        }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }
}
