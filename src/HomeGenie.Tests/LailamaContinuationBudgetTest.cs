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
        var constructor=executor.Members.OfType<ConstructorDeclarationSyntax>().Single();
        var preprocess=executor.Members.OfType<MethodDeclarationSyntax>().Single(n=>n.Identifier.Text=="PreprocessInputs");
        var adapter=executor.WithMembers(SyntaxFactory.List<MemberDeclarationSyntax>(new MemberDeclarationSyntax[]{constructor,preprocess})).ToFullString();
        // Exercise the shipped preprocessing override with LLamaSharp's decoded,
        // pending and unconsumed token counts, without requiring GGUF weights.
        string harness=@"
public class LLamaContext { public uint ContextSize = 16384; }
public class LailamaContextLimitException : InvalidOperationException {}
public class LailamaTracedExecutor : InteractiveExecutor {
 public LailamaTracedExecutor(LLamaContext context,string folder,string label):base(context){}
 // Continuation budget tests use an empty prefix cache and no native model.
 protected string pendingPrefix;
 protected Task ApplyPrefix(string prefix,CancellationToken token) {
  token.ThrowIfCancellationRequested();
  if(prefix!=null)throw new InvalidOperationException();
  return Task.CompletedTask;
 }
 protected int BeginStep(int input,int available) { return available; }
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
        var compilation=CSharpCompilation.Create("ContinuationBudget"+Guid.NewGuid().ToString("N"),new[]{CSharpSyntaxTree.ParseText("using System;using System.Threading;using System.Threading.Tasks;"+harness+adapter)},paths.Select(p=>MetadataReference.CreateFromFile(p)),new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        using var stream=new MemoryStream();var result=compilation.Emit(stream);Assert.That(result.Success,Is.True,string.Join("\n",result.Diagnostics));var assembly=Assembly.Load(stream.ToArray());fixedExecutor=assembly.GetType("LailamaInteractiveExecutor");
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
