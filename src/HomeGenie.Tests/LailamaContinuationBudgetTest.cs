using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using NUnit.Framework;
namespace HomeGenie.Tests;
[TestFixture]
public class LailamaContinuationBudgetTest {
    Type fixedExecutor;
    [OneTimeSetUp] public void CompileDistributedAdapterWithContinuationHarness() {
        var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
        var node=XDocument.Load(Path.Combine(root.FullName,"assets/build/all/data/packages/homegenie/homegenie-ml-ai/programs.xml")).Root.Elements().Single(n=>(string)n.Element("Address")=="940");
        var tree=CSharpSyntaxTree.ParseText("class Holder {"+(string)node.Element("ScriptContext")+"}").GetRoot();
        var executor=tree.DescendantNodes().OfType<ClassDeclarationSyntax>().Single(n=>n.Identifier.Text=="LailamaInteractiveExecutor");
        // Exercise the shipped prefix logic against a position-checking native stand-in.
        var adapter=executor.ToFullString().Replace("LLama.Native.LLamaToken","int");
        string harness=@"
namespace LLama.Native {
 public enum DecodeResult { Ok }
 public enum LLamaSeqId { Zero }
 public class LLamaBatch {}
}
public class LLamaContext {
 public uint ContextSize=16384, BatchSize=3;
 public int Position, Live, Decoded;
 public bool FailLoad, Interrupt;
 public LLamaContext NativeHandle => this;
 public void MemoryClear() => Position=0;
 public int[] Tokenize(string prefix,bool bos,bool special) => Array.ConvertAll(prefix.ToCharArray(), c=>(int)c);
 public sealed class State : IDisposable {
  public int Size;
  public LLamaContext Owner;
  public void Dispose() { Owner.Live--; Owner=null; }
 }
 public State GetState() { Live++; return new State { Size=Position,Owner=this }; }
 public void LoadState(State state) {
  if(FailLoad || state.Owner!=this)throw new InvalidOperationException();
  Position=state.Size;
 }
 public Task<(LLama.Native.DecodeResult,int,int)> DecodeAsync(List<int> batch,LLama.Native.LLamaSeqId seq,LLama.Native.LLamaBatch b,int pos,CancellationToken token) {
  if(pos!=Position || batch.Count>BatchSize)throw new InvalidOperationException();
  if(Interrupt)throw new OperationCanceledException();
  Decoded+=batch.Count; Position+=batch.Count;
  return Task.FromResult((LLama.Native.DecodeResult.Ok,0,Position));
 }
}
public class LailamaContextLimitException : InvalidOperationException {}
public class LailamaTracedExecutor : InteractiveExecutor {
 public LailamaTracedExecutor(LLamaContext context,string folder,string label):base(context){}
 public string CacheStatus,CacheLevel;
 public int ReusedTokens;
 public ulong CheckpointBytes,BaseBytes,IncrementalBytes;
 public double CacheSaveMs,CacheLoadMs;
 public Action<string> LogBudget;
 protected Queue<int> _last_n_tokens=new();
 protected int BeginStep(int input,int available) { return available; }
 public int Live => Context.Live;
 public int Decoded => Context.Decoded;
 public void Feed(string prompt, bool fail=false, bool interrupt=false) {
  Context.Interrupt=interrupt;
  Context.FailLoad=fail;
  Context.Decoded=Context.Position=_pastTokensCount=_consumedTokensCount=ReusedTokens=0;
  _embed_inps.Clear(); _last_n_tokens.Clear();
  _embed_inps.AddRange(Context.Tokenize(prompt,true,true));
  PreprocessInputs(""0"",new InferStateArgs(),CancellationToken.None).GetAwaiter().GetResult();
  if(Context.Position!=_pastTokensCount || _consumedTokensCount!=_pastTokensCount ||
     _last_n_tokens.Count!=_pastTokensCount || _pastTokensCount>=prompt.Length)throw new InvalidOperationException();
 }
}

public class InteractiveExecutor {
 protected LLamaContext Context;
 protected int _pastTokensCount, _consumedTokensCount;
 protected System.Collections.Generic.List<int> _embeds=new(), _embed_inps=new();
 public class InferStateArgs {public int RemainedTokens;}
 public InteractiveExecutor(LLamaContext context) { Context=context ?? new LLamaContext(); }
 protected virtual Task PreprocessInputs(string text,InferStateArgs args,CancellationToken token) {
  token.ThrowIfCancellationRequested();
  int added=int.Parse(text);_embed_inps.AddRange(new int[added]);
  if(_pastTokensCount>0)args.RemainedTokens-=added;
  return Task.CompletedTask;
 }
 public int Turn(int decoded,int pending,int consumed,int added,CancellationToken token) {
  _pastTokensCount=decoded;_embeds.AddRange(new int[pending]);
  _consumedTokensCount=consumed;_embed_inps.AddRange(new int[consumed]);
  var args=new InferStateArgs{RemainedTokens=-1};
  PreprocessInputs(added.ToString(),args,token).GetAwaiter().GetResult();
  return args.RemainedTokens;
 }
}";
        var paths=((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator).Where(p=>Path.GetDirectoryName(p)==Path.GetDirectoryName(typeof(object).Assembly.Location));
        var compilation=CSharpCompilation.Create("ContinuationBudget"+Guid.NewGuid().ToString("N"),new[]{CSharpSyntaxTree.ParseText("using System;using System.Collections.Generic;using System.Threading;using System.Threading.Tasks;"+harness+adapter)},paths.Select(p=>MetadataReference.CreateFromFile(p)),new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        using var stream=new MemoryStream();var result=compilation.Emit(stream);Assert.That(result.Success,Is.True,string.Join("\n",result.Diagnostics));var assembly=Assembly.Load(stream.ToArray());fixedExecutor=assembly.GetType("LailamaInteractiveExecutor");
    }
    [Test]
    public void IncrementalSnapshotExtendsOnlyMatchingTokenHistory()
    {
        dynamic executor = Activator.CreateInstance(fixedExecutor, new object[] { null, "", "" });
        void Feed(string header, string prompt, string status, int reused, int decoded)
        {
            executor.PreparePrefix(header);
            executor.Feed(prompt, false);
            Assert.That((string)executor.CacheStatus, Is.EqualTo(status));
            Assert.That((int)executor.ReusedTokens, Is.EqualTo(reused));
            Assert.That((int)executor.Decoded, Is.EqualTo(decoded));
            Assert.That((int)executor.Live, Is.EqualTo(2));
        }
        Feed("abc", "abcDEF!", "miss", 0, 6);
        Assert.That((ulong)executor.CheckpointBytes, Is.EqualTo(9UL));
        Feed("abc", "abcDEF!xyz!", "hit", 6, 4);
        Assert.That((string)executor.CacheLevel, Is.EqualTo("incremental"));
        Feed("abc", "abcDEF!xyz!", "hit", 10, 0);
        Feed("abc", "abcDEF!Xyz!", "hit", 3, 7);
        Assert.That((string)executor.CacheLevel, Is.EqualTo("base"));
        Feed("abc", "abcD!", "hit", 3, 1);
        Feed("abd", "abdD!", "miss", 0, 4);
        executor.PreparePrefix(null);
        executor.Feed("other", false);
        Assert.That((int)executor.Decoded, Is.Zero);
        Feed("abd", "abdD!next", "hit", 4, 4);
        executor.ClearPrefix();
        Assert.That((int)executor.Live, Is.Zero);
        Feed("abd", "abdD!next", "miss", 0, 8);
        executor.PreparePrefix("abd");
        executor.Feed("abdD!next!", true);
        Assert.That((string)executor.CacheStatus, Is.EqualTo("fallback"));
        Assert.That((int)executor.Live, Is.Zero);
        Assert.That((int)executor.ReusedTokens, Is.Zero);
    }


    [Test]
    public void InterruptedExtensionDropsBothSnapshots()
    {
        dynamic executor = Activator.CreateInstance(fixedExecutor, new object[] { null, "", "" });
        executor.PreparePrefix("sys");
        executor.Feed("sysFirst");
        executor.PreparePrefix("sys");
        Assert.Throws<OperationCanceledException>(() => executor.Feed("sysFirstSecond", false, true));
        Assert.That((int)executor.Live, Is.Zero);
        executor.PreparePrefix("sys");
        executor.Feed("sysFirstSecond");
        Assert.That((string)executor.CacheStatus, Is.EqualTo("miss"));
        Assert.That((int)executor.ReusedTokens, Is.Zero);
        executor.ClearPrefix();
    }

    int Turn(int decoded,int pending,int consumed,int added,CancellationToken token=default) {
        var executor=Activator.CreateInstance(fixedExecutor,new object[]{null,"",""});
        return (int)fixedExecutor.GetMethod("Turn").Invoke(executor,new object[]{decoded,pending,consumed,added,token});
    }
    [TestCase(0,0,0,2212,14172)]
    [TestCase(3000,1,2447,2447,10936)]
    [TestCase(16380,1,15000,2,1)]
    public void BudgetUsesActualRemainingWindow(int decoded,int pending,int consumed,int added,int expected) {
        Assert.That(Turn(decoded,pending,consumed,added),Is.EqualTo(expected));
    }
    [TestCase(16384)][TestCase(16385)]
    public void FullContextStopsBeforeSampling(int input) {
        var ex=Assert.Throws<TargetInvocationException>(()=>Turn(0,0,0,input));
        Assert.That(ex.InnerException.GetType().Name,Is.EqualTo("LailamaContextLimitException"));
    }
    [Test] public void CancelledPreprocessingStillStopsBeforeAnyGeneration() {
        using var c=new CancellationTokenSource();c.Cancel();
        var ex=Assert.Throws<TargetInvocationException>(()=>Turn(0,0,0,10,c.Token));
        Assert.That(ex.InnerException,Is.InstanceOf<OperationCanceledException>());
    }
}
