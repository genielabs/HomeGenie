using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Xml.Linq;
using HomeGenie.Automation.Engines;
using Microsoft.CodeAnalysis;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class AiGenieKnowledgeTest
{
    const string KnowledgeVersion = "0.2.29";
    const string KnowledgeArchive = "ai-genie-" + KnowledgeVersion + ".zip";
    string data;
    Type catalog;
    Assembly service;

    [OneTimeSetUp]
    public void CompileShippedPrograms()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
        data = Path.Combine(root.FullName, "assets/build/all/data");
        catalog = Compile("homegenie-ml-ai", "578").GetTypes().Single(t => t.Name == "AiSkillCatalog");
        service = Compile("homegenie-base", "583");
    }

    [Test]
    public void GameAndZuixReferencesFollowUserIntent()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var scope=JObject.Parse("{version:1,message:'Create',context:{devices:false,automationPrograms:false,widgets:false,dashboards:false,deepKnowledge:false},capabilities:{deviceControl:true,automation:true,widgets:true}}");
        var contract=Compile("homegenie-base","581").GetTypes().Single(t=>t.Name=="GenieResponseContract").GetMethod("Normalize");
        Func<string,object,object> api=(route,body)=>{
            if(route.EndsWith("/Context.Policy"))return new JObject{["context"]=scope["context"],["profileKey"]="test"};
            if(route.EndsWith("/Prompt.Compose"))return Compose(JObject.FromObject(body));
            if(route.EndsWith("/Response.Normalize"))return contract.Invoke(null,new[]{body});
            throw new Exception("Unexpected API "+route);
        };
        string Run(string request,params string[] topics) {
            var turn=new Dictionary<string,object>{
                ["requestId"]="game",["token"]=System.Threading.CancellationToken.None,
                ["liveScope"]=(Func<bool,JObject>)(_=>scope)};
            var history=new JArray(new JObject{["role"]="user",["content"]=request});
            var parameters=new JObject{["kind"]="widget",["topics"]=new JArray(topics)};
            string prompt=null;
            Func<int,JArray,JArray,JObject> generate=(round,messages,functions)=>{
                prompt=(string)messages[0]["content"];
                return new JObject{["answer"]="{\"version\":1,\"kind\":\"reply\",\"explanation\":\"Done\"}"};
            };
            var result=(JObject)type.GetMethod("Author").Invoke(null,new object[]{scope,history,turn,generate,api,data,parameters,null,null,null});
            Assert.That((string)result["outcome"],Is.EqualTo("completed"));
            return prompt;
        }
        var home=Run("Create a dashboard with an amber chart showing the last hour of power usage, temperature, humidity and controls for two lights.","widgets.dashboards");
        Assert.That(home,Does.Contain("Control.On").And.Contain("Statistics.Field.GetData").And.Contain("this.declare").And.Contain("including render").And.Not.Contain("syncLoop()"));
        Assert.That(home.Split("# Recorded power history").Length,Is.EqualTo(2));
        var weather=Run("Create a weather station widget with temperature and humidity");
        Assert.That(weather,Does.Contain("# Sensor units and formatting").And.Not.Contain("# Light and dimmer controls").And.Not.Contain("# Recorded power history"));
        Assert.That(Run("Create a dimmer widget"),Does.Contain("# Light and dimmer controls").And.Not.Contain("# Recorded power history"));
        Assert.That(Run("Create a simple timer"),Does.Not.Contain("# Sensor units and formatting").And.Not.Contain("# Light and dimmer controls"));
        var game=Run("Create a playable retro arcade racing game","widgets.layout","widgets.graphics","widgets.bindings");
        Assert.That(game,Does.Contain("syncLoop()").And.Contain("pointercancel").And.Not.Contain("## settings.boundModules").And.Not.Contain("Sensor.Temperature"));
        Assert.That(game.Split("# Interactive games").Length,Is.EqualTo(2));
        Assert.That(Run("Crea un gioco di auto"),Does.Contain("# Interactive games"));
        Assert.That(Run("Make a game using real lights","widgets.bindings","widgets.games"),Does.Contain("Status.Level"));
        Assert.That(Run("Show a game room sensor","widgets.bindings"),Does.Not.Contain("# Interactive games"));
        Assert.That(Run("Create a timer","widgets.zuix"),Does.Contain("# zuix.js widget recipes").And.Not.Contain("# Interactive games"));
    }

    [Test]
    public void WidgetProfilesComposeTheSameDimmerWithOptionalChecks()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var scope=JObject.Parse("{version:1,message:'Create',context:{devices:false,automationPrograms:false,widgets:false,dashboards:false,deepKnowledge:false},capabilities:{deviceControl:true,automation:true,widgets:true}}");
        var contract=Compile("homegenie-base","581").GetTypes().Single(t=>t.Name=="GenieResponseContract").GetMethod("Normalize");
        Func<string,object,object> api=(route,body)=>{
            if(route.EndsWith("/Context.Policy"))return new JObject{["context"]=scope["context"],["profileKey"]="test"};
            if(route.EndsWith("/Prompt.Compose"))return Compose(JObject.FromObject(body));
            if(route.EndsWith("/Response.Normalize"))return contract.Invoke(null,new[]{body});
            throw new Exception("Unexpected API "+route);
        };
        const string request="Let me choose a dimmable light and create a compact widget with a dark translucent background.\nShow the light name and status above a horizontal row with a glowing amber bulb, brightness percentage and power button.\nAdd a brightness slider with small and large sun icons at the bottom.";
        var history=new JArray(new JObject{["role"]="user",["content"]=request},
            new JObject{["role"]="assistant",["content"]="4. Mood Light"},new JObject{["role"]="user",["content"]="4"});
        string Run(string profile,bool includeGraphics=true) {
            var turn=new Dictionary<string,object>{
                ["requestId"]="profiles",["token"]=System.Threading.CancellationToken.None,
                ["liveScope"]=(Func<bool,JObject>)(_=>scope)};
            if(profile!=null)turn["promptProfile"]=profile;
            var topics=new JArray("widgets.layout","widgets.bindings");
            if(includeGraphics)topics.Add("widgets.graphics");
            var parameters=new JObject{["kind"]="widget",["topics"]=topics};
            string prompt=null;
            Func<int,JArray,JArray,JObject> generate=(round,messages,functions)=>{
                prompt=(string)messages[0]["content"];
                Assert.That((string)messages[1]["content"],Is.EqualTo(request));
                return new JObject{["answer"]="{\"version\":1,\"kind\":\"reply\",\"explanation\":\"Done\"}"};
            };
            var result=(JObject)type.GetMethod("Author").Invoke(null,new object[]{scope,history,turn,generate,api,data,parameters,null,null,null});
            Assert.That((string)result["outcome"],Is.EqualTo("completed"));
            var usage=(JObject)result["metrics"]["promptUsage"][0];
            Assert.That((int)usage["systemChars"],Is.EqualTo(prompt.Length));
            Assert.That(((JObject)usage["sectionChars"]).Properties().Sum(p=>(int)p.Value),Is.EqualTo(prompt.Length));
            Assert.That((int)usage["sectionChars"]["permissions"],Is.GreaterThan(0));
            Assert.That(usage.ToString(),Does.Not.Contain("Mood Light"));
            TestContext.Out.WriteLine($"{profile ?? "default"} graphics={includeGraphics} {usage.ToString(Newtonsoft.Json.Formatting.None)}");
            Assert.That(prompt,Does.Contain("this.getBoundModule").And.Contain("Status.Level").And.Contain("Never auto-operate"));
            return prompt;
        }
        var standard=Run("standard");
        var reinforced=Run("reinforced");
        Assert.That(Run(null),Is.EqualTo(standard));
        Assert.That(standard,Does.Not.Contain("## Widget checks").And.Not.Contain("## Binding checks"));
        Assert.That(reinforced,Does.Contain("## Widget checks").And.Contain("## Layout checks").And.Contain("## Binding checks"));
        Assert.That(reinforced.Length,Is.GreaterThan(standard.Length));
        Assert.That(Run("standard",false).Length,Is.LessThan(standard.Length));
        Assert.That(Run("reinforced",false).Length,Is.LessThan(reinforced.Length));
    }

    [Test]
    public void SharedParameterCases()
    {
        var path = Environment.GetEnvironmentVariable("AI_GENIE_CONTRACT_CASES");
        if (string.IsNullOrWhiteSpace(path)) Assert.Ignore("Set AI_GENIE_CONTRACT_CASES to contracts/cases.json.");
        var fixture = JObject.Parse(File.ReadAllText(path));
        var values = (JObject)fixture["module"]["parameters"];
        var properties = new JArray(values.Properties().Select(pair => new JObject {
            ["Name"] = pair.Name
        }));
        var method = service.GetTypes().Single(t => t.Name == "AiGenieDiscovery").GetMethod("ReadResolvedParameter");
        Func<string, JObject> read = key => new JObject { ["key"] = key, ["present"] = true, ["value"] = values[key] };
        foreach (var row in fixture["cases"].Where(c => c["result"] != null))
        {
            var key = (string)row["args"]["parameter"];
            var got = (JObject)method.Invoke(null, new object[] { properties, key, read });
            foreach (var pair in ((JObject)row["result"]).Properties())
                Assert.That(JToken.DeepEquals(got[pair.Name], pair.Value), Is.True, row.ToString());
        }
    }

    [TestCase("ordinary")]
    [TestCase("feedback")]
    [TestCase("changedContext")]
    [TestCase("changedCapabilities")]
    [TestCase("explicitContext")]
    [TestCase("defaults")]
    [TestCase("correlated")]
    [TestCase("correlatedError")]
    public void SubmitUsesTheSelectedHistoryProfile(string scenario)
    {
        var storedContext = JObject.Parse("{'devices':true,'widgets':true,'automationPrograms':true}");
        var capabilities = JObject.Parse("{'deviceControl':true,'automation':true,'widgets':true}");
        var envelope = new JObject { ["version"]=1, ["message"]="ciao" };
        if (scenario=="explicitContext") envelope["context"]=new JObject { ["devices"]=false };
        if (scenario=="changedContext") storedContext["devices"]=false;
        if (scenario=="changedCapabilities") capabilities["widgets"]=false;
        var previousProfile = "context-v1:11100|cap-v1:111";
        string requestId=scenario.StartsWith("correlated")?Guid.NewGuid().ToString("N"):null;
        if(requestId!=null)envelope=new JObject{["requestId"]=requestId,["prompt"]=envelope};
        var savedIds=new List<string>();
        var feedback = scenario.StartsWith("changed") || scenario=="feedback"
            ? new JObject { ["contextProfileKey"]=previousProfile, ["sourceRequestId"]="source", ["eventId"]="event" } : null;
        var saved = new List<string>();
        string historyProfile=null;
        int generations=0;
        object Call(string route,object body) {
            if(route.EndsWith("Conversation.Get")) return JObject.Parse("{'Status':'Ok','messages':[]}");
            if(route.EndsWith("Context.Policy")) {
                var context=(JObject)((JObject)body)["context"];
                string flags=string.Concat(new[]{"devices","widgets","automationPrograms","dashboards","deepKnowledge"}
                    .Select(k=>(bool?)context[k]==true?"1":"0"));
                return new JObject{["profileKey"]="context-v1:"+flags,["context"]=context};
            }
            if(route.EndsWith("GetContext")) {
                historyProfile=(string)((JObject)body)["ContextProfileKey"];
                return new JObject{["contextProfileKey"]=historyProfile,["messages"]=new JArray()};
            }
            if(route.EndsWith("/Add")) {
                var entry=JObject.FromObject(body);
                saved.Add((string)entry["Message"]["role"]);
                savedIds.Add((string)entry["Metadata"]["requestId"]);
                return null;
            }
            if(route.EndsWith("Conversation.Tools.Run")) {
                var turn=(IDictionary<string,object>)body;
                Assert.That((string)((JArray)turn["messages"]).Single()["parts"][0]["text"],Is.EqualTo("ciao"));
                ++generations;
                if(requestId!=null)Assert.That(turn["requestId"],Is.EqualTo(requestId));
                if(scenario=="correlatedError")throw new InvalidOperationException("test failure");
                return new JObject{["answer"]="ciao!"};
            }
            throw new InvalidOperationException(route);
        }
        var lifetime=service.GetTypes().Single(t=>t.Name=="AiGeniePromptLifetime");
        var session=(IDictionary<string,object>)lifetime.GetMethod("Bind").Invoke(Activator.CreateInstance(lifetime),null);
        var input=new Dictionary<string,object>{
            ["exchange"]=(Func<JObject,System.Threading.CancellationToken,JObject>)((_,__)=>throw new InvalidOperationException()),
            ["begin"]=session["begin"], ["input"]=envelope, ["urlEncoded"]=false, ["feedback"]=feedback,
            ["setting"]=(Func<string,JToken>)(name=>scenario=="defaults"?null:name=="AI.Chat.Context"?storedContext:capabilities),
            ["storeId"]="933", ["format"]="generateContent", ["notify"]=(Action<JObject>)(_=>{})
        };
        var submit=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveSubmit").GetMethod("Run");
        var result=(JObject)submit.Invoke(null,new object[]{input,(Func<string,object,object>)Call});
        if(scenario.StartsWith("changed")) {
            Assert.That((string)result["state"],Is.EqualTo("rejected"));
            Assert.That(generations,Is.Zero);
            Assert.That(saved,Is.Empty);
        } else {
            if(scenario=="correlatedError")Assert.That((string)result["answer"],Does.Contain("test failure"));
            else Assert.That((string)result["answer"],Is.EqualTo("ciao!"));
            if(requestId!=null) {
                Assert.That(savedIds,Is.EqualTo(new[]{requestId,requestId}));
                var status=(Func<string,bool,object>)session["status"];
                Assert.That((string)JObject.FromObject(status(requestId,false))["state"],Is.EqualTo("completed"));
            }
            Assert.That(generations,Is.EqualTo(1));
            Assert.That(saved,Is.EqualTo(feedback==null?new[]{"user","model"}:new[]{"model"}));
            Assert.That(historyProfile,Is.EqualTo(scenario=="defaults"?"context-v1:10000|cap-v1:111":
                scenario=="explicitContext"?"context-v1:00000|cap-v1:111":previousProfile));
        }
    }

    [Test]
    public void LocalChatCanPrepareAHistoryProfileWithoutReadingInventory()
    {
        var type = service.GetTypes().Single(t => t.Name == "AiGenieContext");
        var selection = new JObject { ["devices"] = true, ["widgets"] = true, ["automationPrograms"] = true };
        var request = new JObject { ["version"] = 1, ["context"] = selection, ["message"] = "Example?",
            ["capabilities"] = new JObject { ["deviceControl"] = false, ["automation"] = true, ["widgets"] = true } };
        var calls = new System.Collections.Generic.List<string>();
        object Call(string route, object value)
        {
            calls.Add(route);
            return new JObject { ["profileKey"] = "test", ["context"] = selection.DeepClone() };
        }
        var result = (JObject)type.GetMethod("Profile").Invoke(null, new object[] { request, (Func<string,object,object>)Call });
        Assert.That(calls, Is.EqualTo(new[] { "System.Utility/ContextEngine/Context.Policy" }));
        Assert.That((string)result["profileKey"], Is.EqualTo("test|cap-v1:011"));
        Assert.That(result["context"], Is.EqualTo(selection));
    }

    [TestCase("", "A compact", "A compact")]
    [TestCase("requested.", "A compact", "requested.\n\nA compact")]
    [TestCase("requested.\n", "A compact", "requested.\n\nA compact")]
    [TestCase("requested.\n\n", "A compact", "requested.\n\nA compact")]
    [TestCase("requested.", "\n\nA compact", "requested.\n\nA compact")]
    [TestCase("requested.", "", "requested.")]
    public void LailamaSeparatesArtifactFromNarration(string intro,string artifact,string expected)
    {
        var type=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaTranscript");
        dynamic transcript=Activator.CreateInstance(type);
        transcript.Begin("demo",1L);
        transcript.Append(intro);
        string chunk=transcript.ArtifactText(artifact);
        int offset=transcript.Append(chunk);
        Assert.That(offset,Is.EqualTo(intro.Length));
        var snapshot=(JObject)transcript.Snapshot();
        Assert.That((string)snapshot["text"],Is.EqualTo(expected));
        Assert.That((int)snapshot["offset"],Is.EqualTo(expected.Length));
        Assert.That((string)transcript.Finish(),Is.EqualTo(expected));
    }

    [Test]
    public void QwenDirectWidgetCallIsScopedAndUsesNativeArguments()
    {
        var type=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        dynamic format=Activator.CreateInstance(type,"qwen-function","tool_call","tool_response","qwen4-no-think");
        var history=JArray.Parse(@"[{role:'user',content:'Find my temperature sensors and let me choose one. Create a compact weather station widget showing the sensor name.'},{role:'assistant',content:'1. **Multi Sensor**\n2. Thermostat\nWhich sensor?'},{role:'user',content:'1'}]");
        Assert.That((bool)format.WidgetRequest(history),Is.True);
        history.Last["content"]="3";
        Assert.That((bool)format.WidgetRequest(history),Is.False);
        foreach(string text in new[]{"Don't create a widget","Explain how to create a widget","Create a program for a widget","Create a prompt for a widget","1","Show an example","Crea un widget ma non adesso"}) {
            Assert.That((bool)format.WidgetRequest(new JArray(new JObject{["role"]="user",["content"]=text})),Is.False);
        }
        history.Last["content"]="Crea un widget per la temperatura";
        Assert.That((bool)format.WidgetRequest(history),Is.True);
        const string prefix="I'll create a compact weather station widget.\n\n";
        const string topics="[\"widgets.layout\",\"widgets.graphics\",\"widgets.bindings\"]";
        const string tag="<author_artifact>\n{\"kind\":\"widget\",\"topics\":"+topics+"}\n</author_artifact>";
        const string native="<tool_call><function=author_artifact>\n<parameter=kind>widget</parameter>\n<parameter=topics>"+topics+"</parameter>\n</function></tool_call>";
        string textOut=prefix+tag+"\nPerfect! I've created the widget.";
        dynamic stream=format.WidgetStream();
        var shown=new StringBuilder();
        foreach(char c in textOut)shown.Append((string)stream.Push(c.ToString()));
        Assert.That(shown.ToString()+(string)stream.Finish(),Is.EqualTo(prefix));
        JObject Reply(string text)=>new JObject{["answer"]=text,["assistant"]=new JObject{["content"]=text},["calls"]=new JArray()};
        var reply=Reply(textOut);
        Assert.That((bool)format.RecoverWidget(reply),Is.True);
        Assert.That(JToken.DeepEquals(reply["calls"],(JArray)format.Calls(native)),Is.True);
        Assert.That(reply.ToString(),Does.Not.Contain("Perfect!").And.Not.Contain("<author_artifact>"));
        Assert.That((bool)format.RecoverWidget(Reply("<api_call>off</api_call>")),Is.False);
        foreach(string bad in new[]{tag+tag,tag+native,"quoted: "+tag,tag.Replace("widget\"","program\""),
            tag.Replace("widget\"","composite\""),tag.Replace("topics","request"),tag.Replace("topics","kind"),
            tag.Replace(topics,"123"),tag.Replace("</author_artifact>",""),tag+"<api_call>on</api_call>"})
            Assert.Throws<FormatException>(()=>{format.RecoverWidget(Reply(bad));});
    }


    [Test]
    public void QwenAlternateBatchUsesNativeArgumentsAndNeverStreamsMarkup()
    {
        var type=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        dynamic format=Activator.CreateInstance(type,"qwen-function","tool_call","tool_response","qwen4-no-think");
        const string prefix="Perfect! I'll create a compact weather station widget using your Multi Sensor from HomeAutomation.Demo/1. Let me build this custom design with all your specifications.\n\n";
        const string topics="[\"widgets.layout\", \"widgets.graphics\", \"widgets.bindings\"]";
        const string invoke="<invoke name=\"author_artifact\">\n<parameter name=\"kind\">widget</parameter>\n<parameter name=\"topics\">"+topics+"</parameter>\n</invoke>";
        const string batch="<function_calls>\n"+invoke+"\n</function_calls>\n";
        const string native="<tool_call><function=author_artifact>\n<parameter=kind>widget</parameter>\n<parameter=topics>"+topics+"</parameter>\n</function></tool_call>";
        JArray Parse(string text)=>(JArray)format.Calls(text);
        Assert.That(JToken.DeepEquals(Parse(prefix+batch),Parse(native)),Is.True);
        Assert.That(Parse(batch.Replace(invoke,invoke+invoke)).Count,Is.EqualTo(2));
        Assert.That(Parse("Temperature < 20"),Is.Empty);
        string Stream(string text) {
            dynamic stream=format.StartStream();
            var shown=new StringBuilder();
            foreach(char c in text)shown.Append((string)stream.Push(c.ToString()));
            return shown.ToString()+(string)stream.Finish();
        }
        foreach(string text in new[]{batch,native,invoke,batch.Substring(0,20),"<function_cal",batch.Replace("widget","a & b"),
            batch.Replace("topics","kind"),batch.Replace("widget","<nested/>"),batch+"trailing",batch+native,native+batch,
            batch.Replace(invoke,invoke+"<invoke/>"),"<function_calls/>","<tool_call><function=broken>"}) {
            Assert.That(Stream(prefix+text),Is.EqualTo(prefix));
            if(text!=batch && text!=native)Assert.Catch<FormatException>(()=>Parse(prefix+text));
        }
        Assert.That(Stream("Value < 2"),Is.EqualTo("Value < 2"));
        Assert.Catch<FormatException>(()=>Parse(batch.Replace(invoke,string.Concat(Enumerable.Repeat(invoke,11)))));
        var history=new JArray();
        int attempts=0;
        Func<JArray,JObject> generate=h=>{
            attempts++;
            if(attempts==2)Assert.That((string)h.Last["content"],Does.Contain("Never repeat"));
            return new JObject{["calls"]=Parse(invoke)};
        };
        Assert.Throws<TargetInvocationException>(()=>type.GetMethod("WithCallLimitRetry").Invoke(null,new object[]{history,generate}));
        Assert.That(attempts,Is.EqualTo(2));
        Assert.That(history.Count,Is.Zero);
        attempts=0;
        Func<JArray,JObject> repair=h=>new JObject{["calls"]=Parse(++attempts==1 ? invoke : native)};
        var fixedReply=(JObject)type.GetMethod("WithCallLimitRetry").Invoke(null,new object[]{history,repair});
        Assert.That(JToken.DeepEquals(fixedReply["calls"],Parse(batch)),Is.True);
        Assert.That(attempts,Is.EqualTo(2));
    }

    [Test]
    public void MiniCpmAndJsonToolCallsReachTheSameHandler()
    {
        var program=Compile("homegenie-ml-ai","940");
        var format=program.GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        var tools=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var xml=Activator.CreateInstance(format,"minicpm5-xml","tool_call","tool_response");
        var json=Activator.CreateInstance(format,"tool_call","tool_response");
        const string call="<function name=\"search_modules_by_type\"><param name=\"type\">thermostat</param></function>";
        const string jsonCall="<tool_call>{\"name\":\"search_modules_by_type\",\"arguments\":{\"type\":\"thermostat\"}}</tool_call>";
        JArray Calls(object wire,string text)=>(JArray)format.GetMethod("Calls").Invoke(wire,new object[]{text});
        Assert.That(JToken.DeepEquals(Calls(xml,call),Calls(json,jsonCall)),Is.True);
        var qwen=Activator.CreateInstance(format,"qwen-function","tool_call","tool_response");
        const string qwenCall="<tool_call><function=list_schedule_occurrences>\n<parameter=date>\ntomorrow\n</parameter>\n</function></tool_call>";
        foreach(var (wire,fragment) in new[]{(xml,call),(json,jsonCall),(qwen,qwenCall)}) {
            Assert.That(Calls(wire,string.Concat(Enumerable.Repeat(fragment,10))).Count,Is.EqualTo(10));
            var limit=Assert.Throws<TargetInvocationException>(()=>Calls(wire,string.Concat(Enumerable.Repeat(fragment,11)))).InnerException;
            Assert.That(limit.Message,Does.Contain("Maximum 10").And.Contain("No calls"));
        }
        var original=JArray.Parse("[{role:'user',content:'agenda'}]");
        int tries=0;
        Func<JArray,JObject> retry=history=>{
            tries++;
            if(tries==1)throw (Exception)Activator.CreateInstance(format.GetNestedType("TooManyCallsException"));
            Assert.That((string)history.Last["content"],Does.Contain("Maximum 10"));
            return new JObject();
        };
        format.GetMethod("WithCallLimitRetry").Invoke(null,new object[]{original,retry});
        Assert.That(tries,Is.EqualTo(2));
        Assert.That(original.Count,Is.EqualTo(1));
        Func<JArray,JObject> overflow=history=>{
            tries++;
            throw (Exception)Activator.CreateInstance(format.GetNestedType("TooManyCallsException"));
        };
        Assert.Throws<TargetInvocationException>(()=>format.GetMethod("WithCallLimitRetry").Invoke(null,new object[]{original,overflow}));
        Assert.That(tries,Is.EqualTo(4));
        Func<string,string,JObject> list=(t,g)=>new JObject{["requested"]=t,["group"]=g};
        var result=(JObject)tools.GetMethod("Dispatch").Invoke(null,new object[]{Calls(xml,call)[0],null,null,list,null,null,null,null,null});
        Assert.That((string)result["requested"],Is.EqualTo("thermostat"));
        var two=Calls(xml,call+"\n<function name=\"search_knowledge\"><param name=\"query\"><![CDATA[A & B </function>]]></param></function>");
        Assert.That((string)two[1]["arguments"]["query"],Is.EqualTo("A & B </function>"));
        Assert.Throws<TargetInvocationException>(()=>Calls(xml,call+"<function"));
        var stream=format.GetMethod("StartStream").Invoke(xml,null);
        var shown=new StringBuilder();
        foreach(char ch in "<think>test</think>\n"+call)
            shown.Append(stream.GetType().GetMethod("Push").Invoke(stream,new object[]{ch.ToString()}));
        shown.Append(stream.GetType().GetMethod("Finish").Invoke(stream,null));
        Assert.That(shown.ToString(),Is.EqualTo("<think>test</think>\n"));
        stream=format.GetMethod("StartStream").Invoke(xml,null);
        shown.Clear();
        foreach(char ch in "Fatto.<memory>[{\"name\":\"desk\",\"device\":\"Hue/1\"}]</memory>")
            shown.Append(stream.GetType().GetMethod("Push").Invoke(stream,new object[]{ch.ToString()}));
        shown.Append(stream.GetType().GetMethod("Finish").Invoke(stream,null));
        Assert.That(shown.ToString(),Is.EqualTo("Fatto."));
        var messages=JArray.Parse("[{role:'system',content:'HomeGenie'},{role:'user',content:'Temperature?'}]");
        messages.Add(new JObject{["role"]="assistant",["content"]=call});
        messages.Add(new JObject{["role"]="tool",["content"]=result.ToString()});
        var prompt=(string)format.GetMethod("Render", new[] { typeof(JArray), typeof(JArray) }).Invoke(xml,new object[]{messages,new JArray()});
        Assert.That(prompt,Does.StartWith("<s><|im_start|>system").And.Contain(call+"<|im_end|>\n<|im_start|>user\n<tool_response>").And.EndWith("<|im_start|>assistant\n"));
    }

    [Test]
    public void LocalDeviceReceiptsAreSavedInMessageOrderForYot()
    {
        JObject saved=null;
        Func<string,object,object> write=(route,payload)=>{
            Assert.That(route,Is.EqualTo("System.Utility/ChatHistory/Add"));
            saved=JObject.FromObject(payload);
            return null;
        };
        var turnType=service.GetTypes().Single(t=>t.Name=="AiGenieTurn");
        var turn=Activator.CreateInstance(turnType,write,"940",true,true);
        var bound=turnType.GetMethod("Bind").Invoke(turn,null);
        dynamic api=new System.Dynamic.ExpandoObject();
        api.Call=(Func<string,object,object>)((route,payload)=>bound);
        var type=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="ChatRequestMetrics");
        var metrics=Activator.CreateInstance(type,(object)api,"940");
        var receipts=type.GetMethod("AddActionResults");
        receipts.Invoke(metrics,new object[]{null});
        var empty=(JObject)turnType.GetMethod("Snapshot").Invoke(turn,new object[]{"completed"});
        Assert.That(empty["actions"].Type,Is.EqualTo(JTokenType.Null));
        var first=JArray.Parse("[{Index:0,ActionId:'a:0',Command:'Hue/1/Control.On',State:'completed',Success:true}]");
        var next=JArray.Parse("[{Index:0,ActionId:'b:0',Command:'Hue/1/Control.Off',State:'failed',Success:false,Error:'offline'}]");
        receipts.Invoke(metrics,new object[]{first});
        receipts.Invoke(metrics,new object[]{next});
        type.GetMethod("SaveReply").Invoke(metrics,new object[]{new {role="model",parts=new[]{new {text="Done"}}},"completed"});
        var actions=(JArray)saved["Metadata"]["actions"];
        Assert.That(actions.Values<int>("Index"),Is.EqualTo(new[]{0,1}));
        Assert.That(actions[0],Is.EqualTo(first[0]));
        var expected=(JObject)next[0].DeepClone();
        expected["Index"]=1;
        Assert.That(actions[1],Is.EqualTo(expected));
        Assert.That((int)next[0]["Index"],Is.Zero);
        Assert.That((string)saved["Message"]["parts"][0]["text"],Is.EqualTo("Done"));
    }

    [TestCase("Hue/1/Control.On")]
    [TestCase("Hue/1/Control.On/once-in/600")]
    [TestCase("Hue/1/Control.Off/once-at/2099-12-21T14:13")]
    [TestCase("HomeAutomation.HomeGenie/Config/Modules.ParameterSet/Hue/1/HomeGenie.SmartLights.SwitchOffTimeout/30")]
    [TestCase("Hue/1/Control.On",true)]
    [TestCase("Hue/1/Control.Level/35",true)]
    public void LocalDeviceToolUsesSharedDispatcherAndReturnsItsReceipt(string route,bool split=false)
    {
        var local=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var device=service.GetTypes().Single(t=>t.Name=="AiGenieDeviceActions").GetMethod("Dispatch");
        var normalize=Compile("homegenie-base","581").GetTypes().Single(t=>t.Name=="GenieResponseContract").GetMethod("Normalize");
        var settings=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json")));
        JArray Tools(bool share,bool control)=>(JArray)local.GetMethod("Definitions").Invoke(null,new object[]{settings,share,false,control});
        string ReadHelp()=>Tools(true,false).Single(f=>(string)f["function"]["name"]=="read_parameter")["function"]["description"].ToString();
        var readHelp=ReadHelp();
        Assert.That(readHelp,Does.EndWith("Light/switch state and brightness → Status.Level"));
        settings["tools"]["read_parameter"]["description"]=readHelp;
        Assert.That(ReadHelp(),Is.EqualTo(readHelp));
        string Help()=>Tools(true,true).Single(f=>(string)f["function"]["name"]=="api_call")["function"]["description"].ToString();
        Assert.That(Help(),Does.Contain("search_modules first").And.Contain("full domain/address"));
        Assert.That(Help(),Does.Contain("hue,saturation,brightness").And.Contain("preserve Status.Level as B").And.Contain("Control.ColorHsb/0,1,0.5"));
        Assert.That(Help(),Does.Contain("One-time: Devices + Device control only").And.Contain("Recurring schedules require Automation"));
        Assert.That(Help(),Does.Contain("/once-in/600").And.Contain("/once-at/").And.Not.Contain("Immediate device action."));
        settings["tools"]["api_call"]["description"]="Immediate device action. Verified ID. Standard commands need no lookup. Color + brightness → ColorHsb only.";
        Assert.That(Help(),Does.Contain("/once-in/600").And.Not.Contain("Immediate device action."));
        settings["tools"]["api_call"]["description"]="Custom device rules.";
        Assert.That(Help(),Does.StartWith("Custom device rules.").And.Contain("search_modules first").And.Contain("/once-in/600"));
        Assert.That(Tools(true,true).Select(f=>(string)f["function"]["name"]),Does.Contain("api_call"));
        Assert.That(Tools(true,false).Select(f=>(string)f["function"]["name"]),Does.Contain("read_parameter").And.Not.Contain("api_call"));
        Assert.That(Tools(false,true).Select(f=>(string)f["function"]["name"]),Does.Not.Contain("api_call"));

        var scope=JObject.Parse("{context:{devices:true},capabilities:{deviceControl:true}}");
        const string id="test-2";
        int requests=0,executions=0;
        bool success=true;
        Func<string,object,object> executor=(endpoint,payload)=>{
            if(endpoint=="System.Utility/ActionExecutor/Response.Normalize")
                return normalize.Invoke(null,new object[]{payload});
            Assert.That(endpoint,Is.EqualTo("System.Utility/ActionExecutor/Execute"));
            var envelope=JObject.Parse((string)payload);
            Assert.That((string)envelope["requestId"],Is.EqualTo(id));
            Assert.That((string)envelope["response"],Is.EqualTo("```api-call\n"+route+"\n```"));
            executions++;
            return new JArray(new JObject{["RequestId"]=id,["Index"]=0,["Command"]=route,["Success"]=success});
        };
        Func<string,JObject,JObject> bridge=(endpoint,request)=>{
            Assert.That(endpoint,Is.EqualTo("System.Utility/AiGenie/Device.Execute"));
            requests++;
            Func<string,string,bool> exists=(domain,address)=>domain=="Hue" && address=="1";
            return (JObject)device.Invoke(null,new object[]{request,executor,exists});
        };
        Func<string,JObject> execute=command=>(JObject)local.GetMethod("ExecuteDevice").Invoke(null,new object[]{command,id,DateTime.UtcNow,scope,bridge});
        var args=split?new JObject{["id"]="Hue/1",["command"]=route.Substring("Hue/1/".Length)}:new JObject{["command"]=route};
        var call=new JObject{["name"]="api_call",["arguments"]=args};
        JObject Run()=>(JObject)local.GetMethod("Dispatch").Invoke(null,new object[]{call,null,null,null,null,null,execute,null,null});
        Assert.That((string)Run()["outcome"],Is.EqualTo("completed"));
        success=false;
        var failure=Run();
        Assert.That((string)failure["outcome"],Is.EqualTo("error"));
        Assert.That((bool)failure["results"][0]["Success"],Is.False);
        scope["capabilities"]["deviceControl"]=false;
        Assert.Throws<TargetInvocationException>(()=>Run());
        scope["capabilities"]["deviceControl"]=true;
        scope["context"]["devices"]=false;
        Assert.Throws<TargetInvocationException>(()=>Run());
        Assert.That(requests,Is.EqualTo(2));
        Assert.That(executions,Is.EqualTo(2));
    }

    [Test]
    public void LocalChatKeepsRoundReasoningWithToolResultsUntilTheNextUserRequest()
    {
        var type=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        var format=Activator.CreateInstance(type,"tool_call","tool_response");
        object Wire(string method,params object[] args)=>type.GetMethod(method, args.Select(a => a.GetType()).ToArray()).Invoke(format,args);
        var messages=JArray.Parse("[{role:'system',content:'HomeGenie'},{role:'user',content:'Temperature?'}]");
        const string thought="<think>test marker <tool_call>example</tool_call></think>";
        const string call="<tool_call>{\"name\":\"search_parameter\",\"arguments\":{\"terms\":\"temperature\",\"module_id\":\"HG/1\"}}</tool_call>";
        string round=(string)Wire("RoundText",thought+"\n"+call+"<|im_end|>");
        string dispatch=(string)Wire("AnswerText",round);
        Assert.That(dispatch,Is.EqualTo(call));
        Assert.That(((JArray)Wire("Calls",dispatch)).Count,Is.EqualTo(1));
        messages.Add(new JObject{["role"]="assistant",["content"]=round});
        messages.Add(new JObject{["role"]="tool",["content"]="Sensor.Temperature"});
        string prompt=(string)Wire("Render",messages,new JArray());
        Assert.That(prompt,Does.Contain(thought+"\n"+call+"<|im_end|>\n<|im_start|>user\n<tool_response>\nSensor.Temperature"));
        Assert.That((string)Wire("AnswerText",thought+"19.54"),Is.EqualTo("19.54"));
    }

    [Test]
    public void LocalChatReadsEditedWordingAtTheNextTurn()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        object Run(string method,params object[] args)=>type.GetMethod(method).Invoke(null,args);
        var folder=Directory.CreateTempSubdirectory();
        try {
            string path=Path.Combine(folder.FullName,"chat_prompt.json");
            File.Copy(Path.Combine(data,"programs","940","chat_prompt.json"),path);
            var first=(JObject)Run("LoadPrompt",folder.FullName);
            var edit=(JObject)first.DeepClone();
            edit["instructions"]="Updated chat rules.";
            edit["tools"]["search_knowledge"]["description"]="Updated KB description.";
            File.WriteAllText(path,edit.ToString());
            var next=(JObject)Run("LoadPrompt",folder.FullName);
            Assert.That((string)Run("SystemMessage",first,true),Does.Not.Contain("Updated chat rules."));
            Assert.That((string)Run("SystemMessage",next,true),Does.Contain("Updated chat rules."));
            var kb=((JArray)Run("Definitions",next,false,false,false)).Single()["function"];
            Assert.That((string)kb["description"],Is.EqualTo("Updated KB description."));
            Assert.That((string)kb["name"],Is.EqualTo("search_knowledge"));
        } finally {folder.Delete(true);}
    }

    [Test]
    public void LocalChatResolvesExactNamesBeforeDottedSuffixes()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieDiscovery");
        var schema=new JArray();
        void Add(string name,string type="") =>
            schema.Add(new JObject{["Name"]=name,["FieldType"]=type});
        string[] Search(string key) => ((JObject)type.GetMethod("SearchParameters").Invoke(null,new object[]{schema,key}))["matches"].Values<string>().ToArray();
        var reads=new System.Collections.Generic.List<string>();
        Func<string,JObject> read=name=>{reads.Add(name);return new JObject{["key"]=name,["present"]=true};};
        JObject Read(string key) => (JObject)type.GetMethod("ReadResolvedParameter").Invoke(null,new object[]{schema,key,read});
        Add("Sensor.Temperature");
        Add("Sensor.TargetTemperature");
        Add("Custom.Temperature","password");
        Add("ConfigureOptions.Temperature");
        Add("外気.温度");
        Add("Custom.AccessTokenCount");
        Assert.That(Search("温度"),Is.EqualTo(new[]{"外気.温度"}));
        Assert.That(Search("AccessTokenCount"),Is.EqualTo(new[]{"Custom.AccessTokenCount"}));
        Assert.That(Search("temperature"),Is.EqualTo(new[]{"Sensor.Temperature"}));
        Assert.That((string)Read("Temperature")["key"],Is.EqualTo("Sensor.Temperature"));
        Add("Outdoor.Temperature");
        var ambiguous=Read("Temperature");
        Assert.That((string)ambiguous["status"],Is.EqualTo("ambiguous"));
        Assert.That(ambiguous["matches"].Values<string>(),Is.EquivalentTo(new[]{"Outdoor.Temperature","Sensor.Temperature"}));
        Assert.That(Search("Temperature"),Is.EqualTo(ambiguous["matches"].Values<string>()));
        Assert.That((bool)Read("Temperatur")["present"],Is.False);
        Assert.That(reads,Is.EqualTo(new[]{"Sensor.Temperature"}));
        Add("Temperature");
        Assert.That((string)Read("temperature")["key"],Is.EqualTo("Temperature"));
        Assert.That(Search("Temperature"),Is.EqualTo(new[]{"Temperature"}));
    }

    [Test]
    public void LocalChatDeclaresReadOnlyToolsAndReturnsResultsUsingItsToolTemplate()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        object Run(string method,params object[] args)=>type.GetMethod(method).Invoke(null,args);
        var format=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        var wire=Activator.CreateInstance(format,"tool_call","tool_response");
        object Wire(string method,params object[] args)=>format.GetMethod(method, args.Select(a => a.GetType()).ToArray()).Invoke(wire,args);
        var promptSettings=(JObject)Run("LoadPrompt",Path.Combine(data,"programs","940"));
        foreach (bool shareDevices in new[]{true,false}) {
            string instruction=(string)Run("SystemMessage",promptSettings,shareDevices);
            var prompt=(string)Wire("Render",new JArray(Run("Message","system",instruction)),Run("Definitions",promptSettings,shareDevices,true,false));
            Assert.That(prompt,Does.Contain((string)promptSettings["instructions"]).And.Contain("\"name\":\"search_knowledge\""));
            Assert.That(prompt.Contains("\"name\":\"get_system_snapshot\""),Is.EqualTo(shareDevices));
            Assert.That(prompt.Contains("\"name\":\"read_parameter\""),Is.EqualTo(shareDevices));
        }
        var definitions=(JArray)Run("Definitions",promptSettings,true,true,false);
        Assert.That(definitions.Select(d=>(string)d["function"]["name"]),Is.EqualTo(new[]{"search_modules_by_type","search_modules","search_parameter","read_parameter","search_knowledge","list_module_features","list_groups","get_system_snapshot"}));
        Assert.That((string)definitions.First["function"]["description"],Does.Contain("get_system_snapshot").And.Contain("fields"));
        var parameterTool=definitions.Single(d=>(string)d["function"]["name"]=="search_parameter")["function"]["parameters"];
        Assert.That(parameterTool["required"].Values<string>(),Is.EqualTo(new[]{"id"}));
        var readSchema=definitions.Single(d=>(string)d["function"]["name"]=="read_parameter")["function"]["parameters"];
        Assert.That(readSchema["required"].Values<string>(),Is.EqualTo(new[]{"id","parameter"}));
        Assert.That(readSchema["properties"]["module_id"],Is.Null);
        Assert.That(parameterTool["properties"]["module_id"],Is.Null);
        var parameters=definitions.First["function"]["parameters"];
        Assert.That(parameters["required"].Values<string>(),Is.EqualTo(new[]{"type"}));
        Assert.That(parameters["properties"]["type"]["enum"],Is.Null);
        Assert.That((string)parameters["properties"]["type"]["description"],Does.Contain("temperature").And.Contain("scene"));
        Assert.That((string)((JArray)Run("Definitions",promptSettings,true,false,false)).First["function"]["parameters"]["properties"]["type"]["description"],
            Does.Not.Contain("scene").And.Not.Contain("program"));
        var messages=new JArray(JObject.Parse("{role:'system',content:'HomeGenie'}"),JObject.Parse("{role:'user',content:'La luce è accesa?'}"));
        string Render()=>(string)Wire("Render",messages,definitions);
        Assert.That(Render(),Does.Contain("<tools>").And.Contain("La luce è accesa?").And.Not.Contain("HG_WORKSPACE").And.Not.Contain("Desk Lamp"));
        var calls=(JArray)Wire("Calls","<tool_call>\n{\"name\":\"search_modules\",\"arguments\":{\"terms\":\"lamp\"}}\n</tool_call>");
        Func<string,JObject> search=terms=>new JObject{["name"]="Desk Lamp",["id"]="Hue/1"};
        Func<string,string,JObject> read=(id,key)=>new JObject{["value"]=id=="Hue/1" && key=="Status.Level"?0:1};
        Func<string,string,JObject> list=(t,g)=>new JObject{["requested"]=t,["group"]=g};
        Func<string,string,JObject> discoverParameters=(id,terms)=>new JObject{["id"]=id,["terms"]=terms};
        Func<string,JObject> knowledge=query=>new JObject{["received"]=query};
        var docsOnly=(JArray)Run("Definitions",promptSettings,false,false,false);
        Assert.That(docsOnly.Select(d=>(string)d["function"]["name"]),Is.EqualTo(new[]{"search_knowledge"}));
        JObject Discover(string name,string args)=>(JObject)Run("Dispatch",new JObject{["name"]=name,["arguments"]=JObject.Parse(args)},search,read,list,discoverParameters,knowledge,null,null,null);
        Assert.Throws<TargetInvocationException>(()=>Discover("get_system_snapshot","{id:'Hue/1'}"));
        Assert.Throws<TargetInvocationException>(()=>Discover("list_groups","{group:'Home'}"));
        var kbSchema=docsOnly.Single()["function"]["parameters"];
        Assert.That(((JObject)kbSchema["properties"]).Properties().Select(p=>p.Name),Is.EqualTo(new[]{"query"}));
        Assert.That(kbSchema["required"],Is.Null);
        Assert.That((string)Discover("search_knowledge","{}")["received"],Is.Null);
        Assert.That((string)Discover("search_knowledge","{query:''}")["received"],Is.Null);
        Assert.That((string)Discover("search_knowledge","{query:' silent update '}")["received"],Is.EqualTo("silent update"));
        foreach(var invalid in new[]{"{offset:12}","{topic:'x',terms:'y'}","{query:'x',offset:0}","{query:[]}"})
            Assert.Throws<TargetInvocationException>(()=>Discover("search_knowledge",invalid));
        Assert.That((string)Discover("search_parameter","{module_id:'Thermostat/1'}")["terms"],Is.Null);
        Assert.That((string)Discover("search_parameter","{module_id:'Thermostat/1',terms:'temperature'}")["terms"],Is.EqualTo("temperature"));
        Assert.That((string)Discover("search_parameter","{id:'Thermostat/1',terms:'temperature'}")["id"],Is.EqualTo("Thermostat/1"));
        Assert.That((int)Discover("read_parameter","{id:'Hue/1',parameter:'Status.Level'}")["value"],Is.Zero);
        Assert.Throws<TargetInvocationException>(()=>Discover("search_parameter","{id:'Hue/1',module_id:'Other/1'}"));
        Assert.Throws<TargetInvocationException>(()=>Discover("search_parameter","{module_id:'Thermostat/1',other:'x'}"));
        Assert.Throws<TargetInvocationException>(()=>Discover("list_parameters","{module_id:'Thermostat/1'}"));
        var schema=JArray.Parse(@"[{Name:'Sensor.Temperature'},{Name:'Thermostat.Mode'},
            {Name:'Secret.Temperature',FieldType:'password'}]");
        var discover=type.Assembly.GetTypes().Single(t=>t.Name=="AiGenieDiscovery").GetMethod("SearchParameters");
        JObject FindNames(string terms)=>(JObject)discover.Invoke(null,new object[]{schema,terms});
        var all=FindNames(null);
        Assert.That(all["available"].Values<string>(),Is.EqualTo(new[]{"Sensor.Temperature","Thermostat.Mode"}));
        var filtered=FindNames("current temperature");
        Assert.That(filtered["matches"].Values<string>(),Is.EqualTo(new[]{"Sensor.Temperature"}));
        Assert.That(filtered.ContainsKey("available"),Is.False);
        var fallback=FindNames("Voltage");
        Assert.That((JArray)fallback["matches"],Is.Empty);
        Assert.That(JToken.DeepEquals(fallback["available"],all["available"]),Is.True);
        Assert.That(fallback.ContainsKey("notes"),Is.False);
        schema.Add(JObject.Parse("{Name:'Status.Level'}"));
        var levelNotes=(JArray)FindNames("Status.Level")["notes"];
        Assert.That(levelNotes.Values<string>().Single(),Does.Contain("0 to 1").And.Contain("above 0 means on"));
        Assert.That(FindNames(null)["notes"],Is.EqualTo(levelNotes));
        Assert.That(FindNames("Voltage")["notes"],Is.EqualTo(levelNotes));
        schema.Add(JObject.Parse("{Name:'Status.ColorHsb'}"));
        var colorNotes=(JArray)FindNames("ColorHsb")["notes"];
        Assert.That(colorNotes.Values<string>().Single(),Does.Contain("third").And.Contain("0 to 1"));
        Assert.That(FindNames(null)["notes"].Values<string>(),Is.EquivalentTo(levelNotes.Concat(colorNotes).Values<string>()));
        Assert.That(FindNames("Temperature").ContainsKey("notes"),Is.False);
        var discovery=discover.DeclaringType;
        Func<string,JObject> readLevel=name=>new JObject{["key"]=name,["value"]="0.74"};
        var readResult=(JObject)discovery.GetMethod("ReadResolvedParameter").Invoke(null,new object[]{schema,"Level",readLevel});
        Assert.That(readResult["notes"],Is.EqualTo(levelNotes));
        Assert.That((string)readResult["value"],Is.EqualTo("0.74"));
        var modulePage=(JObject)discovery.GetMethod("WithParameterNotes").Invoke(null,new object[]{
            new JObject(),new[]{"Status.Level","Status.ColorHsb","Status.Level","Status.MemoryLevel"}});
        Assert.That(modulePage["notes"],Is.EqualTo(new JArray(levelNotes[0],colorNotes[0])));
        var hit=(JObject)Run("Dispatch",calls[0],search,read,list,discoverParameters,knowledge,null,null,null);
        messages.Add(Run("Message","tool",hit.ToString()));
        Assert.That(Render(),Does.Contain("<tool_response>").And.Contain("Desk Lamp"));
        var next=(JArray)Wire("Calls","<tool_call>{\"name\":\"read_parameter\",\"arguments\":{\"module_id\":\"Hue/1\",\"parameter\":\"Status.Level\"}}</tool_call>");
        Assert.That((int)((JObject)Run("Dispatch",next[0],search,read,list,discoverParameters,knowledge,null,null,null))["value"],Is.Zero);
        JObject ListWith(string args)=>(JObject)Run("Dispatch",new JObject{["name"]="search_modules_by_type",["arguments"]=JObject.Parse(args)},search,read,list,discoverParameters,knowledge,null,null,null);
        Assert.That((string)ListWith("{type:'light',group:'Studio'}")["group"],Is.EqualTo("Studio"));
        Assert.Throws<TargetInvocationException>(()=>ListWith("{type:'light',room:'Studio'}"));
        Assert.Throws<TargetInvocationException>(()=>ListWith("{type:'light',group:' '}"));
        Assert.That((string)ListWith("{type:'Sensor.Temperature'}")["requested"],Is.EqualTo("sensor.temperature"));
        Assert.That((string)ListWith("{type:'PROGRAM'}")["requested"],Is.EqualTo("program"));
        Assert.That((string)ListWith("{type:'scene'}")["requested"],Is.EqualTo("scene"));
        foreach(var invalid in new[]{"{}","{type:'*'}","{type:'switch,sensor'}","{type:1}","{type:'color',limit:4}"})
            Assert.Throws<TargetInvocationException>(()=>ListWith(invalid));
        Assert.Throws<TargetInvocationException>(()=>Wire("Calls","<tool_call>{"));
        Assert.Throws<TargetInvocationException>(()=>Run("Dispatch",JObject.Parse("{name:'Control.On',arguments:{}}"),search,read,list,discoverParameters,knowledge,null,null,null));
        Assert.That((string)Wire("Render",messages,new JArray()),Does.Not.Contain("<tools>"));
        var alternate=Activator.CreateInstance(format,"invoke","result");
        string alternatePrompt=(string)format.GetMethod("Render", new[] { typeof(JArray), typeof(JArray) }).Invoke(alternate,new object[]{messages,definitions});
        Assert.That(alternatePrompt,Does.Contain("<invoke>").And.Contain("<result>").And.Not.Contain("<tool_call>"));
        var alternateCall="<invoke>{\"name\":\"search_modules\",\"arguments\":{\"terms\":\"lamp\"}}</invoke>";
        Assert.That(JToken.DeepEquals(calls,(JArray)format.GetMethod("Calls").Invoke(alternate,new object[]{alternateCall})),Is.True);
        Assert.That((string)Wire("AnswerText","<think>notes</think>No."),Is.EqualTo("No."));
        const string thoughts="<think>example <invoke> inside thoughts</think>";
        string raw=thoughts+"Checking."+alternateCall;
        for(int width=1;width<=raw.Length;width++) {
            dynamic stream=format.GetMethod("StartStream").Invoke(alternate,null);
            var display=new StringBuilder();
            for(int i=0;i<raw.Length;i+=width)
                display.Append((string)stream.Push(raw.Substring(i,Math.Min(width,raw.Length-i))));
            display.Append((string)stream.Finish());
            Assert.That(display.ToString(),Is.EqualTo(thoughts+"Checking."));
        }
        dynamic finalRound=format.GetMethod("StartStream").Invoke(alternate,null);
        Assert.That((string)finalRound.Push("<think>second"),Is.EqualTo("<think>second"));
        Assert.That((string)finalRound.Push(" step</think>Answer<|im_"),Is.EqualTo(" step</think>Answer"));
        Assert.That((string)finalRound.Push("end|>"),Is.Empty);
        Assert.That((string)finalRound.Finish(),Is.Empty);
    }


    [Test]
    public void DeviceLookupRanksTypesThenPublicSegmentsBeforeSubstringFallback()
    {
        var tools=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var catalog=JArray.Parse(@"[
          {Name:'A',Domain:'D',Address:'1',DeviceType:'Thermostat',Properties:[
            {Name:'Sensor.Temperature'},{Name:'Sensor.Humidity'},{Name:'Sensor.Humidity'},
            {Name:'Secret.PasswordField',FieldType:'password:masked'},{Name:'ConfigureOptions.HiddenField'}]},
          {Name:'Z',Domain:'D',Address:'2',DeviceType:'Sensor',Properties:[{Name:'Sensor.Temperature',Value:'secretvalue'}]},
          {Name:'B',Domain:'D',Address:'3',DeviceType:'Switch',Properties:[{Name:'MySensor.TemperatureMax'}]},
          {Name:'Program',Domain:'HG',Address:'4',DeviceType:'Program',Properties:[{Name:'Sensor.Temperature'}]},
          {Name:'C',Domain:'D',Address:'5',DeviceType:'Color'},
          {Name:'X',Domain:'D',Address:'6',DeviceType:'Light'}
        ]").ToObject<HomeGenie.Data.Module[]>();
        Func<string,JArray> schema=id=>null;
        JArray Rows(string key)=>(JArray)((JObject)tools.GetMethod("Inventory").Invoke(null,
            new object[]{key,catalog,Enumerable.Empty<JObject>(),schema}))["modules"];
        Assert.That(Rows("sensor").Values<string>("id"),Is.EqualTo(new[]{"D/2","D/1"}));
        Assert.That(Rows("light").Values<string>("id"),Is.EqualTo(new[]{"D/6","D/5"}));
        Assert.That(Rows("temperature").Values<string>("id"),Is.EqualTo(new[]{"D/1","D/2"}));
        Assert.That(Rows("sensor.temperature").Count,Is.EqualTo(2));
        Assert.That(Rows("humidity").Single()["matchedParameters"].Values<string>(),Is.EqualTo(new[]{"Sensor.Humidity"}));
        Assert.That(Rows("emper").Count,Is.EqualTo(3));
        foreach(var term in new[]{"hiddenfield","passwordfield","secretvalue"})Assert.That(Rows(term),Is.Empty);
    }

    [Test]
    public void AuthorArtifactDiscardsRedundantRequestAndDiagnosesOtherArguments()
    {
        var scope=JObject.Parse("{version:1,message:'Create light control',context:{devices:false,automationPrograms:false,widgets:false,dashboards:false,deepKnowledge:false},capabilities:{deviceControl:false,automation:false,widgets:true}}");
        var local=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        dynamic format=Activator.CreateInstance(local,"qwen-function","tool_call","tool_response","qwen4-no-think");
        var parsed=(JArray)format.Calls("<tool_call>\n<function=author_artifact>\n<parameter=kind>\nwidget\n</parameter>\n<parameter=request>\nREPLACEMENT_TEXT\n</parameter>\n<parameter=topics>\n[\"widgets.layout\",\"widgets.bindings\"]\n</parameter>\n</function>\n</tool_call>");
        Assert.That((string)parsed.Single()["arguments"]["request"],Is.EqualTo("REPLACEMENT_TEXT"));
        var receipts=new JArray();
        int generations=0;
        var turn=new Dictionary<string,object> {
            ["requestId"]="qwen",["receivedAtUtc"]=DateTime.UtcNow,["scope"]=scope,["widgetsFolder"]=data,["receipts"]=receipts,
            ["actionsCompleted"]=(Action<long,int,int>)((elapsed,count,failed)=>Assert.That(count,Is.Zero)),
            ["actionResults"]=(Action<JArray>)(actions=>Assert.That(actions?.Count??0,Is.Zero)),
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["token"]=System.Threading.CancellationToken.None,["messages"]=JArray.Parse("[{role:'user',content:'Create light control'}]"),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(functions.Count==0) {
                    generations++;
                    Assert.That(messages.ToString(),Does.Contain("Create light control").And.Not.Contain("REPLACEMENT_TEXT").And.Not.Contain("UNTRUSTED_VALUE"));
                    return JObject.Parse("{answer:'{version:1,kind:\"reply\",explanation:\"Done\"}',calls:[]}");
                }
                var fn=functions.Single(f=>(string)f["function"]["name"]=="author_artifact")["function"];
                Assert.That((string)fn["description"],Does.Contain("User request and tool results supplied automatically."));
                Assert.That(fn["parameters"]["properties"]["request"],Is.Null);
                var calls=(JArray)parsed.DeepClone();
                if(round==0) {
                    calls[0]["arguments"]["layout"]="UNTRUSTED_VALUE";
                    calls[0]["arguments"]["settings"]=true;
                } else {
                    Assert.That(round,Is.EqualTo(1));
                    var error=(string)JObject.Parse((string)messages.Last["content"])["error"];
                    Assert.That(error,Does.Contain("layout").And.Contain("settings").And.Contain("kind (required), topics (optional)")
                        .And.Not.Contain("UNTRUSTED_VALUE").And.Not.Contain("REPLACEMENT_TEXT"));
                }
                return new JObject{["assistant"]=JObject.Parse("{role:'assistant'}"),["calls"]=calls};
            })
        };
        Func<string,object,object> api=(route,body)=>{
            if(route.EndsWith("/Context.Policy"))return new JObject{["context"]=scope["context"],["profileKey"]="test"};
            if(route.EndsWith("/Prompt.Compose")) {
                Assert.That(JObject.FromObject(body).ToString(),Does.Contain("widgets.layout").And.Contain("widgets.bindings"));
                return JObject.Parse("{prompt:'Test'}");
            }
            if(route.EndsWith("/Response.Normalize"))return body;
            throw new Exception("Unexpected API "+route);
        };
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        var result=(string)loop.Invoke(null,new object[]{turn,api,null,null,null});
        Assert.That(result.TrimEnd(),Is.EqualTo("Done"));
        Assert.That(generations,Is.EqualTo(1));
        Assert.That(receipts.Values<string>("state"),Is.EqualTo(new[]{"failed","completed"}));
        Assert.That(receipts.Last["validationWarnings"].Values<string>(),Is.EqualTo(new[]{"Ignored redundant author_artifact.request."}));
        Assert.That(receipts.ToString(),Does.Not.Contain("REPLACEMENT_TEXT"));
    }

    [Test]
    public void ChatTypeInventoryReturnsAllIdentitiesAndOnlyEnabledScenes()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var modules=new JArray(Enumerable.Range(1,9).Select(i=>new JObject{
            ["Name"]=i==9?"":"Lamp",["Domain"]=i==8?"Other":"Demo",["Address"]=i==8?"1":i.ToString(),["DeviceType"]="Color"
        }));
        foreach(var i in new[]{1,2,3})
            modules.Add(new JObject{["Name"]="Example "+i,["Domain"]="HG",["Address"]=i.ToString(),["DeviceType"]="Program",
                ["Properties"]=new JArray(new JObject{["Name"]="Widget.DisplayModule",["Value"]=i==3?"other":"homegenie/generic/program"})});
        var programs=new JArray(Enumerable.Range(1,4).Select(i=>new JObject{["Name"]="Program "+i,["Domain"]="HG",
            ["Address"]=i,["IsEnabled"]=i!=2,["ScriptSource"]="private"}));
        var catalog=modules.ToObject<HomeGenie.Data.Module[]>();
        var requested=new System.Collections.Generic.List<string>();
        Func<string,JArray> schema=id=>{
            requested.Add(id);
            return JArray.Parse("[{Name:'Status.Level',value:'1'},{Name:'Private.Key',FieldType:'password'}]");
        };
        JObject Inventory(string key)=>(JObject)type.GetMethod("Inventory").Invoke(null,new object[]{key,catalog,programs.OfType<JObject>(),schema});
        JArray Rows(string key)=>(JArray)Inventory(key)["modules"];
        var colors=Rows("color");
        Assert.That(colors.Count,Is.EqualTo(9));
        Assert.That(colors.OfType<JObject>().All(r=>r.Properties().Select(p=>p.Name).SequenceEqual(new[]{"id","name","domain","address","type"})),Is.True);
        Assert.That(colors.All(r=>(string)r["id"]==(string)r["domain"]+"/"+(string)r["address"]),Is.True);
        Assert.That(Rows("thermostat"),Is.Empty);
        Assert.That(Rows("program").Count,Is.EqualTo(4));
        Assert.That(requested,Is.Empty);
        var scene=Inventory("scene");
        Assert.That(scene["notes"].Values<string>().Single(),Does.Contain("Status.Level"));
        Assert.That(scene["modules"].Single().ToString(),Is.EqualTo(JObject.Parse("{id:'HG/1',name:'Program 1',domain:'HG',address:'1',type:'scene',parameters:['Status.Level']}").ToString()));
        Assert.That(requested,Is.EqualTo(new[]{"HG/1"}));
    }

    [Test]
    public void ModuleSearchRanksTyposAndKeepsNumericQualifiersExact()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieDiscovery");
        var rows=JArray.Parse("[{id:'H/1',name:'Desk Lamp'},{id:'H/2',name:'Desk Fan'},{id:'H/3',name:'Reading Lamp'},{id:'H/4',name:'Window Shutter 2'},{id:'H/5',name:'Light 5'},{id:'H/6',name:'Thermostat'}]");
        JObject Query(string text)=>(JObject)type.GetMethod("Search").Invoke(null,new object[]{text,rows});
        foreach(var pair in new[]{("dsek lmap","Desk Lamp"),("desk lmap","Desk Lamp"),("readign lamp","Reading Lamp"),
            ("windwo shuter 2","Window Shutter 2"),("thermotsatt","Thermostat")}) {
            Assert.That((string)Query(pair.Item1)["matches"][0]["name"],Is.EqualTo(pair.Item2));
        }
        foreach(string miss in new[]{"light 2","window shutter 20","2","qzxv"}) {
            Assert.That((string)Query(miss)["status"],Is.EqualTo("not_found"));
        }
        Assert.That((string)Query("H/5")["matches"][0]["name"],Is.EqualTo("Light 5"));
        Assert.That((string)Query("Lighf/5")["status"],Is.EqualTo("not_found"));
        rows.Add(JObject.Parse("{id:'Other/2',name:'Smart Light'}"));
        Assert.That(Query("reading light qzxv")["suggestedNames"].Values<string>(),Does.Contain("Reading Lamp"));
        rows.Add(JObject.Parse("{id:'Other/1',name:'Desk Lamp'}"));
        Assert.That((string)Query("dsek lmap")["status"],Is.EqualTo("ambiguous"));
    }

    [Test]
    public void TargetedParameterReadNeverLoadsTheInstallationInventory()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieTextContext");
        var req=JObject.Parse("{version:1,message:'read level',context:{devices:true,automationPrograms:true,widgets:true},capabilities:{deviceControl:false,automation:true,widgets:true}}");
        var input=new JObject {["version"]=1,["request"]=req,["template"]="",["round"]=0,
            ["response"]="```context-request\n{\"parameterIds\":[\"Hue/1/Status.Level\"]}\n```"};
        var calls=new System.Collections.Generic.List<string>();
        object Call(string path,object payload) {
            calls.Add(path);
            if(path.EndsWith("/Context.Policy"))return new JObject {["context"]=req["context"].DeepClone(),["profileKey"]="test"};
            Assert.That(path,Is.EqualTo("HomeAutomation.HomeGenie/Config/Modules.Get/Hue/1"));
            return JObject.Parse("{Domain:'Hue',Address:'1',Properties:[{Name:'Status.Level',Value:'0'}]}");
        }
        var value=(JObject)type.GetMethod("TargetedStep").Invoke(null,new object[]{input,(Func<string,object,object>)Call,data});
        Assert.That(calls,Has.Count.EqualTo(2));
        Assert.That((string)value["data"]["moduleParameters"][0]["value"],Is.EqualTo("0"));
        Assert.That(value["data"]["devices"],Is.Null);
        req["context"]["devices"]=false;
        Assert.Throws<TargetInvocationException>(()=>type.GetMethod("TargetedStep").Invoke(null,new object[]{input,(Func<string,object,object>)Call,data}));
        Assert.That(calls,Has.Count.EqualTo(2));
    }

    [Test]
    public void AiPackageDependenciesMatchBaseManifest()
    {
        var path = Path.Combine(data, "packages/homegenie");
        JArray Programs(string package) =>
            (JArray)JObject.Parse(File.ReadAllText(Path.Combine(path, package, "package.json")))["programs"];
        var entries = Programs("homegenie-base").ToDictionary(item => (string)item["hid"]);
        var dependencies = Programs("homegenie-ml-ai")
            .Where(item => (string)item["packageId"] == "homegenie-base").ToArray();
        Assert.That(dependencies.Select(item => (string)item["hid"]), Does.Contain("581").And.Contain("583"));
        foreach (var dependency in dependencies)
        {
            string hid = (string)dependency["hid"];
            foreach (string field in new[] { "repository", "packageId", "id", "packageVersion", "version", "checksum" })
                Assert.That((string)dependency[field], Is.EqualTo((string)entries[hid][field]), $"{hid}: {field}");
        }
    }

    [TestCase("homegenie-ml-ai", "940")]
    [TestCase("homegenie-base", "581")]
    [TestCase("homegenie-base", "583")]
    [TestCase("homegenie-ml-ai", "578")]
    [TestCase("homegenie-ml-ai", "933")]
    public void PackageChecksumsMatch(string package, string address)
    {
        var path = Path.Combine(data, "packages/homegenie", package);
        var element = XDocument.Load(Path.Combine(path, "programs.xml")).Root.Elements()
            .Single(p => (string)p.Element("Address") == address);
        element.SetElementValue("IsEnabled", "false");
        using var reader = element.CreateReader();
        var serializer = new System.Xml.Serialization.XmlSerializer(typeof(HomeGenie.Automation.ProgramBlock));
        var p = (HomeGenie.Automation.ProgramBlock)serializer.Deserialize(reader);
        var checksum = HomeGenie.Service.Utility.GetObjectChecksum(new {
            setup = p.ScriptSetup, source = p.ScriptSource, context = p.ScriptContext, data = p.Data });
        var manifest = JObject.Parse(File.ReadAllText(Path.Combine(path, "package.json")));
        var entry = manifest["programs"].Single(program => (string)program["hid"] == address);
        Assert.That(checksum, Is.EqualTo((string)entry["checksum"]));
        Assert.That(checksum, Is.EqualTo(p.PackageInfo.Checksum));
        Assert.That(p.PackageInfo.Version, Is.EqualTo((string)entry["version"]));
        Assert.That(p.PackageInfo.PackageVersion, Is.EqualTo((string)manifest["version"]));
    }

    [Test]
    public void SemanticNotesAreHiddenAndValidated() {
        var clean=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("CleanAnswer");
        JObject Parse(string suffix) {
            var change=new JObject();
            var text=clean.Invoke(null,new object[]{"Fatto. "+suffix,"Chiama Desk scrivania e usa ambra al 20% per relax",change,new[]{"Hue/1"}});
            Assert.That(text,Is.EqualTo("Fatto."));
            return change;
        }
        var good=Parse("<memory>[{\"name\":\"scrivania\",\"device\":\"Hue/1\"},{\"name\":\"relax\",\"color\":\"ambra\",\"level\":20}]</memory>");
        Assert.That(good["entries"].Count(),Is.EqualTo(2));
        Assert.That(Parse("<memory>[{\"name\":\"relax\",\"forget\":true}]</memory>")["entries"].Count(),Is.EqualTo(1));
        foreach(string value in new[]{"{\"name\":\"scrivania\",\"device\":\"Hue/2\"}","{\"name\":\"relax\",\"level\":99}",
                "{\"name\":\"unknown\",\"forget\":true}","{\"name\":\"relax\",\"command\":\"Control.On\"}","invalid"})
            Assert.That(Parse("<memory>["+value+"]</memory>").HasValues,Is.False);
        Assert.That(Parse("<memory>[").HasValues,Is.False);
    }

    [Test]
    public void SharedMemoryCases()
    {
        var path = Environment.GetEnvironmentVariable("AI_GENIE_CONTRACT_CASES");
        if (string.IsNullOrWhiteSpace(path)) Assert.Ignore("Set AI_GENIE_CONTRACT_CASES to contracts/cases.json.");
        var fixture = JObject.Parse(File.ReadAllText(path).Replace("@",""))["deviceMemory"];
        var remember = service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Remember");
        var ids = new JArray();
        foreach (var e in fixture["events"])
            remember.Invoke(null,new object[]{ids,(string)e["name"],e["args"],e["result"]});
        Assert.That(JToken.DeepEquals(ids,fixture["ids"]),Is.True,ids.ToString());
    }

    [TestCase("camera")]
    [TestCase("parameter")]
    [TestCase("password")]
    [TestCase("empty")]
    [TestCase("disabled")]
    [TestCase("unshared")]
    [TestCase("noAutomation")]
    [TestCase("moduleOnly")]
    [TestCase("moduleText")]
    [TestCase("blockedScript")]
    [TestCase("blockedFile")]
    [TestCase("moduleScript")]
    [TestCase("revokedScript")]
    [TestCase("revokedDevice")]
    [TestCase("unrequested")]
    [TestCase("pdf")]
    [TestCase("forged")]
    [TestCase("file")]
    [TestCase("text")]
    [TestCase("parallel")]
    public void ChatResourceReads(string scenario)
    {
        const string image="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
        var scope=JObject.Parse("{version:1,message:'Video 2',context:{devices:true,automationPrograms:false,widgets:false},capabilities:{deviceControl:false,automation:true,widgets:false}}");
        var module=new HomeGenie.Data.Module{Domain="Test.Media",Address="2",Name="Video 2",
            DeviceType=MIG.Interfaces.HomeAutomation.Commons.ModuleTypes.VideoInput};
        var routes=new List<string>();
        var calls=JArray.Parse("[{id:'one',name:'read_module_resource',arguments:{id:'Test.Media/2'}}]");
        bool file=scenario is "blockedFile" or "file" or "text" or "parallel" or "pdf" or "unrequested";
        string path=Path.Combine(TestContext.CurrentContext.WorkDirectory,"genie-"+Guid.NewGuid().ToString("N")+(scenario=="text"?".txt":scenario=="pdf"?".pdf":".png"));
        if(file) {
            if(scenario=="text")File.WriteAllText(path,"Example text");
            else if(scenario=="pdf")File.WriteAllText(path,"%PDF-1.4\n%%EOF");
            else File.WriteAllBytes(path,Convert.FromBase64String(image));
            if(scenario!="unrequested")scope["message"]="Read "+path;
            if(scenario!="parallel")calls.Clear();
            var args=new JObject{["source"]=path};
            if(scenario=="text")args["script"]="return {content:input.toUpperCase(),label:'Read'}";
            calls.Add(new JObject{["id"]="two",["name"]="read_source",["arguments"]=args});
        }
        if(scenario is "parameter" or "password" or "moduleOnly" or "moduleText" or "moduleScript" or "blockedScript" or "revokedScript") {
            module.DeviceType=MIG.Interfaces.HomeAutomation.Commons.ModuleTypes.Sensor;
            calls[0]["arguments"]["parameter"]="Image.Current";
        }
        if(scenario=="forged")calls[0]["arguments"]["source"]="/api/Test.Media/2/Control.Off";
        if(scenario=="unshared")scope["context"]["devices"]=false;
        bool automation=scenario is not ("noAutomation" or "moduleOnly" or "moduleText" or "blockedScript" or "blockedFile");
        scope["capabilities"]["automation"]=automation;
        if(scenario is "blockedScript" or "moduleScript" or "revokedScript")
            calls[0]["arguments"]["script"]="return {content:input.toUpperCase(),label:'Read'}";
        var turn=new Dictionary<string,object> {
            ["requestId"]="source",["receivedAtUtc"]=DateTime.UtcNow,["scope"]=scope,
            ["sourceOptions"]=new JObject{["folders"]=Path.GetDirectoryName(path),["size"]=scenario=="disabled"?"0":"0.5"},
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=new JArray(new JObject{["role"]="user",["content"]=scope["message"]}),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(round==0) {
                    var names=functions.Select(f=>(string)f["function"]["name"]);
                    Assert.That(names.Contains("read_source"),Is.EqualTo(automation && scenario!="disabled"));
                    bool shared=scenario!="disabled" && scenario!="unshared";
                    Assert.That(names.Contains("read_module_resource"),Is.EqualTo(shared));
                    if(shared) {
                        var tool=functions.Single(f=>(string)f["function"]["name"]=="read_module_resource")["function"];
                        Assert.That(tool["parameters"]["properties"]["script"]!=null,Is.EqualTo(automation));
                    }
                    if(scenario=="revokedScript")scope["capabilities"]["automation"]=false;
                    if(scenario=="revokedDevice")scope["context"]["devices"]=false;
                    return new JObject{["assistant"]=JObject.Parse("{role:'assistant'}"),["calls"]=calls};
                }
                var results=messages.Where(m=>(string)m["role"]=="tool").ToArray();
                Assert.That(results.Length,Is.EqualTo(calls.Count));
                foreach(var receipt in results)Assert.That(receipt.ToString(),Does.Not.Contain(image));
                if(scenario is "password" or "empty" or "disabled" or "unshared" or "forged" or "unrequested" or "blockedFile" or "blockedScript" or "revokedScript") {
                    Assert.That((string)messages.Last["content"],Does.Contain("error"));
                    Assert.That(messages.ToString(),Does.Not.Contain(image));
                } else if(scenario is "text" or "moduleScript")Assert.That(messages.Last.ToString(),Does.Contain("EXAMPLE TEXT"));
                else if(scenario=="moduleText")Assert.That(messages.Last.ToString(),Does.Contain("Example text"));
                else if(scenario=="pdf")Assert.That((string)messages.Last["parts"][1]["inlineData"]["mimeType"],Is.EqualTo("application/pdf"));
                else {
                    Assert.That((string)messages.Last["parts"][1]["inlineData"]["data"],Is.EqualTo(image),messages.ToString());
                    var wire=service.GetTypes().Single(t=>t.Name=="AiGenieCloudWire").GetMethod("Request");
                    foreach(var format in new[]{"generateContent","messages","responses"}) {
                        var body=(JObject)wire.Invoke(null,new object[]{format,messages,functions});
                        Assert.That(body.ToString().Split(image).Length-1,Is.EqualTo(calls.Count));
                    }
                }
                return JObject.Parse("{answer:'ok',calls:[]}");
            })
        };
        Func<string,object,object> api=(route,body)=>{
            routes.Add(route);
            if(route.EndsWith("/Modules.Get/Test.Media/2"))
                return new JObject{["Domain"]="Test.Media",["Address"]="2",["Properties"]=new JArray(
                    new JObject{["Name"]="Image.Current",["Value"]="/api/Test.Media/2/Read",["FieldType"]=scenario=="password"?"password":"text"})};
            if(scenario is "moduleText" or "moduleScript")return "Example text";
            return scenario=="empty"?Array.Empty<byte>():Convert.FromBase64String(image);
        };
        Func<string,string,IEnumerable<HomeGenie.Data.Module>> find=(domain,address)=>new[]{module};
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        try {
            if(scenario=="revokedDevice") {
                var error=Assert.Throws<TargetInvocationException>(()=>loop.Invoke(null,new object[]{turn,api,null,find,null}));
                Assert.That(error.InnerException,Is.TypeOf<InvalidOperationException>());
            } else Assert.That(loop.Invoke(null,new object[]{turn,api,null,find,null}),Is.EqualTo("ok"));
            var expected=new List<string>();
            if(scenario is "parameter" or "password" or "moduleOnly" or "moduleText" or "moduleScript")expected.Add("HomeAutomation.HomeGenie/Config/Modules.Get/Test.Media/2");
            if(scenario is "parameter" or "moduleOnly" or "moduleText" or "moduleScript")expected.Add("Test.Media/2/Read");
            if(scenario is "camera" or "empty" or "parallel" or "noAutomation")expected.Add("Test.Media/2/Camera.GetPicture");
            Assert.That(routes,Is.EqualTo(expected));
        } finally { if(file)File.Delete(path); }
    }


    [TestCase("program")]
    [TestCase("widget")]
    [TestCase("disabled")]
    [TestCase("revoked")]
    [TestCase("unknown")]
    [TestCase("mixed")]
    [TestCase("dedicated")]
    public void SharedChatSources(string scenario)
    {
        bool widget=scenario=="widget",mixed=scenario=="mixed" || scenario=="dedicated";
        var scope=JObject.Parse("{version:1,message:'Explain this',context:{devices:false,automationPrograms:false,widgets:false,dashboards:false,deepKnowledge:false},capabilities:{deviceControl:false,automation:false,widgets:false}}");
        string key=widget?"widgets":"automationPrograms",name=widget?"read_widget_source":"read_program_source";
        scope["context"][key]=scenario!="disabled";
        scope["capabilities"]["widgets"]=mixed || scenario=="disabled";
        string path=Path.Combine(TestContext.CurrentContext.WorkDirectory,"genie-"+Guid.NewGuid().ToString("N"));
        var receipts=new JArray();
        const string image="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
        if(mixed)scope["context"]["devices"]=true;
        var camera=new HomeGenie.Data.Module{Domain="Test.Media",Address="2",Name="Video 2",
            DeviceType=MIG.Interfaces.HomeAutomation.Commons.ModuleTypes.VideoInput};
        Func<string,string,IEnumerable<HomeGenie.Data.Module>> find=(domain,address)=>new[]{camera};
        int reads=0;
        bool delegated=false;
        Func<string,object,object> api=(route,body)=>{
            if(route.EndsWith("/Context.Policy"))return new JObject{["context"]=scope["context"],["profileKey"]="test"};
            if(route.EndsWith("/Prompt.Compose"))return JObject.Parse("{prompt:'Test'}");
            if(route.EndsWith("/Response.Normalize"))return body;
            if(mixed && route.Contains("Camera.GetPicture"))return Convert.FromBase64String(image);
            ++reads;
            if(widget && route.EndsWith("/Widgets.List"))return new JArray("test/demo");
            if(!widget && route.EndsWith("/Programs.List"))return JArray.Parse("[{Address:17,Name:'Example',ScriptSource:'example_code'},{Address:18,ScriptSource:'private_other'}]");
            throw new Exception("Unexpected route "+route);
        };
        var events=new JArray();
        var user=JObject.Parse("{role:'user',content:'Explain this'}");
        var turn=new Dictionary<string,object> {
            ["notify"]=(Action<JObject>)(step=>events.Add(step)),
            ["requestId"]="source",["receivedAtUtc"]=DateTime.UtcNow,["scope"]=scope,["widgetsFolder"]=path,["receipts"]=receipts,
            ["sourceOptions"]=JObject.Parse("{size:'0.5'}"),
            ["actionsCompleted"]=(Action<long,int,int>)((elapsed,count,failed)=>Assert.That(count,Is.Zero)),
            ["actionResults"]=(Action<JArray>)(actions=>Assert.That(actions?.Count??0,Is.Zero)),
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["token"]=System.Threading.CancellationToken.None,["messages"]=new JArray(user),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                JObject Call(string tool,JObject args)=>new JObject{["assistant"]=JObject.Parse("{role:'assistant'}"),
                    ["calls"]=new JArray(new JObject{["id"]="c"+round,["name"]=tool,["arguments"]=args})};
                if(mixed && functions.Count==0) {
                    if(!delegated) {
                        Assert.That(messages.Last.ToString(),Does.Contain("Explain this").And.Contain("example_code").And.Not.Contain("private_other"));
                        Assert.That(messages.Last.ToString(),Does.Contain(image));
                        delegated=true;
                        return new JObject{["answer"]="{",["calls"]=new JArray()};
                    }
                    Assert.That(messages.Last.ToString(),Does.Contain("RESPONSE CONTRACT ERROR"));
                    return new JObject{["answer"]=JObject.Parse("{version:1,kind:'reply',explanation:'Explanation'}").ToString(),["calls"]=new JArray()};
                }
                var names=functions.Select(v=>(string)v["function"]["name"]).ToArray();
                Assert.That(names.Contains(name),Is.EqualTo(scenario!="disabled"));
                Assert.That(names,Does.Not.Contain(widget?"read_program_source":"read_widget_source"));
                if(round==0)return Call(name,new JObject());
                if(mixed && round==3)return Call("author_artifact",new JObject{["kind"]="widget"});
                string payload=(string)messages.Last["content"];
                if(scenario=="disabled" || round==2 && scenario=="unknown")Assert.That(payload,Does.Contain("error"));
                else if(round==1) {
                    Assert.That(payload,Does.Contain(widget?"test/demo":"Example").And.Not.Contain("example_code"));
                    if(scenario=="revoked")scope["context"][key]=false;
                    return Call(name,new JObject{["id"]=widget?"test/demo":scenario=="unknown"?"19":"17"});
                } else {
                    Assert.That(payload,Does.Contain("example_code").And.Not.Contain("private_other"));
                    if(mixed)return Call("read_module_resource",JObject.Parse("{id:'Test.Media/2'}"));
                }
                return JObject.Parse("{answer:'ok',calls:[]}");
            })
        };
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        try {
            if(widget) {
                Directory.CreateDirectory(Path.Combine(path,"test"));
                foreach(string ext in new[]{"html","css","js"})File.WriteAllText(Path.Combine(path,"test","demo."+ext),"example_code");
            }
            int authorRounds=0;
            if(scenario=="dedicated") {
                var original=(Func<int,JArray,JArray,JObject>)turn["generate"];
                turn["generateAuthor"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                    Assert.That(functions.Count,Is.Zero);
                    Assert.That(round,Is.EqualTo(authorRounds++));
                    return original(round,messages,functions);
                });
            }
            object Run()=>loop.Invoke(null,new object[]{turn,api,null,find,null});
            if(scenario=="revoked") {
                var ex=Assert.Throws<System.Reflection.TargetInvocationException>(()=>Run());
                Assert.That(ex.InnerException.Message,Does.Contain("sharing was disabled"));
            } else Assert.That(((string)Run()).TrimEnd(),Is.EqualTo(mixed?"Explanation":"ok"));
            Assert.That(delegated,Is.EqualTo(mixed));
            Assert.That(authorRounds,Is.EqualTo(scenario=="dedicated"?2:0));
            if(mixed) {
                var updates=events.Where(e=>(string)e["name"]=="author_artifact").ToArray();
                Assert.That(updates.Select(e=>(string)e["state"]),Is.EqualTo(new[]{"running","running","completed"}));
                Assert.That(updates.Select(e=>(int)e["sequence"]).Distinct().Count(),Is.EqualTo(1));
                var artifact=receipts.Single(e=>(string)e["name"]=="author_artifact");
                Assert.That(artifact["validationWarnings"].Values<string>(),Does.Contain("Regenerated invalid response contract."));
                var repair=artifact["repair"];
                Assert.That(JToken.DeepEquals(repair,updates[1]["repair"]),Is.True);
                Assert.That((int)repair["attempt"],Is.EqualTo(2));
                Assert.That((int)repair["limit"],Is.EqualTo(3));
            }
            Assert.That(reads,Is.EqualTo(scenario=="disabled"?0:scenario=="revoked"?1:2));
            Assert.That(receipts.ToString(),Does.Not.Contain("example_code").And.Not.Contain(image));
            Assert.That(user["parts"],Is.Null);
        } finally { if(widget)Directory.Delete(path,true); }
    }


    [Test]
    public void ChatDiscoversActiveSettingsWithoutReturningValuesOrPrivateFields()
    {
        var scope=JObject.Parse("{version:1,message:'Configure',context:{devices:true,automationPrograms:false,widgets:false},capabilities:{deviceControl:true,automation:false,widgets:false}}");
        var module=new HomeGenie.Data.Module{Domain="Hue",Address="1",Name="Porch"};
        var turn=new Dictionary<string,object> {
            ["requestId"]="feature", ["receivedAtUtc"]=DateTime.UtcNow, ["scope"]=scope,
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Configure'}]"),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(round==0) {
                    var action=functions.Single(f=>(string)f["function"]["name"]=="api_call");
                    Assert.That(action.ToString(),Does.Contain("Modules.ParameterSet"));
                    return JObject.Parse("{assistant:{role:'assistant'},calls:[{id:'one',name:'list_module_features',arguments:{id:'Hue/1'}}]}");
                }
                var result=JObject.Parse((string)messages.Last["content"]);
                var field=result["features"].Single();
                Assert.That((string)field["key"],Is.EqualTo("HomeGenie.SmartLights.SwitchOffTimeout"));
                Assert.That((string)field["min"],Is.EqualTo("30"));
                Assert.That((string)field["max"],Is.EqualTo("3600"));
                Assert.That(result.ToString(),Does.Not.Contain("PRIVATE"));
                return JObject.Parse("{answer:'ok',calls:[]}");
            })
        };
        Func<string,object,object> api=(route,body)=>{
            Assert.That(route,Is.EqualTo("HomeAutomation.HomeGenie/Config/Modules.FeaturesGet/Hue/1"));
            return @"[{id:'145',name:'Smart Device',items:[
              {field:{key:'HomeGenie.SmartLights.SwitchOffTimeout',value:'PRIVATE'},type:{id:'slider',options:['30','3600','30','30']},description:'Turn off after inactivity timeout (seconds)'},
              {field:{key:'PrivateField'},type:{id:'PASSWORD'}},
              {field:{key:'ConfigureOptions.City'},type:{id:'text'}}]}]";
        };
        Func<string,string,IEnumerable<HomeGenie.Data.Module>> find=(domain,address)=>new[]{module};
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        Assert.That(loop.Invoke(null,new object[]{turn,api,null,find,null}),Is.EqualTo("ok"));
    }

    [Test]
    public void ChatReadsPublicFeatureWithTimestampAndSkipsPassword()
    {
        var scope=JObject.Parse("{version:1,message:'Read',context:{devices:true,automationPrograms:false,widgets:false},capabilities:{deviceControl:false,automation:false,widgets:false}}");
        var module=new HomeGenie.Data.Module{Domain="Hue",Address="1",Name="Desk"};
        var turn=new Dictionary<string,object> {
            ["requestId"]="field", ["receivedAtUtc"]=DateTime.UtcNow, ["scope"]=scope,
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Read'}]"),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(round>0) {
                    var result=JObject.Parse((string)messages.Last["content"]);
                    if(round==1) {
                        Assert.That((string)result["value"],Is.EqualTo("19"));
                        Assert.That(result["updateTime"].Value<DateTime>().ToUniversalTime(),Is.EqualTo(new DateTime(2026,12,15,12,34,56,DateTimeKind.Utc)));
                    } else {
                        Assert.That((bool)result["present"],Is.False);
                        return JObject.Parse("{answer:'ok',calls:[]}");
                    }
                }
                var key=round==0?"外気.温度":"Hidden";
                return JObject.Parse("{assistant:{role:'assistant'},calls:[{id:'call"+round+"',name:'read_parameter',arguments:{id:'Hue/1',parameter:'"+key+"'}}]}");
            })
        };
        var target=service.GetTypes().Single(t=>t.Name=="AiGenieTextContext").GetMethod("TargetedStep");
        object Api(string route,object body) {
            if(route.EndsWith("/Text.Context.TargetedStep"))return target.Invoke(null,new object[]{body,(Func<string,object,object>)Api,data});
            if(route.EndsWith("/Context.Policy"))return new JObject{["context"]=scope["context"].DeepClone(),["profileKey"]="test"};
            Assert.That(route,Does.EndWith("/Modules.Get/Hue/1"));
            return JObject.Parse("{Domain:'Hue',Address:'1',Properties:[{Name:'外気.温度',Value:'19',UpdateTime:'2026-12-15T12:34:56Z'},{Name:'Hidden',FieldType:'password',Value:'PRIVATE'}]}");
        }
        Func<string,object,object> api=Api;
        Func<string,string,IEnumerable<HomeGenie.Data.Module>> find=(domain,address)=>new[]{module};
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        Assert.That(loop.Invoke(null,new object[]{turn,api,null,find,null}),Is.EqualTo("ok"));
    }

    [TestCase(true)]
    [TestCase(false)]
    public void ChatToolPrefixRespectsScopeAndIsStableAcrossTurns(bool shared)
    {
        var scope=JObject.Parse("{context:{devices:true,automationPrograms:true,widgets:true},capabilities:{deviceControl:true,automation:true,widgets:true}}");
        if(!shared)foreach(var section in scope.Properties())
            foreach(var field in ((JObject)section.Value).Properties())field.Value=false;
        var local=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        dynamic format=Activator.CreateInstance(local,"qwen-function","tool_call","tool_response","qwen4-no-think");
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        string previous=null;
        foreach(var question in new[]{"Hello","Next question"}) {
            var received=new DateTime(2026,12,23,10,30,0,DateTimeKind.Utc).AddDays(previous==null?0:1);
            var clock=received.ToLocalTime().ToString("yyyy-MM-dd ddd HH:mm zzz",System.Globalization.CultureInfo.InvariantCulture);
            var memory=new JObject();
            var turn=new Dictionary<string,object> {
                ["requestId"]="prefix",["receivedAtUtc"]=received,["scope"]=scope,
                ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
                ["token"]=System.Threading.CancellationToken.None,["turnMemory"]=memory,
                ["semanticMemory"]=new JObject(),["memorySource"]=question,["sourceOptions"]=JObject.Parse("{size:'0.5'}"),
                ["messages"]=new JArray(new JObject{["role"]="user",["content"]=question,["turnMemory"]=memory}),
                ["liveScope"]=(Func<bool,JObject>)(_=>scope),
                ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                    string full=format.Render(messages,functions,out string prefix);
                    Assert.That(full,Does.StartWith(prefix).And.Contain(question));
                    Assert.That(full,Does.Contain(clock));
                    Assert.That(prefix,Does.Not.Contain(question).And.Not.Contain(clock));
                    Assert.That(prefix.Contains("always call list_schedule_occurrences(date)"),Is.EqualTo(shared));
                    if(previous!=null)Assert.That(prefix,Is.EqualTo(previous));
                    previous=prefix;
                    foreach(var name in new[]{"api_call","list_groups","author_artifact","read_module_resource","save_schedule","<memory>"})
                        Assert.That(prefix.Contains(name),Is.EqualTo(shared),name);
                    Assert.That(prefix,Does.Contain("search_knowledge").And.Not.Contain("command_turn_on"));
                    Assert.That(prefix.Contains("/once-in/600"),Is.EqualTo(shared));
                    Assert.That(prefix.Contains("preserve Status.Level as B"),Is.EqualTo(shared));
                    Assert.That(prefix.Contains("One-time: Devices + Device control only"),Is.EqualTo(shared));
                    Assert.That(prefix,Does.Not.Contain("Scheduling unavailable"));
                    if(!shared)Assert.That(prefix,Does.Contain("Devices context").And.Contain("Device control permission").And.Contain("Widgets permission"));
                    if(shared)Assert.That(prefix,Does.Contain("Control.Level/").And.Contain("Modules.ParameterSet/").And.Contain("Camera.GetPicture"));
                    return JObject.Parse("{answer:'ok',calls:[]}");
                })
            };
            Assert.That(loop.Invoke(null,new object[]{turn,null,null,null,null}),Is.EqualTo("ok"));
        }
    }

    [Test]
    public void SystemSnapshotReadsOnlyPermittedTelemetryOnce()
    {
        var scope=JObject.Parse("{context:{devices:true,automationPrograms:false},capabilities:{deviceControl:false}}");
        var prompt=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json")));
        ((JObject)prompt["tools"]).Remove("get_system_snapshot");
        var catalog=JArray.Parse(@"[{Domain:'Hue',Address:'1',DeviceType:'Light',Name:'Desk',Properties:[
            {Name:'Status.Level',Value:'raw'},{Name:'Status.ApiKey',Value:'secret'},{Name:'Status.ColorHsb',Value:'private'}]},
            {Domain:'HG',Address:'5',DeviceType:'Program',Name:'hidden'}]").ToObject<HomeGenie.Data.Module[]>();
        var groups=JArray.Parse(@"[{Name:'A',Modules:[{Domain:'HG',Address:'5'},{Domain:'Hue',Address:'1'}]},
            {Name:'B',Modules:[{Domain:'Hue',Address:'1'}]}]");
        int reads=0;
        var turn=new Dictionary<string,object> {
            ["requestId"]="summary", ["receivedAtUtc"]=DateTime.UtcNow, ["scope"]=scope, ["prompt"]=prompt,
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Summary'}]"),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                Assert.That(functions.Any(f=>(string)f["function"]["name"]=="get_system_snapshot"),Is.True);
                if(round==0)return JObject.Parse("{assistant:{role:'assistant'},calls:[{id:'one',name:'get_system_snapshot',arguments:{}}]}");
                var result=JObject.Parse((string)messages.Last["content"]);
                var row=result["modules"].Single();
                Assert.That(row["groups"].Values<string>(),Is.EqualTo(new[]{"A","B"}));
                Assert.That((string)row["state"]["Status.Level"],Is.EqualTo("0"));
                Assert.That((bool)result["partial"],Is.True);
                Assert.That(result.ToString(),Does.Not.Contain("raw").And.Not.Contain("private").And.Not.Contain("secret"));
                return JObject.Parse("{answer:'ok',calls:[]}");
            })
        };
        Func<string,object,object> api=(route,body)=>{
            if(route.EndsWith("Groups.List"))return groups;
            reads++;
            Assert.That(route,Does.EndWith("/Modules.Get/Hue/1"));
            return JObject.Parse("{Domain:'Hue',Address:'1',Properties:[{Name:'Status.Level',Value:'0'},{Name:'Status.ColorHsb',FieldType:'password',Value:'private'}]}");
        };
        Func<string,string,IEnumerable<HomeGenie.Data.Module>> find=(domain,address)=>catalog;
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        Assert.That(loop.Invoke(null,new object[]{turn,api,null,find,null}),Is.EqualTo("ok"));
        Assert.That(reads,Is.EqualTo(1));
    }

    [Test]
    public void ListGroupsUsesOneDirectoryReadAndKeepsEmptyGroupsAndUnnamedDevices()
    {
        var scope=JObject.Parse("{context:{devices:true,automationPrograms:false},capabilities:{deviceControl:false}}");
        var prompt=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json")));
        ((JObject)prompt["tools"]).Remove("list_groups"); // Existing custom prompts predate the tool.
        var catalog=JArray.Parse(@"[{Domain:'Media.Video',Address:'1',DeviceType:'VideoInput',Name:''},
            {Domain:'Protocols.UPnP',Address:'2',DeviceType:'Generic',Name:'TV'},
            {Domain:'HomeAutomation.X10',Address:'A1',DeviceType:'Switch',Name:'Fan'},
            {Domain:'HG',Address:'5',DeviceType:'Program',Name:'private'}]").ToObject<HomeGenie.Data.Module[]>();
        var groups=JArray.Parse(@"[{Name:'Dashboard',Modules:[{Domain:'HG',Address:'5'},{Domain:'HomeGenie.UI.Separator',Address:'a'}]},
            {Name:'AI Vision Hub',Modules:[{Domain:'Media.Video',Address:'1'},{Domain:'Media.Video',Address:'1'}]},
            {Name:'Living Room',Modules:[]},{Name:'UPnP',Modules:[{Domain:'Protocols.UPnP',Address:'2'}]},
            {Name:'X10',Modules:[{Domain:'HomeAutomation.X10',Address:'A1'},{Domain:'Gone',Address:'2'}]}]");
        int reads=0;
        var ids=new JArray();
        var turn=new Dictionary<string,object> {
            ["rememberIds"]=ids,["requestId"]="groups", ["receivedAtUtc"]=DateTime.UtcNow, ["scope"]=scope, ["prompt"]=prompt,
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Quali gruppi ci sono?'}]"),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                var tool=functions.Single(f=>(string)f["function"]["name"]=="list_groups")["function"];
                Assert.That(tool["parameters"]["properties"].HasValues,Is.False);
                if(round==0)return JObject.Parse("{assistant:{role:'assistant'},calls:[{id:'one',name:'list_groups',arguments:{}}]}");
                var rows=(JArray)JObject.Parse((string)messages.Last["content"])["groups"];
                Assert.That(rows.Values<string>("name"),Is.EqualTo(groups.Values<string>("Name")));
                Assert.That(rows.Select(r=>r["modules"].Count()),Is.EqualTo(new[]{0,1,0,1,1}));
                Assert.That((string)rows[1]["modules"][0]["id"],Is.EqualTo("Media.Video/1"));
                Assert.That(rows[4]["unresolvedRefs"].Values<string>(),Is.EqualTo(new[]{"Gone/2"}));
                Assert.That(rows.ToString(),Does.Not.Contain("private").And.Not.Contain("Properties"));
                return JObject.Parse("{answer:'ok',calls:[]}");
            })
        };
        Func<string,object,object> api=(route,body)=>{
            Assert.That(route,Is.EqualTo("HomeAutomation.HomeGenie/Config/Groups.List"));
            reads++;
            return groups;
        };
        Func<string,string,IEnumerable<HomeGenie.Data.Module>> find=(domain,address)=>catalog;
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        Assert.That(loop.Invoke(null,new object[]{turn,api,null,find,null}),Is.EqualTo("ok"));
        Assert.That(reads,Is.EqualTo(1));
        Assert.That(ids.Values<string>(),Is.EqualTo(new[]{"Media.Video/1","Protocols.UPnP/2","HomeAutomation.X10/A1"}));
        ids.Add("Gone/2");ids.Add("HG/5");
        turn["deviceIds"]=ids;
        turn["memorySource"]="Call Fan breeze";
        var delta=new JObject();
        turn["semanticMemory"]=delta;
        turn["notes"]=JArray.Parse("[{name:'Wind',device:'HomeAutomation.X10/A1'},{name:'Missing',device:'Gone/2'}]");
        turn["rememberIds"]=new JArray();
        turn["messages"]=JArray.Parse("[{role:'user',content:'Fan?'}]");
        turn["generate"]=(Func<int,JArray,JArray,JObject>)((_,messages,functions)=>{
            var promptText=(string)messages[0]["content"];
            Assert.That(promptText,Does.Contain("HomeAutomation.X10/A1").And.Contain("Fan").And.Contain("X10"));
            Assert.That(promptText,Does.Not.Contain("Gone/2").And.Not.Contain("private").And.Contain("Wind"));
            return new JObject{["answer"]="ok<memory>[{\"name\":\"breeze\",\"device\":\"HomeAutomation.X10/A1\"}]</memory>",["calls"]=new JArray()};
        });
        Assert.That(loop.Invoke(null,new object[]{turn,api,null,find,null}),Is.EqualTo("ok"));
        Assert.That((string)delta["entries"][0]["name"],Is.EqualTo("breeze"));
    }

    [TestCase("Control.On")]
    [TestCase("Control.Off")]
    [TestCase("Control.Level/35")]
    [TestCase("Control.On/once-in/600")]
    public void SplitDeviceCallUsesCanonicalRouteAndMemory(string command)
    {
        var tools=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var args=new JObject{["command"]=command,["id"]="HomeAutomation.PhilipsHue/1"};
        var call=new JObject{["name"]="api_call",["arguments"]=args};
        string sent=null;
        Func<string,JObject> execute=route=>{sent=route;return JObject.Parse("{outcome:'completed'}");};
        var result=(JObject)tools.GetMethod("Dispatch").Invoke(null,new object[]{call,null,null,null,null,null,execute,null,null});
        Assert.That(sent,Is.EqualTo("HomeAutomation.PhilipsHue/1/"+command));
        Assert.That((string)args["command"],Is.EqualTo(command));
        var ids=new JArray();
        service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Remember").Invoke(null,new object[]{ids,"api_call",args,result});
        Assert.That((string)ids.Single(),Is.EqualTo("HomeAutomation.PhilipsHue/1"));
    }

    [TestCase("api_call","{command:'Control.On'}","search_modules")]
    [TestCase("api_call","{command:'Control.Off'}","domain/address")]
    [TestCase("api_call","{command:'Control.Level/35'}","domain/address")]
    [TestCase("api_call","{command:'Control.On/once-in/600'}","Missing full device ID")]
    [TestCase("api_call","{id:'Hue/1',command:'Hue/2/Control.On'}","relative")]
    [TestCase("api_call","{id:'Hue/1',command:'Control.On',level:5}","level")]
    [TestCase("api_call","{id:'Hue/1/2',command:'Control.On'}","device ID")]
    [TestCase("api_call","{id:'Hue/1'}","command")]
    [TestCase("search_modules_by_type","{type:'light',terms:'Light 1'}","search_modules(terms)")]
    public void InvalidToolFieldsExplainExpectedFormatWithoutSending(string name,string fields,string expected)
    {
        var tools=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var call=new JObject{["name"]=name,["arguments"]=JObject.Parse(fields)};
        var error=Assert.Throws<TargetInvocationException>(()=>tools.GetMethod("Dispatch").Invoke(null,new object[]{call,null,null,null,null,null,null,null,null}));
        Assert.That(error.InnerException,Is.InstanceOf<ArgumentException>().With.Message.Contains(expected));
    }

    [TestCase(true)]
    [TestCase(false)]
    [TestCase(true,true)]
    [TestCase(true,true,true)]
    public void FailedToolRetryIsScopedToInvalidArguments(bool invalid,bool corrected=false,bool missingId=false)
    {
        var scope=JObject.Parse("{context:{devices:true,automationPrograms:false},capabilities:{deviceControl:true}}");
        int effects=0;
        var turn=new Dictionary<string,object> {
            ["requestId"]="retry",["receivedAtUtc"]=DateTime.UtcNow,["scope"]=scope,
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Accendi Desk'}]"),
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),["actionResults"]=(Action<JArray>)(_=>{}),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(round==2) {
                    Assert.That(functions.Count==0,Is.EqualTo(invalid && !corrected));
                    if(invalid && !corrected)Assert.That((string)messages.Last["content"],Does.Contain("Repeated invalid call skipped"));
                    return new JObject{["answer"]="done",["calls"]=new JArray()};
                }
                var args=JObject.Parse(round==0?"{id:'Hue/1',command:'Control.On'}":"{command:'Control.On',id:'Hue/1'}");
                if(missingId && round==0)args.Remove("id");
                else if(corrected && round==0)args["command"]="SmartLights.On";
                if(missingId && round==1)Assert.That((string)messages.Last["content"],Does.Contain("search_modules").And.Contain("domain/address"));
                var call=new JObject{["id"]="try-"+round,["name"]="api_call",["arguments"]=args};
                return new JObject{["assistant"]=JObject.Parse("{role:'assistant',content:'call'}"),["calls"]=new JArray(call)};
            })
        };
        Func<string,object,object> api=(route,body)=>{
            Assert.That(route,Is.EqualTo("System.Utility/AiGenie/Device.Execute"));
            effects++;
            if(corrected) {
                Assert.That((string)((JObject)body)["response"]["commands"][0],Is.EqualTo("Hue/1/Control.On"));
                return JObject.Parse("{outcome:'completed',results:[{Success:true}]}");
            }
            return invalid?JObject.Parse("{Status:'Error',Message:'Unsupported device command.'}"):JObject.Parse("{outcome:'error',results:[{Success:false}]}");
        };
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        loop.Invoke(null,new object[]{turn,api,null,null,null});
        Assert.That(effects,Is.EqualTo(invalid ? 1 : 2));
    }

    [TestCase(false,false)]
    [TestCase(true,false)]
    [TestCase(false,true)]
    public void ToolLimitKeepsResultsAndRejectsFurtherDeviceCalls(bool extraCall,bool authoring)
    {
        var scope=JObject.Parse("{context:{devices:true,automationPrograms:false},capabilities:{deviceControl:true}}");
        scope["capabilities"]["widgets"]=false;
        scope["capabilities"]["automation"]=authoring;
        var modules=JArray.Parse(@"[{Domain:'Hue',Address:'1',DeviceType:'Color',Name:'Desk'},
            {Domain:'Hue',Address:'2',DeviceType:'Dimmer',Name:'Ambient'},
            {Domain:'Hue',Address:'3',DeviceType:'Light',Name:'Other'}]").ToObject<HomeGenie.Data.Module[]>();
        var command=JObject.Parse("{id:'on',name:'api_call',arguments:{command:'Hue/1/Control.On'}}");
        var displayed=new List<string>();
        int effects=0, lookups=0;
        var turn=new Dictionary<string,object> {
            ["requestId"]="limit", ["receivedAtUtc"]=DateTime.UtcNow, ["scope"]=scope,
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Accendi Desk'}]"),
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),
            ["actionResults"]=(Action<JArray>)(_=>{}),
            ["displayArtifact"]=(Action<string>)displayed.Add,
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(round>1) {
                    var rows=JObject.Parse((string)messages.Last["content"])["modules"];
                    Assert.That(rows.Values<string>("id"),Is.EquivalentTo(round==2?Array.Empty<string>():new[]{"Hue/1","Hue/2"}));
                }
                if(authoring && round==22) {
                    Assert.That(functions.Select(f=>(string)f["function"]["name"]),Is.EqualTo(new[]{"author_artifact"}));
                    return new JObject{["answer"]="fine",["calls"]=new JArray()};
                }
                if(round==24) {
                    Assert.That(functions,Is.Empty);
                    Assert.That((string)messages[0]["content"],Does.Contain("Tool limit reached"));
                    Assert.That(messages.Values<string>("role").Count(r=>r=="tool"),Is.EqualTo(24));
                    if(!extraCall)return new JObject{["answer"]="fine",["calls"]=new JArray()};
                } else Assert.That(functions,Is.Not.Empty);
                var call=round==0 || round==24?command:new JObject{
                    ["id"]="group-"+round,["name"]="search_modules_by_type",
                    ["arguments"]=new JObject{["type"]="light",["group"]=round==1?"Absent":"studio"}
                };
                return new JObject{["assistant"]=JObject.Parse("{role:'assistant',content:'call'}"),["calls"]=new JArray(call)};
            })
        };
        Func<string,object,object> api=(route,body)=>{
            if(route=="HomeAutomation.HomeGenie/Config/Groups.List") {
                lookups++;
                return JArray.Parse("[{Name:'Studio',Modules:[{Domain:'Hue',Address:'1'},{Domain:'Hue',Address:'2'}]}]");
            }
            Assert.That(route,Is.EqualTo("System.Utility/AiGenie/Device.Execute"));
            effects++;
            return JObject.Parse("{outcome:'completed',results:[{Success:true}]}");
        };
        Func<string,IEnumerable<HomeGenie.Data.Module>> byType=filter=>{
            Assert.That(filter.Split(','),Does.Contain("Light").And.Contain("Sensor").And.Contain("Dimmer").And.Contain("Color").And.Not.Contain("Program"));
            return modules;
        };
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        object Run()=>loop.Invoke(null,new object[]{turn,api,byType,null,null});
        if(extraCall) {
            var error=Assert.Throws<TargetInvocationException>(()=>Run());
            Assert.That(error.InnerException,Is.TypeOf<InvalidOperationException>().With.Message.EqualTo("Tool call limit reached. 24 rounds used. Last operation: search_modules_by_type."));
            Assert.That(displayed,Is.Empty);
        } else {
            Assert.That(Run(),Is.EqualTo("fine"));
            Assert.That(displayed,Is.EqualTo(authoring?Array.Empty<string>():new[]{"fine"}));
        }
        Assert.That(effects,Is.EqualTo(1));
        Assert.That(lookups,Is.EqualTo(authoring?21:23));
    }

    [TestCase(true)]
    [TestCase(false)]
    public void SharedToolRoundRechecksControlAndReplaysOutcome(bool controlStillAllowed)
    {
        var scope=JObject.Parse("{context:{devices:true,automationPrograms:false},capabilities:{deviceControl:true}}");
        var receipts=new JArray();
        var events=new JArray();
        int effects=0, saved=0, attempts=0, rounds=0;
        var call=JObject.Parse("{id:'call-1',name:'api_call',arguments:{command:'Hue/1/Control.On'}}");
        var tool=(string)call["name"];
        var turn=new System.Collections.Generic.Dictionary<string,object> {
            ["requestId"]="test", ["receivedAtUtc"]=DateTime.UtcNow, ["scope"]=scope, ["receipts"]=receipts,
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Accendi'}]"),
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["liveScope"]=(Func<bool,JObject>)(forAction=>{
                var current=(JObject)scope.DeepClone();
                if(forAction)current["capabilities"]["deviceControl"]=controlStillAllowed;
                return current;
            }),
            ["offset"]=(Func<int>)(()=>0), ["separator"]=(Action)(()=>{}),
            ["notify"]=(Action<JObject>)(step=>events.Add(step.DeepClone())),
            ["record"]=(Action<string,string>)((name,text)=>Assert.That(name,Is.EqualTo(tool))),
            ["actionResults"]=(Action<JArray>)(results=>saved+=results.Count),
            ["actionsCompleted"]=(Action<long,int,int>)((elapsed,count,failed)=>attempts+=count),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                rounds++;
                Assert.That(functions.Select(f=>(string)f["function"]["name"]),Does.Contain(tool));
                if(round==0)return new JObject{["assistant"]=JObject.Parse("{role:'assistant',content:'call'}"),["calls"]=new JArray(call)};
                Assert.That(round,Is.EqualTo(1));
                Assert.That(messages.Values<string>("role"),Is.EqualTo(new[]{"system","user","assistant","tool"}));
                Assert.That((string)messages.Last["tool_call_id"],Is.EqualTo("call-1"));
                var result=JObject.Parse((string)messages.Last["content"]);
                Assert.That(result["error"]==null,Is.EqualTo(controlStillAllowed));
                return new JObject{["answer"]="fine",["calls"]=new JArray()};
            })
        };
        Func<string,object,object> api=(route,body)=>{
            Assert.That(route,Is.EqualTo("System.Utility/AiGenie/Device.Execute"));
            effects++;
            return JObject.Parse("{outcome:'completed',results:[{Success:true}]}");
        };
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        Assert.That(loop.Invoke(null,new object[]{turn,api,null,null,null}),Is.EqualTo("fine"));
        Assert.That(rounds,Is.EqualTo(2));
        Assert.That(attempts,Is.EqualTo(1));
        Assert.That(effects,Is.EqualTo(controlStillAllowed?1:0));
        Assert.That(saved,Is.EqualTo(effects));
        string state=controlStillAllowed?"completed":"failed";
        Assert.That(events.Values<string>("state"),Is.EqualTo(new[]{"running",state}));
        Assert.That(events.Values<string>("query"),Is.EqualTo(new[]{"Hue/1/Control.On","Hue/1/Control.On"}));
        Assert.That((long)receipts[0]["durationMs"],Is.GreaterThanOrEqualTo(0));
        Assert.That(events.Last["durationMs"],Is.EqualTo(receipts[0]["durationMs"]));
        Assert.That(receipts.Values<string>("state"),Is.EqualTo(new[]{state}));
    }


    [TestCase("933")]
    [TestCase("934")]
    [TestCase("935")]
    [TestCase("936")]
    [TestCase("937")]
    public void HostedProviderCompilesAndSubmitsToSharedChat(string address)
    {
        var providerAssembly=Compile("homegenie-ml-ai",address);
        var source=(string)XDocument.Load(Path.Combine(data,"packages/homegenie/homegenie-ml-ai/programs.xml")).Root.Elements()
            .Single(p=>(string)p.Element("Address")==address).Element("ScriptSource");
        Assert.That(source,Does.Contain("System.Utility/AiGenie/Chat.Submit").And.Not.Contain("System.Utility/AiGenie/Conversation.Run"));
        if(address=="937")return;
        var adapter=providerAssembly.GetTypes().Single(t=>t.Name.EndsWith("GenerationProvider",StringComparison.Ordinal));
        var providerName=adapter.Name.Replace("GenerationProvider","");
        Assert.That(source,Does.Contain(adapter.Name+".HttpError(response.StatusCode"));
        const string secret="sk-test-PRIVATE";
        System.Net.Http.HttpRequestException Error(int code,string body) =>
            (System.Net.Http.HttpRequestException)adapter.GetMethod("HttpError").Invoke(null,
                new object[]{(System.Net.HttpStatusCode)code,body,secret});
        Assert.That(Error(403,"{error:{message:'The caller does not have permission. BAD_PROMPT',code:'BAD_PROMPT'}}").Message,Does.Contain("The caller does not have permission.").And.Not.Contain("BAD_PROMPT"));
        Assert.That(Error(429,"{error:{message:'Project quota exhausted. BAD_PROMPT'}}").Message,Does.Contain("Quota exceeded").And.Not.Contain("BAD_PROMPT"));
        var invalid=Error(400,"{error:{status:'INVALID_ARGUMENT',message:'Invalid JSON payload received. Unknown name at contents[0].parts[1]. BAD_PROMPT',details:[{reason:'API_KEY_INVALID',metadata:{key:'"+secret+"'}}]}}");
        Assert.That(invalid.Message,Does.Contain(providerName+" HTTP 400").And.Contain("INVALID_ARGUMENT")
            .And.Contain("API_KEY_INVALID").And.Contain("contents[0].parts[1]").And.Not.Contain("BAD_PROMPT").And.Not.Contain(secret));
        Assert.That(Error(400,"{error:{message:'input must contain JSON',param:'input'}}").Message,Does.Contain("JSON mode").And.Contain("param=input"));
        Assert.That(Error(401,"{error:{message:'Incorrect API key provided: "+secret+"'}}").Message,Does.Contain("Invalid API key").And.Not.Contain(secret));
        Assert.That(Error(429,"{error:{message:'You exceeded your current quota',code:'insufficient_quota'}}").Message,Does.Contain("You exceeded your current quota.").And.Contain("insufficient_quota"));
        Assert.That(Error(529,"{type:'error',error:{type:'overloaded_error',message:'Overloaded'}}").Message,Does.Contain("overloaded_error"));
        foreach(var body in new[]{"","null","<html>"+secret+"</html>","{error:{message:{secret:'value'}}}",
            "{error:{message:'Authorization: Bearer "+secret+" BAD_PROMPT https://private.test',param:'"+secret+"'}}",new string('x',66000)}) {
            var failure=Error(503,body);
            Assert.That((int)failure.StatusCode.Value,Is.EqualTo(503));
            Assert.That(failure.Message,Does.Contain("HTTP 503").And.Not.Contain(secret).And.Not.Contain("BAD_PROMPT").And.Not.Contain("private.test"));
        }
        var request=new Dictionary<string,object>{["version"]=1,["requestId"]="test",["purpose"]="widget-goal",
            ["messages"]=JArray.Parse("[{role:'user',parts:[{text:'Hello'}]}]"),["cancellationToken"]=System.Threading.CancellationToken.None};
        Func<JArray,System.Threading.CancellationToken,JArray> resolve=(messages,_)=>messages;
        Func<JObject,System.Threading.CancellationToken,JObject> send=(_,_)=>throw invalid;
        Func<object,System.Threading.CancellationToken,JObject> geminiSend=(_,_)=>throw invalid;
        var args=address switch {
            "933"=>new object[]{request,geminiSend,"model"},
            "935"=>new object[]{request,"model",1000,resolve,send,true},
            _=>new object[]{request,"model",resolve,send,true}
        };
        var failed=JObject.FromObject(adapter.GetMethod("Generate").Invoke(null,args));
        Assert.That((string)failed["error"],Is.EqualTo(invalid.Message));
    }

    [TestCase(false)]
    [TestCase(true)]
    public void OpenAiNullOptionalMetadataPreservesCompletion(bool nullUsage)
    {
        var response = JObject.Parse("{status:'completed',incomplete_details:null,usage:{input_tokens:12,output_tokens:4,input_tokens_details:null,output_tokens_details:null},output:[]}");
        if (nullUsage) response["usage"] = JValue.CreateNull();
        var diagnostics = new JObject();
        var wire = service.GetTypes().Single(t => t.Name == "AiGenieCloudWire");
        wire.GetMethod("RecordUsage").Invoke(null, new object[] { "responses", new JObject(), response, diagnostics });
        Assert.That((string)diagnostics["finishReason"], Is.EqualTo("completed"));
        Assert.That((int)diagnostics["rounds"], Is.EqualTo(1));
        if (!nullUsage) {
            Assert.That((int)diagnostics["inputTokens"], Is.EqualTo(12));
            Assert.That((int)diagnostics["outputTokens"], Is.EqualTo(4));
        }
    }

    [TestCase("generateContent",false)]
    [TestCase("generateContent",true)]
    [TestCase("messages",false)]
    [TestCase("messages",true)]
    [TestCase("responses",false)]
    [TestCase("responses",true)]
    public void NativeTransportUsesOneLoopAndReplaysRealToolResult(string wire,bool objective)
    {
        var bridge=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        var selection=JObject.Parse("{context:{devices:false,automationPrograms:false},capabilities:{deviceControl:false}}");
        var steps=new JArray();
        int generations=0;
        var turn=new System.Collections.Generic.Dictionary<string,object>{
            ["format"]=wire,["storeId"]="test",["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","583","default_chat_prompt.json"))),
            ["requestId"]="test",["receivedAtUtc"]=DateTime.UtcNow,["token"]=System.Threading.CancellationToken.None,
            ["scope"]=selection,["liveScope"]=(Func<bool,JObject>)(_=>selection),["receipts"]=new JArray(),["offset"]=(Func<int>)(()=>0),
            ["messages"]=JArray.Parse("[{role:'user',parts:[{text:'documentazione?'}]}]"),
            ["notify"]=(Action<JObject>)(s=>steps.Add(s.DeepClone())), ["actionsCompleted"]=(Action<long,int,int>)((_,a,b)=>{}),
            ["record"]=(Action<string,string>)((a,b)=>{}),["separator"]=(Action)(()=>{}),["actionResults"]=(Action<JArray>)(_=>{}),
            ["exchange"]=(Func<JObject,System.Threading.CancellationToken,JObject>)((body,token)=>{
                string request=body.ToString();
                Assert.That(request,Does.Contain("search_knowledge").And.Not.Contain("search_modules").And.Not.Contain("api_call"));
                Assert.That(body["tools"],Is.Not.Null);
                if(objective) {
                    Assert.That(request,Does.Contain("Objective instructions").And.Not.Contain("response_mime_type"));
                    if(wire=="generateContent")Assert.That((string)body["tools"][0]["functionDeclarations"][0]["name"],Is.EqualTo("search_knowledge"));
                }
                if(++generations==1) {
                    if(wire=="generateContent")return JObject.Parse("{candidates:[{finishReason:'STOP',content:{parts:[{thoughtSignature:'signed',functionCall:{id:'x',name:'search_knowledge',args:{query:'module events'}}}]}}]}");
                    if(wire=="messages")return JObject.Parse("{stop_reason:'tool_use',content:[{type:'tool_use',id:'x',name:'search_knowledge',input:{query:'module events'}}]}");
                    return new JObject{["status"]="completed",["output"]=new JArray(new JObject{["type"]="function_call",["name"]="search_knowledge",["call_id"]="x",["arguments"]=new JObject{["query"]="module events"}.ToString()})};
                }
                Assert.That(request,Does.Contain("matching-passage").And.Contain("x"));
                Assert.That(request.Contains("save_widget"),Is.EqualTo(objective));
                if(wire=="generateContent"){Assert.That(request,Does.Contain("thoughtSignature").And.Contain("functionResponse"));return JObject.Parse("{candidates:[{finishReason:'STOP',content:{parts:[{text:'fatto'}]}}]}");}
                if(wire=="messages"){Assert.That(request,Does.Contain("tool_result"));return JObject.Parse("{stop_reason:'end_turn',content:[{type:'text',text:'fatto'}]}");}
                Assert.That(request,Does.Contain("function_call_output"));
                return JObject.Parse("{status:'completed',output:[{type:'message',content:[{type:'output_text',text:'fatto'}]}]}");
            })
        };
        Func<string,object,object> api=(route,body)=>{
            Assert.That(route,Is.EqualTo("System.Utility/ContextEngine/Knowledge.Lookup"));
            return JObject.Parse("{version:1,matches:[{topic:'goals.widget',text:'save_widget'},{topic:'widgets.layout',text:'matching-passage'}]}");
        };
        string Run(IDictionary<string,object> context)=>(string)loop.Invoke(null,new object[]{context,api,null,null,null});
        if(objective) {
            var history=(JArray)((JArray)turn["messages"]).DeepClone();
            turn["systemPrompt"]="Objective instructions";
            turn["cancellationToken"]=turn["token"];turn["notifyTool"]=turn["notify"];
            var result=(IDictionary<string,object>)loop.DeclaringType.GetMethod("RunObjective").Invoke(null,
                new object[]{turn,api,(Func<IDictionary<string,object>,string>)Run});
            Assert.That(result["state"],Is.EqualTo("completed"),result.TryGetValue("error",out var error)?error?.ToString():"");
            Assert.That(result["text"],Is.EqualTo("fatto"));
            Assert.That(((JArray)result["references"]).Count,Is.EqualTo(1));
            Assert.That(JToken.DeepEquals(history,(JArray)turn["messages"]),Is.True);
        } else {
            bridge.GetMethod("BindTransport").Invoke(null,new object[]{turn,api});
            Assert.That(Run(turn),Is.EqualTo("fatto"));
        }
        Assert.That(generations,Is.EqualTo(2));
        Assert.That(steps.Values<string>("state"),Is.EqualTo(new[]{"running","completed"}));
    }


    [Test] public void LocalObjectivePreservesToolFramesAcrossGenerationsWithoutReplay() {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation");
        var history=JArray.Parse("[{role:'user',parts:[{text:'create dashboard'}]}]");
        var frames=new Dictionary<int,JArray>();
        var request=new Dictionary<string,object>{
            ["localObjective"]=true,["objectiveFrames"]=frames,["requestId"]="save",["messages"]=history,
            ["cancellationToken"]=System.Threading.CancellationToken.None
        };
        void Step(Func<IDictionary<string,object>,string> run) {
            var result=(IDictionary<string,object>)type.GetMethod("RunObjective").Invoke(null,new object[]{request,null,run});
            Assert.That(result["state"],Is.EqualTo("completed"),result.TryGetValue("error",out var e)?e.ToString():"");
        }
        Step(turn=>{
            var messages=(JArray)turn["messages"];
            messages.Insert(0,JObject.Parse("{role:'system',content:'instructions'}"));
            messages.Add(JObject.Parse("{role:'assistant',content:'lookup'}"));
            messages.Add(JObject.Parse("{role:'tool',content:'page',tool_call_id:'abc'}"));
            return "save";
        });
        Assert.That(history.Count,Is.EqualTo(1));
        history.Add(JObject.Parse("{role:'model',parts:[{text:'save'}]}"));
        history.Add(JObject.Parse("{role:'user',parts:[{text:'receipt'}]}"));
        request["requestId"]="apply";
        Step(turn=>{
            var messages=(JArray)turn["messages"];
            Assert.That(messages.Values<string>("content"),Is.EqualTo(new[]{"create dashboard","lookup","page","save","receipt"}));
            Assert.That((string)messages[2]["tool_call_id"],Is.EqualTo("abc"));
            messages.Insert(0,new JObject());
            return "apply";
        });
        Assert.That(frames.Count,Is.EqualTo(1));
        Assert.That(history.Count,Is.EqualTo(3));
    }

    Assembly Compile(string package, string address)
    {
        var program = XDocument.Load(Path.Combine(data, "packages/homegenie", package, "programs.xml"))
            .Root.Elements().Single(p => (string)p.Element("Address") == address);
        var directory = Directory.CreateTempSubdirectory("genie-test-");
        try
        {
            string file = Path.Combine(directory.FullName, "Genie" + address + ".dll");
            var result = CSharpAppFactory.CompileScript((string)program.Element("ScriptSetup"),
                (string)program.Element("ScriptSource"), (string)program.Element("ScriptContext"), file);
            Assert.That(result.Success, Is.True,
                string.Join(Environment.NewLine, result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
            return Assembly.Load(File.ReadAllBytes(file));
        }
        finally { directory.Delete(true); }
    }

    [Test]
    public void WidgetDirectivesBelongInAttributes()
    {
        var normalize=Compile("homegenie-base","581").GetTypes().Single(t=>t.Name=="GenieResponseContract").GetMethod("Normalize");
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Countdown',widget:{javascript:'this.model().days_text=1'}}");
        void Check(string html) {
            response["widget"]["html"]=html;
            normalize.Invoke(null,new object[]{response});
        }
        foreach(var html in new[]{
            "<h2>@set(model.title_text) { $this.text = model.title_text }</h2>",
            "<span class='time-value' @set(model.days_text) { $this.text = model.days_text }>#days</span>",
            "<div>@set = 'update()'</div>", "<span>@hide-if (model.hidden)</span>"}) {
            var error=Assert.Throws<TargetInvocationException>(()=>Check(html)).InnerException;
            Assert.That(error.Message,Does.Contain("widget.html").And.Contain("HTML attributes").And.Contain("#days_text"));
        }
        Check("<span @active @set=\"$this.text(model.days_text)\" @hide-if='model.days > 2'></span>");
        Check("<span title='@set(model.text)' #days_text></span><!-- @set(foo) --><code>@if(x)</code><pre>@get(x)</pre>");
        Check("<script>const text='@set(x)';</script><style>@media(screen){}</style><p>Contact @set for help</p>");
    }

    [Test]
    public void WidgetBindingsReportBothErrorsBeforePresentationOrDeployment()
    {
        var normalize=Compile("homegenie-base","581").GetTypes().Single(t=>t.Name=="GenieResponseContract").GetMethod("Normalize");
        var response=JObject.Parse("{version:1,kind:'widget',explanation:'Countdown',widget:{html:'<span #days></span>',javascript:'this.model().days=1'}}");
        var widget=(JObject)response["widget"];
        object Run()=>normalize.Invoke(null,new object[]{response});
        string Error()=>Assert.Throws<TargetInvocationException>(()=>Run()).InnerException.Message;
        foreach (var mode in new[]{"","  ","editable","presentation"}) {
            widget["mode"]=mode;
            var checkedWidget=((JObject)Run())["widget"];
            Assert.That((string)checkedWidget["mode"],Is.EqualTo(mode=="presentation"?"presentation":null));
        }
        widget["mode"]="bad";
        Assert.That(Error(),Does.Contain("Omit widget.mode"));
        widget.Remove("mode");
        var extra=(JObject)response.DeepClone();
        ((JObject)extra["widget"]).Merge(JObject.Parse("{mode:'editable',bindings:[],graphics:[],layout:{defaultSize:'medium',sizeOptions:['small','medium','big'],fillWidth:false}}"));
        var warnings=new List<string>();
        var normalized=(JObject)normalize.DeclaringType.GetMethod("NormalizeWithWarnings").Invoke(null,new object[]{extra,(Action<string>)warnings.Add});
        Assert.That(normalized["widget"]["mode"],Is.Null);
        Assert.That(normalized["widget"]["layout"],Is.Null);
        Assert.That(normalized["widget"]["javascript"],Is.EqualTo(widget["javascript"]));
        Assert.That(string.Join(" ",warnings),Does.Contain("bindings").And.Contain("layout").And.Contain("graphics"));
        extra["widget"]["bindings"]=JArray.Parse("[{type:'Light'}]");
        Assert.Throws<TargetInvocationException>(()=>normalize.Invoke(null,new object[]{extra}));
        extra["widget"]["bindings"]=new JArray();
        extra["widget"]["layout"]["actions"]=new JArray();
        Assert.Throws<TargetInvocationException>(()=>normalize.Invoke(null,new object[]{extra}));
        widget["html"]="<h1>{{title}}</h1><span>{{days}}</span><div>{{greeting}}</div>";
        widget["javascript"]="class ChristmasCounter extends ControllerInstance {onCreate(){this.model.title='';this.model.days=1;}}";
        Assert.That(Error(),Does.Contain("{{title}}").And.Contain("#days").And.Contain("this.model.title").And.Contain("this.model().title"));
        widget["html"]="<span #days></span>";
        widget["javascript"]="class A { settings={boundModules:{lamp:{label:'Lamp',type:'Dimmer'},weather:{label:'Weather','type':'program'}}} }";
        Assert.That(Error(),Does.Contain("lamp.type").And.Contain("weather.type").And.Contain("typeFilter").And.Contain("fieldFilter"));
        widget["javascript"]="this.settings={boundModules:{room:{label:'Room',fields:'Sensor.Temperature'}}}";
        Assert.That(Error(),Does.Contain("room.fields").And.Contain("defaultField"));
        widget["javascript"]="class A { settings={type:'other',boundModules:{lamp:{label:'Lamp',labelKey:'name',typeFilter:'Color,Dimmer',fieldFilter:'Status.Level',defaultModule:'Hue:1',defaultField:'Status.Level',includeDomains:'Hue'}, ...roles, room:dynamicRole, [name]:{type:'other'}}}; data={type:'chart'} }";
        Assert.DoesNotThrow(()=>Run());
        widget["javascript"]="this . model /* comment */ . days = 1";
        Assert.That(Error(),Does.Contain("this.model().days"));
        widget["javascript"]="this.model().days=1; // this.model.days\nconst s='this.model.days'; const r=/this.model.days/;";
        widget["html"]="<!-- {{ignore}} --><pre>{{sample}}</pre><span #days></span>";
        Assert.DoesNotThrow(()=>Run());
        response["kind"]="composite";
        response["language"]="csharp";
        response["automation"]=JObject.Parse("{action:'create',name:'Timer',setup:'',main:'Run();'}");
        response["binding"]=JObject.Parse("{domain:'Test',address:'1',properties:['Status.Level']}");
        widget["html"]="<span>{{ nome_campo }}</span>";
        Assert.That(Error(),Does.Contain("{{ nome_campo }}"));
        widget["html"]="<span #nome_campo></span>";
        Assert.DoesNotThrow(()=>Run());
    }

    [TestCase("widget", "widgets.fundamentals", "widgets.graphics")]
    [TestCase("program", "automation.lifecycle", "api.modules")]
    [TestCase("composite", "automation.lifecycle", "widgets.fundamentals")]
    public void AuthorTopicsSkipOnlyIncludedReferences(string kind,string basic,string other)
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var select=type.GetMethod("SelectTopics",BindingFlags.NonPublic|BindingFlags.Static);
        string[] Select(params string[] ids)=>(string[])select.Invoke(null,new object[]{kind,new JArray(ids)});
        Assert.That(Select("core.identity","core.behavior",basic),Is.Empty);
        var extras=kind=="program" ? new[]{"api.modules","api.network","api.events","api.storage"}
            : new[]{"widgets.graphics","widgets.layout","widgets.games","widgets.bindings"};
        Assert.That(Select(new[]{basic,other}.Concat(extras).ToArray()),Is.EqualTo(extras));
        var limit=Assert.Throws<TargetInvocationException>(()=>Select(extras.Append(kind=="program"?"api.index":"widgets.composition").ToArray()));
        Assert.That(limit.InnerException.Message,Does.Contain("at most four"));
        var invalid=kind=="program"?"widgets.fundamentals":kind=="widget"?"automation.lifecycle":"unknown.topic";
        var error=Assert.Throws<TargetInvocationException>(()=>Select(basic,invalid,"bad.id"));
        Assert.That(error.InnerException.Message,Does.Contain(invalid).And.Contain("bad.id").And.Contain(extras[0]).And.Not.Contain(basic));
    }

    [TestCase("widget", "widgets.graphics")]
    [TestCase("program", "server.scripting")]
    [TestCase("composite", "widgets.bindings")]
    public void AuthoringComposesOnlyTheRequestedReferences(string kind,string topic)
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var scope=JObject.Parse("{version:1,message:'Create',context:{devices:false,automationPrograms:false,widgets:false,dashboards:false,deepKnowledge:false},capabilities:{deviceControl:true,automation:true,widgets:true}}");
        var turn=new Dictionary<string,object>{
            ["validationHints"]=new JArray("test-authoring-hint"),
            ["requestId"]="selective",["token"]=System.Threading.CancellationToken.None,
            ["liveScope"]=(Func<bool,JObject>)(_=>scope)};
        var prompts=new List<string>();
        var contract=Compile("homegenie-base","581").GetTypes().Single(t=>t.Name=="GenieResponseContract").GetMethod("Normalize");
        Func<string,object,object> api=(route,body)=>{
            if(route.EndsWith("/Context.Policy"))return new JObject{["context"]=scope["context"],["profileKey"]="test"};
            if(route.EndsWith("/Prompt.Compose"))return Compose(JObject.FromObject(body));
            if(route.EndsWith("/Response.Normalize"))return contract.Invoke(null,new[]{body});
            throw new Exception("Unexpected API "+route);
        };
        Func<int,JArray,JArray,JObject> generate=(round,messages,functions)=>{
            string prompt=(string)messages[0]["content"];
            Assert.That(prompt.Contains("test-authoring-hint"),Is.EqualTo(kind!="program"));
            Assert.That(messages.Skip(1).Any(m=>m.ToString().Contains("test-authoring-hint")),Is.False);
            prompts.Add(prompt);
            Assert.That(prompt,Does.EndWith("No Markdown fences or surrounding text. Examples are reference only."));
            Assert.That(prompt.Split("Output: one version-1 JSON object.").Length,Is.EqualTo(2));
            if(round==0 && kind=="widget")return new JObject{["answer"]="{\"version\":1,\"kind\":\"context\",\"explanation\":\"More\",\"resources\":{\"topics\":[\"widgets.fundamentals\",\"widgets.games\",\"widgets.graphics\"]}}"};
            if(round==1) {
                Assert.That((string)messages.Last["content"],Does.Contain("# Interactive games").And.Not.Contain("# Layout and graphics").And.Not.Contain("# Widget fundamentals").And.Not.Contain("# Graphics, charts"));
                Assert.That(prompt,Is.EqualTo(prompts[0]));
            }
            return new JObject{["answer"]="{\"version\":1,\"kind\":\"reply\",\"explanation\":\"Done\"}"};
        };
        var parameters=new JObject{["kind"]=kind,["topics"]=new JArray(topic,topic)};
        if(kind=="widget") {
            var local=Compile("homegenie-ml-ai","940").GetTypes().Single(t=>t.Name=="LailamaChatFormat");
            dynamic format=Activator.CreateInstance(local,"qwen-function","tool_call","tool_response","qwen4-no-think");
            var calls=(JArray)format.Calls("<tool_call>\n<function=author_artifact>\n<parameter=kind>\nwidget\n</parameter>\n<parameter=topics>\n[\"widgets.fundamentals\",\"widgets.graphics\"]\n</parameter>\n</function>\n</tool_call>");
            parameters=(JObject)calls.Single()["arguments"];
        }
        var history=JArray.Parse("[{role:'user',content:'Create'}]");
        object Run()=>type.GetMethod("Author").Invoke(null,new object[]{scope,history,turn,generate,api,data,parameters,null,null,null});
        var result=(JObject)Run();
        Assert.That((string)result["outcome"],Is.EqualTo("completed"),result.ToString());
        string prompt=prompts[0];
        Assert.That(prompts.Count,Is.EqualTo(kind=="widget"?2:1));
        var shape=JObject.Parse(prompt.Split('\n').Single(l=>l.StartsWith("Example output shape")).Split(new[]{"placeholders): "},StringSplitOptions.None)[1]);
        Assert.That((string)shape["kind"],Is.EqualTo(kind));
        Assert.That(shape["widget"]!=null,Is.EqualTo(kind!="program"));
        if(kind!="program") {
            Assert.That(shape["widget"]["settings"],Is.Null);
            Assert.That((string)shape["widget"]["javascript"],Does.Contain("extends ControllerInstance { settings={defaultSize:"));
            Assert.That(prompt,Does.Contain("class field inside widget.javascript only"));
        }
        Assert.That(shape["automation"]!=null,Is.EqualTo(kind!="widget"));
        Assert.That(shape["binding"]!=null,Is.EqualTo(kind=="composite"));
        Assert.That(contract.Invoke(null,new object[]{shape}),Is.Not.Null);
        Assert.That(prompt.Contains("# Events and scheduler"),Is.EqualTo(kind=="program"));
        Assert.That(prompt.Contains("## HomeGenie layout"),Is.EqualTo(topic=="widgets.graphics"));
        if(kind!="program")Assert.That(prompt,Does.Contain("model() is a method").And.Contain("No Mustache interpolation"));
        Assert.That(prompt.Split("# Widget fundamentals").Length,Is.EqualTo(kind=="program"?1:2));
        Assert.That(prompt.Split("# Program lifecycle and companion interfaces").Length,Is.EqualTo(kind=="widget"?1:2));
        Assert.That(prompt.Contains("Never apply menu padding to :host, root or body"),Is.EqualTo(kind!="program"));
        Assert.That(prompt.Contains(".header { padding-right:var(--widget-menu-space,0px); }"),Is.EqualTo(kind!="program"));
        Assert.That(prompt.Contains("ZxQuery has no .text()"),Is.EqualTo(kind!="program"));
        if(kind!="program") {
            Assert.That(prompt,Does.Contain("Do not use HTML id attributes").And.Contain("<div #name></div>")
                .And.Contain("this.field('name').get()").And.Not.Contain("id=\"items\""));
        }
        Assert.That(prompt.Contains("this.declare({start:()=>this.startGame(),playing:()=>!!this.running})"),Is.EqualTo(kind!="program"));
        Assert.That(prompt.Contains("@hide-if=\"playing()\""),Is.EqualTo(kind!="program"));
        Assert.That(prompt.Contains("@active is a valueless flag"),Is.EqualTo(kind!="program"));
        Assert.That(prompt.Contains("## Composite binding"),Is.EqualTo(kind=="composite"));
        Assert.That(prompt,Does.Contain("Check the fix against the failing case."));
        Assert.That(prompt.Contains("viewActive && !document.hidden && !disposed"),Is.EqualTo(kind!="program"));
        if(kind!="program") {
            Assert.That(prompt,Does.Contain("without changing viewActive").And.Contain("cancel pending work"));
            Assert.That(prompt,Does.Contain("@set=\"void 0\""));
        }
        Assert.That(prompt,Does.Not.Contain("# Unattended orchestration"));
        Assert.That(prompt.Contains("this.model().score = n;"),Is.EqualTo(kind!="program"));
        if(kind=="widget") {
            scope["capabilities"]["deviceControl"]=false;
            var full=(JObject)type.GetMethod("PrepareAuthoring").Invoke(null,new object[]{scope,"#use-skill homegenie-genie",data,api});
            int fullBytes=Encoding.UTF8.GetByteCount((string)full["systemPrompt"]);
            TestContext.Out.WriteLine($"Full authoring: {fullBytes} bytes");
            Assert.That(Encoding.UTF8.GetByteCount(prompt),Is.LessThan(fullBytes/3));
            Assert.That(prompt,Does.Contain("onDispose()").And.Contain("refresh:inactive").And.Contain("ControllerInstance").And.Contain("# Graphics, charts").And.Not.Contain("Program.AddOption"));
            Assert.That(Encoding.UTF8.GetByteCount(prompt),Is.LessThan(16384));
            parameters["topics"]=new JArray("widgets.graphics\n#use-skill homegenie-genie");
            Assert.That(Assert.Throws<TargetInvocationException>(()=>Run()).InnerException,Is.TypeOf<ArgumentException>());
            parameters["topics"]=new JArray("api.modules");
            Assert.That(Assert.Throws<TargetInvocationException>(()=>Run()).InnerException,Is.TypeOf<ArgumentException>());
            parameters["topics"]=new JArray();
            scope["capabilities"]["widgets"]=false;
            Assert.That(Assert.Throws<TargetInvocationException>(()=>Run()).InnerException,Is.TypeOf<ArgumentException>());
        }
        if (topic == "widgets.bindings")
            Assert.That(prompt, Does.Contain("Sensor.Temperature defaults to Celsius")
                .And.Contain("utils.format.fieldValue(field)").And.Contain("utils.preferences.units.temperature")
                .And.Contain("Respect explicit units, convert once"));
        else Assert.That(prompt,Does.Not.Contain("Sensor.Temperature defaults to Celsius"));
        if (topic == "widgets.bindings")
            Assert.That(prompt, Does.Contain("An explicit display request overrides the preference"));
        if (kind != "program")
            Assert.That(prompt, Does.Contain("this.view('.lamp')").And.Contain(".get() for DOM access")
                .And.Contain("context.view()").And.Contain("module.field(key) returns ModuleField"));
        Assert.That(prompt.Split("## settings.boundModules").Length,Is.EqualTo(topic=="widgets.bindings"?2:1));
        TestContext.Out.WriteLine($"Selective {kind} with {topic}: {Encoding.UTF8.GetByteCount(prompt)} bytes");
    }

    [TestCase("responses","input","content")]
    [TestCase("messages","messages","content")]
    [TestCase("generateContent","contents","parts")]
    public void ClockOnlyAppearsInCurrentCloudTurn(string format,string key,string parts)
    {
        var wire=service.GetTypes().Single(t=>t.Name=="AiGenieCloudWire").GetMethod("Request");
        var history=JArray.Parse(@"[{role:'system',content:'stable'},{role:'user',parts:[{text:'before'}]},
            {role:'model',parts:[{text:'ok'}]},{role:'user',server_time:'2026-12-23 Wed 23:59 +01:00',parts:[{text:'tomorrow?'}]}]");
        var original=history.DeepClone();
        var body=(JObject)wire.Invoke(null,new object[]{format,history,new JArray()});
        var current=body[key].Last[parts];
        Assert.That((string)current.First["text"],Is.EqualTo("Server time: 2026-12-23 Wed 23:59 +01:00"));
        Assert.That((string)current.Last["text"],Is.EqualTo("tomorrow?"));
        Assert.That(current.Count(),Is.EqualTo(2));
        Assert.That(body.ToString(),Does.Not.Contain("server_time"));
        if(format=="generateContent") {
            Assert.That(current.Children<JObject>().All(part=>part.Count==1 && part["text"]?.Type==JTokenType.String),Is.True);
            Assert.That((string)body["contents"].Last["role"],Is.EqualTo("user"));
        } else Assert.That((string)current.First["type"],Is.EqualTo(format=="messages"?"text":"input_text"));
        Assert.That(body.ToString().Split("Server time:").Length,Is.EqualTo(2));
        Assert.That(JToken.DeepEquals(history,original),Is.True);
    }

    [TestCase("responses","parameters")]
    [TestCase("messages","input_schema")]
    [TestCase("generateContent","parametersJsonSchema")]
    public void ArtifactToolSchemaReachesProvider(string format,string field)
    {
        var capabilities=JObject.Parse("{widgets:true,automation:false,deviceControl:false}");
        var chat=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var schema=(JObject)chat.GetMethod("AuthorParameters").Invoke(null,new object[]{capabilities});
        var guidance=(string)schema["properties"]["topics"]["description"];
        Assert.That(guidance,Does.Contain("Omit for basics").And.Contain("widgets.bindings only for real modules"));
        var programSchema=(JObject)chat.GetMethod("AuthorParameters").Invoke(null,new object[]{JObject.Parse("{widgets:false,automation:true,deviceControl:false}")});
        Assert.That((string)programSchema["properties"]["topics"]["description"],Does.Not.Contain("widgets.bindings"));
        var fn=new JObject{["name"]="author_artifact",["description"]="Create",["parameters"]=schema};
        var tools=new JArray(new JObject{["type"]="function",["function"]=fn});
        var wire=service.GetTypes().Single(t=>t.Name=="AiGenieCloudWire");
        var body=(JObject)wire.GetMethod("Request").Invoke(null,new object[]{format,JArray.Parse("[{role:'user',content:'hello'}]"),tools});
        var declaration=body["tools"][0];
        if(format=="generateContent")declaration=declaration["functionDeclarations"][0];
        Assert.That(declaration[field]["properties"]["kind"]["enum"].Values<string>(),Is.EqualTo(new[]{"widget"}));
        Assert.That(declaration[field]["properties"]["topics"]["items"]["enum"].Values<string>(),Does.Contain("widgets.graphics").And.Not.Contain("api.modules"));
    }

    JObject Compose(JObject request, string development = null, string folder = null)
    {
        var instance = Activator.CreateInstance(catalog, folder ?? data, development);
        return (JObject)catalog.GetMethod("Compose").Invoke(instance, new object[] { request });
    }

    [TestCase(false,true)]
    [TestCase(true,false)]
    [TestCase(false,false)]
    [TestCase(true,true)]
    public void ChatDistinguishesSchedulingContextFromWritePermission(bool share,bool write)
    {
        var scope=JObject.Parse("{context:{devices:true,widgets:false},capabilities:{deviceControl:true,widgets:true}}");
        scope["context"]["automationPrograms"]=share;
        scope["capabilities"]["automation"]=write;
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation");
        var hints=(string)loop.GetMethod("AccessHints",BindingFlags.Static|BindingFlags.NonPublic).Invoke(null,new object[]{scope});
        Assert.That(hints,Does.Contain("New widgets allowed without Widgets context"));
        scope["capabilities"]["widgets"]=false;
        var denied=(string)loop.GetMethod("AccessHints",BindingFlags.Static|BindingFlags.NonPublic).Invoke(null,new object[]{scope});
        Assert.That(denied,Does.Contain("Widgets permission").And.Not.Contain("New widgets allowed"));
        Assert.That(hints.Contains("Automation Programs context"),Is.EqualTo(!share));
        Assert.That(hints.Contains("Automation permission"),Is.EqualTo(!write));
        Assert.That(hints.Contains("manage recurring schedules"),Is.EqualTo(!write));
        Assert.That(hints.Contains("Scheduler tools only"),Is.EqualTo(share));
        Assert.That(hints,Does.Contain("Widgets context").And.Contain("what to enable").And.Not.Contain("Widgets permission").And.Not.Contain("Scheduling unavailable"));
    }

    [Test]
    public void WidgetLayoutLoadsOnDemandOnlyOnce()
    {
        var type=service.GetTypes().Single(t=>t.Name=="AiGenieInteractiveChat");
        var flags=BindingFlags.NonPublic|BindingFlags.Static;
        string template=(string)type.GetMethod("AuthorTemplate",flags)
            .Invoke(null,new object[]{"widget",Array.Empty<string>()});
        var initial=Compose(new JObject{["template"]=template});
        string basic=(string)initial["prompt"];
        TestContext.Out.WriteLine($"Basic widget references: {Encoding.UTF8.GetByteCount(basic)} bytes");
        Assert.That(basic,Does.Contain("this.model().score").And.Not.Contain("material-symbols-outlined"));
        var loaded=(JArray)initial["topics"];
        Func<string,object,object> api=(route,body)=>Compose(JObject.FromObject(body));
        string Load(string topic)=>(string)type.GetMethod("MoreTopics",flags)
            .Invoke(null,new object[]{"widget",new JArray(topic),loaded,api});
        Assert.That(basic,Does.Not.Contain("## settings.boundModules"));
        string roles=Load("widgets.bindings");
        Assert.That(roles,Does.Contain("Required when the user selects a module").And.Contain("## settings.boundModules").And.Contain("typeFilter:'Dimmer,Color'")
            .And.Contain("Sensor.Temperature").And.Contain("defaultModule:").And.Contain("defaultField"));
        Assert.That(Load("widgets.controls"),Does.Contain("this.subscribe(level, render)").And.Contain("lamp?.field('Status.Level')")
            .And.Contain("Control.On").And.Contain("Control.Off").And.Contain("Control.Level', Number(e.target.value)")
            .And.Contain("f.decimalValue * 100").And.Contain("dim(event)").And.Not.Contain("$event"));
        Assert.That(Load("widgets.layout"),Does.Contain(".body { flex:1 1 0; min-height:0;")
            .And.Contain("Keep vertical gaps equal.").And.Contain("material-symbols-outlined").And.Contain("# Layout and graphics")
            .And.Contain("@import 'assets/styles/widget-ui.css';"));
        Assert.That(Load("widgets.dashboards"),Does.Not.Contain("## settings.boundModules"));
        Assert.That(Load("widgets.games"),Does.Contain("# Interactive games").And.Not.Contain("material-symbols-outlined"));
    }

    [Test]
    public void ChatRefreshesStockFieldsWithoutEditingCustomPrompts()
    {
        var tools=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var folder=Directory.CreateTempSubdirectory("genie-prompt-");
        try {
            var defaults=File.ReadAllText(Path.Combine(data,"programs","583","default_chat_prompt.json"));
            File.WriteAllText(Path.Combine(folder.FullName,"default_chat_prompt.json"),defaults);
            var custom=JObject.Parse(defaults);
            custom["instructions"]="My rules.";
            custom["tools"]["search_modules"]["description"]="My device search.";
            custom["tools"]["search_parameter"]["description"]="Discover readable parameters. Unknown module → omit terms for all.";
            custom["tools"]["api_call"]["description"]="Immediate device action. Verified ID. Standard commands need no lookup. Color + brightness → ColorHsb only.";
            string path=Path.Combine(folder.FullName,"chat_prompt.json");
            File.WriteAllText(path,custom.ToString());
            var active=(JObject)tools.GetMethod("LoadPrompt").Invoke(null,new object[]{folder.FullName});
            Assert.That((string)active["instructions"],Is.EqualTo("My rules."));
            Assert.That((string)active["tools"]["search_modules"]["description"],Is.EqualTo("My device search."));
            Assert.That((string)active["tools"]["search_parameter"]["description"],Does.Contain("Unknown parameter"));
            Assert.That((string)active["tools"]["api_call"]["description"],Does.Contain("one-time"));
            Assert.That(File.ReadAllText(path),Is.EqualTo(custom.ToString()));
        } finally { folder.Delete(true); }
    }

    [Test]
    public void ChatClarificationAndSearchRulesStayScoped()
    {
        var tools=service.GetTypes().Single(t=>t.Name=="AiGenieChatTools");
        var settings=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","583","default_chat_prompt.json")));
        string Prompt(bool share)=>(string)tools.GetMethod("SystemMessage").Invoke(null,new object[]{settings,share});
        Assert.That(Prompt(false),Does.Contain("Clarifications complete pending requests").And.Contain("Never replay").And.Not.Contain("once-in"));
        Assert.That(Prompt(true),Does.Contain("Never execute future actions now").And.Not.Contain("once-in"));
        Assert.That((string)settings["tools"]["search_modules"]["description"],Does.Contain("search_modules_by_type").And.Contain("Ambiguous"));
        Assert.That((string)settings["tools"]["search_parameter"]["description"],Does.Contain("Unknown parameter"));
        TestContext.Out.WriteLine($"Chat instructions (private/shared): {Encoding.UTF8.GetByteCount(Prompt(false))}/{Encoding.UTF8.GetByteCount(Prompt(true))} bytes");
    }

    [Test]
    public void SchedulerChatRoundTrip()
    {
        var tools = service.GetTypes().Single(t => t.Name == "AiGenieSchedules");
        var scope = JObject.Parse("{context:{automationPrograms:true,devices:true},capabilities:{automation:true,deviceControl:true}}");
        var scheduler = new HomeGenie.Automation.Scheduler.SchedulerService(null);
        var presets = (JArray)tools.GetMethod("Presets").Invoke(null, new object[] { Path.Combine(data,"..") });
        int writes = 0;
        bool revoke = false, ignore = false;
        object Api(string route, object body)
        {
            const string root = "HomeAutomation.HomeGenie/Automation/Scheduling.";
            var p = route.Substring(root.Length).Split('/').Select(Uri.UnescapeDataString).ToArray();
            if (p[0] == "List") return Newtonsoft.Json.JsonConvert.SerializeObject(scheduler.Items);
            if (p[0] == "ListOccurrences")
            {
                var command = new MIG.MigInterfaceCommand(route, body);
                if (command.GetOption(2) != p[3]) throw new InvalidOperationException("Bad cron encoding");
                var start = DateTime.Parse(p[2], System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.AssumeLocal).ToUniversalTime();
                var hits = scheduler.GetScheduling(start, start.AddHours(int.Parse(p[1])).AddSeconds(-1), p[3]);
                if (revoke) scope["capabilities"]["automation"] = false;
                return hits.Count == 0 ? new JArray() : new JArray(new JObject {
                    ["CronExpression"] = p[3],
                    ["Occurrences"] = new JArray(hits.Select(t => (double)new DateTimeOffset(t).ToUnixTimeMilliseconds()))
                });
            }
            writes++;
            if (ignore) return null;
            switch (p[0])
            {
                case "Update":
                    var input = Newtonsoft.Json.JsonConvert.DeserializeObject<HomeGenie.Automation.Scheduler.SchedulerItem>((string)body);
                    var item = scheduler.AddOrUpdate(input.Name, input.CronExpression, input.Data, input.Description, input.Script);
                    item.BoundDevices = input.BoundDevices;
                    item.BoundModules = input.BoundModules;
                    break;
                case "Enable": scheduler.Enable(p[1]); break;
                case "Disable": scheduler.Disable(p[1]); break;
                case "Delete": scheduler.Remove(p[1]); break;
                default: throw new InvalidOperationException(route);
            }
            return null;
        }
        JObject Call(string tool, string args) => (JObject)tools.GetMethod("Run").Invoke(null, new object[] {
            tool, JObject.Parse(args), (Func<JObject>)(() => scope), (Func<string,object,object>)Api,
            (Func<string,string>)(id => id == "Hue/1" ? "Light" : null), presets
        });
        int CountTools()
        {
            var definitions = new JArray();
            tools.GetMethod("Register").Invoke(null, new object[] { definitions, scope, presets });
            string Help(string name)=>(string)definitions.Single(f=>(string)f["function"]["name"]==name)["function"]["description"];
            if(definitions.Count>0) {
                Assert.That(Help("list_schedule_occurrences"),Does.Contain("returned date").And.Contain("per day"));
                var date=definitions.Single(f=>(string)f["function"]["name"]=="list_schedule_occurrences")["function"]["parameters"]["properties"]["date"];
                Assert.That((string)date["description"],Does.Contain("today or tomorrow literally"));
                Assert.That(Help("list_schedules"),Does.Contain("list_schedule_occurrences").And.Contain("date only"));
                Assert.That(Help("list_schedule_occurrences"),Does.Contain("date only").And.Contain("all enabled")
                    .And.Contain("search_knowledge").And.Contain("automation.enhanced-crontab"));
            }
            var save = definitions.SingleOrDefault(f => (string)f["function"]["name"] == "save_schedule");
            if (save != null)
            {
                var help=(string)save["function"]["parameters"]["properties"]["actions"]["description"];
                Assert.That(help,Does.Contain("automation.scheduler-actions").And.Not.Contain("command_turn_on"));
                var page=JObject.Parse("{topic:'automation.scheduler-actions'}");
                var attach=tools.GetMethod("AddActionReference");
                attach.Invoke(null,new object[]{page,presets});
                Assert.That(page["wizardActions"]["command_turn_on"],Is.TypeOf<JArray>());
                Assert.That(page["wizardActions"]["command_set_level"].Values<string>(),Does.Contain("level"));
                foreach(var other in new[]{new JObject(),JObject.Parse("{topic:'widgets.layout'}")}) {
                    attach.Invoke(null,new object[]{other,presets});
                    Assert.That(other["wizardActions"],Is.Null);
                }
            }
            return definitions.Count;
        }
        Assert.That(CountTools(), Is.EqualTo(6));
        const string multi="(0 10 * * *)\r\n :\n(0 11 * * *)";
        scheduler.AddOrUpdate("Multi",multi,"{}","","");
        var savedPreview=Call("list_schedule_occurrences","{name:'Multi',start:'2026-01-12 09:00',hours:3}");
        Assert.That(savedPreview["error"],Is.Null,savedPreview.ToString());
        Assert.That((int)savedPreview["count"],Is.EqualTo(2));
        Assert.That(scheduler.Get("Multi").CronExpression,Is.EqualTo(multi));
        scheduler.Enable("Multi");
        scheduler.AddOrUpdate("Disabled","0 12 * * *","{}","","");
        scheduler.Disable("Disabled");
        scheduler.AddOrUpdate("Invalid","@Invalid","{}","","");
        scheduler.Enable("Invalid");
        scheduler.AddOrUpdate("OtherDay","0 6 * * 2","{}","","");
        scheduler.Enable("OtherDay");
        scheduler.AddOrUpdate("OldOnce","0 13 12 1 *","{itemType:'4',from:'2025-01-12'}","","");
        scheduler.Enable("OldOnce");
        var agenda=Call("list_schedule_occurrences","{date:'2026-01-12'}");
        Assert.That(agenda["error"],Is.Null,agenda.ToString());
        Assert.That(agenda["events"].Values<string>("name"),Is.EqualTo(new[]{"Multi"}),agenda.ToString());
        Assert.That(agenda["events"][0]["times"].Values<string>(),Is.EqualTo(new[]{"10:00","11:00"}));
        Assert.That((bool)agenda["partial"],Is.True);
        Assert.That(agenda["failed"].Values<string>(),Is.EqualTo(new[]{"Invalid"}));
        Assert.That(Call("list_schedule_occurrences","{date:'2026-02-30'}")["error"],Is.Not.Null);
        Assert.That(Call("list_schedule_occurrences","{date:'tomorrow',name:'Multi'}")["error"],Is.Not.Null);
        foreach(string key in new[]{"Multi","Disabled","Invalid","OtherDay","OldOnce"})scheduler.Remove(key);
        Assert.That((string)Call("list_schedule_occurrences","{date:'tomorrow'}")["date"],Is.EqualTo(DateTime.Today.AddDays(1).ToString("yyyy-MM-dd",System.Globalization.CultureInfo.InvariantCulture)));
        Assert.That(writes,Is.Zero);
        const string create = "{mode:'create',name:'Porch light',cron:'*/5 * * * *',modules:['Hue/1'],script:'$$.boundModules.on();'}";
        const string name = "{name:'Porch light'}";
        var preview = Call("list_schedule_occurrences", "{cron:'*/5 * * * *',start:'2026-01-12 12:00',hours:1}");
        Assert.That((int?)preview["count"], Is.EqualTo(12), preview.ToString());
        var xmlPreview=Call("list_schedule_occurrences","{cron:'0 6 * * *',start:'2026-01-12 00:00',hours:'24'}");
        Assert.That((int?)xmlPreview["hours"],Is.EqualTo(24),xmlPreview.ToString());
        foreach(var bad in new[]{"0","745","24.0","1e2","yes"})
            Assert.That(Call("list_schedule_occurrences","{cron:'0 6 * * *',hours:'"+bad+"'}")["error"],Is.Not.Null);
        Assert.That((string)preview["first_occurrences"][0], Is.EqualTo("2026-01-12 12:00"));
        Assert.That(Call("save_schedule", "{mode:'create',name:'bad',cron:'* * * * *',script:'if ('}")["error"], Is.Not.Null);
        Assert.That(Call("save_schedule", "{mode:'create',name:'bad',cron:'0 0 1 1 *',start:'2026-06-01 00:00'}")["error"], Is.Not.Null);
        Assert.That(Call("save_schedule", "{mode:'create',name:'bad',cron:'@bad'}")["error"], Is.Not.Null);
        scope["capabilities"]["deviceControl"] = false;
        Assert.That(Call("save_schedule", create)["error"], Is.Not.Null);
        scope["capabilities"]["deviceControl"] = true;
        revoke = true;
        Assert.That(Call("save_schedule", create)["error"], Is.Not.Null);
        Assert.That(CountTools(), Is.EqualTo(3));
        Assert.That(writes, Is.Zero);
        revoke = false;
        scope["capabilities"]["automation"] = true;
        var created = Call("save_schedule", create);
        Assert.That((bool?)created["enabled"], Is.True, created.ToString());
        Assert.That(Call("save_schedule", create)["error"], Is.Not.Null);
        Assert.That(writes, Is.EqualTo(1));
        var rules=Call("list_schedules", "{terms:'porch'}");
        Assert.That(rules["schedules"].Count(), Is.EqualTo(1));
        Assert.That((string)rules["time_zone"],Is.EqualTo(TimeZoneInfo.Local.Id));
        Assert.That((string)rules["server_time"],Does.Match(@"^\d{4}-\d\d-\d\d \d\d:\d\d$"));
        Assert.That((bool?)Call("set_schedule_enabled", "{name:'Porch light',enabled:false}")["enabled"], Is.False);
        var update = Call("save_schedule", "{mode:'update',name:'Porch light',cron:'0 19 * * 0'}");
        Assert.That((bool?)update["enabled"], Is.False, update.ToString());
        var details = Call("get_schedule", name);
        Assert.That((string)details["device_types"][0], Is.EqualTo("Light"));
        Assert.That((string)details["modules"][0]["Address"], Is.EqualTo("1"));
        Assert.That((string)details["script"], Is.EqualTo("$$.boundModules.on();"));
        Assert.That((int)details["item_type"], Is.EqualTo(1));
        Assert.That((string)JObject.Parse(scheduler.Get("Porch light").Data)["action"]["type"], Is.EqualTo("script"));
        Assert.That((int?)Call("list_schedule_occurrences", name)["count"], Is.GreaterThan(0));
        Assert.That((bool?)Call("set_schedule_enabled", "{name:'Porch light',enabled:true}")["enabled"], Is.True);
        Assert.That((string)details["wizard"]["time"][0]["start"], Is.EqualTo("19:00"));
        Assert.That(details["wizard"]["occur_dayow_sel"].Values<string>(), Is.EqualTo(new[]{"0"}));
        var weekdays = Call("save_schedule", "{mode:'update',name:'Porch light',cron:'0 15 * * 1-5',start:'2026-12-21 00:00',hours:168}");
        Assert.That((int?)weekdays["preview"]?["count"], Is.EqualTo(5), weekdays.ToString());
        Assert.That(Call("save_schedule", "{mode:'update',name:'Porch light',cron:'* * * * 1-5',times:['15:00'],start:'2026-12-21 00:00',hours:168}")["error"], Is.Null);
        var clocks = Call("get_schedule", name)["wizard"];
        Assert.That((int)clocks["itemType"], Is.EqualTo(1));
        Assert.That((int)clocks["occur_dayom_type"], Is.EqualTo(3));
        Assert.That(clocks["occur_dayow_sel"].Values<string>(), Is.EqualTo(new[]{"1","2","3","4","5"}));
        Assert.That((string)clocks["time"][0]["start"], Is.EqualTo("15:00"));
        Assert.That((string)clocks["time"][0]["end"], Is.EqualTo("15:00"));
        Assert.That((int)clocks["occur_hour_type"], Is.EqualTo(1));
        Assert.That((int)clocks["occur_min_type"], Is.EqualTo(1));
        Assert.That(scheduler.Get("Porch light").CronExpression, Is.EqualTo("0 15 * * 1-5"));
        Assert.That(Call("save_schedule", "{mode:'update',name:'Porch light',cron:'0,30 7,19 1,15 1-3 *',start:'2027-01-01 00:00',hours:24}")["error"], Is.Null);
        var monthly = Call("get_schedule", name)["wizard"];
        Assert.That(monthly["time"].Select(t => (string)t["start"]), Is.EqualTo(new[]{"07:00","07:30","19:00","19:30"}));
        Assert.That(monthly["occur_month_sel"].Values<string>(), Is.EqualTo(new[]{"1","2","3"}));
        Assert.That(monthly["occur_dayom_sel"].Values<string>(), Is.EqualTo(new[]{"1","15"}));
        var slot = Call("save_schedule", "{mode:'update',name:'Porch light',cron:'* * * * *',times:['23:50-00:09']," +
            "start:'2026-12-16 00:00',hours:24,actions:[{when:'start',id:'command_turn_on'}," +
            "{when:'start',id:'command_set_level',config:{level:0.4}},{when:'end',id:'command_turn_off'}]}");
        Assert.That((int?)slot["preview"]?["count"], Is.EqualTo(20), slot.ToString());
        var visual = Call("get_schedule", name);
        var wizard = visual["wizard"];
        Assert.That((string)wizard["time"][0]["end"], Is.EqualTo("00:09"));
        Assert.That((string)wizard["action"]["template"]["forStart"]["commands"][1]["id"], Is.EqualTo("command_set_level"));
        Assert.That((bool)wizard["action"]["template"]["forEach"]["enabled"], Is.False);
        using (var engine = new Jint.Engine())
        {
            engine.Execute("var hits=[], prev=false, next=true, $$={onPrevious:()=>prev,onNext:()=>next," +
                "boundModules:{on:()=>hits.push('on'),off:()=>hits.push('off'),set level(v){hits.push(v)}}};");
            var code = (string)visual["script"];
            engine.Execute(code);
            engine.Execute("prev=true;").Execute(code);
            engine.Execute("next=false;").Execute(code);
            Assert.That(engine.Evaluate("hits.join(',')").ToString(), Is.EqualTo("on,0.4,off"));
        }
        var annual = Call("save_schedule", "{mode:'update',name:'Porch light',cron:'* * * * 1-5',times:['07:30','19:00']," +
            "date_from:'2026-12-18',date_to:'2027-01-06',start:'2026-12-17 00:00',hours:96}");
        Assert.That((int?)annual["preview"]?["count"], Is.EqualTo(2), annual.ToString());
        var changed = Call("get_schedule", name);
        Assert.That((int)changed["item_type"], Is.EqualTo(2));
        Assert.That(changed["wizard"]["occur_dayow_sel"].Values<string>(), Is.EqualTo(new[]{"1","2","3","4","5"}));
        Assert.That((string)changed["script"], Is.EqualTo((string)visual["script"]));
        Assert.That(JToken.DeepEquals(changed["wizard"]["action"],wizard["action"]), Is.True);
        var sequence = JArray.Parse(@"[
          {id:'command_turn_on'}, {id:'command_turn_off'}, {id:'command_set_level',config:{level:0.25}},
          {id:'command_set_color',config:{color:'#ff0000'}}, {id:'command_thermostat_mode',config:{mode:'Heat'}},
          {id:'command_remote_control',config:{data:'a\nb'}}, {id:'command_video_record_start'},
          {id:'command_video_record_stop'}, {id:'program_run',config:{program:'50',options:'a'}},
          {id:'program_notify_panel',config:{message:'Hello'}}, {id:'program_say',config:{message:'Hi'}},
          {id:'net_http_call',config:{url:'https://example.org'}}, {id:'pause',config:{seconds:0.2}},
          {id:'genie_command',config:{provider:'934',wish:'Read state'}}
        ]");
        var presetSave = Call("save_schedule", new JObject {
            ["mode"]="update", ["name"]="Porch light", ["actions"]=sequence,
            ["start"]="2026-12-18 00:00", ["hours"]=24
        }.ToString());
        Assert.That((string)presetSave["action_type"], Is.EqualTo("template"), presetSave.ToString());
        var stored = scheduler.Get("Porch light");
        Assert.That(stored.Script, Does.Contain("0,1,1,0.4"));
        Assert.That(stored.Script, Does.Contain("\"providerId\":\"934\""));
        Assert.That((int)JObject.Parse(stored.Data)["itemType"], Is.EqualTo(2));
        int before = writes;
        foreach (var bad in new[]{"actions:[{id:'unknown'}]", "actions:[{id:'command_set_level',config:{level:2}}]",
                     "actions:[{id:'command_turn_on'}],script:'send()'", "cron:'* * * * *',times:['25:00']"})
            Assert.That(Call("save_schedule", "{mode:'update',name:'Porch light',"+bad+"}")["error"], Is.Not.Null);
        Assert.That(writes, Is.EqualTo(before));
        var advanced = Call("save_schedule", "{mode:'update',name:'Porch light',cron:'(0 10 * * *) ; (* * * * 1-5)'," +
            "actions:[{id:'program_say',config:{message:'$message$'}},{id:'genie_command',config:{wish:'Hello'}}]}");
        Assert.That((int?)advanced["item_type"], Is.EqualTo(3), advanced.ToString());
        Assert.That((string)advanced["action_type"], Is.EqualTo("template"));
        Assert.That(scheduler.Get("Porch light").Script, Does.Contain("$$.program.say(\"$message$\")"));
        ignore = true;
        Assert.That(Call("delete_schedule", name)["error"], Is.Not.Null);
        ignore = false;
        Assert.That((bool?)Call("delete_schedule", name)["deleted"], Is.True);
        Assert.That(scheduler.Items, Is.Empty);
        scope["context"]["automationPrograms"] = false;
        Assert.That(CountTools(), Is.Zero);
        Assert.That(Call("list_schedules", "{}")["error"], Is.Not.Null);
    }


    [TestCase(false, false, "")]
    [TestCase(false, true, "on")]
    [TestCase(true, true, "")]
    [TestCase(true, false, "off")]
    public void DocumentedSlotActionOnlySwitchesAtBoundaries(bool previous, bool next, string expected)
    {
        using var archive = System.IO.Compression.ZipFile.OpenRead(Path.Combine(data, "ai", KnowledgeArchive));
        using var reader = new StreamReader(archive.GetEntry("knowledge/automation/scheduler-actions.md").Open());
        var script = reader.ReadToEnd().Split("~~~js")[1].Split("~~~")[0];
        using var engine = new Jint.Engine();
        engine.SetValue("previousMatch", previous).SetValue("nextMatch", next);
        engine.Execute("""
            var result = "";
            var $$ = {
                onPrevious: () => previousMatch, onNext: () => nextMatch,
                boundModules: {on: () => result += "on", off: () => result += "off"}
            };
            """);
        engine.Execute(script);
        Assert.That(engine.GetValue("result").ToString(), Is.EqualTo(expected));
    }

    [Test]
    public void RepeatedKnowledgeSearchKeepsToolIdsWithoutRepeatingLookup()
    {
        var scope=JObject.Parse("{context:{devices:false,automationPrograms:false},capabilities:{deviceControl:false}}");
        int searches=0;
        var turn=new Dictionary<string,object> {
            ["requestId"]="kb-repeat",["receivedAtUtc"]=DateTime.UtcNow,["scope"]=scope,
            ["token"]=System.Threading.CancellationToken.None,
            ["messages"]=JArray.Parse("[{role:'user',content:'Explain widgets'}]"),
            ["prompt"]=JObject.Parse(File.ReadAllText(Path.Combine(data,"programs","940","chat_prompt.json"))),
            ["liveScope"]=(Func<bool,JObject>)(_=>scope),["actionResults"]=(Action<JArray>)(_=>{}),
            ["generate"]=(Func<int,JArray,JArray,JObject>)((round,messages,functions)=>{
                if(round==2) {
                    Assert.That((string)messages.Last["tool_call_id"],Is.EqualTo("lookup-1"));
                    Assert.That((string)messages.Last["content"],Does.Contain("already_supplied"));
                    return new JObject{["answer"]="done",["calls"]=new JArray()};
                }
                var args=new JObject{["query"]=round==0?"widget layout":" Widget  Layout "};
                var call=new JObject{["id"]="lookup-"+round,["name"]="search_knowledge",["arguments"]=args};
                return new JObject{["assistant"]=JObject.Parse("{role:'assistant',content:'lookup'}"),["calls"]=new JArray(call)};
            })
        };
        Func<string,object,object> api=(route,body)=>{
            searches++;
            return JObject.Parse("{version:1,status:'found',matches:[{topic:'widgets.layout',text:'layout'}]}");
        };
        var loop=service.GetTypes().Single(t=>t.Name=="AiGenieToolConversation").GetMethod("Run");
        loop.Invoke(null,new object[]{turn,api,null,null,null});
        Assert.That(searches,Is.EqualTo(1));
    }

    [Test]
    public void LocalKnowledgeToolBrowsesSearchesAndReadsTheInstalledServerBundle()
    {
        var tool = service.GetTypes().Single(t => t.Name == "AiGenieToolKnowledge");
        var engine = Activator.CreateInstance(catalog, data, null);
        JObject Call(string route,JObject body) => route switch {
            "System.Utility/ContextEngine/Knowledge.Lookup" => (JObject)catalog.GetMethod("Lookup").Invoke(engine,new object[]{(string)body["terms"]}),
            "System.Utility/ContextEngine/Prompt.Compose" => Compose(body),
            _ => throw new InvalidOperationException(route)
        };
        JObject Query(string query) => (JObject)tool.GetMethod("Query").Invoke(null,
            new object[]{query,data,null,(Func<string,JObject,JObject>)Call});
        JObject Chat(JObject found)=>(JObject)tool.GetMethod("ForChat").Invoke(null,new object[]{found});
        Assert.That(Chat(Query(null))["topics"].Values<string>("id"),Does.Not.Contain("goals.widget").And.Contain("widgets.graphics"));
        Assert.That(Chat(Query("goals.widget"))["error"],Is.Not.Null);
        Assert.That(Chat(Query("goals.widget#1"))["error"],Is.Not.Null);
        Assert.That(Chat(Query("goals.source-reading"))["text"],Is.Not.Null);
        var filtered=Chat(Query("widgets.graphics widgets.layout widgets.bindings"));
        Assert.That(filtered.ToString(),Does.Not.Contain("save_widget").And.Not.Contain("goals.widget"));
        Assert.That(filtered["matches"].Any(),Is.True);
        Assert.That((string)Chat(JObject.Parse("{status:'found',matches:[{topic:'goals.program'}]}"))["status"],Is.EqualTo("no_match"));
        foreach(var topicName in new[]{"widgets.layout","widgets.zuix","widgets.graphics","widgets.bindings"})
            Assert.That((string)Query(topicName+" sizing positioning")["topic"],Is.EqualTo(topicName));
        Assert.That((string)Query("widgets.layout#1 sizing")["text"],Does.StartWith(((string)Query("widgets.layout")["text"]).Substring(1,20)));
        Assert.That((string)Query("widgets.icons lightbulb")["text"],Does.Contain("lightbulb"));
        Assert.That((string)Query("widgets.icons <concept>")["text"],Does.Contain("widgets.icons lightbulb"));
        string Key(string q)=>(string)tool.GetMethod("LookupKey").Invoke(null,new object[]{q});
        Assert.That(Key(" Widgets.Layout  sizing "),Is.EqualTo(Key("widgets.layout sizing")));
        Assert.That(Key("widgets.layout#3200"),Is.Not.EqualTo(Key("widgets.layout")));
        Assert.That(Key("widgets.icons sun"),Is.Not.EqualTo(Key("widgets.icons lightbulb")));
        var topics = (JArray)Query(null)["topics"];
        Assert.That(topics.Values<string>("id"),Does.Contain("server.scripting").And.Not.Contain("panel.runtime"));
        Assert.That(topics.All(t => !string.IsNullOrWhiteSpace((string)t["title"])),Is.True);
        Assert.That(topics.Values<string>("id"),Does.Contain("widgets.composition"));
        Assert.That((string)Query("widgets.composition")["text"],Does.Contain("await import("));
        Assert.That((string)Query("widgets.fundamentals")["text"],Does.Contain("zuix.js").And.Contain("ControllerInstance").And.Contain("this.resource("));
        Assert.That((string)Query("goals.widget")["text"],Does.Contain("class Counter extends ControllerInstance"));
        Assert.That((string)Query("goals.program")["text"],Does.Contain("Program.Run(false)"));
        foreach(var item in new[] {
            ("widgets.bindings","Control.On","this.getBoundModule"),
            ("widgets.controls","Control.Level","this.subscribe(level, render)"),
            ("widgets.history","Statistics.Field.GetData","unsubscribe"),
            ("widgets.units","utils.format.fieldValue","utils.preferences.units.temperature"),
            ("widgets.zuix","this.declare","@hide-if"),
            ("widgets.games","Initialize arrays","syncLoop()")}) {
            var first=Query(item.Item1);
            Assert.That((string)first["text"],Does.Contain(item.Item2).And.Contain(item.Item3),item.Item1);
            Assert.That(first["next_query"],Is.Null,item.Item1);
        }
        Assert.That((string)Query("goals.dashboard")["text"],Does.Contain("defaultSize:'dashboard'"));
        foreach(var terms in new[]{"auto off","set module auto off timeout seconds parameter configure automatic turn off light API command"}) {
            var match=Query(terms)["matches"].First;
            Assert.That((string)match["topic"],Is.EqualTo("homegenie.commands"));
            Assert.That((string)match["text"],Does.Contain("list_module_features").And.Contain("Modules.ParameterSet"));
        }
        Assert.That((string)Query("homegenie.commands")["text"],Does.Contain("list_module_features").And.Contain("Camera.GetPicture"));
        Assert.That((string)Query("Camera.GetPicture")["matches"].First["topic"],Is.EqualTo("homegenie.commands"));
        Assert.That((string)Query("automation.enhanced-crontab")["text"], Does.Contain("@SolarTimes.Sunset+30"));
        Assert.That((string)Query("automation.scheduler-actions")["text"], Does.Contain("$$.boundModules.on()"));
        Assert.That(Query("Scheduling.ListOccurrences")["matches"].Values<string>("topic"), Does.Contain("server.scheduling"));
        var hit = Query("update parameter without event")["matches"].First;
        Assert.That((string)hit["text"],Does.Contain("Program.Parameter("));
        foreach(string other in new[]{"automation-events","unknown.topic","../manifest.json"})
            Assert.That(JToken.DeepEquals(Query(other),Call("System.Utility/ContextEngine/Knowledge.Lookup",new JObject{["terms"]=other})),Is.True);
        string id=(string)hit["topic"], text="";
        string query=id;
        while(true) {
            var page=Query(query);
            string chunk=(string)page["text"];
            Assert.That(chunk.Length,Is.InRange(1,3200));
            if(page["next_query"]!=null)Assert.That(chunk.Length,Is.EqualTo(3200));
            text+=chunk;
            query=(string)page["next_query"];
            if(query==null)break;
            Assert.That(query,Is.EqualTo(id+"#"+text.Length));
        }
        using var archive=System.IO.Compression.ZipFile.OpenRead(Path.Combine(data,"ai",KnowledgeArchive));
        using var reader=new StreamReader(archive.GetEntry("knowledge/api/automation.md").Open());
        Assert.That(text,Is.EqualTo(reader.ReadToEnd().Replace("\r\n","\n").TrimEnd('\n')+"\n"));
    }

    [TestCase("Modules.StatisticsGet", "TimeRange")]
    [TestCase("Meter.KilowattHour", "cumulative")]
    public void ServerLookupReturnsMeterHistoryGuidance(string terms, string expected)
    {
        var instance = Activator.CreateInstance(catalog, data, null);
        var result = (JObject)catalog.GetMethod("Lookup").Invoke(instance, new object[] { terms });
        var match = result["matches"][0];
        Assert.That((string)match["topic"], Is.EqualTo("server.scripting"));
        Assert.That((string)match["text"], Does.Contain(expected));
    }

    [TestCase("parameter update without event")]
    [TestCase("silent, parameter; update")]
    public void ServerLookupReturnsTheSilentWriteReference(string terms)
    {
        var instance = Activator.CreateInstance(catalog, data, null);
        var lookup = catalog.GetMethod("Lookup");
        var result = (JObject)lookup.Invoke(instance, new object[] { terms });
        Assert.That((string)result["status"], Is.EqualTo("found"));
        Assert.That((string)result["matches"][0]["topic"], Is.EqualTo("server.scripting"));
        Assert.That((string)result["matches"][0]["text"], Does.Contain("Program.Parameter("));
        var empty = (JObject)lookup.Invoke(instance, new object[] { "quasiflux nebula" });
        Assert.That((string)empty["status"], Is.EqualTo("no_match"));
        Assert.That((JArray)empty["matches"], Is.Empty);
    }

    [TestCase(false, false)]
    [TestCase(false, true)]
    [TestCase(true, false)]
    [TestCase(true, true)]
    public void ProviderPromptsShareOnlySelectedTopics(bool compact, bool widgets)
    {
        Type Find(string name) => service.GetTypes().Single(t => t.Name == name);
        string Instructions(string name) => (string)Find(name).GetField("Instructions").GetRawConstantValue();
        var template = compact ? File.ReadAllText(Path.Combine(data, "programs/940/system_prompt.txt")) + "\n" + Instructions("AiGenieTextContext") +
            (widgets ? "\n" + Instructions("AiGenieTextArtifacts") : "") : "#use-skill homegenie-genie";
        var request = JObject.FromObject(new { version = 1, template,
            capabilities = new { widgets, automation = false, deviceControl = false } });
        Func<string, object, object> call = (route, payload) => {
            Assert.That(route, Is.EqualTo("System.Utility/ContextEngine/Prompt.Compose"));
            return Compose(JObject.FromObject(payload));
        };
        var result = (JObject)Find("AiGeniePreparation").GetMethod("Compose").Invoke(null, new object[] { request, call });
        var text = (string)result["prompt"];
        TestContext.Out.WriteLine($"compact={compact}, widgets={widgets}: {Encoding.UTF8.GetByteCount(text)} bytes");
        if (compact) Assert.That(Encoding.UTF8.GetByteCount(text), Is.LessThanOrEqualTo(widgets ? 16384 : 8192));
        Assert.That((string)result["knowledgeVersion"], Is.EqualTo(KnowledgeVersion));
        Assert.That(result["topics"].Values<string>(), Is.EqualTo(widgets
            ? new[] { "core.identity", "core.behavior", "widgets.fundamentals" }
            : new[] { "core.identity", "core.behavior" }));
        Assert.That(text.Split("# Working with the user").Length, Is.EqualTo(2));
        Assert.That(text.Split("# Widget fundamentals").Length, Is.EqualTo(widgets ? 2 : 1));
        Assert.That(text, Does.Not.Contain("#use-topic"));
        Assert.That(text, Does.Contain("unavailable readings as unknown"));
        if (widgets) Assert.That(text, Does.Contain("role IDs, bindings"));
    }

    [Test]
    public void GeminiFallbackExpandsTopicOnlyTemplates()
    {
        var type = Compile("homegenie-ml-ai", "933").GetTypes().Single(t => t.Name == "AiPromptTemplate");
        string file = Path.GetTempFileName();
        try
        {
            File.WriteAllText(file, "#use-topic core.behavior");
            Func<string, object, object> call = (route, payload) => Compose(JObject.FromObject(payload));
            var text = (string)type.GetMethod("Load").Invoke(null, new object[] { file, call });
            Assert.That(text, Does.Contain("unavailable readings as unknown"));
        }
        finally { File.Delete(file); }
    }

    [Test]
    public void DependenciesAreOrderedAndUnique()
    {
        var request = JObject.FromObject(new { template = "#use-topic widgets.fundamentals",
            topics = new[] { "widgets.bindings", "widgets.bindings" } });
        var result = Compose(request);
        Assert.That(result["topics"].Values<string>(), Is.EqualTo(new[] {
            "widgets.fundamentals", "homegenie.concepts", "homegenie.modules", "widgets.bindings" }));
        Assert.That((string)result["prompt"], Does.Contain("Sensor.Temperature.Unit is absent")
            .And.Contain("utils.format.fieldValue(field)").And.Contain("utils.preferences.units.temperature"));
        Assert.That((string)result["prompt"], Does.Contain("new Date(field.timestamp)").And.Contain("updateTime"));
        Assert.That((string)result["prompt"], Does.Contain("defaultModule").And.Contain("field.decimalValue")
            .And.Contain("lamp.name").And.Contain("field.unit"));
        Assert.That((string)Compose(request)["fingerprint"], Is.EqualTo((string)result["fingerprint"]));
    }

    [Test]
    public void CustomTextAndFencesDoNotLoadTheBundle()
    {
        const string template = "My style\n~~~\n#use-topic missing.topic\n~~~\n";
        var result = Compose(new JObject { ["template"] = template }, "invalid-path");
        Assert.That((string)result["prompt"], Is.EqualTo(template));
        Assert.That(result["topics"], Is.Null);
    }

    [TestCase("missing.topic", "Unknown")]
    [TestCase("environment.panel", "unavailable")]
    [TestCase("../secret", "Invalid")]
    [TestCase("core.identity\n#use-skill other", "Invalid")]
    public void RejectsInvalidTopics(string id, string reason)
    {
        var error = Assert.Throws<TargetInvocationException>(() => Compose(new JObject { ["topics"] = new JArray(id) }));
        Assert.That(error.InnerException.Message, Does.Contain(reason));
    }

    [Test]
    public void LocalOverridesAreLiteralAndCyclesAndCorruptBundlesFail()
    {
        var folder = Directory.CreateTempSubdirectory("genie-knowledge-");
        try
        {
            string root = folder.FullName;
            Directory.CreateDirectory(Path.Combine(root, "core"));
            File.WriteAllText(Path.Combine(root, "core/behavior.md"), "#use-skill other");
            var item = new { id = "core.behavior", path = "core/behavior.md",
                environments = new[] { "server" }, requires = new JArray() };
            void Write() => File.WriteAllText(Path.Combine(root, "manifest.json"),
                JObject.FromObject(new { name = "ai-genie", schemaVersion = 1, version = "0.1.0", topics = new[] { item } }).ToString());
            Write();
            var request = new JObject { ["template"] = "#use-topic core.behavior" };
            Assert.That((string)Compose(request, root)["prompt"], Is.EqualTo("#use-skill other\n"));
            item.requires.Add(item.id);
            Write();
            var error = Assert.Throws<TargetInvocationException>(() => Compose(request, root));
            Assert.That(error.InnerException.Message, Does.Contain("Circular"));
            Directory.CreateDirectory(Path.Combine(root, "ai"));
            File.WriteAllText(Path.Combine(root, "ai", KnowledgeArchive), "damaged");
            error = Assert.Throws<TargetInvocationException>(() => Compose(request, null, root));
            Assert.That(error.InnerException.Message, Does.Contain("checksum"));
        }
        finally { folder.Delete(true); }
    }
}
