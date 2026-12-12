using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
namespace HomeGenie.Tests;
[TestFixture]
public class LailamaGenerationProviderTest {
    Type projection;
    Type repair;
    [OneTimeSetUp] public void CompileHistoryProjectionAndFeedback() {
        var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
        var block=XDocument.Load(Path.Combine(root.FullName,"assets/build/all/data/packages/homegenie/homegenie-base/programs.xml"))
            .Root.Elements().Single(n=>(string)n.Element("Address")=="583");
        var tree=CSharpSyntaxTree.ParseText("class Holder{"+(string)block.Element("ScriptContext")+"}").GetRoot();
        var types=tree.DescendantNodes().OfType<ClassDeclarationSyntax>()
            .Where(n=>n.Identifier.Text=="AiGenieHistory" || n.Identifier.Text=="AiGenieTextCoordinator");
        string source="using System;using System.Linq;using System.Collections.Generic;using System.Threading;using Newtonsoft.Json;using Newtonsoft.Json.Linq;"+string.Join("\n",types);
        var paths=((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator)
            .Where(p=>Path.GetDirectoryName(p)==Path.GetDirectoryName(typeof(object).Assembly.Location)).Append(typeof(JsonConvert).Assembly.Location);
        var compilation=CSharpCompilation.Create("GenieProjection"+Guid.NewGuid().ToString("N"),new[]{CSharpSyntaxTree.ParseText(source)},
            paths.Select(p=>MetadataReference.CreateFromFile(p)),new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        using var stream=new MemoryStream();
        var result=compilation.Emit(stream);
        Assert.That(result.Success,Is.True,string.Join("\n",result.Diagnostics));
        var assembly=Assembly.Load(stream.ToArray());
        projection=assembly.GetType("AiGenieHistory");
        repair=assembly.GetType("AiGenieTextCoordinator");
    }
    JObject History()=>new(){["messages"]=JArray.Parse("[{role:'user',parts:[{text:'question'}]},{role:'model',parts:[{text:'answer'}]}]")};
    JArray Project(JObject history)=>(JArray)projection.GetMethod("Project").Invoke(null,new object[]{
        new JObject{["version"]=1,["projection"]="text",["messages"]=history["messages"]}});
    [Test] public void ReconstructionRemovesReasoningWithoutChangingStoredChat() {
        var h=History();h["messages"][1]["parts"][0]["text"]="<think>reuse obsolete 90</think>previous answer";string before=h.ToString();
        var result=Project(h);Assert.That((string)result[1]["parts"][0]["text"],Is.EqualTo("previous answer"));Assert.That(h.ToString(),Is.EqualTo(before));
    }
    [Test] public void ReconstructionDropsUnclosedReasoningTail() {
        var h=History();h["messages"][1]["parts"][0]["text"]="visible answer<THINK>obsolete tail";
        Assert.That((string)Project(h)[1]["parts"][0]["text"],Is.EqualTo("visible answer"));
    }
    [Test] public void FirstContractErrorGetsTargetPreservingFeedback() {
        string text=(string)repair.GetMethod("Feedback").Invoke(null,new object[]{new JObject{["Status"]="Error",["errorKind"]="contract",["Message"]="Invalid ID"},0});
        Assert.That(text,Does.Contain("domain/address/property").And.Contain("No API call or command was executed").And.Contain("Use exact supplied IDs"));
    }
    [TestCase("contract",1)] [TestCase("contract",2)] [TestCase("failed",0)] [TestCase("unavailable",0)]
    public void NoSecondRepairOrRetryForNonContractFailure(string kind,int count) {
        Assert.Throws<TargetInvocationException>(()=>repair.GetMethod("Feedback").Invoke(null,new object[]{new JObject{["Status"]="Error",["errorKind"]=kind,["Message"]="Stop"},count}));
    }
    [Test] public void CleanProjectionRetainsFinalReceiptButRemovesReasoningAndIntermediateCode() {
        var h=History();h["messages"][1]["parts"][0]["text"]="<think>compiler rejected this</think>\n```genie-action\n{bad code}\n```\n```context-request\n{}\n```\n{\"automan_deploy\":{\"status\":\"success\",\"program_id\":\"1003\"}}";
        string before=h.ToString();var result=Project(h);string answer=(string)result[1]["parts"][0]["text"];
        Assert.That(answer,Does.Contain("automan_deploy").And.Contain("1003").And.Not.Contain("compiler rejected").And.Not.Contain("bad code").And.Not.Contain("context-request"));
        Assert.That(h.ToString(),Is.EqualTo(before));
    }
    [Test] public void CleanProjectionPreservesUserCodeAndOrdinaryAssistantExamples() {
        var h=History();h["messages"][0]["parts"][0]["text"]="```genie-action\nuser example\n```";
        h["messages"][1]["parts"][0]["text"]="Example:\n```csharp\nProgram.GoBackground();\n```";
        var result=Project(h);
        Assert.That((string)result[0]["parts"][0]["text"],Does.Contain("user example"));
        Assert.That((string)result[1]["parts"][0]["text"],Does.Contain("Program.GoBackground"));
    }

}
