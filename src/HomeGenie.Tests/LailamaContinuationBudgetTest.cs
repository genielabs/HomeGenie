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
 public int Position, Live, Decoded, Peak;
 public ulong Estimate; public int CapturedSize;
 public bool FailSave;
 public ulong GetStateSize() => Estimate==0 ? (ulong)Position : Estimate;
 public bool FailLoad, Interrupt;
 public LLamaContext NativeHandle => this;
 public void MemoryClear() => Position=0;
 public int[] Tokenize(string prefix,bool bos,bool special) => Array.ConvertAll(prefix.ToCharArray(), c=>(int)c);
 public sealed class State : IDisposable {
  public int Size, TokenCount;
  public LLamaContext Owner;
  public void Dispose() { Owner.Live--; Owner=null; }
 }
 public State GetState() { if(FailSave)throw new InvalidOperationException(); Live++;Peak=Math.Max(Live,Peak); return new State { Size=CapturedSize>0?CapturedSize:Position,TokenCount=Position,Owner=this }; }
 public void LoadState(State state) {
  if(FailLoad || state.Owner!=this)throw new InvalidOperationException();
  Position=state.TokenCount;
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
 public class DraftProbe {
  public bool Valid=true;
  public int Checked;
  public bool AtPosition(int pos) { Checked=pos; return Valid; }
 }
 public DraftProbe Decoder=new DraftProbe();
 public string CacheStatus,CacheLevel;
 public int ReusedTokens, MatchedTokens, StableTokens;
 public ulong InitialBytes, StableBytes;
 public ulong CheckpointBytes,BaseBytes,IncrementalBytes;
 public double CacheSaveMs,CacheLoadMs;
 public Action<string> LogBudget;
 protected Queue<int> _last_n_tokens=new();
 protected int BeginStep(int input,int available) { return available; }
 public int Live => Context.Live;
 public int Peak => Context.Peak;
 public void Limits(ulong estimate, bool fail=false) { Context.Estimate=estimate; Context.FailSave=fail; }
 public void CaptureSize(int bytes) { Context.CapturedSize=bytes; }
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
    public void EmptyInitialSessionHasNoNativeSnapshotBytes()
    {
        dynamic executor = Activator.CreateInstance(fixedExecutor, new object[] { null, "", "" });
        executor.SetInitialStateSize(null);
        Assert.That((ulong)executor.ResidentStateBytes, Is.Zero);
        executor.PreparePrefix("sys");
        executor.Feed("sys-first!", false);
        Assert.That((int)executor.Decoded, Is.EqualTo(9));
        Assert.That((ulong)executor.ResidentStateBytes, Is.EqualTo(12UL));
        executor.ClearPrefix();
        Assert.That((ulong)executor.ResidentStateBytes, Is.Zero);
    }

    [Test]
    public void ThirtyChangingTurnsReuseOnlyExactHistoryAndReleaseToolStates()
    {
        dynamic executor = Activator.CreateInstance(fixedExecutor, new object[] { null, "", "" });
        string prior = "sys-history";
        for (int i = 0; i < 30; i++)
        {
            string history = prior + "-question";
            string request = history + ":" + i + new string('m', 160) + "!";
            executor.PreparePrefix("sys", history);
            executor.Feed(request, false);
            Assert.That((int)executor.ReusedTokens, Is.EqualTo(i == 0 ? 0 : prior.Length - "-answer".Length));
            Assert.That((int)executor.StableTokens, Is.EqualTo(history.Length));
            executor.PreparePrefix("sys", history);
            executor.Feed(request + "tool!", false);
            Assert.That((int)executor.ReusedTokens, Is.EqualTo(request.Length - 1));
            executor.EndTurn();
            Assert.That((int)executor.Live, Is.EqualTo(2));
            prior = history + "-answer";
        }
        executor.PreparePrefix("sys", "sys-other");
        executor.Feed("sys-other!", false);
        Assert.That((int)executor.ReusedTokens, Is.EqualTo(3));
        executor.ClearPrefix();
        Assert.That((int)executor.Live, Is.Zero);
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

    dynamic NewExecutor()=>Activator.CreateInstance(fixedExecutor,new object[]{null,"",""});

    [Test]
    public void AuthorUsesRollingSlotAndLeavesChatHistoryIntact() {
        dynamic ex=NewExecutor();
        string history="sys-old";
        string input=new string('x',1200);
        ex.PreparePrefix("sys",history);
        ex.Feed(history+new string('t',200));
        Assert.That((int)ex.Live,Is.EqualTo(3));
        ex.PrepareArtifact(0);
        ex.Feed(input);
        Assert.That((ulong)ex.ArtifactBytes,Is.EqualTo(1199UL));
        Assert.That((string)ex.ArtifactCache,Is.EqualTo("saved"));
        for(int i=1;i<=2;i++) {
            ex.PrepareArtifact(i);
            ex.Feed(input+"-repair"+i);
            Assert.That((string)ex.CacheLevel,Is.EqualTo("artifact"));
            Assert.That((int)ex.ReusedTokens,Is.EqualTo(1199));
            Assert.That((int)ex.Decoded,Is.Zero);
        }
        ex.EndTurn();
        Assert.That((int)ex.Live,Is.EqualTo(2));
        Assert.That((int)ex.Peak,Is.EqualTo(3));
        ex.PreparePrefix("sys");
        ex.Feed(history+"-new");
        Assert.That((int)ex.ReusedTokens,Is.EqualTo(history.Length));
        Assert.That((string)ex.CacheLevel,Is.EqualTo("history"));
        ex.ClearPrefix();
        Assert.That((int)ex.Live,Is.Zero);
    }

    [Test]
    public void Kv17SizedRepairReuses8408TokensAndReleasesSnapshot() {
        dynamic ex=NewExecutor();
        string input=new string('h',8409);
        ex.PreparePrefix("sys", "sys-history");
        ex.Feed("sys-history"+new string('t',200));
        ex.EndTurn();
        ulong baseline=ex.ResidentStateBytes;
        ex.Limits(180912148UL);
        ex.PrepareArtifact(0);
        ex.Feed(input);
        Assert.That((int)ex.Decoded,Is.EqualTo(8408));
        Assert.That((ulong)ex.ArtifactCandidateBytes,Is.EqualTo(180912148UL));
        ex.PrepareArtifact(1);
        ex.Feed(input+new string('r',11371-input.Length));
        Assert.That((int)ex.ReusedTokens,Is.EqualTo(8408));
        ex.EndTurn();
        Assert.That((ulong)ex.ResidentStateBytes,Is.EqualTo(baseline));
        ex.ClearPrefix();
    }

    [Test]
    public void ObjectiveRollsOneSnapshotAcrossToolResultsAndChecksTargetPosition() {
        dynamic ex=NewExecutor();
        ex.BeginObjective("a");
        string input=new string('x',1070);
        int prior=0;
        foreach(int size in new[]{1070,1662,2386,3223,3453}) {
            input=input.PadRight(size,'y');
            ex.PrepareObjective(prior==0?0:1);
            ex.Feed(input);
            Assert.That((int)ex.ReusedTokens,Is.EqualTo(prior));
            Assert.That((int)ex.Decoder.Checked,Is.EqualTo(prior));
            Assert.That((int)ex.Decoded,Is.EqualTo(size-1-prior));
            Assert.That((int)ex.Live,Is.EqualTo(1));
            prior=size-1;
        }
        Assert.That((int)ex.Peak,Is.EqualTo(1));
        ex.Decoder.Valid=false;
        ex.PrepareObjective(5);ex.Feed(input+"more");
        Assert.That((string)ex.CacheStatus,Is.EqualTo("fallback"));
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        Assert.That((int)ex.Live,Is.Zero);
        ex.EndObjective();
    }

    [Test] public void ObjectiveReusesOnlyItsOwnParkedStateAndDisposesOnCompletion() {
        dynamic ex=NewExecutor();
        using var owner=new CancellationTokenSource();
        using var other=new CancellationTokenSource();
        string input=new string('x',1200);
        ex.BeginObjective("save",owner.Token);
        ex.PrepareObjective(0);ex.Feed(input);
        ex.EndObjective(owner.Token,true);
        Assert.That((int)ex.Live,Is.EqualTo(1));
        ex.BeginObjective("apply",owner.Token);
        ex.PrepareObjective(0);ex.Feed(input+"receipt");
        Assert.That((int)ex.ReusedTokens,Is.EqualTo(1199));
        Assert.That((int)ex.Decoder.Checked,Is.EqualTo(1199));
        ex.EndObjective(owner.Token,true);
        ex.BeginObjective("other",other.Token);
        ex.PrepareObjective(0);ex.Feed(input+"receipt");
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        ex.EndObjective(other.Token,true);
        owner.Cancel();
        Assert.That((int)ex.Live,Is.EqualTo(1));
        other.Cancel();
        Assert.That((int)ex.Live,Is.Zero);
        Assert.That((int)ex.Peak,Is.EqualTo(1));
    }

    [Test] public void ObjectiveDiscardsStateOnVisionCancellationChangesAndNewRequests() {
        dynamic ex=NewExecutor();
        ex.Decoder=null;
        string input=new string('x',1200);
        ex.BeginObjective("a");
        ex.PrepareObjective(0);ex.Feed(input);
        ex.EndTurn(); // Entering MTMD discards the rolling text slot.
        Assert.That((int)ex.Live,Is.Zero);
        ex.PrepareObjective(1);ex.Feed(input);
        ex.PrepareObjective(2);ex.Feed("other"+input);
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        ex.PrepareObjective(3);
        Assert.Throws<OperationCanceledException>(()=>ex.Feed("other"+input+"more",false,true));
        Assert.That((int)ex.Live,Is.Zero);
        ex.PrepareObjective(4);ex.Feed(input);
        ex.EndObjective();
        Assert.That((int)ex.Live,Is.Zero);
        ex.BeginObjective("b");
        ex.PrepareObjective(1);ex.Feed(input);
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        ex.EndObjective();
    }

    [Test]
    public void ArtifactCannotLeakAcrossRolesTurnsOrChangedPrompts() {
        dynamic ex=NewExecutor();
        string input=new string('x',1200);
        ex.PrepareArtifact(0); ex.Feed(input);
        ex.PrepareArtifact(1); ex.Feed(input.Substring(0,1100)+"different");
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        Assert.That((int)ex.MatchedTokens,Is.EqualTo(1100));
        Assert.That((string)ex.ArtifactMissReason,Is.EqualTo("prefix-changed"));
        ex.PrepareArtifact(0); ex.Feed(input.Substring(0,1100)+"different");
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        ex.PreparePrefix(null); ex.Feed(input);
        Assert.That((string)ex.ArtifactCache,Is.Null);
        Assert.That((int)ex.Live,Is.Zero);
        ex.PrepareArtifact(0); ex.Feed(input);
        ex.EndTurn();
        Assert.That((int)ex.Live,Is.Zero);
        ex.PrepareArtifact(1); ex.Feed(input);
        Assert.That((int)ex.ReusedTokens,Is.Zero);
        ex.ClearPrefix();
        Assert.That((int)ex.Live,Is.Zero);
    }

    [TestCase(294886596UL,252230856UL)]
    [TestCase(322291780UL,260160344UL)]
    public void ObservedVulkanSnapshotsFitAndRelease(ulong size,ulong baseline) {
        dynamic ex=NewExecutor();
        ex.InitialBytes=baseline;
        ex.Limits(size);
        ex.CaptureSize((int)size);
        var prompt=new string('x',15000);
        ex.PrepareArtifact(0); ex.Feed(prompt);
        Assert.That((string)ex.ArtifactCache,Is.EqualTo("saved"));
        Assert.That((ulong)ex.ResidentStateBytes,Is.EqualTo(baseline+size));
        Assert.That((string)ex.ArtifactMissReason,Is.EqualTo("no-snapshot"));
        ex.PrepareArtifact(1); ex.Feed(prompt+" repair");
        Assert.That((string)ex.ArtifactMissReason,Is.Null);
        Assert.That((int)ex.ReusedTokens,Is.EqualTo(14999));
        ex.EndTurn();
        Assert.That((ulong)ex.ResidentStateBytes,Is.EqualTo(baseline));
    }

    [Test]
    public void LargerActualSnapshotIsReleasedWithoutRepeatingPrefill() {
        dynamic ex=NewExecutor();
        ex.InitialBytes=256UL<<20;
        ex.Limits(384UL<<20);
        ex.CaptureSize((384<<20)+1);
        ex.PrepareArtifact(0); ex.Feed(new string('t',1200));
        Assert.That((int)ex.Live,Is.Zero);
        Assert.That((int)ex.Peak,Is.EqualTo(1));
        Assert.That((int)ex.Decoded,Is.EqualTo(1199));
        Assert.That((string)ex.ArtifactBudgetReason,Is.EqualTo("artifact-limit"));
        Assert.That((ulong)ex.ArtifactCandidateBytes,Is.EqualTo((384UL<<20)+1));
        ex.EndTurn();
        ex.PrepareArtifact(0); ex.Feed("short");
        Assert.That((string)ex.ArtifactBudgetReason,Is.Null);
    }

    [TestCase(385,0,"budget")]
    [TestCase(384,257,"budget")]
    [TestCase(384,256,"saved")]
    [TestCase(150,0,"save-failed")]
    public void AuthorBudgetIsCheckedBeforeCaptureWithoutRepeatingPrefill(int estimate,int initial,string outcome) {
        dynamic ex=NewExecutor();
        ex.InitialBytes=(ulong)initial<<20;
        ex.Limits((ulong)estimate<<20,outcome=="save-failed");
        ex.PrepareArtifact(0);
        ex.Feed(new string('y',1400));
        Assert.That((string)ex.ArtifactCache,Is.EqualTo(outcome));
        Assert.That((string)ex.ArtifactBudgetReason,Is.EqualTo(outcome=="budget"?(estimate>384?"artifact-limit":"total-limit"):null));
        Assert.That((int)ex.Peak,Is.EqualTo(outcome=="saved"?1:0));
        Assert.That((int)ex.Decoded,Is.EqualTo(1399));
        ex.EndTurn();
        Assert.That((int)ex.Live,Is.Zero);
    }

    [Test]
    public void ShortCancelledAndFailedAuthoringLeaveNoBorrowedState() {
        dynamic ex=NewExecutor();
        string input=new string('x',1200);
        ex.PrepareArtifact(0); ex.Feed("short");
        Assert.That((string)ex.ArtifactCache,Is.EqualTo("short"));
        Assert.That((int)ex.Decoded,Is.Zero);
        ex.PrepareArtifact(0); ex.Feed(input);
        ex.PrepareArtifact(1); ex.Feed(input+"!",true);
        Assert.That((string)ex.ArtifactCache,Is.EqualTo("fallback"));
        Assert.That((int)ex.Live,Is.Zero);
        ex.PrepareArtifact(0);
        Assert.Throws<OperationCanceledException>(()=>ex.Feed(input,false,true));
        Assert.That((int)ex.Live,Is.Zero);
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
