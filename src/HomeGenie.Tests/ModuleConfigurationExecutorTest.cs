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
public class ModuleConfigurationExecutorTest
{
    private Type probe;
    [OneTimeSetUp] public void CompileShippedExecutor() {
        var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
        var node=XDocument.Load(Path.Combine(root.FullName,"assets/build/all/data/packages/homegenie/homegenie-base/programs.xml")).Root.Elements().Single(n=>(string)n.Element("Address")=="581");
        var tree=CSharpSyntaxTree.ParseText("class Holder {"+(string)node.Element("ScriptContext")+"}").GetRoot();
        string Class(string name)=>tree.DescendantNodes().OfType<ClassDeclarationSyntax>().Single(n=>n.Identifier.Text==name).ToFullString();
        var executorMethods = new[] { "ExecuteApiCommands", "SaveScheduledAction", "ReadScheduleTarget" };
        string method = string.Join("\n", tree.DescendantNodes().OfType<MethodDeclarationSyntax>()
            .Where(node => executorMethods.Contains(node.Identifier.Text)).Select(node => node.ToFullString()));
        string code="using System;using System.IO;using System.Linq;using System.Text;using System.Collections.Generic;using System.Text.RegularExpressions;using Newtonsoft.Json;using Newtonsoft.Json.Linq;"+
            Class("ApiCommandExecution")+Class("ActionLedger")+Class("GenieResponseContract")+Class("ModuleSettingAction")+"public class ExecutorProbe { public FakeData Data=new FakeData();"+method+"}"+"""
public class FakeData {public string Folder;public string GetFolder()=>Folder;}
public class FakeApi {
 public int Calls,Reads;public string Mode,Value="30";
 public object Call(string route) {
  string key = Mode=="option" ? "ConfigureOptions.Timeout" : Mode=="name" ? "Test.SecretDelay" : "Test.Timeout";
  if(route=="HomeAutomation.HomeGenie/Config/Modules.ParameterGet/Test.Lights/1/"+key) {
   Reads++;
   if(Mode=="missing")return new JObject { ["Status"]="Error" };
   return new JObject { ["Name"]=key, ["FieldType"]=Mode=="private"?"Password":"",
    ["Value"]=Mode=="stale"&&Reads==2?"90":Mode=="mismatch"&&Reads==3?"90":Value };
  }
  if(route=="HomeAutomation.HomeGenie/Config/Modules.FeaturesGet/Test.Lights/1") {
   if(Mode=="inactive")return "[]";
   var type=Mode=="checkbox"||Mode=="password"||Mode=="text"?Mode:"slider";
   var item=new JObject { ["field"]=new JObject { ["key"]=key, ["value"]=Value },
    ["type"]=new JObject { ["id"]=type,["options"]=type=="slider"?new JArray("30","3600","30","30"):new JArray() } };
   var items=new JArray(item);
   if(Mode=="conflict")items.Add(new JObject { ["field"]=new JObject { ["key"]=key }, ["type"]=new JObject { ["id"]="password",["options"]=new JArray() } });
   return new JArray(new JObject { ["items"]=items }).ToString();
  }
  if(!route.StartsWith("HomeAutomation.HomeGenie/Config/Modules.ParameterSet/"))throw new Exception("Unexpected route");
  Calls++;if(Mode=="throw")throw new Exception();if(Mode=="null")return null;
  Value=route.Split('/')[6];return JObject.Parse("{'Status':'OK'}");
 }
}
public static class ConfigurationProbe {
 public static JObject Run(string mode,string value) {
  string folder=Path.Combine(Path.GetTempPath(),"hg-config-ledger-"+Guid.NewGuid());Directory.CreateDirectory(folder);
  try {
   var executor=new ExecutorProbe();executor.Data.Folder=folder;var api=new FakeApi{Mode=mode};
   string command="HomeAutomation.HomeGenie/Config/Modules.ParameterSet/Test.Lights/1/"+(mode=="option"?"ConfigureOptions.Timeout":mode=="name"?"Test.SecretDelay":"Test.Timeout")+"/"+value;
   var result=executor.ExecuteApiCommands(api,new[]{command},"request")[0];
   var replay=executor.ExecuteApiCommands(api,new[]{command},"request")[0];
   return new JObject{["result"]=JToken.FromObject(result),["replay"]=JToken.FromObject(replay),["calls"]=api.Calls};
  } finally {Directory.Delete(folder,true);}
 }

}

""";
        var paths=((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator).Where(p=>Path.GetDirectoryName(p)==Path.GetDirectoryName(typeof(object).Assembly.Location)).Append(typeof(JsonConvert).Assembly.Location).Distinct();
        var compilation=CSharpCompilation.Create("ConfigurationExecutor"+Guid.NewGuid().ToString("N"),new[]{CSharpSyntaxTree.ParseText(code)},paths.Select(p=>MetadataReference.CreateFromFile(p)),new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        using var stream=new MemoryStream();var result=compilation.Emit(stream);Assert.That(result.Success,Is.True,string.Join("\n",result.Diagnostics));
        probe=Assembly.Load(stream.ToArray()).GetType("ConfigurationProbe");
    }
    private JObject Run(string mode="normal",string value="60")=>(JObject)probe.GetMethod("Run").Invoke(null,new object[]{mode,value});
    [Test] public void StandardSetIsVerifiedAndRecordedAndReplayNeverRepeatsWrite() {
        var result=Run();Assert.That((bool)result["result"]["Success"],Is.True,result.ToString());Assert.That((string)result["result"]["Response"]["previousValue"],Is.EqualTo("30"));
        Assert.That((string)result["result"]["Response"]["value"],Is.EqualTo("60"));Assert.That((bool)result["replay"]["Replayed"],Is.True);Assert.That((int)result["calls"],Is.EqualTo(1));
    }
    [TestCase("0")] [TestCase("31")] [TestCase("3630")] [TestCase("NaN")]
    public void InvalidValuesCannotWrite(string value) {var r=Run(value:value);Assert.That((bool)r["result"]["Success"],Is.False);Assert.That((int)r["calls"],Is.Zero);}
    [Test] public void ConcurrentChangeBeforeWriteFailsWithoutSideEffects() {var r=Run("stale");Assert.That((string)r["result"]["State"],Is.EqualTo("failed"));Assert.That((int)r["calls"],Is.Zero);}
    [TestCase("throw")] [TestCase("null")] [TestCase("mismatch")]
    public void UncertainWritesNeverAdvertiseSuccessOrRepeat(string mode) {var r=Run(mode);Assert.That((string)r["result"]["State"],Is.EqualTo("unknown"));Assert.That((int)r["calls"],Is.EqualTo(1));}
    [TestCase("password")] [TestCase("private")] [TestCase("option")] [TestCase("text")]
    [TestCase("missing")] [TestCase("inactive")] [TestCase("conflict")]
    public void UnavailableOrUnsupportedSettingsAreNeverWritten(string mode) {
        var result=Run(mode);
        Assert.That((int)result["calls"],Is.Zero);
        Assert.That((bool)result["result"]["Success"],Is.False);
        Assert.That(result["result"]["Response"]?["previousValue"],Is.Null);
    }
    [Test] public void PublicSliderIsAllowedRegardlessOfItsName() {
        var result=Run("name");
        Assert.That((bool)result["result"]["Success"],Is.True,result.ToString());
        Assert.That((int)result["calls"],Is.EqualTo(1));
    }
    [Test] public void CheckboxesRequireCanonicalValues() {
        Assert.That((bool)Run("checkbox","Off")["result"]["Success"],Is.True);
        Assert.That((int)Run("checkbox","60")["calls"],Is.Zero);
    }
}
