using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Collections.Generic;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
namespace HomeGenie.Tests;
[TestFixture]
public class AiGenieCoordinatorTest {
    Assembly compiled;
    Type coordinator,contract;
    int generations,deployments,executions,recoveries,reads;
    bool running,stopAfterGeneration,normalizerUnavailable;
    int compileFailures;
    bool unknownDeployment,failedRecovery;
    readonly JArray ledger=new JArray();
    string folder;
    readonly List<JArray> observedMessages=new();
    readonly List<JObject> observedDeployments=new();
    readonly Queue<string> outputs=new();
    [OneTimeSetUp] public void CompileShippedCoordinatorAndHistoryBridge() {
        compiled=CompileShippedAssembly();
        coordinator=compiled.GetType("AiGenieCoordinator");contract=compiled.GetType("GenieResponseContract");
    }
    internal static Assembly CompileShippedAssembly() {
        var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
        XElement Program(string pkg,string id)=>XDocument.Load(Path.Combine(root.FullName,"assets/build/all/data/packages/homegenie",pkg,"programs.xml")).Root.Elements().Single(n=>(string)n.Element("Address")==id);
        string Class(XElement p,string name)=>CSharpSyntaxTree.ParseText("class Holder {"+(string)p.Element("ScriptContext")+"}").GetRoot().DescendantNodes().OfType<ClassDeclarationSyntax>().Single(n=>n.Identifier.Text==name).ToFullString();
        string code="using System;using System.IO;using System.Net;using System.Linq;using System.Text;using System.Threading;using System.Collections.Generic;using System.Security.Cryptography;using Newtonsoft.Json;using Newtonsoft.Json.Linq;using HomeGenie.Automation.Scripting;"+
            Class(Program("homegenie-base","577"),"MessagePart")+Class(Program("homegenie-base","577"),"ChatMessage")+
            Class(Program("homegenie-base","577"),"HistoryStore")+
            (string)Program("homegenie-base","583").Element("ScriptContext")+Class(Program("homegenie-base","581"),"GenieResponseContract")+Class(Program("homegenie-ml-ai","933"),"ChatRequestMetrics");
        var paths=((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator).Where(p=>Path.GetDirectoryName(p)==Path.GetDirectoryName(typeof(object).Assembly.Location)).Append(typeof(JsonConvert).Assembly.Location).Append(typeof(SixLabors.ImageSharp.Image).Assembly.Location).Append(typeof(HomeGenie.Automation.Scripting.ProgramHelper).Assembly.Location).Append(typeof(MIG.Interfaces.HomeAutomation.Commons.ModuleTypes).Assembly.Location).Append(typeof(Microsoft.CodeAnalysis.SyntaxNode).Assembly.Location).Append(typeof(CSharpSyntaxTree).Assembly.Location);
        var compilation=CSharpCompilation.Create("AiCoordinator"+Guid.NewGuid().ToString("N"),new[]{CSharpSyntaxTree.ParseText(code)},paths.Select(p=>MetadataReference.CreateFromFile(p)),new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        using var stream=new MemoryStream();var result=compilation.Emit(stream);Assert.That(result.Success,Is.True,string.Join("\n",result.Diagnostics));return Assembly.Load(stream.ToArray());
    }


    [TestCase(true)]
    [TestCase(false)]
    public void AuthorRetryIncludesOnlyOneEvidenceBlock(bool multipart) {
        var user=new JObject{["role"]="user",["content"]="request"};
        if(multipart)user["parts"]=JArray.Parse(@"[{'text':'request'},{'image':'attachment'}]");
        var original=new JArray(new JObject{["role"]="assistant",["content"]="previous"},user);
        var baseline=original.DeepClone();
        var evidence=JArray.Parse(@"[{'text':'reading'},{'text':'reference'}]");
        JArray Build()=>(JArray)compiled.GetType("AiGenieInteractiveChat").GetMethod("AuthorHistory")
            .Invoke(null,new object[]{original,evidence});
        var first=Build();
        evidence.Add(new JObject{["text"]="tool error"});
        var retry=Build();
        Assert.That(JToken.DeepEquals(original,baseline),Is.True);
        Assert.That(JToken.DeepEquals(retry,Build()),Is.True);
        Assert.That(JToken.DeepEquals(retry.First,baseline.First),Is.True);
        Assert.That(first.ToString(),Does.Not.Contain("tool error"));
        var parts=(JArray)retry.Last["parts"];
        int offset=multipart?2:1;
        Assert.That(parts.Count,Is.EqualTo(offset+4));
        Assert.That((string)parts[0]["text"],Is.EqualTo("request"));
        if(multipart)Assert.That((string)parts[1]["image"],Is.EqualTo("attachment"));
        Assert.That((string)parts[offset]["text"],Does.StartWith("HOST TOOL RESULTS"));
        Assert.That(JToken.DeepEquals(new JArray(parts.Skip(offset+1)),evidence),Is.True);
    }

    [Test]
    public void WidgetSelectorRepairsOnlyUnambiguousZuixFields() {
        string Fix(string html,string body) {
            var issues=Activator.CreateInstance(compiled.GetType("WidgetIssues"));
            string js="class C extends ControllerInstance {onCreate(){"+body+"}}";
            return (string)compiled.GetType("WidgetContractChecks").GetMethod("NormalizeCalls").Invoke(null,new object[]{
                js,html,"","",null,issues});
        }
        const string root="<div #root></div>";
        const string lookup="const root=this.view('#root');if(!root.get())return;";
        Assert.That(Fix(root,lookup),Does.Contain("this.field('root')"));
        Assert.That(Fix(root,"const cb=()=>this.view(\"#root\").get();"),Does.Contain("this.field('root').get()"));
        foreach(var html in new[]{root+"<i id='root'>",root+"<i ID=root>",root+"<i id=\"r&#111;ot\">",root+root,
            "<div #other>", "<!-- <div #root> -->","<span title=' #root '>","<input id='root'>"})
            Assert.That(Fix(html,lookup),Does.Contain(lookup),html);
        foreach(var code in new[]{"this.view('#root .child');","this.view('#root',true);","this.view('#'+key);",
            "this.view('.root');","other.view('#root');","function other(){this.view('#root');}",
            "const s=\"this.view('#root')\";","/* this.view('#root') */"})
            Assert.That(Fix(root,code),Does.Contain(code));
    }
    [TestCase("Here is the widget:\n", "\nDone.")]
    [TestCase("Here is the widget:\n\u0060\u0060\u0060JSON\r\n", "\r\n\u0060\u0060\u0060")]
    public void WrappedWidgetIsValidatedWithoutRetry(string prefix,string suffix) {
        var request=Request();
        request["artifactKind"]="widget";
        var widget=new JObject{["version"]=1,["kind"]="widget",["explanation"]="Countdown",
            ["widget"]=new JObject{["html"]="<div #root>2027</div>",["css"]="div {color:red}",
            ["javascript"]="class Clock extends ControllerInstance {onCreate(){const msg='} {';this.view('#root');}}"}};
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{
            generations++;return prefix+widget.ToString(Formatting.None)+suffix;
        });
        var result=Run(request);
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("this.field('root')").And.Contain("2027"));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Extracted"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase("two")] [TestCase("array")] [TestCase("duplicate")] [TestCase("action")]
    [TestCase("mixed")] [TestCase("truncated")] [TestCase("invalid")] [TestCase("unclosed")]
    public void WrappedInvalidOrAmbiguousWidgetStillRetries(string problem) {
        var request=Request();
        request["artifactKind"]="widget";
        var widget=new JObject{["version"]=1,["kind"]="widget",["explanation"]="Clock",
            ["widget"]=new JObject{["html"]="<div>hello</div>",["css"]="",["javascript"]="class Demo {}"}};
        var json=widget.ToString(Formatting.None);
        string bad=problem switch {
            "two"=>json+json,
            "array"=>"["+json+"]",
            "duplicate"=>json.Replace("\"css\":","\"css\":\"x\",\"css\":"),
            "action"=>Device(),
            "mixed"=>json.Insert(1,"\"device\":{},"),
            "truncated"=>json.Substring(0,json.Length-1),
            "unclosed"=>new string((char)96,3)+"json\n"+json,
            _=>"{\"version\":1,\"kind\":\"widget\",\"widget\":{}}"
        };
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>++generations==1?"Here:\n"+bad:json);
        var result=Run(request);
        Assert.That(generations,Is.EqualTo(2),result.ToString());
        Assert.That((string)result["reply"],Does.Contain("<div>hello</div>"));
        Assert.That(executions+deployments,Is.Zero);
    }


    [Test]
    public void WidgetSelectorRepairNeedsOnlyOneGeneration() {
        var request=Request();
        request["artifactKind"]="widget";
        var widget=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{html:'<div #root></div>',css:'div{}'}}");
        widget["widget"]["javascript"]="class Card extends ControllerInstance {onCreate(){const root=this.view('#root');if(!root.get())return;}}";
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{ generations++;return widget.ToString(); });
        var result=Run(request);
        Assert.That((string)result["reply"],Does.Contain("this.field('root')").And.Not.Contain("this.view('#root')"));
        Assert.That(generations,Is.EqualTo(1));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test]
    public void AuthoringDeduplicatesOnlyCompleteCurrentKnowledge() {
        string body=new string('x',100);
        JObject Part(string text)=>new JObject{["text"]=text};
        JObject Evidence(string text)=>Part(new JObject{["tool"]="search_knowledge",["result"]=new JObject{["topic"]="widgets.layout",["text"]=text}}.ToString(Formatting.None));
        var parts=new JArray(Evidence(body),Part("HOST TOOL RESULTS for the request"),Evidence(body),Evidence(body+" extra"),Part("sensor"));
        var args=new object[]{parts,3,"# KB\n"+body+"\n",0};
        var removed=compiled.GetType("AuthorPromptMetrics").GetMethod("RemoveRepeatedKnowledge").Invoke(null,args);
        Assert.That(removed,Is.EqualTo(1));
        Assert.That(args[3],Is.EqualTo(((string)Evidence(body)["text"]).Length+1));
        Assert.That(parts.Count,Is.EqualTo(4));
        Assert.That(parts[2].ToString(),Does.Contain("extra"));
        Assert.That((string)parts[3]["text"],Is.EqualTo("sensor"));
    }

    [Test]
    public void WidgetTextSetRepairsOnlyPlainUniqueLabels() {
        var issues=Activator.CreateInstance(compiled.GetType("WidgetIssues"));
        string Fix(string js,string html)=>(string)compiled.GetType("WidgetContractChecks").GetMethod("NormalizeCalls").Invoke(null,new object[]{
            js,html,"","",null,issues});
        const string label="<span #speed>0</span>";
        const string start="class Race extends ControllerInstance {update(){const s=this.field('speed');";
        const string js=start+"if(s)s.set(String(Math.floor(this.speed)));else this.stop();}}";
        string result=Fix(js,label);
        Assert.That(result,Does.Contain("if (el) el.textContent = text").And.Contain("s.get(), String(Math.floor(this.speed))"));
        Assert.That(Fix(result,label),Is.EqualTo(result));
        Assert.That(Fix(start+"this.field('speed').set('Ready');}}",label),Does.Contain("textContent"));
        Assert.That(Fix(start+"{const s=new Map();s.set('a',1);}}}",label),Does.Contain("s.set('a',1)"));
        foreach(var markup in new[]{label+label,label+"<i id='speed'></i>","<input #speed>","<span #speed><b>0</b></span>","<span #speed class='material-symbols-outlined'>star</span>"})
            Assert.That(Fix(js,markup),Is.EqualTo(js));
        foreach(var arg in new[]{"{value:1}","model","'key',1","...args"}) {
            string other=start+"s.set("+arg+");}}";
            Assert.That(Fix(other,label),Is.EqualTo(other));
        }
    }

    [Test]
    public void WidgetZuixRepairsAreScopedAndIdempotent() {
        var issues=Activator.CreateInstance(compiled.GetType("WidgetIssues"));
        string Fix(string js,string html)=>(string)compiled.GetType("WidgetContractChecks").GetMethod("NormalizeCalls").Invoke(null,
            new object[]{js,html,"","",null,issues});
        var handlers=new HashSet<string>();
        const string view="<button @hide-if='playing()' (pointerdown)='gas(true)'>Start</button>";
        var normalized=compiled.GetType("WidgetContractChecks").GetMethod("View").Invoke(null,new object[]{view,handlers});
        Assert.That(normalized,Is.EqualTo(view));
        Assert.That(handlers,Is.EquivalentTo(new[]{"playing","gas"}));
        const string html="<span #score>0</span><input #slider type='range'>";
        const string input="class Race extends ControllerInstance {onCreate(){this.model.score=0; const s=this.field('score');s.text(String(1));this.view('#slider').prop('disabled',true);}}";
        var fixedJs=Fix(input,html);
        Assert.That(fixedJs,Does.Contain("this.model().score").And.Contain("el.textContent").And.Contain("el.disabled = true"));
        Assert.That(Fix(fixedJs,html),Is.EqualTo(fixedJs));
        Assert.That(Fix(input,html+html),Is.EqualTo(input));
        foreach(string body in new[]{"new Map().set('a',1)","this.model.unknown=2","this.field('score').prop('disabled',true)",
            "this.field('slider').prop('checked',true)","this.field('slider').prop('disabled',fn())","function other(){this.model.score=2;}"}) {
            string js="class C extends ControllerInstance {onCreate(){"+body+"}}";
            Assert.That(Fix(js,html),Is.EqualTo(js));
        }
    }

    [TestCase("<div @if='gameOver()'></div><div @if='victory()'></div>", "<div @hide-if='!(gameOver())'></div><div @hide-if='!(victory())'></div>")]
    [TestCase("<b @if = \"!state.ready\">", "<b @hide-if=\"!(!state.ready)\">")]
    [TestCase("<b @if='x' @then='go()'><i @else='no()' @if='y'>",null)]
    [TestCase("<b @if='x' @show-if='ready()'><b @hide-if='x' @if='y'>",null)]
    [TestCase("<b @if='x' @if='y'><i @if='x = true'><u @if=''>",null)]
    [TestCase("<pre><b @if='x'></b></pre><!-- <b @if='x'> --><i title=\" @if='x' \">",null)]
    public void StandaloneVisibilityIsScopedAndIdempotent(string markup,string expected) {
        var warnings=new List<string>();
        var method=contract.GetMethod("NormalizeWidgetVisibility",BindingFlags.Static|BindingFlags.NonPublic);
        string Fix(string value)=>(string)method.Invoke(null,new object[]{value,(Action<string>)warnings.Add});
        var result=Fix(markup);
        Assert.That(result,Is.EqualTo(expected??markup));
        Assert.That(Fix(result),Is.EqualTo(result));
        Assert.That(warnings.Count,Is.EqualTo(expected==null?0:1));
    }

    [Test]
    public void RetroRacerRepairsMarkupWithoutRequestingAnotherController() {
        var widget=new JObject{
            ["html"]="<div @if='showHud'><span #score>0</span></div><button (pointerdown)='gas(true)'>Gas</button>",
            ["css"]=":host {display:block}",
            ["javascript"]="class Race extends ControllerInstance {onCreate(){this.declare({gas:b=>this.active=b});} update(dt){const s=this.field('score');if(s)s.set(String(this.score));}}"
        };
        var request=Request();
        request["artifactKind"]="widget";
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{
            generations++;return new JObject{["version"]=1,["kind"]="widget",["explanation"]="Race",["widget"]=widget}.ToString();
        });
        var result=Run(request);
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("el.textContent").And.Contain("@hide-if='!(showHud)'"));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Converted standalone @if").And.Contain("Reserved controller method update"));
    }

    [Test]
    public void WidgetTypedCallsRespectScopeAndIntent() {
        var issues=Activator.CreateInstance(compiled.GetType("WidgetIssues"));
        string Fix(string body,string prompt="Use a dark translucent background.") {
            string js="class C extends ControllerInstance {onCreate(){"+body+"}}";
            return (string)compiled.GetType("WidgetContractChecks").GetMethod("NormalizeCalls").Invoke(null,new object[]{
                js,"<div #root class='card'><input type='range' #slider></div>",".card {background:rgba(1,2,3,.8);}",prompt,null,issues});
        }
        const string clear="const root=this.view('.card');if(root.length)root.css('background','transparent');";
        Assert.That(Fix(clear),Does.Not.Contain("transparent"));
        Assert.That(Fix(clear,"Keep it transparent"),Does.Contain("transparent"));
        Assert.That(Fix(clear.Replace("root.length","isOff")),Does.Contain("transparent"));
        Assert.That(Fix("const el=this.field('icon').get();el.addClass('on');"),Does.Contain(".classList.add("));
        Assert.That(Fix("const w=this.field('icon');w.toggleClass('on',isOn);"),Does.Contain("classList.toggle"));
        Assert.That(Fix("const s=this.field('slider');if(s.get())s.set({value:pct});"),Does.Contain(".get().value = pct"));
        Assert.That(Fix("const s=this.field('slider');{const s=new Map();s.set('a',1);}"),Does.Contain("s.set('a',1)"));
        Assert.That(Fix("this.field('icon').set({value:pct,other:1});"),Does.Contain("other:1"));
        Assert.That((string)issues.GetType().GetProperty("Summary").GetValue(issues),Does.Contain("ZxQuery.set"));
    }

    [Test]
    public void WidgetBackgroundAndRangeRepairedBeforeAnotherGeneration() {
        var widget=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{}}");
        widget["widget"]["html"]="<div #root class='card'><input type='range' #slider></div>";
        widget["widget"]["css"]=".card {background:rgba(20,20,20,.8);}";
        widget["widget"]["javascript"]="class Card extends ControllerInstance {onCreate(){const root=this.view('.card');if(root.length)root.css('background','transparent');const slider=this.field('slider');const pct=10;if(slider.get())slider.set({value:pct});}}";
        var request=Request();
        request["artifactKind"]="widget";
        request["messages"]=new JArray(new JObject{["role"]="user",["parts"]=new JArray(new JObject{["text"]="Use a dark translucent background."})});
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{
            generations++;
            return widget.ToString();
        });
        var result=Run(request);
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("rgba(").And.Contain("get().value = pct").And.Not.Contain("root.css("));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test]
    public void WidgetChecksOnlyUnambiguousReadsAgainstTheRightRole() {
        var seen=new List<string>();
        Func<string,HashSet<string>> resolve=id=>{
            seen.Add(id);
            if(id=="Hue:4")return new HashSet<string>{"Status.Level"};
            if(id=="Other:3")return new HashSet<string>{"Status.On"};
            return null;
        };
        string Check(string body,string roles="lamp:{defaultModule:'Hue:4'}") =>
            (string)compiled.GetType("WidgetDomUsage").GetMethod("CheckWithDevices").Invoke(null,new object[]{
                "class Card extends ControllerInstance {settings={boundModules:{"+roles+"}};onCreate(){"+body+"}}",
                null,null,null,null,null,resolve});
        const string lamp="const l=this.getBoundModule('lamp');";
        Assert.That(Check(lamp+"l.field('Status.Level');l.field('Status.On');"),Does.Contain("Status.On").And.Contain("Status.Level"));
        Assert.That(seen,Is.EqualTo(new[]{"Hue:4"}));
        Assert.That(Check("this.boundModule.field('Status.Status');"),Does.Contain("Status.Status"));
        Assert.That(Check("this.getBoundModule('lamp').field('Sensor.Missing');"),Does.Contain("Sensor.Missing"));
        Assert.That(Check(lamp+"l.field('Status.On');","lamp:{defaultModule:'Unshared:2'}"),Is.Null);
        Assert.That(Check(lamp+"l.field('Status.On');","lamp:{defaultModule:computed}"),Is.Null);
        Assert.That(Check(lamp+"l.field('Status.Level');const x=this.getBoundModule('other');x.field('Status.On');",
            "lamp:{defaultModule:'Hue:4'},other:{defaultModule:'Other:3'}"),Is.Null);
        seen.Clear();
        Assert.That(Check(lamp+"this.field('status');l.control('Control.On');l.field(name);other.field('Status.On');"),Is.Null);
        Assert.That(Check(lamp+"[1].forEach(l=>l.field('Status.On'));"),Is.Null);
        Assert.That(Check("let l=this.getBoundModule('lamp');l=other;l.field('Status.On')"),Is.Null);
        Assert.That(seen,Is.Empty);
    }

    [Test]
    public void WidgetMissingStatusTriggersOneRepairWithoutChangingMarkup() {
        var widget=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{html:'<span #state></span>',css:'.lamp{}'}}");
        const string script="class Card extends ControllerInstance {settings={boundModules:{lamp:{label:'Lamp',fieldFilter:'Status.Level',defaultModule:'Hue:4'}}};onCreate(){const l=this.getBoundModule('lamp');const f=l.field('Status.On');const show=v=>this.model().state=v.decimalValue>0;show(f);this.subscribe(f,show)}}";
        widget["widget"]["javascript"]=script;
        outputs.Enqueue(widget.ToString());
        widget["widget"]["javascript"]=script.Replace("Status.On","Status.Level");
        widget["widget"]["html"]="<div>replacement</div>";
        outputs.Enqueue(widget.ToString());
        var request=Request();
        request["artifactKind"]="widget";
        request["deviceFields"]=(Func<string,HashSet<string>>)(id=>new HashSet<string>{"Status.Level","Sensor.Other"});
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{
            observedMessages.Add((JArray)messages.DeepClone());
            generations++;
            return outputs.Dequeue();
        });
        var result=Run(request);
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].ToString(),Does.Contain("Unavailable field").And.Not.Contain("Sensor.Other"));
        Assert.That((string)result["reply"],Does.Contain("#state").And.Contain("field('Status.Level')").And.Not.Contain("replacement"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test]
    public void WidgetSymbolsUseTheInstalledCatalog() {
        var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
        var data=Path.Combine(root.FullName,"assets/build/all/data");
        var symbols=compiled.GetType("WidgetSymbols");
        var catalog=(HashSet<string>)symbols.GetMethod("Load").Invoke(null,new object[]{data});
        Assert.That(catalog.Count,Is.GreaterThan(4000));
        string Search(string q)=>(string)((JObject)compiled.GetType("AiGenieToolKnowledge").GetMethod("Query")
            .Invoke(null,new object[]{q,data,null,null}))["text"];
        Assert.That(Search("widgets.icons"),Does.Contain("material-symbols-outlined"));
        Assert.That(Search("widgets.icons meteo"),Does.Contain("rainy"));
        Assert.That(Search("material symbols brightness"),Does.Contain("brightness_low"));
        Assert.That(Search("widgets.icons umidità"),Does.Contain("humidity_percentage"));
        Assert.That(Search("widgets.icons temperature"),Does.Contain("thermometer"));
        Assert.That(Search("widgets.icons power").Split(',').Length,Is.LessThanOrEqualTo(8));
        Assert.That(Search("widgets.icons qqqxyz"),Does.Contain("No matching"));
        var warnings=new List<string>();
        string Fix(string html)=>(string)compiled.GetType("WidgetContractChecks").GetMethod("ValidateSymbols")
            .Invoke(null,new object[]{html,new HashSet<string>(),catalog,(Action<string>)warnings.Add});
        const string prefix="<span class='material-symbols-rounded'>";
        string Icon(string s)=>prefix+s+"</span>";
        Assert.That(Fix(Icon("sun_low")+Icon("light-bulb")+Icon("power_button")),Is.EqualTo(Icon("wb_sunny")+Icon("lightbulb")+Icon("power_settings_new")));
        Assert.That(Fix(Icon("power")+Icon("highlight")+Icon("{{dynamic}}")),Is.EqualTo(Icon("power")+Icon("highlight")+Icon("{{dynamic}}")));
        Assert.That(warnings,Is.Empty);
        Assert.That(Fix(Icon("brightness_unknown")),Is.EqualTo(Icon("brightness_unknown")));
        Assert.That(warnings.Single(),Does.Contain("brightness_unknown").And.Contain("brightness_low"));
    }

    [Test]
    public void WidgetIconsCanBeRequestedOnDemand() {
        var type=compiled.GetType("AiGenieInteractiveChat");
        var flags=BindingFlags.NonPublic|BindingFlags.Static;
        var loaded=new JArray();
        string Load()=>(string)type.GetMethod("MoreTopics",flags).Invoke(null,new object[]{"widget",new JArray("widgets.icons"),loaded,null});
        Assert.That(Load(),Does.Contain("wb_sunny"));
        Assert.That(Load(),Does.Contain("already available"));
        Assert.That(loaded.Count,Is.EqualTo(1));
    }
    [Test]
    public void WidgetIconValidationRunsWithoutRegeneration() {
        var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
        var ai=Path.Combine(folder,"ai");
        Directory.CreateDirectory(ai);
        File.Copy(Path.Combine(root.FullName,"assets/build/all/data/ai/material-symbols.txt"),Path.Combine(ai,"material-symbols.txt"));
        var temp=folder;
        try {
            folder=Path.Combine(temp,"widgets");
            Directory.CreateDirectory(folder);
            var input=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{css:'.lamp{}',javascript:'class Lamp {}'}}");
            input["widget"]["html"]="<i class='material-symbols-sharp'>power_button</i><span class='material-symbols-outlined'>brightness_unknown</span>";
            outputs.Enqueue(input.ToString());
            var result=GenerateBlocks();
            Assert.That((string)result["reply"],Does.Contain(">power_settings_new<").And.Contain(">brightness_unknown<"));
            Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("brightness_unknown").And.Contain("brightness_low"));
            Assert.That(generations,Is.EqualTo(1));
            Assert.That(executions+deployments,Is.Zero);
        } finally {folder=temp;}
    }
    [Test]
    public void WidgetStateRepairPreservesNormalizedIconsAndView() {
        var input=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{css:'.lamp{}'}}");
        input["widget"]["html"]="<span #status></span><i class='material-symbols-outlined'>sun_low</i>";
        input["widget"]["javascript"]="class Card extends ControllerInstance {onCreate(){this.model().status_text='On';}}";
        outputs.Enqueue(input.ToString());
        input["widget"]["html"]="<div>replacement</div>";
        input["widget"]["javascript"]="class Card extends ControllerInstance {onCreate(){this.model().status='On';}}";
        outputs.Enqueue(input.ToString());
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].ToString(),Does.Contain("this.model().status for #status"));
        Assert.That((string)result["reply"],Does.Contain(">wb_sunny<").And.Contain("#status").And.Not.Contain("replacement"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test]
    public void WidgetCollectsLevelAndSliderInOneRepair() {
        var widget=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{css:'.lamp{}'}}");
        widget["widget"]["html"]="<input #slider type='range' min='0' max='100'>";
        const string script="class Card extends ControllerInstance {settings={boundModules:{lamp:{label:'Lamp',fieldFilter:'Status.Level',defaultModule:'Hue:4'}}};onCreate(){const l=this.getBoundModule('lamp');const f=l.field('Status.OnOff');const show=v=>{this.model().slider_value=v.decimalValue*100;};show(f);this.subscribe(f,show)}}";
        widget["widget"]["javascript"]=script;
        outputs.Enqueue(widget.ToString());
        widget["widget"]["javascript"]=script.Replace("Status.OnOff","Status.Level").Replace("this.model().slider_value","this.field('slider').get().value");
        outputs.Enqueue(widget.ToString());
        var request=Request();
        request["artifactKind"]="widget";
        request["deviceFields"]=(Func<string,HashSet<string>>)(id=>new HashSet<string>{"Status.Level","Sensor.Other"});
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{
            observedMessages.Add((JArray)messages.DeepClone());
            generations++;
            return outputs.Dequeue();
        });
        var result=Run(request);
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[0].ToString(),Does.Not.Contain("Widget repair reference"));
        var repair=observedMessages[1].Last.ToString();
        Assert.That(repair,Does.Contain("Status.OnOff").And.Contain("Status.Level").And.Contain("slider_value").And.Contain("#slider").And.Not.Contain("Sensor.Other"));
        Assert.That(repair,Does.Contain("Widget repair reference").And.Contain("Read it again on click").And.Contain("Sync the existing range").And.Not.Contain("query wrappers"));
        Assert.That((string)result["reply"],Does.Contain("#slider").And.Not.Contain("slider_value"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test]
    public void WidgetRepairDeduplicatesReferencesAndSurvivesUnavailableCatalog() {
        var type=compiled.GetType("WidgetIssues");
        var issues=Activator.CreateInstance(type);
        var add=type.GetMethod("Add");
        string Read(Func<string,object,object> call) => (string)type.GetMethod("References").Invoke(issues,new object[]{call,"known rule",new JArray(JObject.Parse("{parts:[{text:'known example'}]}"))});
        int calls=0;
        Func<string,object,object> api=(route,body)=>{calls++;return new JObject{["prompt"]="## live\nknown rule\nknown example\nnew rule\nnew rule\n## dom\nunrelated"};};
        Assert.That(Read(api),Is.Empty);
        Assert.That(calls,Is.Zero);
        add.Invoke(issues,new object[]{"live","first"});
        add.Invoke(issues,new object[]{"live","second"});
        Assert.That(Read(api),Is.EqualTo("\nWidget repair reference:\nnew rule"));
        Assert.That(calls,Is.EqualTo(1));
        Assert.That(Read((route,body)=>throw new InvalidOperationException()),Is.Empty);
    }

    [Test]
    public void WidgetRangeFieldsRequireUnambiguousTargets() {
        string Check(string body,string html) => (string)compiled.GetType("WidgetDomUsage").GetMethod("CheckArtifact").Invoke(null,new object[]{
            "class Card extends ControllerInstance {onCreate(){"+body+"}}",null,null,null,html,null});
        const string range="<input type=range #slider>";
        Assert.That(Check("this.model().slider_value=10;this.field('slider').get().value=this.model().slider_value;",range),Is.Null);
        Assert.That(Check("this.model().sliderValue=10;",range),Does.Contain("this.field('slider').get().value"));
        Assert.That(Check("this.model().slider_value=10;",range+"<span #slider_value></span>"),Is.Null);
        Assert.That(Check("this.model().slider_value=10;",range+"<span #sliderValue></span>"),Is.Null);
        Assert.That(Check("this.model().slider_value=10;this.model().slider=10;",range),Is.Null);
        Assert.That(Check("this.model().slider_value=10;","<!-- "+range+" -->"),Is.Null);
        Assert.That(Check("this.model()._slider_value=10;",range),Is.Null);
    }
    [Test]
    public void LiveWidgetStateAndModelFields() {
        var warnings=new List<string>();
        string Check(string body,string html="<div #status></div>") =>
            (string)compiled.GetType("WidgetDomUsage").GetMethod("CheckArtifact").Invoke(null,new object[]{
                "class Card extends ControllerInstance {onCreate(){"+body+"}}",null,null,null,html,(Action<string>)warnings.Add});
        const string level="const l=this.getBoundModule('light');const f=l.field('Status.Level');";
        Assert.That(Check(level+"this.render(f);"),Does.Contain("this.render").And.Contain("this.subscribe"));
        Assert.That(Check(level+"this.view().on('refresh:active',()=>this.sync());"),Does.Contain("this.subscribe"));
        Assert.That(Check(level+"const show=f=>this.model().status=f.value;show(f);this.subscribe(f,show);"),Is.Null);
        Assert.That(Check("this.model().status_text='On';"),Does.Contain("#status"));
        Assert.That(Check("this.model()['status_text']='On';"),Does.Contain("#status"));
        Assert.That(Check("this.model().status_text='On';","<div #status_text></div>"),Is.Null);
        Assert.That(Check("this.model().internal=1;"),Is.Null);
        Assert.That(warnings.Single(),Does.Contain("internal"));
        Assert.That(Check("this.model().status_text=1;","<!-- <span #status> --><i title=' #status '></i>"),Is.Null);
        Assert.That(Check("this.model()[key]=1;"),Is.Null);
        Assert.That(Check(level+"setInterval(()=>this.sync(),5000);"),Is.Null);
        Assert.That(Check("this.model().status='Ready';"),Is.Null);
    }

    [Test]
    public void NormalizeOnlySunSymbolText() {
        string Fix(string html)=>(string)compiled.GetType("WidgetContractChecks").GetMethod("InspectHtml")
            .Invoke(null,new object[]{html,new HashSet<string>()});
        const string prefix="<span class='material-symbols-outlined sun-large'>";
        foreach(var alias in new[]{"sun","sun_low","sun_high","highlight"}) {
            string fixedHtml=prefix+" wb_sunny </span>";
            Assert.That(Fix(prefix+" "+alias+" </span>"),Is.EqualTo(fixedHtml));
            Assert.That(Fix(fixedHtml),Is.EqualTo(fixedHtml));
        }
        const string untouched="<span>sun</span><!-- "+prefix+"sun</span> --><script>"+prefix+"sun</span></script><i class='material-symbols-rounded'>highlight</i>";
        Assert.That(Fix(untouched),Is.EqualTo(untouched));
    }

    [Test]
    public void WidgetBindingAndHandlerRepairKeepsOriginalView() {
        var input=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{css:'.lamp{}'}}");
        input["widget"]["html"]="<button @click=\"power()\">Power</button>";
        input["widget"]["javascript"]="class Card extends ControllerInstance {settings={boundModules:[{label:'Lamp'}]};onCreate(){this.getBoundModule('Lamp')}}";
        outputs.Enqueue(input.ToString());
        input["widget"]["html"]="<div>replacement</div>";
        input["widget"]["javascript"]="class Card extends ControllerInstance {settings={boundModules:{lamp:{label:'Lamp',fieldFilter:'Status.Level'}}};onCreate(){const light=this.getBoundModule('lamp');this.declare({power:()=>light.control('Control.On')})}}";
        outputs.Enqueue(input.ToString());
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].ToString(),Does.Contain("object keyed by role").And.Contain("Missing view handlers: power"));
        Assert.That((string)result["reply"],Does.Contain("(click)").And.Contain("getBoundModule('lamp')").And.Not.Contain("replacement"));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test]
    public void WidgetRoleAndHandlerContracts() {
        string Check(string settings,string body,params string[] handlers) =>
            (string)compiled.GetType("WidgetDomUsage").GetMethod("CheckView").Invoke(null,new object[]{
                "class Card extends ControllerInstance {settings={boundModules:"+settings+"};onCreate(){"+body+"}}",
                null,null,new HashSet<string>(handlers)});
        const string role="{lamp:{label:'Dimmable Light'}}";
        const string body="const lamp=this.getBoundModule('lamp');this.declare({power:()=>this.toggle()});";
        Assert.That(Check(role,body,"power"),Is.Null);
        Assert.That(Check("[{label:'Lamp'}]",body),Does.Contain("object keyed by role"));
        Assert.That(Check(role,"this.getBoundModule('Dimmable Light')"),Does.Contain("role key"));
        Assert.That(Check(role,body,"power","dim"),Does.Contain("Missing view handlers: dim"));
        Assert.That(Check("{...roles}","this.getBoundModule('other'); this.declare(handlers);","dim"),Is.Null);
        Assert.That(Check(role,"this.getBoundModule(variable);this.declare({...dynamicKeys})","dim"),Is.Null);
        var names=new HashSet<string>();
        string View(string html)=>(string)compiled.GetType("WidgetContractChecks").GetMethod("View").Invoke(null,new object[]{html,names});
        const string skip="<!-- <i @click='fake()'> --><input title=\" @change='fake()'\" @active>";
        Assert.That(View(skip),Is.EqualTo(skip));
        Assert.That(View("<button @click='power()'><input @change=\"dim(event)\" (input)='slide(event)'>"),
            Is.EqualTo("<button (click)='power()'><input (change)=\"dim(event)\" (input)='slide(event)'>"));
        Assert.That(names,Is.EquivalentTo(new[]{"power","dim","slide"}));
    }

    [Test]
    public void RepairOnlyUnambiguousZuixFieldSelectors() {
        var input=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{javascript:'class Lamp {}'}}");
        input["widget"]["html"]="<div #pct><span #status_text></span><i #abc></i><i #dup></i><i #dup></i><i #real></i><b id='real'></b><!-- <b #fake> --><span title=' #test '></span></div>";
        const string keep="/* #pct {} */ #real,#dup,#fake,#test,#pct-other{color:#abc;filter:url(#pct);content:'#pct{}'}[title='#pct']{}";
        input["widget"]["css"]=keep+"#pct,.row #status_text:hover{color:#abc}@media(min-width:300px){#pct{font-weight:bold}}";
        var warnings=new List<string>();
        JObject Normalize(JObject r)=>(JObject)contract.GetMethod("NormalizeWithWarnings").Invoke(null,new object[]{r,(Action<string>)warnings.Add});
        var first=Normalize(input);
        Assert.That((string)first["widget"]["css"],Is.EqualTo(keep+@"[\#pct],.row [\#status_text]:hover{color:#abc}@media(min-width:300px){[\#pct]{font-weight:bold}}"));
        Assert.That(JToken.DeepEquals(first,Normalize(first)),Is.True);
        Assert.That(warnings.Count,Is.EqualTo(1));
    }

    [Test]
    public void WidgetChoiceUsesDisplayedOrderAndChecksTheBinding() {
        var devices=JArray.Parse("[{name:'Porch Light',id:'Hue/3'},{name:'Mood Light',id:'Hue/4'}]");
        var history=new JArray(new JObject{["role"]="assistant",["content"]="3. **Mood Light** (Philips Hue)\n4. **Porch Light** (Philips Hue)"},new JObject{["role"]="user",["content"]="3"});
        JObject Pick()=>(JObject)compiled.GetType("AiGenieToolConversation").GetMethod("WidgetChoice").Invoke(null,new object[]{history,devices});
        var selected=(string)Pick()["defaultModule"];
        Assert.That(selected,Is.EqualTo("Hue:4"));
        string Check(string id)=>(string)compiled.GetType("WidgetDomUsage").GetMethod("CheckSelection").Invoke(null,new object[]{
            "class W { settings={boundModules:{lamp:{defaultModule:'"+id+"'}}} }",(Func<string,bool>)(s=>s.StartsWith("Demo:")),selected});
        Assert.That(Check("Hue:4"),Is.Null);
        Assert.That(Check("Hue:3"),Does.Contain("Wrong defaultModule"));
        Assert.That(Check("Demo:3"),Does.Contain("Unknown defaultModule"));
        devices.Add(new JObject{["name"]="Mood Light",["id"]="Hue/5"});
        Assert.That(Pick(),Is.Null);
    }

    [Test]
    public void RemoteInferenceIsScopedRecoverableAndClearedBeforeTheEndEvent() {
        var lifetime=compiled.GetType("AiGeniePromptLifetime");
        IDictionary<string,object> Session()=>(IDictionary<string,object>)lifetime.GetMethod("Bind")
            .Invoke(Activator.CreateInstance(lifetime),null);
        var session=Session();
        var other=Session();
        var snapshot=(Func<JObject>)session["snapshot"];
        var begin=(Func<string,IDictionary<string,object>>)session["begin"];
        var status=(Func<string,bool,object>)session["status"];
        var events=new List<(string key,string value,string tag)>();
        bool cleared=false;
        var id=Guid.NewGuid().ToString("N");
        var turn=begin(id);
        using((IDisposable)turn["lease"]) {
            ((Action<Action<string,string,string>>)turn["watch"])((key,value,tag)=>{
                events.Add((key,value,tag));
                if(value=="0")cleared=snapshot()==null;
            });
            Assert.That(((Func<JObject>)other["snapshot"])(),Is.Null);
            Assert.That(begin("another")["state"],Is.EqualTo("busy"));
            var append=(Action<string>)turn["append"];
            var step=(Action<JObject>)turn["step"];
            append("Cerco 🔎");append(" ora.");
            var tool=new JObject{["sequence"]=1,["name"]="search_modules",["state"]="running"};
            step(tool);
            var first=snapshot();
            tool["state"]="completed";step(tool);
            Assert.That((string)first["steps"][0]["state"],Is.EqualTo("running"));
            Assert.That((string)snapshot()["steps"].Single()["state"],Is.EqualTo("completed"));
            Assert.That((string)first["requestId"],Is.EqualTo(id));
            Assert.That((int)first["offset"],Is.EqualTo("Cerco 🔎 ora.".Length));
            Assert.That(events[0].value,Is.EqualTo(first["startedAt"].ToString()));
            Assert.That(events[2].tag,Is.EqualTo(id+":"+"Cerco 🔎".Length));
            status("different",true);
            Assert.That((bool)snapshot()["cancelling"],Is.False);
            status(id,true);
            Assert.That((bool)snapshot()["cancelling"],Is.True);
            append("ignored");
            Assert.That((string)snapshot()["text"],Is.EqualTo("Cerco 🔎 ora."));
        }
        Assert.That(cleared,Is.True);
        Assert.That(snapshot(),Is.Null);
        Assert.That(events.Last(),Is.EqualTo(("LLM.Inference.StartedAt","0",id)));
        Assert.That(JObject.FromObject(status(id,false))["state"].ToString(),Is.EqualTo("cancelled"));
    }

    [SetUp] public void Reset() {
        generations=deployments=executions=recoveries=reads=compileFailures=0;running=true;stopAfterGeneration=normalizerUnavailable=false;
        unknownDeployment=failedRecovery=false;ledger.Clear();
        observedMessages.Clear();observedDeployments.Clear();outputs.Clear();folder=Path.Combine(Path.GetTempPath(),"hg-coordinator-"+Guid.NewGuid());Directory.CreateDirectory(folder);
    }
    [TearDown] public void Cleanup(){Directory.Delete(folder,true);}
    object Invoke(string name,string method,params object[] args) {
        try{return compiled.GetType(name).GetMethod(method).Invoke(null,args);}
        catch(TargetInvocationException ex){System.Runtime.ExceptionServices.ExceptionDispatchInfo.Capture(ex.InnerException).Throw();throw;}
    }
    Dictionary<string,object> Request(bool devices=true)=>new(){
        ["version"]=1,["requestId"]="run-id",["owner"]="933",["provider"]="Fake",["elapsedBefore"]=0L,["scheduled"]=false,
        ["template"]="custom instructions",["systemPrompt"]="prepared prompt",["output"]=new object(),
        ["messages"]=JArray.Parse("[{'role':'user','parts':[{'text':'test'}]}]"),
        ["request"]=JObject.FromObject(new{version=1,message="test",context=new{devices,automationPrograms=true,widgets=true,dashboards=false,deepKnowledge=false},capabilities=new{deviceControl=true,automation=true,widgets=true}}),
        ["preparedContext"]=JObject.FromObject(new{systemPrompt="prepared prompt",profileKey="profile",context=new{devices,automationPrograms=true,widgets=true,dashboards=false,deepKnowledge=false},capabilities=new{deviceControl=true,automation=true,widgets=true}})
    };
    JObject Run(Dictionary<string,object> request=null)=> (JObject)Invoke("AiGenieCoordinator","Run",request??Request(),(Func<string,object,object>)Call,folder,(Func<bool>)(()=>running));
    object Call(string route,object payload) {
        if(route=="System.Utility/AiGenie/Generate") {
            generations++;var data=(IDictionary<string,object>)payload;observedMessages.Add((JArray)((JArray)data["messages"]).DeepClone());
            if(stopAfterGeneration)running=false;
            if(outputs.Count==0)throw new Exception("No fake output available");
            return new Dictionary<string,object>{["version"]=1,["requestId"]=data["requestId"],["state"]="completed",["text"]=outputs.Dequeue(),["error"]=null};
        }
        if(route=="System.Utility/ActionExecutor/Response.Normalize") {
            if(normalizerUnavailable)return null;
            try{return contract.GetMethod("NormalizeReported").Invoke(null,new object[]{payload,null});}
            catch(TargetInvocationException ex){return new JObject{["Status"]="Error",["Message"]=ex.InnerException.Message};}
        }
        if(route=="System.Utility/ContextEngine/Context.Policy")return new JObject{["context"]=((JObject)payload)["context"].DeepClone(),["profileKey"]="profile",["prompt"]="policy"};
        if(route=="System.Utility/ContextEngine/Prompt.Compose") {
            if(((string)JObject.FromObject(payload)["template"])=="#use-kb homegenie-core/references/widget-repair.md") {
                var root=new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
                while(root!=null&&!File.Exists(Path.Combine(root.FullName,"HomeGenie.sln")))root=root.Parent;
                return new JObject{["prompt"]=File.ReadAllText(Path.Combine(root.FullName,"assets/build/all/data/ai/skills/homegenie-core/references/widget-repair.md"))};
            }
            return new JObject{["prompt"]="expanded prompt"};
        }
        if(route=="System.Utility/ContextEngine/Render")return "device directory";
        if(route=="HomeAutomation.HomeGenie/Config/Modules.FeaturesGet/Test.Lights/1")return new JArray();
        if(route=="HomeAutomation.HomeGenie/Config/Modules.Get/Test.Lights/1"){reads++;return JObject.Parse("{'Domain':'Test.Lights','Address':'1','Properties':[{'Name':'Sensor.Counter','Value':'90'}]}");}
        if(route=="HomeAutomation.HomeGenie/Automation/Programs.List")return JArray.Parse("[{'Address':'1001','Name':'test','ScriptSetup':'Program.Run();','ScriptSource':'old source','ScriptContext':''}]");
        if(route=="HomeAutomation.HomeGenie/Config/Widgets.Parse") {
            try {
                new Esprima.JavaScriptParser().ParseScript((string)payload);
                return new JObject{["Status"]="Ok"};
            } catch(Esprima.ParserException e) {
                return new JObject{["Status"]="Error",["Message"]=e.Message};
            }
        }
        if(route=="HomeAutomation.HomeGenie/Config/Widgets.List")return new JArray();
        if(route=="System.Utility/AiGenie/Device.Execute")return Invoke("AiGenieDeviceActions","Dispatch",payload,(Func<string,object,object>)Call,(Func<string,string,bool>)((d,a)=>true));
        if(route=="System.Utility/AiGenie/Program.Execute")return Invoke("AiGenieProgramActions","Dispatch",payload,(Func<string,object,object>)Call);
        if(route=="System.Utility/AiGenie/Composite.Execute")return Invoke("AiGenieCompositeActions","Dispatch",payload,(Func<string,object,object>)Call);
        if(route=="System.Utility/ActionExecutor/Execute") {
            executions++;var data=JObject.Parse((string)payload);var commands=((string)data["response"]).Split('\n').Skip(1).Where(c=>c!="```");
            return new JArray(commands.Select((c,i)=>new JObject{["Index"]=i,["RequestId"]=(string)data["requestId"],["Command"]=c,["Success"]=true,["State"]="completed"}));
        }
        if(route=="System.Utility/ActionExecutor/Program.Deploy") {
            deployments++;var data=JObject.Parse((string)payload);observedDeployments.Add((JObject)data.DeepClone());bool failed=deployments<=compileFailures;
            var receipt=new JObject{["RequestId"]=(string)data["requestId"],["ActionId"]="run-id:deploy-"+(int)data["attempt"],["Index"]=(int)data["attempt"],["State"]=unknownDeployment?"unknown":failed?"failed":"completed",["Success"]=!failed&&!unknownDeployment,["Response"]=new JObject{["status"]=failed?"compile_failed":"success",["program_id"]="1001",["compiler_errors"]=new JArray("diagnostic")}};
            ledger.Add(receipt.DeepClone());return receipt;
        }
        if(route=="System.Utility/ActionExecutor/Results")return ledger.DeepClone();
        if(route=="System.Utility/ActionExecutor/Program.Recover"){
            recoveries++;ledger.Add(new JObject{["RequestId"]="run-id",["ActionId"]="run-id:recover",["State"]=failedRecovery?"unknown":"completed"});
            if(failedRecovery)throw new Exception("Recovery interrupted");
            return new JObject{["RequestId"]="run-id",["State"]="completed",["Success"]=true};
        }
        throw new Exception("Unexpected API (history must stay in the wrapper): "+route);
    }
    string Reply()=>"{'version':1,'kind':'reply','explanation':'hello'}".Replace('\'','"');
    string Device()=>"{'version':1,'kind':'device','explanation':'on','commands':['Test.Lights/1/Control.On']}".Replace('\'','"');
    string Lookup()=>"{'version':1,'kind':'context','explanation':'read','resources':{'moduleIds':['Test.Lights/1']}}".Replace('\'','"');
    [Test]
    public void ListenerPreflightRepairsBeforeFirstDeployment() {
        var request=Request();
        var devices=JArray.Parse("[{'id':'Example.Hue/1','name':'Light 1','type':'Color'},{'id':'Example.Hue/3','name':'Porch Light','type':'Color'}]");
        request["programDevices"]=Invoke("AiGenieProgramGuard","References",devices,"yes, five minutes","Use Porch Light.");
        var response=JObject.Parse(Program());
        var a=(JObject)response["automation"];
        a["setup"]="Program.Setup(()=>{ Program.AddOption(\"Light\",\"Example.Hue/1\",\"Light\",\"module.text\"); });";
        a["main"]="var id=Program.Option(\"Light\").Value; var lamp=Modules.WithAddress(id); Events.ModuleParameterChanged((m,p)=>true); Program.GoBackground();";
        string Check()=> (string)Invoke("AiGenieProgramGuard","Check",a,request["programDevices"]);
        Assert.That(Check(),Does.Contain("Program.Run").And.Contain("WithAddress").And.Contain("Example.Hue/3"));
        outputs.Enqueue(response.ToString(Formatting.None));
        a["setup"]="Program.Run();";
        a["main"]="var light=Modules.InDomain(\"Example.Hue\").WithAddress(\"1\").Get(); When.ModuleParameterChanged((m,p)=>true); Program.GoBackground();";
        Assert.That(Check(),Does.Contain("Example.Hue/3"));
        a["main"]=((string)a["main"]).Replace("\"1\"","\"3\"");
        Assert.That(Check(),Is.Empty);
        outputs.Enqueue(response.ToString(Formatting.None));
        Run(request);
        Assert.That(deployments,Is.EqualTo(1));
        a["setup"]="Program.Setup(()=>{ Program.Run(); });";
        Assert.That(Check(),Does.Contain("Program.Run"));
        a["main"]="// Events.ModuleParameterChanged((m,p)=>true);\nvar s=\"When.ModuleParameterChanged()\";";
        Assert.That(Check(),Is.Empty);
    }

    [Test]
    public void EventHandlersUseOneTwoParameterDelegateAndPropagateUnrelatedEvents() {
        var a=(JObject)JObject.Parse(Program())["automation"];
        string Check(string body) {
            a["main"]=body;
            return (string)Invoke("AiGenieProgramGuard","Check",a,new JArray());
        }
        foreach(string method in new[]{"When.ModuleParameterChanged","Events.ModuleParameterIsChanging"}) {
            foreach(var bad in new[]{"\"D\",\"1\",\"Sensor.MotionDetect\",p=>false","\"D\",\"1\",p=>false",
                "\"D\",p=>false","p=>false","(m,p)=>{ }","(m,p)=>{ return; }"})
                Assert.That(Check(method+"("+bad+");"),Does.Contain("Func<ModuleHelper, ModuleParameter, bool>"));
            Assert.That(Check(method+"((m,p)=>{ if(p.Value==\"1\") Act(); return false; });"),Does.Contain("blocks unrelated"));
            Assert.That(Check(method+"((m,p)=>false);"),Does.Contain("blocks unrelated"));
            Assert.That(Check(method+"((m,p)=>{ if(p.Name==\"Specific\") return false; return true; });"),Is.Empty);
            Assert.That(Check(method+"(OnChanged);"),Is.Empty);
        }
        Assert.That((string)Invoke("AiGenieProgramActions","CompilerHint","csharp",new JArray("CS1501 ModuleParameterChanged")),
            Does.Contain("When.ModuleParameterChanged((m, p)"));
        Assert.That((string)Invoke("AiGenieProgramActions","CompilerHint","csharp",new JArray("CS1593 Func<ModuleHelper, ModuleParameter, bool>")),
            Does.Contain("Func<ModuleHelper, ModuleParameter, bool>"));
    }

    [Test]
    public void AuthorSharesOnlyPublicNumericOrBooleanReadingsFromMentionedSensors() {
        var devices=JArray.Parse("[{id:'D/1',type:'Sensor',mention:'user'},{id:'D/2',type:'Sensor',mention:''},{id:'D/3',type:'Light',mention:'assistant'}]");
        var names=new List<string>();
        Func<string,JArray> properties=id=>{
            Assert.That(id,Is.EqualTo("D/1"));
            return JArray.Parse("[{Name:'Sensor.MotionDetect'},{Name:'Sensor.Private',FieldType:'password'},{Name:'ConfigureOptions.Secret'},{Name:'Sensor.Text'},{Name:'Sensor.Open'}]");
        };
        Func<string,string,JObject> read=(id,key)=>{
            names.Add(key);
            return new JObject{["present"]=true,["value"]=key=="Sensor.MotionDetect"?"0":key=="Sensor.Open"?"true":"private text"};
        };
        Invoke("AiGenieToolConversation","SensorSamples",devices,properties,read,(Action<string>)(x=>Assert.Fail(x)));
        Assert.That(names,Is.EquivalentTo(new[]{"Sensor.MotionDetect","Sensor.Open","Sensor.Text"}));
        Assert.That((string)devices[0]["readings"]["Sensor.MotionDetect"],Is.EqualTo("0"));
        Assert.That((string)devices[0]["readings"]["Sensor.Open"],Is.EqualTo("true"));
        Assert.That(devices[0]["readings"]["Sensor.Text"],Is.Null);
        Assert.That(devices[1]["readings"],Is.Null);
    }

    string Program(string mode="create",string target="")=>JObject.FromObject(new{version=1,kind="program",explanation="program",language="csharp",automation=new{action=mode,program_id=target,name="test",setup="Program.Run();",main="Program.GoBackground();",context=""}}).ToString(Formatting.None);
    string Composite(string property="Sensor.Counter") {
        var response=JObject.Parse(Program());response["kind"]="composite";response["widget"]=JObject.Parse("{'html':'<div>counter</div>','css':'','javascript':'class Demo {}'}");
        response["binding"]=new JObject{["domain"]="HomeAutomation.HomeGenie.Automation",["address"]="$program",["properties"]=new JArray(property)};return response.ToString(Formatting.None);
    }
    [Test] public void PlainReplyHasNoSideEffectsOrHistoryWritesAndInputsStayUnchanged() {
        outputs.Enqueue(Reply());var request=Request();string before=((JArray)request["messages"]).ToString();var result=Run(request);
        Assert.That((string)result["reply"],Is.EqualTo("hello"+Environment.NewLine));Assert.That((string)result["outcome"],Is.EqualTo("completed"));Assert.That((int)result["metrics"]["actionCount"],Is.Zero);Assert.That(((JArray)request["messages"]).ToString(),Is.EqualTo(before));Assert.That(executions+deployments,Is.Zero);
    }
    [TestCase("")] [TestCase(".demo { color: red; }")]
    public void StandaloneWidgetKeepsCodeFencesAndCssFallback(string css) {
        var response=JObject.Parse("{'version':1,'kind':'widget','explanation':'widget','widget':{'html':'<div>hello</div>','css':'','javascript':'class Demo {}'}}");response["widget"]["css"]=css;outputs.Enqueue(response.ToString());
        var result=Run();Assert.That((string)result["reply"],Does.Contain("```html\n<div>hello</div>\n```").And.Contain("```javascript\nclass Demo {}\n```"));
        Assert.That((string)result["reply"],Does.Contain(css==""?"assets/styles/widget-ui.css":css));Assert.That(executions+deployments,Is.Zero);
    }
    [TestCase("widget")]
    [TestCase("presentation")]
    [TestCase("composite")]
    public void SymbolImportIsRepairedOnceWithoutRegeneration(string kind) {
        var response=kind=="composite"?JObject.Parse(Composite()):JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{javascript:'class Lamp {}'}}");
        var w=response["widget"];
        w["html"]="<span class=\"material-symbols-outlined icon\">lightbulb</span><span class='material-symbols'>power</span>";
        const string css=".card {font-family:Arial;}";
        w["css"]=css;
        if(kind=="presentation")w["mode"]="presentation";
        outputs.Enqueue(response.ToString());
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        var reply=(string)result["reply"];
        if(kind=="presentation")reply=(string)JObject.Parse(reply)["ai_widget"]["css"];
        if(kind=="composite")reply=(string)JObject.Parse(reply)["ai_solution"]["widget"]["css"];
        Assert.That(reply,Does.Contain("@import 'assets/styles/widget-ui.css';\n"+css));
        Assert.That(result["metrics"]["validationWarnings"].Values<string>(),Is.EqualTo(new[]{"Added widget-ui.css import for Material Symbols."}));
    }

    [TestCase("<i class=material-symbols>power</i>","",true)]
    [TestCase("<span class='icon material-symbols-outlined'>lightbulb</span>","/* @import 'assets/styles/widget-ui.css'; */.icon{}",true)]
    [TestCase("<i class='material-symbols'>power</i>","@charset \"UTF-8\";.x{}",true)]
    [TestCase("<i class='material-symbols'>power</i>","@import 'assets/styles/widget-ui.css';.x{}",false)]
    [TestCase("<i class='material-symbols'>power</i>","@import url(\"./assets/styles/widget-ui.css?v=1\");",false)]
    [TestCase("<i class='material-symbols'>power</i>","@import url(/assets/styles/widget-ui.css);",false)]
    [TestCase("<p>material-symbols</p><!-- <i class='material-symbols'> -->",".x{}",false)]
    [TestCase("<p data-class='material-symbols' class='material-symbols-other'></p>",".x{}",false)]
    public void SymbolImportPreservesExistingStyles(string html,string css,bool repair) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{javascript:'class Lamp {}'}}");
        response["widget"]["html"]=html;response["widget"]["css"]=css;
        var warnings=new List<string>();
        JObject Normalize(JObject r)=>(JObject)contract.GetMethod("NormalizeWithWarnings").Invoke(null,new object[]{r,(Action<string>)warnings.Add});
        var first=Normalize(response);
        var second=Normalize(first);
        Assert.That(warnings.Count,Is.EqualTo(repair?1:0));
        Assert.That(JToken.DeepEquals(first,second),Is.True);
        Assert.That((string)first["widget"]["html"],Is.EqualTo(html));
        string actual=(string)first["widget"]["css"];
        if(!repair)Assert.That(actual,Is.EqualTo(css));
        else if(css.StartsWith("@charset"))Assert.That(actual,Does.StartWith("@charset \"UTF-8\";@import 'assets/styles/widget-ui.css';"));
        else Assert.That(actual,Does.StartWith("@import 'assets/styles/widget-ui.css';\n"+css));
        if(css=="")Assert.That(actual,Does.Contain("flex-layout-attribute.min.css"));
    }
    [Test]
    public void RepairOnlyWidgetEventArgumentsAndBoundModuleLiterals()
    {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{css:'.card{}'}}");
        const string samples="<!-- <i (click)='a($event)'> --><pre><i (click)='a($event)'></pre><b title=\" (click)='a($event)'\">$event</b>";
        const string js="class Lamp {settings={boundModules:{lamp:{label:'Lamp',defaultModule:'HomeAutomation.PhilipsHue/1'},other:{label:'B',defaultModule:'B:2'}}};x={defaultModule:'Other/3'};}";
        response["widget"]["html"]=samples+"<input (input)='show($event.target.value)' (change)=\"dim($event)\" />";
        response["widget"]["javascript"]=js;
        var warnings=new List<string>();
        JObject Normalize(JObject r)=>(JObject)contract.GetMethod("NormalizeWithWarnings").Invoke(null,new object[]{r,(Action<string>)warnings.Add});
        var first=Normalize(response);
        Assert.That((string)first["widget"]["html"],Is.EqualTo(samples+"<input (input)='show(event.target.value)' (change)=\"dim(event)\" />"));
        Assert.That((string)first["widget"]["javascript"],Is.EqualTo(js.Replace("PhilipsHue/1","PhilipsHue:1")));
        Assert.That(JToken.DeepEquals(first,Normalize(first)),Is.True);
        Assert.That(warnings.Count,Is.EqualTo(2));
    }
    [TestCase("<input type=\"range\" @active=\"brightnessChange(event)\">",true)]
    [TestCase("<input @ACTIVE = 'x()'><div @active=run()></div>",true)]
    [TestCase("<input @active (input)='dim(event)' (change)='commit(event)'>",false)]
    [TestCase("<div @active=flag></div>",true)]
    [TestCase("<input @active (change)=\"dim(event)\">",false)]
    [TestCase("<span @active=''></span><div @active=\" \"></div>",false)]
    [TestCase("<div title=\"example @active='x()'\" data-active='x()'>example</div>",false)]
    [TestCase("<!-- <i @active='bad()'> --><pre><input @active='test()'></pre>",false)]
    public void ActiveIsAFlagNotAnEventHandler(string html,bool flagged) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Light',widget:{css:'',javascript:'class Light {}'}}");
        response["widget"]["html"]=html;
        outputs.Enqueue(response.ToString());
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain(html));
        Assert.That(result["metrics"]["validationWarnings"]?.Values<string>().Count(w=>w=="widget.activeValue")??0,Is.EqualTo(flagged?1:0));
    }


    [TestCase(":host {margin: 12px; padding: 5px}",":host {margin: 0; padding: 5px}","Removed outer widget margin.")]
    [TestCase(":host{margin:8px auto}",null,"widget.outerSpacing")]
    [TestCase(".card{margin-inline:var(--gap)}",null,"widget.outerSpacing")]
    [TestCase(":host,.child{margin:8px}",null,"widget.outerSpacing")]
    [TestCase("@media(max-width:500px){:host{margin:8px}}",null,"widget.outerSpacing")]
    [TestCase(":host{margin:0 auto}.card .title{margin:10px}",null,null)]
    [TestCase("/* :host {margin:10px} */.child{content:':host{margin:8px}'}",null,null)]
    [TestCase(":host{width:100vw}",null,"widget.viewportOverflow")]
    [TestCase(".card{min-height:1200px}",null,"widget.viewportOverflow")]
    [TestCase(".snow{width:100vw}.card{width:100%}",null,null)]
    [TestCase(":host{width:100%;overflow:hidden}",null,null)]
    public void OnlyUnambiguousOuterSpacingIsRepaired(string css,string repaired,string notice) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Lamp',widget:{html:'<div class=\"card\"></div>',javascript:'class Lamp {}'}}");
        response["widget"]["css"]=css;
        var warnings=new List<string>();
        var result=(JObject)contract.GetMethod("NormalizeWithWarnings").Invoke(null,new object[]{response,(Action<string>)warnings.Add});
        Assert.That((string)result["widget"]["css"],Is.EqualTo(repaired??css));
        Assert.That(warnings,Is.EqualTo(notice==null?Array.Empty<string>():new[]{notice}));
    }

    [TestCase(":host{padding-right:var(--widget-menu-space,0px)}",true)]
    [TestCase("/*header*/ .top, :host { padding-inline-end: var( --widget-menu-space ); }",true)]
    [TestCase(":host{padding:0 var(--widget-menu-space,0px) 0 0}",true)]
    [TestCase(":host .header{padding-right:var(--widget-menu-space,0px)}",false)]
    [TestCase(":host{display:block}.header{padding-right:var(--widget-menu-space,0px)}",false)]
    [TestCase("/*:host{padding-right:var(--widget-menu-space)}*/ :host{padding:4px}",false)]
    [TestCase(":host{content:'padding-right:var(--widget-menu-space)'}",false)]
    public void MenuSpacingIsAdvisoryOnly(string css,bool flagged) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Clock',widget:{html:'<div></div>',javascript:'class Clock {}'}}");
        response["widget"]["css"]=css;
        outputs.Enqueue(response.ToString());
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain(css));
        Assert.That(result["metrics"]["validationWarnings"]?.Values<string>().Contains("widget.menuSpacing")??false,Is.EqualTo(flagged));
    }
    [TestCase("}")]
    [TestCase(" } ] ")]
    public void RecoveredWidgetWarnsWithoutAnotherInference(string suffix) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'⏰',widget:{mode:'editable',html:'<div>🕒</div>',css:'',javascript:'class Clock {}',layout:{defaultSize:'medium'},bindings:[],graphics:[]}}");
        outputs.Enqueue("```json\n"+response.ToString(Formatting.None)+suffix+"\n```");
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("class Clock {}").And.Not.Contain("validationWarnings"));
        var warnings=(JArray)result["metrics"]["validationWarnings"];
        Assert.That(warnings.Count,Is.EqualTo(4));
        Assert.That(warnings.ToString(),Does.Contain("Markdown").And.Contain("closing").And.Contain("editable").And.Contain("bindings").And.Contain("graphics").And.Contain("layout"));
        Assert.That(executions+deployments,Is.Zero);
    }
    [TestCase("{}")]
    [TestCase("} trailing text")]
    [TestCase("} {\"kind\":\"device\"}")]
    public void AmbiguousWidgetTailStillRequiresRepair(string suffix) {
        outputs.Enqueue("{\"version\":1,\"kind\":\"widget\",\"explanation\":\"clock\",\"widget\":{\"html\":\"clock\",\"javascript\":\"class Clock {}\"}}"+suffix);
        outputs.Enqueue(Reply());
        var result=Run();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Regenerated"));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test] public void NeverRepairTrailingCommandBraces() {
        outputs.Enqueue(Device()+"}");
        outputs.Enqueue(Reply());
        Run();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test] public void ContextLookupAddsOnlyReferenceDataAndUsesANewGeneration() {
        outputs.Enqueue(Lookup());outputs.Enqueue(Reply());var result=Run();Assert.That(generations,Is.EqualTo(2));Assert.That(reads,Is.EqualTo(1));Assert.That(observedMessages[1].ToString(),Does.Contain("REQUESTED REFERENCE DATA").And.Contain("moduleDescriptions"));Assert.That((string)result["outcome"],Is.EqualTo("completed"));
    }
    [Test] public void ContextLookupLimitStopsBeforeAFourthRead() {
        for(int i=0;i<4;i++)outputs.Enqueue(Lookup());var result=Run();Assert.That(generations,Is.EqualTo(4));Assert.That(reads,Is.EqualTo(3));Assert.That((string)result["error"],Does.Contain("Too many context"));
    }
    [Test] public void DisabledDevicesContextPreventsTargetedReads() {
        outputs.Enqueue(Lookup());var result=Run(Request(false));Assert.That(reads,Is.Zero);Assert.That((string)result["error"],Does.Contain("Enable Devices"));
    }
    [TestCase("json")] [TestCase("JSON")] [TestCase("")]
    public void SingleFencedWidgetUsesOneGeneration(string language) {
        var widget=new JObject {["version"]=1,["kind"]="widget",["explanation"]="widget",
            ["widget"]=new JObject {["html"]="<div>hello</div>",["css"]="",["javascript"]="class Demo {}"}};
        outputs.Enqueue("  ```"+language+"\r\n"+widget+"\r\n```\n");
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("<div>hello</div>"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase(1,false)] [TestCase(2,false)] [TestCase(1,true)] [TestCase(2,true)]
    public void MissingWidgetClosuresUseOneGeneration(int count,bool fenced) {
        var widget=new JObject {["version"]=1,["kind"]="widget",["explanation"]="widget",
            ["widget"]=new JObject {["html"]="<div>hello</div>",["css"]="div { color:red }",["javascript"]="class Demo { text = '\"}]}'; }"}};
        string text=widget.ToString(Formatting.None);
        text=text.Substring(0,text.Length-count);
        outputs.Enqueue(fenced?"```json\n"+text+"\n```":text);
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("missing final JSON braces"));
        Assert.That((string)result["reply"],Does.Contain("<div>hello</div>"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test]
    public void UnfinishedWidgetAndTruncatedDeploymentRequireVisibleRetries() {
        var attempts=new List<string>();
        var request=Request();
        request["reportRepair"]=(Action<string,int,int>)((reason,n,max)=>attempts.Add($"{reason} {n}/{max}"));
        outputs.Enqueue("{\"version\":1,\"kind\":\"widget\",\"widget\":{\"html\":\"unfinished");
        outputs.Enqueue(Program().TrimEnd('}'));
        outputs.Enqueue(Reply());
        var result=Run(request);
        Assert.That(attempts,Is.EqualTo(new[]{"contract 2/3","contract 3/3"}));
        Assert.That((string)result["outcome"],Is.EqualTo("completed"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase("before ```json\nBODY\n```")]
    [TestCase("```json\nBODY\n``` after")]
    [TestCase("```json\nBODY\n```\n```json\nBODY\n```")]
    [TestCase("```js\nBODY\n```")]
    [TestCase("```json\nBODY")]
    [TestCase("```json\n{\n```")]
    [TestCase("```json\n{\"version\":1,\"kind\":\"unknown\"}\n```")]
    public void InvalidWrapperOrContractStillRequiresRepair(string response) {
        outputs.Enqueue(response.Replace("BODY",Reply()));
        outputs.Enqueue(Reply());
        var result=Run();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].ToString(),Does.Contain("RESPONSE CONTRACT ERROR"));
        Assert.That((string)result["outcome"],Is.EqualTo("completed"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test] public void InvalidModelOutputHasAtMostTwoRepairsAndNeverActs() {
        outputs.Enqueue("{");outputs.Enqueue("{");outputs.Enqueue("{");var result=Run();Assert.That(generations,Is.EqualTo(3));Assert.That(observedMessages[1].ToString(),Does.Contain("RESPONSE CONTRACT ERROR"));Assert.That((string)result["outcome"],Is.EqualTo("error"));Assert.That(executions+deployments,Is.Zero);
    }
    [Test] public void NormalizerOutageIsNotSentToTheModelForRepair() {
        normalizerUnavailable=true;outputs.Enqueue(Reply());var result=Run();Assert.That(generations,Is.EqualTo(1));Assert.That((string)result["error"],Does.Contain("normalizer unavailable"));
    }
    [Test] public void DeviceDispatchPreservesIdentityAndMetrics() {
        outputs.Enqueue(Device());var result=Run();Assert.That(executions,Is.EqualTo(1));Assert.That((string)result["metrics"]["actions"][0]["RequestId"],Is.EqualTo("run-id"));Assert.That((int)result["metrics"]["actionCount"],Is.EqualTo(1));Assert.That((string)result["reply"],Does.Contain("```api-call"));
    }
    [Test] public void DisabledCapabilityCannotReachDeviceDispatch() {
        var request=Request();((JObject)request["preparedContext"])["capabilities"]["deviceControl"]=false;outputs.Enqueue(Device());var result=Run(request);Assert.That(executions,Is.Zero);Assert.That((string)result["error"],Does.Contain("capability is disabled"));
    }
    [Test] public void ProgramCompilerRepairKeepsDeploymentIdentityAndAttempts() {
        compileFailures=1;outputs.Enqueue(Program());outputs.Enqueue(Program());var result=Run();Assert.That(deployments,Is.EqualTo(2));Assert.That(observedDeployments.All(d=>(string)d["requestId"]=="run-id"),Is.True);Assert.That(observedDeployments.Select(d=>(int)d["attempt"]),Is.EqualTo(new[]{1,2}));Assert.That((string)result["reply"],Does.Contain("automan_deploy"));Assert.That((int)result["metrics"]["failedActions"],Is.EqualTo(1));
    }
    [Test] public void CompilerRepairCannotSwitchAnExistingTarget() {
        compileFailures=1;var request=Request();((JObject)request["request"])["resources"]=JObject.Parse("{'programIds':['1001','1002']}");outputs.Enqueue(Program("update","1001"));outputs.Enqueue(Program("update","1002"));var result=Run(request);Assert.That(deployments,Is.EqualTo(1));Assert.That((string)result["error"],Does.Contain("cannot change"));
    }
    [Test] public void ProgramRepairLimitTriggersSameIdentityRecoveryOnce() {
        compileFailures=5;for(int i=0;i<5;i++)outputs.Enqueue(Program());var result=Run();Assert.That(deployments,Is.EqualTo(5));Assert.That(recoveries,Is.EqualTo(1));Assert.That((int)result["metrics"]["actionCount"],Is.EqualTo(6));Assert.That((string)result["outcome"],Is.EqualTo("error"));
    }
    [Test] public void WidgetRepairPersistsOnlyOnceAgainstTheExactLatestMessage() {
        var history=compiled.GetType("HistoryStore");
        var store=Guid.NewGuid().ToString("N");
        var rows=(System.Collections.IList)history.GetMethod("GetStore").Invoke(null,new object[]{folder,store});
        var message=compiled.GetType("ChatMessage");
        var row=message.GetMethod("Create").Invoke(null,new object[]{"model","original"});
        message.GetProperty("Id").SetValue(row,"id");
        rows.Add(row);
        string Apply(string expected,string replacement)=>JObject.FromObject(history.GetMethod("RepairWidget")
            .Invoke(null,new object[]{folder,store,rows,Tuple.Create(store,"id",expected,replacement)}))["Status"].ToString();
        Assert.That(Apply("changed","wrong"),Is.EqualTo("Error"));
        Assert.That(Apply("original","corrected"),Is.EqualTo("Ok"));
        Assert.That(Apply("corrected","again"),Is.EqualTo("Error"));
        var result=JObject.Parse(File.ReadAllText(Path.Combine(folder,"history_"+store+".json")))["messages"][0];
        Assert.That((string)result["parts"][0]["text"],Is.EqualTo("corrected"));
        Assert.That((bool)result["metadata"]["runtimeRepair"],Is.True);
    }

    [TestCase(false)]
    [TestCase(true)]
    public void UnchangedRepairExplainsTheFailureWithoutSaving(bool fenced) {
        const string js="class Dimmer {\n  onCreate(){const lamp=this.getBoundModule('lamp');}\n}";
        const string html="<div @hide-if=\"boundModule\"></div>";
        string fence=new string((char)96,3);
        string text=fence+"html\n"+html+"\n"+fence+"\n"+fence+"javascript\n"+js+"\n"+fence;
        var row=JObject.Parse("{'role':'model','id':'latest','parts':[{}],'metadata':{}}");
        row["parts"][0]["text"]=text;
        var request=new JObject{["version"]=1,["providerId"]="933",["messageId"]="latest",["javascript"]=js,["diagnostic"]="boundModule is not defined"};
        int generated=0,unexpected=0;
        string system=null;
        object Api(string route,object payload) {
            if(route=="System.Utility/ChatHistory/Get")return new JArray(row.DeepClone());
            if(route=="AI.Genies/Test/Provider.Text.Generate") {
                generated++;
                var args=(IDictionary<string,object>)payload;
                system=(string)args["systemPrompt"];
                string reply=fenced ? fence+"javascript\r\n"+js.Replace("\n","\r\n")+"\r\n"+fence : js;
                return new JObject{["requestId"]=(string)args["requestId"],["state"]="completed",["text"]=reply};
            }
            if(route.Contains("Programs.Implements"))return JArray.Parse("[{'Program':{'Address':'933','IsEnabled':true},'ImplementedInterface':{'Options':{'chat':{'feedback':true}},'ApiUrl':'AI.Genies/Test'}}]");
            unexpected++;
            throw new Exception("Unexpected API "+route);
        }
        var result=(JObject)compiled.GetType("AiGenieChatFeedback").GetMethod("RepairWidget")
            .Invoke(null,new object[]{request,(Func<string,object,object>)Api});
        Assert.That(system,Does.Contain("HTML expressions").And.Contain("this.declare(").And.Contain("before early returns"));
        Assert.That((string)result["state"],Is.EqualTo("failed"));
        Assert.That((string)result["Message"],Does.Contain("same JavaScript").And.Contain("No correction was applied"));
        Assert.That(generated,Is.EqualTo(1));
        Assert.That(unexpected,Is.Zero);
    }

    [TestCase("javascript-only")]
    [TestCase("markdown")]
    [TestCase("solution")]
    [TestCase("markdown",true)]
    public void RuntimeRepairUsesOnlyTextGenerationAndChecksTheLatestPreview(string format,bool badFallback=false) {
        string js="class Counter { click(){this.increment()} }", fixedJs="class Counter { click(){this.count++} }";
        var row=JObject.Parse("{'role':'model','id':'latest','parts':[{}],'metadata':{}}");
        const string html="<div #chart class=\"chart\"></div>";
        const string css=".chart { color: red; }";
        if(badFallback) {
            js="class Chart extends ControllerInstance {onCreate(){this.view().querySelector('.chart')}}";
            fixedJs=js.Replace("this.view()", "this.field('missing')?.get() || this.view()");
        }
        string fence=new string((char)96,3);
        string blocks=fence+"html\n"+html+"\n"+fence+"\n"+fence+"css\n"+css+"\n"+fence+"\n";
        string controller=fence+"javascript\n"+js+"\n"+fence;
        var widget=new JObject{["html"]=html,["css"]=css,["javascript"]=js};
        var solution=new JObject{["ai_solution"]=new JObject{["version"]=1,["widget"]=widget}};
        row["parts"][0]["text"]="Test\n"+(format=="solution" ? solution.ToString(Formatting.None)
            : (format=="markdown" ? blocks : "")+controller);
        var request=new JObject{["version"]=1,["providerId"]="933",["messageId"]="latest",["javascript"]=js,["diagnostic"]="TypeError: this.increment is not a function"};
        if(badFallback)request["diagnostic"]="this.view(...).querySelector is not a function";
        request["html"]="<canvas #chart></canvas>"; // Only the stored preview is authoritative.
        int calls=0,writes=0;
        object Api(string route,object payload) {
            if(route.Contains("Programs.Implements"))return JArray.Parse("[{'Program':{'Address':'933','IsEnabled':true},'ImplementedInterface':{'Options':{'chat':{'feedback':true}},'ApiUrl':'AI.Genies/Test'}}]");
            if(route=="System.Utility/ChatHistory/Get")return new JArray(row.DeepClone());
            if(route=="AI.Genies/Test/Provider.Text.Generate") {
                calls++;
                var args=(IDictionary<string,object>)payload;
                if(badFallback)Assert.That((string)args["systemPrompt"],Does.Contain("querySelector").And.Contain("fallbacks"));
                Assert.That((string)args["systemPrompt"],Does.Contain("ZxQuery has no .text()").And.Contain(".get().textContent")
                    .And.Contain("HTML is read-only").And.Contain("Return only the full corrected controller"));
                var prompt=JObject.Parse((string)((JArray)args["messages"])[0]["parts"][0]["text"]);
                Assert.That((string)prompt["html"],Is.EqualTo(format=="javascript-only" ? null : html));
                Assert.That((string)prompt["javascript"],Is.EqualTo(js));
                Assert.That((string)prompt["diagnostic"],Is.EqualTo((string)request["diagnostic"]));
                Assert.That(prompt.Count,Is.EqualTo(format=="javascript-only" ? 2 : 3));
                return new JObject{["requestId"]=(string)args["requestId"],["state"]="completed",["text"]=fixedJs};
            }
            if(route=="HomeAutomation.HomeGenie/Config/Widgets.Parse"){
                new Esprima.JavaScriptParser().ParseScript((string)payload);
                return new JObject{["Status"]="Ok"};
            }
            if(route=="System.Utility/ChatHistory/WidgetRepair"){
                var patch=(Tuple<string,string,string,string>)payload;
                if(patch.Item4!=patch.Item3.Replace(js,fixedJs))throw new Exception("Unexpected change");
                writes++;return new JObject{["Status"]="Ok"};
            }
            throw new Exception("Unexpected API "+route);
        }
        JObject Repair()=>(JObject)compiled.GetType("AiGenieChatFeedback").GetMethod("RepairWidget")
            .Invoke(null,new object[]{request,(Func<string,object,object>)Api});
        if(badFallback) {
            Assert.That((string)Repair()["Message"],Does.Contain("Invalid DOM access"));
            Assert.That(writes,Is.Zero);
            return;
        }
        Assert.That((string)Repair()["Status"],Is.EqualTo("Ok"));
        using var cancellation=new System.Threading.CancellationTokenSource();
        object CancelWhileGenerating(string route,object payload) {
            if(!route.EndsWith("/Provider.Text.Generate"))return Api(route,payload);
            var args=(IDictionary<string,object>)payload;
            Assert.That((string)args["requestId"],Is.EqualTo("repair-2"));
            Assert.That(args["cancellationToken"],Is.EqualTo(cancellation.Token));
            cancellation.Cancel();
            return new JObject{["requestId"]="repair-2",["state"]="completed",["text"]=fixedJs};
        }
        var stopped=(JObject)compiled.GetType("AiGenieChatFeedback").GetMethod("RunRepair")
            .Invoke(null,new object[]{request,(Func<string,object,object>)CancelWhileGenerating,"repair-2",cancellation.Token,
                (Action)(()=>Assert.Fail("Cancelled repair must not commit"))});
        Assert.That((string)stopped["state"],Is.EqualTo("cancelled"));
        Assert.That(writes,Is.EqualTo(1));
        row["metadata"]["runtimeRepair"]=true;
        Assert.That((string)Repair()["Status"],Is.EqualTo("Error"));
        row["metadata"]=new JObject{["savedWidget"]=new JObject()};
        Assert.That((string)Repair()["Status"],Is.EqualTo("Error"));
        row["metadata"]=new JObject();request["messageId"]="older";
        Assert.That((string)Repair()["Status"],Is.EqualTo("Error"));
        Assert.That(calls,Is.EqualTo(1));Assert.That(writes,Is.EqualTo(1));
    }

    static JObject WidgetWithTopics() => JObject.Parse(@"{
        version:1,kind:'widget',explanation:'Clock',
        widget:{html:'<div>Clock</div>',css:'',javascript:'class Clock {}'},
        context:{version:1,kind:'context',explanation:'References',resources:{topics:['widgets.layout']}}
    }");

    [Test]
    public void WidgetTopicEchoReusesValidatedSourcesWithoutAnotherGeneration() {
        outputs.Enqueue(WidgetWithTopics().ToString());
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Removed redundant widget context"));
        Assert.That((string)result["reply"],Does.Contain("class Clock").And.Not.Contain("References"));
        Assert.That(reads+deployments+executions,Is.Zero);
    }

    [TestCase("action")]
    [TestCase("incomplete")]
    [TestCase("resources")]
    [TestCase("ordinary")]
    [TestCase("invalidJS")]
    [TestCase("nestedAction")]
    public void TopicEchoCannotBypassValidation(string scenario) {
        var response=WidgetWithTopics();
        if(scenario=="incomplete")response["widget"]=new JObject();
        if(scenario=="action")response["automation"]=new JObject();
        if(scenario=="resources")response["context"]["resources"]["moduleIds"]=new JArray("Test.Lights/1");
        if(scenario=="nestedAction")response["context"]["action"]="deploy";
        if(scenario=="invalidJS")response["widget"]["javascript"]="class Clock {";
        outputs.Enqueue(response.ToString());
        outputs.Enqueue(scenario=="ordinary"?Reply():MarkdownClock);
        var result=scenario=="ordinary"?Run():GenerateBlocks();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(reads+deployments+executions,Is.Zero);
    }

    [Test]
    public void WidgetChecksReportFieldBindingAndSubscriptionErrorsTogether() {
        string Check(string body)=> (string)compiled.GetType("WidgetDomUsage").GetMethod("CheckController")
            .Invoke(null,new object[]{"class W { onCreate(){"+body+"} }",(Func<string,bool>)(id=>id=="Missing:4")});
        const string field="const level=lamp.field('Status.Level');";
        var issue=Check(field+"const role={defaultModule:'Missing:4'};this.sub=this.subscribe(level,f=>this.render(f));this.sub();");
        Assert.That(issue,Does.Contain("defaultModule").And.Contain("Render the current").And.Contain("Subscription"));
        Assert.That(Check(field+"this.render(level);this.sub=this.subscribe(level,f=>this.render(f));this.sub.unsubscribe();"),Is.Null);
        Assert.That(Check(field+"render();this.subscribe(level,render);"),Is.Null);
        Assert.That(Check(field+"render(level);this.subscribe(level,render);"),Is.Null);
        Assert.That(Check("const example='this.sub()'; // this.subscribe(level,render)\n"),Is.Null);
    }

    static string BrokenNewline(string prefix="// automatic") {
        var widget=new JObject {["html"]="<div>Clock</div>",["css"]="",["javascript"]="class Clock {\n  onDispose() {\n    "+prefix+"\n  }\n}"};
        return new JObject {["version"]=1,["kind"]="widget",["explanation"]="Clock",["widget"]=widget}
            .ToString(Formatting.None).Replace("\\n  }","\\  }");
    }

    [Test]
    public void MissingCommentNewlineRecoveredOnlyForWidgetArtifact() {
        outputs.Enqueue(BrokenNewline());
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("class Clock"));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Restored missing newline"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase("const s = 'path")]
    [TestCase("/* // comment")]
    [TestCase("// comment", "extra")]
    [TestCase("// comment", "duplicate")]
    public void UnsafeEscapeGetsLocalRetryFeedback(string prefix,string suffix="") {
        string raw=BrokenNewline(prefix).Replace("\"widget\":","\r\n\"widget\":");
        if(suffix=="extra")raw+="\"}}";
        if(suffix=="duplicate")raw=raw.Replace("\"version\":1","\"version\":1,\"version\":1");
        outputs.Enqueue(raw);
        outputs.Enqueue(MarkdownClock);
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(2));
        if(suffix!="duplicate")Assert.That(observedMessages[1].Last.ToString(),Does.Contain("[HERE] ").And.Contain("literal backslash"));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Not.Contain("Restored missing newline"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test]
    public void OrdinaryChatDoesNotRepairWidgetEscapes() {
        outputs.Enqueue(BrokenNewline());outputs.Enqueue(Reply());
        Run();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].Last.ToString(),Does.Not.Contain("[HERE]"));
    }

    const string MarkdownClock="```html\n<div>Clock</div>\n```\n\n```css\n.clock{color:red}\n```\n```javascript\nclass Clock {}\n```";

    JObject GenerateBlocks(string kind="widget") {
        var request=Request();
        request["artifactKind"]=kind;
        request["generateArtifact"]=(Func<JArray,string,string>)((messages,prompt)=>{
            observedMessages.Add((JArray)messages.DeepClone());
            generations++;
            return outputs.Dequeue();
        });
        return Run(request);
    }

    [TestCase("Rimuovo `transform-origin` e `transition`.\n\n",false)]
    [TestCase("",true)]
    public void CompleteWidgetBlocksUseOneGeneration(string intro,bool crlf) {
        string text=intro+MarkdownClock;
        outputs.Enqueue(crlf?text.Replace("\n","\r\n"):text);
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain("<div>Clock</div>").And.Contain(".clock{color:red}").And.Contain("class Clock {}"));
        if(intro.Length>0)Assert.That((string)result["reply"],Does.Contain(intro.Trim()));
        var warnings=(JArray)result["metrics"]["validationWarnings"];
        Assert.That(warnings.ToString(),Does.Contain("Recovered widget from Markdown").And.Not.Contain("Regenerated"));
        if(intro.Length==0)Assert.That(warnings.ToString(),Does.Contain("Added missing widget explanation."));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase("[Validation warning, accepted; no retry requested. no Markdown fences]")]
    [TestCase("[Validation warning, accepted; no retry requested. no Markdown fences; widget: html, css, javascript; layout and roles in controller settings]")]
    [TestCase("[Layout warning: check outer margins on :host and root. Use inner padding.]")]
    public void EchoedHostNoticeDoesNotRegenerateWidget(string notice) {
        string intro="Aggiornato: aggiunto @set=\"void 0\" e corretto il canvas.";
        outputs.Enqueue(notice+"\r\n"+intro+"\n\n"+MarkdownClock);
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That((string)result["reply"],Does.Contain(intro).And.Contain("class Clock {}").And.Not.Contain(notice));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Removed echoed").And.Contain("Recovered widget").And.Not.Contain("Regenerated"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase("unknownNotice")]
    [TestCase("extraJson")]
    [TestCase("fakeNotice")]
    [TestCase("emptyController")]
    [TestCase("interleaved")]
    [TestCase("missing")]
    [TestCase("duplicate")]
    [TestCase("unclosed")]
    [TestCase("extra")]
    [TestCase("trailing")]
    [TestCase("mixed")]
    [TestCase("program")]
    [TestCase("composite")]
    [TestCase("ordinary")]
    public void AmbiguousOrUnrequestedBlocksStillRequireRepair(string scenario) {
        outputs.Enqueue(scenario switch {
            "unknownNotice"=>"[Validation warning, accepted; no retry requested. run something]\n"+MarkdownClock,
            "extraJson"=>"[Validation warning, accepted; no retry requested. no Markdown fences]\n[]\n"+MarkdownClock,
            "fakeNotice"=>"[Validation warning, accepted; no retry requested. no Markdown fences] extra\n"+MarkdownClock,
            "emptyController"=>MarkdownClock.Replace("class Clock {}"," "),
            "interleaved"=>MarkdownClock.Replace("```css","Another widget\n```css"),
            "missing"=>MarkdownClock.Replace("```css\n.clock{color:red}\n```\n",""),
            "duplicate"=>MarkdownClock+"\n```html\n<p>Other</p>\n```",
            "unclosed"=>MarkdownClock.Substring(0,MarkdownClock.Length-3),
            "extra"=>MarkdownClock+"\n```api-call\ncommand\n```",
            "trailing"=>MarkdownClock+"\nMore text",
            "mixed"=>Reply()+"\n"+MarkdownClock,
            _=>MarkdownClock
        });
        outputs.Enqueue(Reply());
        var result=scenario=="ordinary"?Run():GenerateBlocks(scenario=="program" || scenario=="composite"?scenario:"widget");
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Regenerated").And.Not.Contain("Recovered widget"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [Test]
    public void AmbientDimmerRejectsBothDomErrorsBeforePreview() {
        const string broken="class LightControl extends ControllerInstance {onCreate(){const bulbIcon=this.view().querySelector('.bulb-icon');this.view().style.setProperty('--glow-opacity','1');}}";
        const string fixedJs="class LightControl extends ControllerInstance {onCreate(){const bulbIcon=this.view('.bulb-icon').get();this.field('root').get()?.style.setProperty('--glow-opacity','1');}}";
        string Block(string js)=>MarkdownClock.Replace("<div>Clock</div>","<div #root><svg class='bulb-icon'></svg></div>").Replace("class Clock {}",js);
        outputs.Enqueue(Block(broken));
        outputs.Enqueue(Block(fixedJs));
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].Last.ToString(),Does.Contain("querySelector").And.Contain(".style").And.Contain("ZxQuery"));
        Assert.That((string)result["reply"],Does.Contain(fixedJs));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase("this.field('bulb-icon')?.get() || this.view().querySelector('.bulb-icon')",true)]
    [TestCase("this.field('name').textContent='name'",true)]
    [TestCase("this.view('.x')?.classList.add('on')",true)]
    [TestCase("this.view().on('refresh:active',()=>{}); this.view().find('.x').get()?.classList.add('on')",false)]
    [TestCase("context.view().querySelector('.x'); lamp.field('Status.Level').decimalValue",false)]
    [TestCase("/* this.view().style */ const example = 'this.field().textContent'; this.view().css({})",false)]
    public void DomCheckDistinguishesWrappersFromElements(string body,bool invalid) {
        var issue=compiled.GetType("WidgetDomUsage").GetMethod("Check").Invoke(null,new object[]{"class Widget extends ControllerInstance {onCreate(){"+body+"}}"});
        Assert.That(issue!=null,Is.EqualTo(invalid));
    }


    [Test]
    public void RecoveredWidgetStillChecksJavascript() {
        outputs.Enqueue(MarkdownClock.Replace("class Clock {}","class Clock {"));
        outputs.Enqueue(MarkdownClock);
        var result=GenerateBlocks();
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(result["metrics"]["validationWarnings"].ToString(),Does.Contain("Regenerated invalid widget JavaScript"));
        Assert.That((string)result["reply"],Does.Contain("class Clock {}"));
        Assert.That(executions+deployments,Is.Zero);
    }

    [TestCase(true)]
    [TestCase(false)]
    public void WidgetMetadataIsIgnoredWithoutAnotherGeneration(bool nested) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Countdown',widget:{html:'<span #days></span>',javascript:'class Counter {}'}}");
        var target=nested ? (JObject)response["widget"] : response;
        target["name"]="ignored-name";
        target["folder"]="ignored-folder";
        outputs.Enqueue(response.ToString());
        var warnings=new List<string>();
        var normalized=(JObject)contract.GetMethod("NormalizeWithWarnings").Invoke(null,new object[]{response,(Action<string>)warnings.Add});
        var cleaned=nested ? (JObject)normalized["widget"] : normalized;
        Assert.That(cleaned["name"],Is.Null);
        Assert.That(cleaned["folder"],Is.Null);
        Assert.That(target["name"],Is.Not.Null);
        Assert.That(warnings,Does.Contain("Added missing widget.css with default styling."));
        Assert.That(warnings.Single(w=>w.StartsWith("Ignored extra fields")),Does.Contain(nested?"widget":"response").And.Contain("name").And.Contain("folder").And.Not.Contain("ignored-"));
        var reply=(string)Run(Request())["reply"];
        Assert.That(generations,Is.EqualTo(1));
        Assert.That(reply,Does.Contain("<span #days></span>"));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test]
    public void ClockWithMisplacedSettingsKeepsSourceAndWarnsOnce() {
        var response=JObject.Parse(@"{
            version:1,kind:'widget',explanation:'Clock',
            widget:{html:'<canvas #clock></canvas>',css:'canvas{display:block}',
            javascript:'class CyberpunkClock extends ControllerInstance {onCreate(){} onDispose(){}}',
            settings:{defaultSize:'medium',sizeOptions:['small','medium','big']},
            decorations:[{palette:['cyan','magenta'], glow:{radius:3}}]}}");
        outputs.Enqueue(response.ToString());
        var result=Run();
        Assert.That(generations,Is.EqualTo(1));
        Assert.That(executions+deployments,Is.Zero);
        foreach(var key in new[]{"html","css","javascript"})
            Assert.That((string)result["reply"],Does.Contain((string)response["widget"][key]));
        Assert.That((string)result["reply"],Does.Not.Contain("defaultSize").And.Not.Contain("decorations"));
        var warnings=(JArray)result["metrics"]["validationWarnings"];
        Assert.That(warnings.Count,Is.EqualTo(1));
        Assert.That(warnings.ToString(),Does.Contain("settings").And.Contain("decorations").And.Not.Contain("medium"));
    }
    [TestCase("settings","boundModules")]
    [TestCase("metadata","api_key")]
    [TestCase("extras","tool_calls")]
    [TestCase("settings","actions")]
    [TestCase("extras","COMMANDS")]
    [TestCase("graphics","resources")]
    [TestCase("layout","program_id")]
    public void ExtraWidgetObjectsCannotHideOperations(string field,string key) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Clock',widget:{html:'<div></div>',css:'',javascript:'class Clock {}'}}");
        response["widget"][field]=new JObject {["nested"]=new JArray(new JObject {[key]="private-value"})};
        var error=Assert.Throws<TargetInvocationException>(()=>contract.GetMethod("Normalize").Invoke(null,new object[]{response}));
        Assert.That(error.InnerException.Message,Does.Contain(field).And.Not.Contain("private-value"));
    }
    [TestCase("widget","action")]
    [TestCase("widget","commands")]
    [TestCase("response","action")]
    [TestCase("response","automation")]
    [TestCase("response","commands")]
    [TestCase("device","folder")]
    public void MetadataTolerancePreservesOperationalChecks(string scope,string key) {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Test',widget:{html:'<span></span>',javascript:'class Counter {}'}}");
        if(scope=="device")response=JObject.Parse("{version:1,kind:'device',explanation:'Test',commands:['Test.Lights/1/Control.On']}");
        var target=scope=="widget"?(JObject)response["widget"]:response;
        target[key]="unexpected";
        var error=Assert.Throws<TargetInvocationException>(()=>contract.GetMethod("Normalize").Invoke(null,new object[]{response}));
        Assert.That(error.InnerException.Message,Does.Contain(key));
    }
    [Test] public void WidgetBindingErrorsAreRepairedTogetherBeforePresentation() {
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Countdown',widget:{html:'<span>{{days}}</span><h2>@set(model.days)</h2>',javascript:'class Counter {onCreate(){this.model.days=4;}}'}}");
        outputs.Enqueue(response.ToString());
        response["widget"]["html"]="<span #days></span>";
        response["widget"]["javascript"]="class Counter {onCreate(){this.model().days=4;}}";
        outputs.Enqueue(response.ToString());
        var reply=(string)Run(Request())["reply"];
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(observedMessages[1].Last.ToString(),Does.Contain("RESPONSE CONTRACT ERROR").And.Contain("#days").And.Contain("@set").And.Contain("this.model().days"));
        Assert.That(reply,Does.Contain("<span #days></span>").And.Contain("this.model().days=4").And.Not.Contain("{{days}}"));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test] public void WidgetSyntaxRepairPrecedesPresentation() {
        var widget = JObject.Parse("{'version':1,'kind':'widget','explanation':'widget','widget':{'html':'<div>original</div>','css':''}}");
        widget["widget"]["javascript"] = "class Game { camera = 'DALL'ALTO'; }";
        outputs.Enqueue(widget.ToString());
        widget["widget"]["javascript"] = "class Game { camera = \"DALL'ALTO\"; }";
        widget["widget"]["html"] = "<div>changed</div>";
        outputs.Enqueue(widget.ToString());
        var request=Request();
        var repairs=new List<string>();
        request["reportRepair"]=(Action<string,int,int>)((reason,n,max)=>repairs.Add($"{reason} {n}/{max}"));
        var reply = (string)Run(request)["reply"];
        Assert.That(repairs,Is.EqualTo(new[]{"javascript 2/2"}));
        Assert.That(reply,Does.Contain("<div>original</div>").And.Contain("camera = \"DALL'ALTO\""));
        Assert.That(observedMessages[1].ToString(),Does.Contain("syntax error"));
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test] public void InvalidCompositeNeverDeploys() {
        var invalid = JObject.Parse(Composite());
        invalid["widget"]["javascript"] = "class Game {";
        outputs.Enqueue(invalid.ToString());
        outputs.Enqueue(invalid.ToString());
        Assert.That((string)Run()["error"],Does.Contain("Widget JavaScript"));
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(executions+deployments,Is.Zero);
    }
    [Test] public void CompositeRepairKeepsBindingAndWaitingWidget() {
        compileFailures=1;outputs.Enqueue(Composite());outputs.Enqueue(Composite());var result=Run();var solution=JObject.Parse((string)result["reply"])["ai_solution"];Assert.That((string)solution["widget"]["state"],Is.EqualTo("waiting"));Assert.That((string)solution["program"]["id"],Is.EqualTo("1001"));Assert.That(observedMessages[1].ToString(),Does.Contain("kind=composite"));
    }
    [Test] public void CompositeRepairCannotChangeBinding() {
        compileFailures=1;outputs.Enqueue(Composite());outputs.Enqueue(Composite("Sensor.Other"));var result=Run();Assert.That(deployments,Is.EqualTo(1));Assert.That((string)result["error"],Does.Contain("widget data contract"));
    }
    [Test] public void ScheduledWorkCannotBecomeAReplyOrWidget() {
        var request=Request();request["scheduled"]=true;outputs.Enqueue(Reply());var result=Run(request);Assert.That((string)result["error"],Does.Contain("scheduled task"));Assert.That(deployments+executions,Is.Zero);
    }
    [Test] public void StopBeforeGenerationDoesNotCallTheProvider() {
        running=false;var result=Run();Assert.That(generations,Is.Zero);Assert.That((string)result["error"],Does.Contain("stopping"));
    }
    [Test] public void StopAfterGenerationPreventsSideEffects() {
        stopAfterGeneration=true;outputs.Enqueue(Device());var result=Run();Assert.That(generations,Is.EqualTo(1));Assert.That(executions,Is.Zero);Assert.That((string)result["error"],Does.Contain("stopping"));
    }
    public class HistoryApi {
        public List<JObject> Writes=new();
        public Func<object,object> Factory;
        public object Call(string route,object data=null){if(route=="System.Utility/AiGenie/Turn.Create")return Factory(data);Assert.That(route,Is.EqualTo("System.Utility/ChatHistory/Add"));Writes.Add(JObject.FromObject(data));return null;}
    }
    [Test] public void OnlyCompletedArtifactsProjectWarningsToReplyMetadata() {
        var type=compiled.GetType("AiGenieTurn");
        var turn=Activator.CreateInstance(type,new object[]{null,"940",true,true});
        var calls=(JArray)type.GetProperty("ContextCalls").GetValue(turn);
        calls.Add(JObject.Parse("{state:'completed',name:'author_artifact',validationWarnings:['Removed Markdown code fence.']}"));
        calls.Add(JObject.Parse("{state:'completed',validationWarnings:['widget.menuSpacing','widget.menuSpacing','widget.outerSpacing','widget.activeValue']}"));
        Assert.That(Snapshot("completed")["validationAdvisories"].Values<string>(),Is.EqualTo(new[]{"widget.menuSpacing","widget.outerSpacing","widget.activeValue"}));
        Assert.That(Snapshot("cancelled")["validationAdvisories"],Is.Null);
        calls.Add(JObject.Parse("{state:'failed',validationWarnings:['unrelated']}"));
        JObject Snapshot(string outcome)=>(JObject)type.GetMethod("Snapshot").Invoke(turn,new object[]{outcome});
        Assert.That(Snapshot("completed")["validationWarnings"].Values<string>(),Is.EqualTo(new[]{"Removed Markdown code fence."}));
        Assert.That(Snapshot("cancelled")["validationWarnings"],Is.Null);
    }
    [Test] public void WrapperImportsMetricsAndPersistsOnlyOneFinalReply() {
        outputs.Enqueue(Device());var result=Run();var api=new HistoryApi();api.Factory=payload=>compiled.GetType("AiGenieTurn").GetMethod("Create").Invoke(null,new object[]{payload,new Func<string,object,object>((route,data)=>api.Call(route,data))});var type=compiled.GetType("ChatRequestMetrics");var instance=Activator.CreateInstance(type,new object[]{api,"933",true});
        type.GetMethod("SaveUser").Invoke(instance,new object[]{JObject.Parse("{'role':'user','parts':[{'text':'test'}]}")});
        result["metrics"]["validationWarnings"]=new JArray("Removed Markdown code fence.");
        type.GetMethod("ImportRunMetrics").Invoke(instance,new object[]{result["metrics"]});var reply=JObject.Parse("{'role':'model','parts':[{'text':'done'}]}");
        type.GetMethod("SaveReply").Invoke(instance,new object[]{reply,"completed"});type.GetMethod("SaveReply").Invoke(instance,new object[]{reply,"completed"});
        Assert.That(api.Writes[0]["Metadata"]["validationWarnings"],Is.Null);
        Assert.That(api.Writes[1]["Metadata"]["validationWarnings"].Count(),Is.EqualTo(1));
        Assert.That(api.Writes.Count,Is.EqualTo(2));Assert.That((int)api.Writes[1]["Metadata"]["actionCount"],Is.EqualTo(1));Assert.That(api.Writes[1]["Metadata"]["actions"].Count(),Is.EqualTo(1));
    }
    [Test] public void ProviderFailureDuringCompilerRepairRecoversConfirmedFailureOnce() {
        compileFailures=1;outputs.Enqueue(Program());var result=Run();
        Assert.That(deployments,Is.EqualTo(1));Assert.That(recoveries,Is.EqualTo(1));Assert.That((string)result["outcome"],Is.EqualTo("error"));
        Assert.That((string)result["error"],Does.Contain("previous program state was recovered"));Assert.That((int)result["metrics"]["actionCount"],Is.EqualTo(2));
    }
    [Test] public void UnknownDeploymentDoesNotAuthorizeAbortRecovery() {
        compileFailures=1;unknownDeployment=true;outputs.Enqueue(Program());var result=Run();
        Assert.That(deployments,Is.EqualTo(1));Assert.That(recoveries,Is.Zero);Assert.That((string)result["outcome"],Is.EqualTo("error"));
    }
    [Test] public void FailedAbortRecoveryIsReportedWithoutRetryOrReplacement() {
        compileFailures=1;failedRecovery=true;outputs.Enqueue(Program());var result=Run();
        Assert.That(deployments,Is.EqualTo(1));Assert.That(recoveries,Is.EqualTo(1));
        Assert.That((string)result["error"],Does.Contain("recovery was not confirmed"));Assert.That((int)result["metrics"]["failedActions"],Is.EqualTo(2));
    }

}
