using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
namespace HomeGenie.Tests;
[TestFixture]
public class AiGenieProviderRecoveryTest {
 Type lifetime,modelSettings,failedInit;string lailamaSource;
 [OneTimeSetUp] public void CompileShippedPaths() {
  var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
  while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
  string Context(string package,string pid,string field)=>XDocument.Load(Path.Combine(root.FullName,"assets/build/all/data/packages/homegenie",package,"programs.xml")).Root.Elements().Single(p=>(string)p.Element("Address")==pid).Element(field).Value;
  var ctx=Context("homegenie-ml-ai","940","ScriptContext");lailamaSource=Context("homegenie-ml-ai","940","ScriptSource");
  var ctxTree=CSharpSyntaxTree.ParseText("class Holder{"+ctx+"}").GetRoot();
  var lifetimeClass=ctxTree.DescendantNodes().OfType<ClassDeclarationSyntax>().Single(n=>n.Identifier.Text=="LailamaNativeLifetime").ToFullString();
  var modelInfoClass=ctxTree.DescendantNodes().OfType<ClassDeclarationSyntax>().Single(n=>n.Identifier.Text=="ModelInfo").ToFullString();
  var paramsMethod=ctxTree.DescendantNodes().OfType<MethodDeclarationSyntax>().Single(n=>n.Identifier.Text=="GetOptimizedParams").ToFullString();
  var initTree=CSharpSyntaxTree.ParseText("class Holder{void Main(){"+lailamaSource+"}}").GetRoot();
  var init=initTree.DescendantNodes().OfType<TryStatementSyntax>().Single(n=>n.Finally?.ToString().Contains("if (initializationFailed) dispose();")==true);
  var catches=string.Concat(init.Catches.Select(n=>n.ToFullString()));
  string helpers="""
public enum LLamaLoadMode { MemoryMap }
public enum GGMLType { GGML_TYPE_Q4_0,GGML_TYPE_Q8_0,GGML_TYPE_F16 }
public class ModelParams {
 public ModelParams(string path){} public uint ContextSize,BatchSize,UBatchSize;public int GpuLayerCount;public int? Threads,BatchThreads;
 public bool FlashAttention;public LLamaLoadMode LoadMode;public GGMLType TypeK,TypeV;
}
public class SettingsHarness {public long Ram;public long GetTotalMemoryGB()=>Ram;
PARAMETERS
}
public class FakeProgram {public FakeProgram Log=>this;public Action<string> Error;public FakeProgram Notify(string s)=>this;public FakeProgram Emit(string n,object v)=>this;}
public class InitHarness {
 public LailamaNativeLifetime nativeLifetime=new LailamaNativeLifetime();public int Released;
 public List<string> Logs=new List<string>();FakeProgram Program=new FakeProgram();
 const string FIELD_STATUS_ERROR="error",FIELD_STATUS_INIT="init";
 public void Simulate(Action operation) {
  bool initializationFailed=false;CancellationTokenSource initializationCts;
  if(!nativeLifetime.TryBegin(out initializationCts))throw new Exception("busy");
  Program.Log.Error=Logs.Add;Action<string> lifecycleLog=Logs.Add;Action dispose=()=>nativeLifetime.Stop(()=>Released++,lifecycleLog);
  try {operation();}
CATCHES
FINALLY
 }
}
""";
  helpers=helpers.Replace("PARAMETERS",paramsMethod).Replace("CATCHES",catches).Replace("FINALLY",init.Finally.ToFullString());
  string code="using System;using System.IO;using System.Net;using System.Text;using System.Linq;using System.Collections.Generic;using System.Threading;using System.Threading.Tasks;using Newtonsoft.Json;using Newtonsoft.Json.Linq;"+lifetimeClass+modelInfoClass+helpers;
  var refs=((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator).Where(p=>Path.GetDirectoryName(p)==Path.GetDirectoryName(typeof(object).Assembly.Location)).Append(typeof(JsonConvert).Assembly.Location).Select(p=>MetadataReference.CreateFromFile(p));
  using var stream=new MemoryStream();var result=CSharpCompilation.Create("Recovery"+Guid.NewGuid().ToString("N"),new[]{CSharpSyntaxTree.ParseText(code)},refs,new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary)).Emit(stream);
  Assert.That(result.Success,Is.True,string.Join("\n",result.Diagnostics));var assembly=Assembly.Load(stream.ToArray());
  lifetime=assembly.GetType("LailamaNativeLifetime");modelSettings=assembly.GetType("SettingsHarness");failedInit=assembly.GetType("InitHarness");
 }
 [TestCase(null,null,null)]
 [TestCase(6,6,-1)]
 [TestCase(4,null,0)]
 [TestCase(null,8,999)]
 public void ModelExecutionOverridesAreIndependent(int? threads,int? batchThreads,int? layers) {
  dynamic h=Activator.CreateInstance(modelSettings);h.Ram=64L;
  dynamic profile=Activator.CreateInstance(modelSettings.Assembly.GetType("ModelInfo"));
  profile.Threads=threads;profile.BatchThreads=batchThreads;profile.GpuLayerCount=layers;
  dynamic p=h.GetOptimizedParams("model.gguf",32768U,profile);
  Assert.That((int?)p.Threads,Is.EqualTo(threads));
  Assert.That((int?)p.BatchThreads,Is.EqualTo(batchThreads));
  Assert.That((int)p.GpuLayerCount,Is.EqualTo(layers??-1));
  Assert.That((uint)p.ContextSize,Is.EqualTo(32768U));
  Assert.That((uint)p.BatchSize,Is.EqualTo(512U));
 }
 [TestCase(null,64,"GGML_TYPE_Q8_0")]
 [TestCase(true,8,"GGML_TYPE_Q4_0")]
 [TestCase(false,64,"GGML_TYPE_F16")]
 [TestCase(false,8,"GGML_TYPE_F16")]
 public void FlashAttentionRespectsModelOverrides(bool? enabled,long ram,string cacheV) {
  dynamic h=Activator.CreateInstance(modelSettings);h.Ram=ram;
  dynamic profile=Activator.CreateInstance(modelSettings.Assembly.GetType("ModelInfo"));
  profile.FlashAttention=enabled;
  dynamic p=h.GetOptimizedParams("model.gguf",8192U,profile);
  Assert.That((bool)p.FlashAttention,Is.EqualTo(enabled??true));
  Assert.That((string)p.TypeV.ToString(),Is.EqualTo(cacheV));
 }
 [TestCase(0,6,-1)]
 [TestCase(6,-1,-1)]
 [TestCase(6,6,-2)]
 public void RejectsInvalidExecutionOverrides(int threads,int batchThreads,int layers) {
  dynamic h=Activator.CreateInstance(modelSettings);
  dynamic profile=Activator.CreateInstance(modelSettings.Assembly.GetType("ModelInfo"));
  profile.Threads=threads;profile.BatchThreads=batchThreads;profile.GpuLayerCount=layers;
  Assert.Throws<ArgumentOutOfRangeException>(()=>h.GetOptimizedParams("model.gguf",32768U,profile));
 }
 [TestCase(8L,2048U)][TestCase(16L,8192U)][TestCase(31L,4096U)][TestCase(31L,32768U)] public void ConfiguredCapacityWinsOverRamProfile(long ram,uint capacity){dynamic h=Activator.CreateInstance(modelSettings);h.Ram=ram;dynamic p=h.GetOptimizedParams("model.gguf",capacity);Assert.That((uint)p.ContextSize,Is.EqualTo(capacity));Assert.That((uint)p.BatchSize,Is.EqualTo(ram<=8?128U:512U));}
 [TestCase(0U)][TestCase(512U)][TestCase(65536U)] public void InvalidContextCapacityFailsBeforeNativeAllocation(uint capacity){dynamic h=Activator.CreateInstance(modelSettings);Assert.Throws<ArgumentOutOfRangeException>(()=>h.GetOptimizedParams("model.gguf",capacity));}
 [Test] public void InterruptedCallerCannotReleaseWorkerLease(){dynamic life=Activator.CreateInstance(lifetime);CancellationTokenSource lease;life.TryBegin(out lease);using var entered=new ManualResetEventSlim();using var finish=new ManualResetEventSlim();int released=0;bool interrupted=false;Task<int> work=life.RunOwned<int>(lease,(Func<int>)(()=>{entered.Set();finish.Wait();return 42;}));var caller=new Thread(()=>{try{work.GetAwaiter().GetResult();}catch(ThreadInterruptedException){interrupted=true;}});caller.IsBackground=true;
  try {caller.Start();Assert.That(entered.Wait(2000),Is.True);caller.Interrupt();Assert.That(caller.Join(2000),Is.True);Assert.That(interrupted,Is.True);Assert.That((bool)life.Stop((Action)(()=>Interlocked.Increment(ref released)),(Action<string>)null,20),Is.False);Assert.That(released,Is.Zero);}
  finally{finish.Set();work.GetAwaiter().GetResult();life.Stop((Action)(()=>Interlocked.Increment(ref released)),(Action<string>)null,2000);}Assert.That(released,Is.EqualTo(1));
 }
 [Test] public void WorkerFailureStillReleasesLease(){dynamic life=Activator.CreateInstance(lifetime);CancellationTokenSource lease;life.TryBegin(out lease);Task<int> work=life.RunOwned<int>(lease,(Func<int>)(()=>throw new InvalidOperationException("test")));Assert.Throws<InvalidOperationException>(()=>work.GetAwaiter().GetResult());CancellationTokenSource next;Assert.That((bool)life.TryBegin(out next),Is.True);life.End(next);}
 [Test] public void FailedInitializationLogsStackAndCleansAfterEndingLease(){dynamic h=Activator.CreateInstance(failedInit);var clock=System.Diagnostics.Stopwatch.StartNew();h.Simulate((Action)(()=>throw new InvalidOperationException("init test")));Assert.That((int)h.Released,Is.EqualTo(1));Assert.That(clock.ElapsedMilliseconds,Is.LessThan(2000));Assert.That(((IEnumerable<string>)h.Logs).Any(s=>s.Contains("InvalidOperationException")&&s.Contains("init test")&&s.Contains(" at ")),Is.True);}
 [Test] public void SuccessfulInitializationKeepsResourcesUntilStop(){dynamic h=Activator.CreateInstance(failedInit);h.Simulate((Action)(()=>{}));Assert.That((int)h.Released,Is.Zero);Assert.That((bool)h.nativeLifetime.IsStopping,Is.False);h.nativeLifetime.Stop((Action)(()=>{}),(Action<string>)null,2000);}
 [Test] public void BothNativeBackgroundApisUseWorkerOwnership(){var tree=CSharpSyntaxTree.ParseText("class Holder{void Main(){"+lailamaSource+"}}").GetRoot();foreach(string route in new[]{"/Provider.Text.Generate","/Provider.Request.Execute"}){var handler=tree.DescendantNodes().OfType<InvocationExpressionSyntax>().Single(n=>n.Expression.ToString()=="Api.Handle"&&n.ArgumentList.Arguments[0].ToString().Contains('"'+route+'"'));Assert.That(handler.ToString(),Does.Contain("nativeLifetime.RunOwned<object>"));Assert.That(handler.ToString(),Does.Not.Contain("nativeLifetime.End(lease)"));}}
}
