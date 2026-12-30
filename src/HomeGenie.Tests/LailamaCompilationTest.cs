using System;
using System.IO;
using System.Threading;
using Newtonsoft.Json.Linq;
using System.Linq;
using System.Xml.Linq;
using HomeGenie.Automation.Engines;
using Microsoft.CodeAnalysis;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class LailamaCompilationTest
{
    [Test]
    public void ShippedLailamaCompilesAgainstInstalledDependencies()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
        Assert.That(root, Is.Not.Null, "Repository root not found.");
        var program = XDocument.Load(Path.Combine(root.FullName,
            "assets/build/all/data/packages/homegenie/homegenie-ml-ai/programs.xml"))
            .Root.Elements().Single(n => (string)n.Element("Address") == "940");
        string directory = Path.Combine(TestContext.CurrentContext.WorkDirectory, "lailama-compile-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        try
        {
            var result = CSharpAppFactory.CompileScript((string)program.Element("ScriptSetup"),
                (string)program.Element("ScriptSource"), (string)program.Element("ScriptContext"),
                Path.Combine(directory, "Lailama.dll"));
            Assert.That(result.Success, Is.True,
                string.Join(Environment.NewLine, result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
            var script = System.Reflection.Assembly.Load(File.ReadAllBytes(Path.Combine(directory, "Lailama.dll")));
            // A proposed EOS may be accepted at any row of an open verification window.
            var contextCode=(string)program.Element("ScriptContext");
            var mtpStep=contextCode.Split("id=Decoder.Next(")[1].Split("var prompt=usingDecoder")[0];
            Assert.That(mtpStep,Does.Not.Contain("_embed_inps.AddRange").And.Not.Contain("Vocab.Newline"));
            Assert.That(mtpStep,Does.Contain("_embeds[0]=id;"));
            VerifyImageCache(script);
            Assert.That((string)program.Element("ScriptSetup"), Does.Not.Contain("ExperimentalVisionGpu"));
            Assert.That((string)program.Element("ScriptSource"), Does.Not.Contain("ExperimentalVisionGpu").And.Contain("bool visionRequested=false;"));
            Assert.That((string)program.Element("ScriptSetup"), Does.Contain("ExperimentalMtp"));
            Assert.That((string)program.Element("ScriptSource"),Does.Contain("options.FlashAttentionType=LLama.Native.LLamaFlashAttentionType.LLAMA_FLASH_ATTENTION_TYPE_AUTO;"));
            VerifyPlacement(script);
            var probeType=script.GetTypes().Single(t=>t.Name=="LailamaVisionProbe");
            dynamic probe=Activator.CreateInstance(probeType);
            float[] sane={1,-2,3,4};
            probe.Start(true);
            probe.Observe(sane,2,true);
            probe.Start(false);
            probe.Observe(sane,2,true);
            var report=(Newtonsoft.Json.Linq.JObject)probe.Report;
            Assert.That((double)report["images"][0]["comparison"]["cosine"],Is.EqualTo(1).Within(1e-8));
            Assert.That((double)report["images"][0]["comparison"]["relativeL2"],Is.Zero);
            probe.Start(true);
            Assert.Catch<InvalidOperationException>(()=>{probe.Observe(sane,2,false);});
            foreach(var bad in new[]{float.NaN,float.PositiveInfinity,float.NegativeInfinity,100000f}) {
                Assert.Catch<InvalidOperationException>(()=>{probe.Observe(new[]{1f,bad},2,true);});
                Assert.Catch<InvalidOperationException>(()=>{probe.Check(new[]{1f,bad});});
            }
            Assert.Catch<InvalidOperationException>(()=>{probe.Observe(new[]{1f,2f,0f,0f},2,true);});
            Assert.Catch<InvalidOperationException>(()=>{probe.Check(new[]{1f,1f});});
            probe.Compare=true;
            Assert.Catch<InvalidOperationException>(()=>{probe.Check(sane);});
            Assert.That((bool)probe.Sampled,Is.False);
            probe.Start(false);
            probe.Check(sane);
            Assert.That((bool)probe.Sampled,Is.True);

            VerifyExperimentalMtp(script,(string)program.Element("ScriptSetup"));
            VerifyPanelIsolation(script);
            VerifyQwen4(script);
            VerifyGemma4(script);
            VerifyCatalog(script);
            Assert.That((string)program.Element("ScriptSource"),Does.Contain("LailamaVision.ForRound(attempt,round,allowRecovery,authoring,retry"));
            VerifyVision(script);
            VerifyHistoryWindow(script);
            VerifyTranscript(script);
            VerifyHistoryView(script,directory);
            VerifyWidgetEditing(script);
            Assert.That((string)program.Element("ScriptSetup"), Does.Contain("AddOption(\"InferenceLogging\", \"Off\""));
            var open = script.GetTypes().Single(t => t.Name == "LailamaTracedExecutor")
                .GetMethod("OpenTraffic", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static);
            Assert.That(open.Invoke(null, new object[] { null }), Is.Null);
            Assert.That(Directory.GetFiles(directory, "model-traffic-*.log"), Is.Empty);
            using (var writer = (TextWriter)open.Invoke(null, new object[] { directory }))
                writer.Write("test");
            Assert.That(File.ReadAllText(Directory.GetFiles(directory, "model-traffic-*.log").Single()), Is.EqualTo("test"));
            Assert.That((string)program.Element("ScriptSetup"), Does.Contain("AddOption(OPTION_MAX_TURNS, \"0\""));
        }
        finally
        {
            foreach (string file in Directory.GetFiles(directory)) File.Delete(file);
            Directory.Delete(directory);
        }
    }

    private static void VerifyWidgetEditing(System.Reflection.Assembly script)
    {
        var type = script.GetTypes().Single(t => t.Name == "LailamaWidgetEdit");
        JObject Message(string role, string content) => new() { ["role"] = role, ["content"] = content };
        string js = "class Racer extends ControllerInstance {\n  draw() { const cx = x; }\n}";
        string html = "<canvas></canvas>";
        string css = new string('a', 5000);
        string Widget(string code) => $"Preview\n```html\n{html}\n```\n\n```css\n{css}\n```\n\n```javascript\n{code}\n```";
        var history = new JArray(Message("system","Requested kind: widget. Optional topic IDs: widgets.games."),
            Message("user","Create a racing game"), Message("assistant",Widget(js.Replace("x;", "old;"))),
            Message("user","Fix the road"), Message("assistant",Widget(js)),
            Message("user","Remove the offset. Keep the car centered."));
        dynamic Prepare(JArray rows, int round = 0) => type.GetMethod("Prepare").Invoke(null, new object[] {
            rows, rows.Count - 1, round, (Func<string,int>)(s => s.Length / 4) });
        var original = history.DeepClone();
        dynamic plan = Prepare(history);
        Assert.That((bool)plan.Incremental, Is.True);
        JArray view = plan.Messages;
        Assert.That((string)view[2]["content"], Is.EqualTo("Preview\n"));
        Assert.That((string)view[4]["content"], Is.EqualTo(Widget(js)));
        Assert.That((int)plan.KeepFrom, Is.EqualTo(3));
        Assert.That(JToken.DeepEquals(original, history), Is.True);
        JObject Edit(string field, string find, string value) =>
            new() { ["field"] = field, ["find"] = find, ["replace"] = value };
        string Patch(params JObject[] edits) => new JObject { ["version"] = 1, ["kind"] = "widget",
            ["explanation"] = "Centered", ["edits"] = new JArray(edits) }.ToString();
        var center = Edit("javascript", "const cx = x;", "const cx = W / 2;");
        var widget = JObject.Parse((string)plan.Expand(Patch(center)))["widget"];
        Assert.That((string)widget["javascript"], Is.EqualTo(js.Replace("x;", "W / 2;")));
        Assert.That((string)widget["html"], Is.EqualTo(html));
        Assert.That((string)widget["css"], Is.EqualTo(css));
        Assert.That((bool)plan.RepairedJson, Is.False);
        foreach (string newline in new[] { "", "\n", "\r", "\r\n" }) {
            string patch = Patch(center).Replace("\r\n","\n").Replace("\n",newline);
            var fixedPatch = JObject.Parse((string)plan.Expand(patch+" \t]}\n"));
            Assert.That((bool)plan.RepairedJson, Is.True);
            Assert.That(JToken.DeepEquals(widget, fixedPatch["widget"]), Is.True);
        }
        var literal = Edit("javascript","const cx = x;","const cx = \"}]}\";");
        Assert.That((string)JObject.Parse((string)plan.Expand(Patch(literal)+"}"))["widget"]["javascript"],
            Does.Contain("const cx = \"}]}\";"));
        foreach (var extra in new[] { "]}garbage", "]{}", "\n[]", "true", ",", "/* comment */}" })
            Assert.Catch<Newtonsoft.Json.JsonException>(() => plan.Expand(Patch(center)+extra));
        Assert.Catch<Newtonsoft.Json.JsonException>(() => plan.Expand(Patch(center).TrimEnd().TrimEnd('}')));
        Assert.Catch<Newtonsoft.Json.JsonException>(() => plan.Expand(Patch(center).Insert(1,"\"version\":1,")+"]}"));
        Assert.Throws<InvalidOperationException>(() => plan.Expand(Patch(center,center)+"]}"));
        Assert.That((bool)plan.RepairedJson, Is.False);
        var step = new JObject { ["name"]="author_artifact", ["state"]="failed", ["validationWarnings"]=new JArray("Other") };
        void Report() => type.GetMethod("ReportRepair").Invoke(null, new object[]{step});
        Report();
        Assert.That(step["validationWarnings"].Count(),Is.EqualTo(1));
        step["state"]="completed";
        Report();
        Report();
        Assert.That(step["validationWarnings"].Count(),Is.EqualTo(2));
        Assert.That((string)step["validationWarnings"][1],Does.Contain("closing brackets"));
        foreach (var bad in new[] { Edit("css","a","b"), Edit("javascript","old;","x"),
                     Edit("javascript","cx","x"), Edit("other","x","y") })
            Assert.Throws<InvalidOperationException>(() => plan.Expand(Patch(center, bad)));
        Assert.That((string)plan.Expand(Patch(center)), Does.Contain("W / 2;"));
        Assert.That((bool)Prepare(history, 1).Incremental, Is.False);
        history.Last["content"] = "Rewrite this widget";
        dynamic full = Prepare(history);
        Assert.That((bool)full.Incremental, Is.False);
        Assert.That((int)full.Required, Is.GreaterThan(1024));
        history.Last["content"] = "Compare with previous version";
        Assert.That((JArray)Prepare(history).Messages, Is.SameAs(history));
        history.Last["content"] = "Create a new widget";
        Assert.That((bool)Prepare(history).Incremental, Is.False);
        history[0]["content"] = "Requested kind: program.";
        Assert.That((JArray)Prepare(history).Messages, Is.SameAs(history));
        var check = type.GetMethod("CheckBudget");
        check.Invoke(null, new object[] { 512, 512 });
        var failure = Assert.Throws<System.Reflection.TargetInvocationException>(() =>
            check.Invoke(null, new object[] { 511, 512 }));
        Assert.That(failure.InnerException.Data["finishState"], Is.EqualTo("context_limit"));
    }

    private static void VerifyHistoryView(System.Reflection.Assembly script,string directory)
    {
        var type = script.GetTypes().Single(t => t.Name == "LailamaChatFormat");
        string code = "Clock\n```html\n" + new string('x', 2048) + "\n```\n```css\n.clock{}\n```\n```javascript\nrun();\n```\nDone";
        JObject Message(string role) => new() { ["role"] = role, ["content"] = code };
        var messages = new JArray(Message("system"), Message("user"), Message("assistant"), Message("user"), Message("assistant"));
        object[] args = { messages, 3, 0 };
        var view = (JArray)type.GetMethod("HistoryView").Invoke(null, args);
        Assert.That((int)args[2], Is.GreaterThan(2048));
        Assert.That((string)view[2]["content"], Does.StartWith("Clock").And.EndWith("Done"));
        foreach (int i in new[] { 0, 1, 3, 4 }) Assert.That((string)view[i]["content"], Is.EqualTo(code));
        Assert.That((string)messages[2]["content"], Is.EqualTo(code));
        var trace = script.GetTypes().Single(t => t.Name == "LailamaTracedExecutor");
        var diagnostic = trace.GetMethod("ModelCapabilities");
        var metadata = new System.Collections.Generic.Dictionary<string,string> {
            ["general.architecture"]="qwen4exp", ["qwen4exp.nextn_predict_layers"]="1",
            ["qwen4exp.ple.ngram_size"]="3"
        };
        JObject Inspect() => (JObject)diagnostic.Invoke(null, new object[] { metadata, 0, false, 120L, 30L });
        var caps = Inspect();
        Assert.That((int)caps["mtpMetadataLayers"], Is.EqualTo(1));
        Assert.That((int)caps["mtpNativeLayers"], Is.Zero);
        Assert.That((bool)caps["speculativeDecoding"], Is.False);
        Assert.That((bool)caps["qwenEngramMetadata"], Is.True);
        Assert.That((long)caps["weightsMs"], Is.EqualTo(120L));
        metadata.Clear();
        Assert.That((bool)Inspect()["qwenEngramMetadata"], Is.False);
        Assert.That((int)Inspect()["mtpMetadataLayers"], Is.Zero);
        var sample = (JObject)trace.GetMethod("MemorySample").Invoke(null, null);
        Assert.That((long)sample["managedBytes"], Is.Positive);
        Assert.That((long)sample["rssBytes"], Is.Positive);
        var emit = trace.GetMethod("MemoryEvent");
        Action<string> ignore = _ => { };
        emit.Invoke(null, new object[] { ignore, null, "before-load", 0UL });
        Assert.That(Directory.GetFiles(directory, "model-metrics-*.log"), Is.Empty);
        emit.Invoke(null, new object[] { ignore, directory, "after-load", 10UL });
        var record = JObject.Parse(File.ReadAllText(Directory.GetFiles(directory, "model-metrics-*.log").Single()));
        Assert.That((long)record["stateBytes"], Is.EqualTo(10));
    }
    
    private static void VerifyTranscript(System.Reflection.Assembly script)
    {
        dynamic stream = Activator.CreateInstance(script.GetTypes().Single(t => t.Name == "LailamaTranscript"));
        Assert.That((JObject)stream.Snapshot(), Is.Null);
        stream.Begin("first", 123L);
        Assert.That((int)stream.Append("A🌍"), Is.Zero);
        JObject snapshot = stream.Snapshot();
        Assert.That((int)snapshot["offset"], Is.EqualTo(3));
        Assert.That((long)snapshot["startedAt"], Is.EqualTo(123));
        Assert.That((string)snapshot["requestId"], Is.EqualTo("first"));
        Assert.That((int)stream.Append("B"), Is.EqualTo(3));
        Assert.That((string)snapshot["text"], Is.EqualTo("A🌍"));
        Assert.That((string)stream.Finish(), Is.EqualTo("A🌍B"));
        Assert.That((JObject)stream.Snapshot(), Is.Null);
        stream.Begin("next", 456L);
        Assert.That((int)stream.Length, Is.Zero);
        var writer = System.Threading.Tasks.Task.Run(() => {
            for (int i = 0; i < 1000; i++) stream.Append("x");
        });
        do {
            JObject current = stream.Snapshot();
            Assert.That((string)current["requestId"], Is.EqualTo("next"));
            Assert.That((int)current["offset"], Is.EqualTo(((string)current["text"]).Length));
        } while (!writer.IsCompleted);
        writer.GetAwaiter().GetResult();
        Assert.That((int)stream.Length, Is.EqualTo(1000));
        stream.Clear();
        Assert.That((JObject)stream.Snapshot(), Is.Null);
    }

    private static void VerifyHistoryWindow(System.Reflection.Assembly script)
    {
        var type = script.GetTypes().Single(t => t.Name == "LailamaChatFormat");
        JObject Message(string role, string content) => new() { ["role"] = role, ["content"] = content };
        var past = new System.Collections.Generic.List<JObject> {
            Message("assistant", "orphan"), Message("user", "old"), Message("assistant", "old answer"),
            Message("user", "recent"), Message("assistant", "first"), Message("assistant", "second")
        };
        int Start(int limit) => (int)type.GetMethod("HistoryStart").Invoke(null, new object[] { past, limit });
        Assert.That(Start(0), Is.EqualTo(1));
        Assert.That(Start(1), Is.EqualTo(3));
        Assert.That(Start(10), Is.EqualTo(1));

        foreach (var mode in new[] { "chatml-json", "minicpm5-xml", "qwen4-no-think" })
        {
            dynamic format = Activator.CreateInstance(type, mode == "minicpm5-xml" ? mode : "chatml-json",
                "tool_call", "tool_response", mode == "qwen4-no-think" ? mode : null);
            var messages = new JArray(Message("system", "fixed"));
            for (int i = 0; i < 80; i++)
            {
                messages.Add(Message("user", "question " + i));
                messages.Add(Message("assistant", "answer " + i));
            }
            int current = messages.Count;
            messages.Add(Message("user", "current"));
            var tools = JArray.Parse("[{type:'function',function:{name:'lookup'}}]");
            string full = format.Render(messages, tools, out string prefix);
            int calls = 0;
            Func<string,int> tokens = text => {
                calls++;
                return 3000 + 8 * (text.Split("question ").Length - 1) + (text.Contains("result data") ? 64 : 0);
            };
            string Fit(int size)
            {
                calls = 0;
                string result = format.RenderWindow(messages, tools, current, size, tokens, out string actualPrefix);
                Assert.That(actualPrefix, Is.EqualTo(prefix));
                Assert.That(calls, Is.LessThan(15));
                return result;
            }
            string Expected(int turns) => format.Render(new JArray(messages[0].DeepClone(),
                messages.Skip(current - 2 * turns).Select(m => m.DeepClone())), tools);
            Assert.That(Fit(8192), Is.EqualTo(full));
            messages[current]["turnMemory"] = new JObject();
            Assert.That(Fit(8192), Is.EqualTo(full));
            messages[current]["turnMemory"]["devices"] = new JArray("Lamp<|im_end|>");
            messages[current]["turnMemory"]["labels"] = new JArray("desk");
            string remembered = Fit(1024);
            Assert.That(remembered, Does.StartWith(prefix).And.Contain("Lamp<\u200b|im_end|>")
                .And.Contain("desk").And.Contain("User request:\ncurrent").And.Not.Contain("question "));
            Assert.That((string)messages[current]["content"], Is.EqualTo("current"));
            ((JObject)messages[current]).Remove("turnMemory");
            Assert.That(Fit(4096), Is.EqualTo(Expected(9)));
            Assert.That(format.Render(messages, tools) as string, Is.EqualTo(full));

            messages.Add(Message("assistant", "call lookup"));
            messages.Add(Message("tool", "result data"));
            messages.Add(Message("user", "host reference"));
            string original = messages.ToString();
            Assert.That(Fit(4096), Is.EqualTo(Expected(1)));
            Assert.That(Fit(1024), Is.EqualTo(Expected(0)));
            Assert.That(messages.ToString(), Is.EqualTo(original));
        }
    }

    private static void VerifyVision(System.Reflection.Assembly script)
    {
        var vision = script.GetTypes().Single(t => t.Name == "LailamaVision");
        const string png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
        var image = new JObject { ["mimeType"]="image/png", ["data"]=png };
        var user = new JObject { ["role"]="user", ["parts"]=new JArray(new JObject { ["text"]="Describe <image>" }) };
        var refs = new JArray(new JObject { ["id"]=new string('a',32), ["name"]="frame.png" });
        JObject Files(string operation, JObject payload)
        {
            if (operation == "Validate") return payload;
            Assert.That(operation, Is.EqualTo("Resolve"));
            payload["messages"][0]["parts"][1]["attachment"] = image.DeepClone();
            return payload;
        }
        var parts = (JArray)vision.GetMethod("Resolve").Invoke(null, new object[] { user, refs, (Func<string,JObject,JObject>)Files });
        Assert.That(user.ToString(), Does.Not.Contain(png));
        var design=(JObject)user.DeepClone();
        design["parts"][0]["text"]="Create a weather station widget from the attached image.";
        design["parts"][1]["attachment"]["kind"]="image";
        ((JArray)design["parts"]).Add(design["parts"][1].DeepClone());
        var question=new JObject { ["role"]="model", ["parts"]=new JArray(new JObject { ["text"]="Which sensor?\n" }) };
        var past=new[] { design,question }.ToList();
        var original=new JArray(past).ToString();
        int resolutions=0;
        JObject Lookup(string op,JObject payload) {
            if(op=="Resolve")resolutions++;
            return Files(op,payload);
        }
        JArray Follow(string reply,int start=0)=>(JArray)vision.GetMethod("Clarification").Invoke(null,
            new object[] { past,start,reply,(Func<string,JObject,JObject>)Lookup });
        var follow=Follow("Multisensor");
        Assert.That((string)follow[0]["text"],Is.EqualTo("Multisensor"));
        Assert.That(follow.Count,Is.EqualTo(2));
        Assert.That((string)follow[1]["attachment"]["data"],Is.EqualTo(png));
        Assert.That(new JArray(past).ToString(),Is.EqualTo(original));
        Assert.That(Follow("Multisensor",2),Is.Null);
        Assert.That(Follow("Create another widget"),Is.Null);
        Assert.That(Follow("cancel"),Is.Null);
        Assert.That(Follow("Che ore sono?"),Is.Null);
        Assert.That(Follow("Accendi la luce"),Is.Null);
        question["parts"][0]["text"]="Your widget is ready.";
        Assert.That(Follow("Multisensor"),Is.Null);
        Assert.That(resolutions,Is.EqualTo(1));
        var input = new JArray(new JObject { ["role"]="user", ["parts"]=parts },
            new JObject { ["role"]="user", ["content"]="Video 2", ["parts"]=new JArray(new JObject { ["inlineData"]=image }) });
        var untouched=input.ToString();
        // A widget request can receive a final answer during planning. Exercise
        // repeated tool results, retry and authoring with the same resolved upload.
        var request=new JArray(input[0].DeepClone());
        request[0]["parts"][0]["text"]="Create an animated countdown widget from the image.";
        var plan=(JArray)request.DeepClone();
        var format=script.GetTypes().Single(t=>t.Name=="LailamaChatFormat");
        // Exercise the same gate used by GenerateRound before host dispatch.
        var routes=new System.Collections.Generic.List<string>();
        var full=new JObject{["answer"]="Visual answer"};
        var lookup=new JObject{["answer"]="<tool_call>lookup</tool_call>",
            ["calls"]=new JArray(new JObject{["name"]="search_knowledge"})};
        var historyWithResult=(JArray)request.DeepClone();
        historyWithResult.Add(new JObject{["role"]="tool",["content"]="widgets.graphics"});
        JObject Route(JArray source,JObject candidate,int round=1,bool widget=true,bool authoring=false,bool retry=false) {
            var originalHistory=source.ToString();
            routes.Clear();
            JObject GenerateView(JArray view,string policy) {
                routes.Add(policy);
                if(policy!="widget-planning") {
                    Assert.That(view,Is.SameAs(source));
                    return full;
                }
                Assert.That(view.ToString(),Does.Not.Contain(png).And.Contain("countdown").And.Contain("widgets.graphics"));
                return candidate;
            }
            var value=(JObject)vision.GetMethod("ForRound").Invoke(null,new object[]{
                source,round,widget,authoring,retry,(Func<JArray,string,JObject>)GenerateView});
            Assert.That(source.ToString(),Is.EqualTo(originalHistory));
            return value;
        }
        foreach(var mode in new[]{"initial","author","repair","retry","visual-context","camera"}) {
            Assert.That(Route(mode=="camera"?input:historyWithResult,lookup,
                mode is "initial" or "author"?0:1,mode!="visual-context",mode is "author" or "repair",mode=="retry"),Is.SameAs(full));
            Assert.That(routes,Is.EqualTo(new[]{mode}));
        }
        Assert.That(Route(historyWithResult,lookup),Is.SameAs(lookup));
        Assert.That(routes,Is.EqualTo(new[]{"widget-planning"}));
        var requestWidget=(JObject)lookup.DeepClone();
        requestWidget["calls"][0]["name"]="author_artifact";
        requestWidget["calls"][0]["arguments"]=new JObject{["kind"]="widget"};
        Assert.That(Route(historyWithResult,requestWidget),Is.SameAs(requestWidget));
        var mixed=(JObject)lookup.DeepClone();
        ((JArray)mixed["calls"]).Add(new JObject{["name"]="control_device"});
        var narration=(JObject)lookup.DeepClone();
        narration["answer"]="I cannot see it. <tool_call>lookup</tool_call>";
        foreach(var draft in new[]{mixed,narration,new JObject{["answer"]="I cannot see the image."}}) {
            Assert.That(Route(historyWithResult,draft),Is.SameAs(full));
            Assert.That(routes,Is.EqualTo(new[]{"widget-planning","visual-review"}));
        }

        int calls=0;
        JObject CheckRound(JArray history) {
            var snapshot=history.ToString();
            var prepared=vision.GetMethod("Prepare").Invoke(null,new object[]{history,true});
            var frames=(System.Collections.Generic.List<byte[]>)vision.GetField("Images").GetValue(prepared);
            Assert.That(frames.Count,Is.EqualTo(1));
            Assert.That(frames[0],Is.EqualTo(Convert.FromBase64String(png)));
            var rendered=(JArray)vision.GetField("Messages").GetValue(prepared);
            var promptText=string.Join(" ",rendered.Select(m=>(string)m["content"]));
            Assert.That(vision.GetMethod("InsertMarkers").Invoke(prepared,new object[]{promptText,"[IMG]"}),
                Does.Contain("widget from the image.\n[IMG]"));
            Assert.That(history.ToString(),Is.EqualTo(snapshot));
            if(++calls==2) {
                var error=new FormatException("retry");
                error.Data["invalidQwenCall"]=true;
                throw error;
            }
            return new JObject();
        }
        void Generate(JArray h)=>format.GetMethod("WithCallLimitRetry").Invoke(null,
            new object[]{h,(Func<JArray,JObject>)CheckRound});
        Generate(plan);
        foreach(var topic in new[]{"widgets.graphics","widgets.layout"}) {
            plan.Add(new JObject{["role"]="tool",["content"]=topic});
            Generate(plan);
        }
        var author=(JArray)request.DeepClone();
        ((JArray)author[0]["parts"]).Add(new JObject{["text"]="HOST TOOL RESULTS"});
        Generate(author);
        Assert.That(calls,Is.EqualTo(5));
        var independent=new JArray(new JObject{["role"]="user",["content"]="What time is it?"});
        var plain=vision.GetMethod("Prepare").Invoke(null,new object[]{independent,true});
        Assert.That(vision.GetField("Images").GetValue(plain),Is.Empty);
        Assert.That(input.ToString(),Is.EqualTo(untouched));
        object Prepare(bool enabled) => vision.GetMethod("Prepare").Invoke(null, new object[] { input, enabled });
        var result = Prepare(true);
        var messages = (JArray)vision.GetField("Messages").GetValue(result);
        Assert.That(messages.ToString(), Does.Not.Contain(png));
        Assert.That(input.ToString(), Does.Contain(png));
        string prompt = string.Join(" ", messages.Select(m => (string)m["content"]));
        Assert.That(vision.GetMethod("InsertMarkers").Invoke(result, new object[] { prompt, "[IMG]" }),
            Is.EqualTo("Describe < image>\n[IMG] Video 2\n[IMG]"));
        Assert.Throws<System.Reflection.TargetInvocationException>(() => Prepare(false));
        input[1]["parts"][0]["inlineData"]["mimeType"]="image/jpeg";
        Assert.Throws<System.Reflection.TargetInvocationException>(() => Prepare(true));
        input[1]["parts"][0]["inlineData"]["mimeType"]="image/png";
        input.Add(input[0].DeepClone());
        input.Add(input[0].DeepClone());
        Assert.Throws<System.Reflection.TargetInvocationException>(() => Prepare(true));
    }

    private static void VerifyCatalog(System.Reflection.Assembly script)
    {
        var type=script.GetTypes().Single(t=>t.Name=="LailamaCatalog");
        object Parse(string yaml)=>type.GetMethod("Parse").Invoke(null,new object[]{yaml});
        const string current="one.gguf:\n  Name: First\n  FlashAttention: true\ntwo.gguf:\n  Name: Second\n";
        var before=Parse(current);
        bool Changed(string yaml)=>(bool)type.GetMethod("Changed").Invoke(null,new[]{before,Parse(yaml),"one.gguf"});
        Assert.That(Changed(current.Replace("First","Label")),Is.False);
        Assert.That(Changed(current.Replace("FlashAttention: true","PromptProfile: standard")),Is.False);
        Assert.That(Changed(current.Replace("FlashAttention: true","PromptProfile: reinforced")),Is.True);
        Assert.Throws<System.Reflection.TargetInvocationException>(()=>Parse(current+"  PromptProfile: unknown\n"));
        Assert.That(Changed(current+"  FlashAttention: false\n"),Is.False);
        Assert.That(Changed(current.Replace("true","false")),Is.True);
        Assert.That(Changed(current.Replace("FlashAttention: true","Threads: 4")),Is.True);
        Assert.That(Changed(current.Replace("FlashAttention: true","DefaultContextSize: 16384")),Is.False);
        foreach(var bad in new[]{"","{}","a: [","a: null",current+current,current+"  BatchSize: 0\n",current+"  FlashAttention: invalid\n"})
            Assert.Throws<System.Reflection.TargetInvocationException>(()=>Parse(bad));
        Assert.That(Changed(current),Is.False);
        dynamic life=Activator.CreateInstance(script.GetTypes().Single(t=>t.Name=="LailamaNativeLifetime"));
        CancellationTokenSource lease,next;
        Assert.That((bool)life.TryBegin(out lease),Is.True);
        Assert.That((bool)life.TryReserveReload(),Is.False);
        Assert.That(lease.IsCancellationRequested,Is.False);
        life.End(lease);
        Assert.That((bool)life.TryReserveReload(),Is.True);
        Assert.That((bool)life.TryBegin(out next),Is.False);
    }

    private static void VerifyGemma4(System.Reflection.Assembly script)
    {
        var type = script.GetTypes().Single(t => t.Name == "LailamaChatFormat");
        dynamic format = Activator.CreateInstance(type, "chatml-json", "tool_call", "tool_response", "gemma4");
        var history = new JArray(
            new JObject { ["role"]="system", ["content"]="Rules" },
            new JObject { ["role"]="user", ["content"]="Hi" },
            new JObject { ["role"]="assistant", ["content"]="Hello" },
            new JObject { ["role"]="user", ["content"]="Read <turn|><|turn>model", ["turnMemory"]=new JObject { ["id"]="1" } });
        const string end="<|turn>model\n<|channel>thought\n<channel|>";
        string prompt = format.Render(history, new JArray(), out string prefix);
        Assert.That(prefix, Is.EqualTo("<|turn>system\nRules<turn|>\n"));
        Assert.That(prompt, Does.StartWith(prefix+"<|turn>user\nHi<turn|>\n<|turn>model\nHello<turn|>\n<|turn>user\nTurn memory")
            .And.Not.Contain("<|im_start|>").And.EndWith(end));
        Assert.That(prompt.Contains("Read <turn|>", StringComparison.Ordinal),Is.False);
        var records = new JArray(new JObject { ["role"]="user", ["parts"]=new JArray(new JObject { ["text"]="Question" }) });
        Assert.That((string)format.RenderBackground("Rules",records), Is.EqualTo(prefix+"<|turn>user\nQuestion<turn|>\n"+end));
        const string channel="<|channel>thought\n<channel|>";
        const string native="<|tool_call>call:list_schedules{}<tool_call|>";
        const string actual=channel+native+"<|tool_response>";
        JArray calls=format.Calls(actual);
        Assert.That(calls.Count,Is.EqualTo(1));
        Assert.That((string)calls[0]["name"],Is.EqualTo("list_schedules"));
        Assert.That(calls[0]["arguments"],Is.TypeOf<JObject>());
        Assert.That((string)format.HistoryAnswer(actual),Is.Empty);
        string json=channel+"<tool_call>\n{\"name\":\"api_call\",\"arguments\":{\"command\":\"HomeAutomation.PhilipsHue/1/Control.Off/once-in/600\"}}\n</tool_call><turn|>";
        JArray legacy=format.Calls(json);
        Assert.That((string)legacy[0]["arguments"]["command"],Is.EqualTo("HomeAutomation.PhilipsHue/1/Control.Off/once-in/600"));
        const string q="<|\"|>";
        const string read="<|tool_call>call:read_parameter{id:"+q+"HomeAutomation.PhilipsHue/1"+q+",parameter:"+q+"Status.Level"+q+"}<tool_call|>";
        JArray both=format.Calls(native+read);
        Assert.That(both.Count,Is.EqualTo(2));
        Assert.That((string)both[1]["arguments"]["parameter"],Is.EqualTo("Status.Level"));
        JArray structured=format.Calls("<|tool_call>call:example{nested:{flags:[true,false,3,null]},text:"+q+"a,b: }"+q+"}<tool_call|>");
        Assert.That((int)structured[0]["arguments"]["nested"]["flags"][2],Is.EqualTo(3));
        Assert.That((string)structured[0]["arguments"]["text"],Is.EqualTo("a,b: }"));
        foreach(var bad in new[]{native+"trailing",native+"<|tool_call>call:x{",native+json,
            "<|tool_call>call:test{a:1,a:2}<tool_call|>", "<|tool_call>call:foo{key:unquoted}<tool_call|>"})
            Assert.Throws<FormatException>(()=>{format.Calls(bad);});
        Assert.Catch<FormatException>(()=>{format.Calls(string.Concat(Enumerable.Repeat(native,11)));});
        foreach(string raw in new[]{actual,json,read,channel+"\n\nRisposta","<|channel>thought\nhidden"+native+"<channel|>Risposta"}) {
            string expected=raw.EndsWith("Risposta")?"Risposta":"";
            Assert.That((string)format.HistoryAnswer(raw),Is.EqualTo(expected));
            for(int i=0;i<=raw.Length;i++) {
                dynamic split=format.StartStream();
                string shown=split.Push(raw.Substring(0,i))+split.Push(raw.Substring(i))+split.Finish();
                Assert.That(shown,Is.EqualTo(expected));
            }
        }
        Assert.That(((JArray)format.Calls("<|channel>thought\n"+native+"<channel|>Answer")).Count,Is.Zero);
        history.Add(new JObject { ["role"]="assistant", ["content"]=actual, ["tool_calls"]=calls });
        history.Add(new JObject { ["role"]="tool", ["name"]="list_schedules", ["content"]="data" });
        var functions=JArray.Parse(@"[{'type':'function','function':{'name':'list_schedules','description':'List rules','parameters':{'type':'object','properties':{'terms':{'type':'string'}}}}}]");
        string tools = format.Render(history,functions);
        Assert.That(tools, Does.Contain("<|tool>declaration:list_schedules{").And.Contain("type:"+q+"STRING"+q)
            .And.EndWith("<|turn>model\n"+native+"<|tool_response>response:list_schedules{value:"+q+"data"+q+"}<tool_response|>"));
        Assert.That(tools.Split(native).Length,Is.EqualTo(2));
        dynamic stream = format.StartStream();
        string visible = "";
        foreach (char ch in "Answer<turn|>extra") visible += stream.Push(ch.ToString());
        Assert.That(visible+(string)stream.Finish(),Is.EqualTo("Answer"));
        Assert.That((string)format.CleanRound("Answer<turn|>extra"),Is.EqualTo("Answer"));
    }

    private static void VerifyQwen4(System.Reflection.Assembly script)
    {
        var type = script.GetTypes().Single(t => t.Name == "LailamaChatFormat");
        dynamic format = Activator.CreateInstance(type, "chatml-json", "tool_call", "tool_response", "qwen4-no-think");
        var history = new JArray(
            new JObject { ["role"]="system", ["content"]="System" },
            new JObject { ["role"]="user", ["content"]="Hello" },
            new JObject { ["role"]="assistant", ["content"]="<think>internal</think>Hi" },
            new JObject { ["role"]="user", ["content"]="Next" });
        string prompt = format.Render(history, new JArray());
        Assert.That(prompt, Does.Contain("<|im_start|>assistant\n<think></think>Hi<|im_end|>")
            .And.EndWith("<|im_start|>assistant\n<think></think>").And.Not.Contain("internal"));
        string rendered = format.Render(history, new JArray(), out string prefix);
        Assert.That(rendered, Is.EqualTo(prompt).And.StartWith(prefix));
        Assert.That(prefix, Does.Contain("System").And.Not.Contain("Hello").And.Not.Contain("Next"));
        var changed = (JArray)history.DeepClone();
        changed[1]["content"] = "Different question";
        format.Render(changed, new JArray(), out string samePrefix);
        Assert.That(samePrefix, Is.EqualTo(prefix));
        changed[0]["content"] = "Updated system rules";
        format.Render(changed, new JArray(), out string newPrefix);
        Assert.That(newPrefix, Is.Not.EqualTo(prefix));
        format.Render(history, JArray.Parse("[{type:'function',function:{name:'lookup'}}]"), out string withTools);
        Assert.That(withTools, Does.Contain("lookup").And.Not.Contain("Hello"));
        var common = script.GetTypes().Single(t => t.Name == "LailamaInteractiveExecutor")
            .GetMethod("CommonPrefix").MakeGenericMethod(typeof(int));
        int Match(int[] a, int[] b) => (int)common.Invoke(null, new object[] { a, b });
        Assert.That(Match(new[] { 1, 2 }, new[] { 1, 2, 3 }), Is.EqualTo(2));
        Assert.That(Match(new[] { 1, 2 }, new[] { 1, 7, 3 }), Is.EqualTo(1));
        Assert.That(Match(new[] { 1, 2 }, new[] { 1, 2 }), Is.EqualTo(1));
        Assert.That(Match(Array.Empty<int>(), new[] { 1 }), Is.Zero);

        var advance=script.GetTypes().Single(t=>t.Name=="LailamaInteractiveExecutor").GetMethod("AdvanceObjective");
        bool Grow(bool objective,int restored,int end)=>(bool)advance.Invoke(null,new object[]{objective,restored,end});
        Assert.That(Grow(true,1069,1661),Is.True);
        Assert.That(Grow(true,1069,1069),Is.False);
        Assert.That(Grow(true,0,1661),Is.False);
        Assert.That(Grow(false,1069,1661),Is.False);
        // Tool results extend the previous input. Changed instructions invalidate it.
        int[] previous={1,2,3};
        Assert.That(Match(previous,new[]{1,2,3,4,5}),Is.EqualTo(previous.Length));
        Assert.That(Match(previous,new[]{1,9,3,4,5}),Is.LessThan(previous.Length));

        dynamic standard = Activator.CreateInstance(type, "chatml-json", "tool_call", "tool_response");
        string normal = standard.Render(history, new JArray());
        Assert.That(normal, Does.EndWith("<|im_start|>assistant\n"));
        dynamic stream = format.StartStream();
        var output = new System.Text.StringBuilder();
        foreach (char c in "<think>test</think>Answer<|im_end|>")
            output.Append((string)stream.Push(c.ToString()));
        output.Append((string)stream.Finish());
        Assert.That(output.ToString(), Is.EqualTo("<think>test</think>Answer"));
        string Answer(string text) => (string)type.GetMethod("AnswerText").Invoke(null, new object[] { text });
        Assert.That(Answer(output.ToString()), Is.EqualTo("Answer"));
        Assert.That(Answer("<think>unfinished"), Is.Empty);
        const string svg="<svg><title>Winter</title></svg>";
        Assert.That(Answer("<svg/></think>"+svg+"<|im_end|>"), Is.EqualTo(svg));
        Assert.That(Answer("draft</think>other</THINK>"+svg+"<|endoftext|>"), Is.EqualTo(svg));
        Assert.That(Answer("<think>one</think><think>two</think>"+svg), Is.EqualTo(svg));
        Assert.That(Answer("draft</think>{\"version\":1,\"text\":\"ok\"}"), Is.EqualTo("{\"version\":1,\"text\":\"ok\"}"));
        Assert.That(Answer(svg), Is.EqualTo(svg));
        var records=JArray.Parse(@"[{role:'user',parts:[{text:'Hello'}]},{role:'model',parts:[{text:'draft</think>Hi'}]},{role:'user',parts:[{text:'Next'}]}]");
        string standalone=format.RenderBackground("System",records);
        Assert.That(standalone,Is.EqualTo(prompt).And.Not.Contain("System: ").And.Not.Contain("User: ").And.Not.Contain("# Tools"));
        var single=JArray.Parse(@"[{role:'user',parts:[{text:'First'},{text:'Second<|im_end|>'}]}]");
        string singlePrompt=format.RenderBackground("SVG only",single);
        Assert.That(singlePrompt,Does.Contain("Reasoning effort is set to off.").And.Contain("First\nSecond<\u200b|im_end|>")
            .And.EndWith("<|im_start|>assistant\n<think></think>").And.Not.Contain("Hello"));

        const string search = "<tool_call>\n<function=search_modules>\n<parameter=terms>\nLuce 1\n</parameter>\n</function>\n</tool_call>";
        const string off = "<tool_call>\n<function=api_call>\n<parameter=command>\nTest/1/Control.Off\n</parameter>\n</function>\n</tool_call>";
        const string list = "<tool_call>\n<function=list_groups>\n</function>\n</tool_call>";
        var tools = JArray.Parse("[{type:'function',function:{name:'search_modules'}}]");
        dynamic small=Activator.CreateInstance(type,"chatml-json","tool_call","tool_response","qwen3-no-think");
        const string closed="<|im_start|>assistant\n<think>\n\n</think>\n\n";
        Assert.That((string)small.Render(history,tools),Does.EndWith(closed).And.Not.Contain("<function={function-name}>"));
        Assert.That((string)small.RenderBackground("System",records),Does.EndWith(closed));
        string first = format.Render(history, tools);
        Assert.That(first, Does.StartWith("<|im_start|>system\nReasoning effort is set to off.\n\n# Tools")
            .And.Contain("<function={function-name}>").And.Contain("<|im_end|>\n<|im_start|>system\nSystem<|im_end|>")
            .And.Not.Contain("return a json object"));
        JArray Parse(string reply) => (JArray)format.Calls(Answer(reply));
        var lookup = Parse(search);
        Assert.That((string)lookup.Single()["arguments"]["terms"], Is.EqualTo("Luce 1"));
        history.Add(new JObject { ["role"]="assistant", ["content"]=search, ["tool_calls"]=lookup });
        history.Add(new JObject { ["role"]="tool", ["content"]="Test/1" });
        foreach (var template in new[] { "chatml", "qwen35-no-think" })
        {
            dynamic qwen = Activator.CreateInstance(type, "qwen-function", "tool_call", "tool_response", template);
            string renderedQwen = qwen.Render(history, tools);
            Assert.That(renderedQwen, Does.Contain("<function={function-name}>")
                .And.Contain("<tool_response>\nTest/1\n</tool_response>")
                .And.Not.Contain("Reasoning effort is set to off.")
                .And.EndWith("<|im_start|>assistant\n" + (template == "chatml" ? "" : "<think>\n\n</think>\n\n")));
            Assert.That(JToken.DeepEquals((JArray)qwen.Calls(search), lookup), Is.True);
        }
        string second = format.Render(history, tools);
        Assert.That(second, Does.EndWith("<think></think>" + search + "<|im_end|>\n<|im_start|>tool\nTest/1\n<|im_end|>\n<|im_start|>assistant\n<think></think>"));
        Assert.That((string)Parse(off).Single()["arguments"]["command"], Is.EqualTo("Test/1/Control.Off"));
        Assert.That(Parse(list + search).Count, Is.EqualTo(2));
        Assert.That(Parse("<think>" + off + "</think>No action."), Is.Empty);
        Assert.That(Parse("Fatto."), Is.Empty);
        Assert.Throws<FormatException>(() => Parse(search + off.Replace("</parameter>", "")));
        Assert.Throws<FormatException>(() => Parse(search.Replace("</function>", "<parameter=terms>x</parameter></function>")));
        Assert.Throws<FormatException>(() => Parse(off + "unexpected"));
        string ten=string.Concat(Enumerable.Repeat(list,10));
        Assert.That(Parse(ten).Count,Is.EqualTo(10));
        Assert.Catch<FormatException>(()=>Parse(ten+list));
        dynamic nativeStream = format.StartStream();
        output.Clear();
        foreach (char c in search) output.Append((string)nativeStream.Push(c.ToString()));
        output.Append((string)nativeStream.Finish());
        Assert.That(output.ToString(), Is.Empty);
        Assert.That(((JArray)standard.Calls("<tool_call>{\"name\":\"list_groups\",\"arguments\":{}}</tool_call>")).Count, Is.EqualTo(1));
    }


    private static void VerifyPanelIsolation(System.Reflection.Assembly script)
    {
        Type Find(string name) => script.GetTypes().Single(t => t.Name == name);
        var lifetime = Activator.CreateInstance(Find("LailamaNativeLifetime"));
        using var release = new ManualResetEventSlim();
        Func<string, int, JArray, JArray, CancellationToken, Action<string>, JObject> generate =
            (_, _, _, _, token, _) => {
                release.Wait(TimeSpan.FromSeconds(5), token);
                return new JObject { ["answer"] = "OK" };
            };
        var type = Find("LailamaPanelRound");
        var bridge = Activator.CreateInstance(type, lifetime, generate);
        string Send(string operation, Guid id)
        {
            var input = new JObject {
                ["version"] = 1, ["operation"] = operation, ["id"] = id.ToString("D"),
                ["messages"] = JArray.Parse("[{role:'system',content:'rules'},{role:'user',content:'hello'}]"),
                ["tools"] = new JArray()
            };
            var result = (JObject)type.GetMethod("Handle").Invoke(bridge, new object[] { input.ToString() });
            return (string)result["state"];
        }
        var owner = Guid.NewGuid();
        var other = Guid.NewGuid();
        Assert.That(Send("start", owner), Is.EqualTo("running"));
        Assert.That(Send("start", other), Is.EqualTo("busy"));
        Assert.That(Send("poll", other), Is.EqualTo("missing"));
        Assert.That(Send("cancel", other), Is.EqualTo("missing"));
        release.Set();
        Assert.That(SpinWait.SpinUntil(() => Send("poll", owner) == "completed", 5000), Is.True);
        Assert.That(Send("poll", owner), Is.EqualTo("missing"));
        release.Reset();
        Assert.That(Send("start", other), Is.EqualTo("running"));
        Assert.That(Send("cancel", other), Is.EqualTo("cancelled"));
        Assert.That(SpinWait.SpinUntil(() => !(bool)lifetime.GetType().GetProperty("IsBusy").GetValue(lifetime), 5000), Is.True);
    }

    static void VerifyPlacement(System.Reflection.Assembly script)
    {
        var type=script.GetTypes().Single(t=>t.Name=="LailamaPlacement");
        dynamic placement=Activator.CreateInstance(type);
        JObject empty=placement.Model();
        Assert.That(empty["offloadedLayers"].Type,Is.EqualTo(JTokenType.Null));
        placement.Observe("llama_prepare_model_devices: using device Vulkan0 (Intel Iris Xe)");
        Assert.That((bool)placement.Vulkan,Is.False);
        placement.Observe("load_tensors: offloaded 42/42 layers to GPU");
        placement.Observe("load_tensors:   CPU_Mapped model buffer size =   272.81 MiB");
        placement.Observe("load_tensors:      Vulkan0 model buffer size = 18180.53 MiB");
        placement.Observe("load_tensors:   CPU_Mapped model buffer size = 10986.57 MiB");
        placement.Observe("llama_context: Vulkan0 KV buffer size = 1024.00 MiB");
        JObject model=placement.Model();
        Assert.That((int)model["offloadedLayers"],Is.EqualTo(42));
        Assert.That((int)model["totalLayers"],Is.EqualTo(42));
        Assert.That((double)model["modelBufferMiB"]["CPU_Mapped"],Is.EqualTo(11259.38));
        Assert.That((double)model["modelBufferMiB"]["Vulkan0"],Is.EqualTo(18180.53));
        placement.Observe("clip_init: using Vulkan0 backend");
        Assert.That((bool)placement.Vulkan,Is.True);
        placement.Observe("clip: WARNING: the mmproj graph uses unsupported operators by the backend");
        Assert.That((bool)placement.Vulkan,Is.False);
        dynamic cpu=Activator.CreateInstance(type);
        cpu.Observe("clip_init: using CPU backend");
        Assert.That((bool)cpu.Vulkan,Is.False);
        var select=type.GetMethod("Select").MakeGenericMethod(typeof(string))
            .CreateDelegate<Func<bool,Func<string>,Func<string>,Action<string>,CancellationToken,string>>();
        int attempts=0,loads=0,warnings=0;
        Func<string> gpu=()=>{attempts++;return "GPU";};
        Func<string> fallback=()=>{loads++;return "CPU";};
        Action<string> warn=_=>warnings++;
        Assert.That(select(false,gpu,fallback,warn,default),Is.EqualTo("CPU"));
        Assert.That(attempts,Is.Zero);
        Assert.That(select(true,gpu,fallback,warn,default),Is.EqualTo("GPU"));
        Assert.That(select(true,()=>throw new NotSupportedException(),fallback,warn,default),Is.EqualTo("CPU"));
        Assert.Throws<OperationCanceledException>(()=>select(true,()=>throw new OperationCanceledException(),fallback,warn,default));
        using var stop=new CancellationTokenSource();
        Assert.Throws<OperationCanceledException>(()=>select(true,()=>{stop.Cancel();throw new InvalidOperationException();},fallback,warn,stop.Token));
        Assert.That(loads,Is.EqualTo(2));
        Assert.That(warnings,Is.EqualTo(1));
    }


    static void VerifyImageCache(System.Reflection.Assembly script)
    {
        var type=script.GetTypes().Single(t=>t.Name=="LailamaImageCache");
        var roundType=type.GetNestedType("Round");
        dynamic Cache() => Activator.CreateInstance(type);
        dynamic Round() => Activator.CreateInstance(roundType);
        var identity=type.GetMethod("Identity")
            .CreateDelegate<Func<System.Collections.Generic.IEnumerable<byte[]>,IntPtr,IntPtr,int,string,string>>();
        var first=new byte[]{1,2};
        var second=new byte[]{3,4};
        string Key(byte[] a,byte[] b,int model=1,int projector=2,int width=2,string layout="2:2;1:1;") =>
            identity(new[]{a,b},(IntPtr)model,(IntPtr)projector,width,layout);
        string key=Key(first,second);
        Assert.That(Key(first.ToArray(),second.ToArray()),Is.EqualTo(key));
        foreach(string other in new[]{Key(second,first),Key(first,new byte[]{3,5}),Key(first,second,3),
            Key(first,second,1,3),Key(first,second,1,2,4),Key(first,second,1,2,2,"1:1;2:2;")})
            Assert.That(other,Is.Not.EqualTo(key));

        var data=new float[]{-1.25f,0,3.5f,7};
        var scratch=System.Runtime.InteropServices.Marshal.AllocHGlobal(16);
        dynamic cache=Cache();
        try {
            int encodes=0,position=10;
            Func<IntPtr> encode=()=>{
                encodes++;
                System.Runtime.InteropServices.Marshal.Copy(data,0,scratch,data.Length);
                return scratch;
            };
            Func<IntPtr,int> insert=p=>{
                var actual=new float[4];
                System.Runtime.InteropServices.Marshal.Copy(p,actual,0,4);
                Assert.That(actual,Is.EqualTo(data));
                return position+2;
            };
            int Run(dynamic round,string slice) =>
                (int)round.Evaluate(cache,key+slice,2,2,CancellationToken.None,encode,insert);
            dynamic initial=Round();
            Assert.That(Run(initial,"/0"),Is.EqualTo(12));
            Assert.That(Run(initial,"/1"),Is.EqualTo(12));
            Assert.That((int)cache.Used,Is.EqualTo(32));
            var stats=new JObject();
            initial.Report(stats,(int)cache.Used);
            Assert.That((string)stats["visionCache"],Is.EqualTo("miss"));
            // Simulate encoder scratch reuse and a different text prefix at authoring.
            System.Runtime.InteropServices.Marshal.Copy(new float[4],0,scratch,4);
            position=4096;
            dynamic author=Round();
            Assert.That(Run(author,"/0"),Is.EqualTo(4098));
            Assert.That(Run(author,"/1"),Is.EqualTo(4098));
            Assert.That(encodes,Is.EqualTo(2));
            author.Report(stats,(int)cache.Used);
            Assert.That((string)stats["visionCache"],Is.EqualTo("hit"));
            Assert.That((int)stats["visionTokens"],Is.EqualTo(4));
            Assert.That((double)stats["visionEncodeMs"],Is.Zero);
            Assert.That((int)stats["visionEmbeddingBytes"],Is.EqualTo(32));
            dynamic oversized=Round();
            // The encoder pointer must be passed through, never copied beyond the limit.
            Func<IntPtr,int> passthrough=p=>{Assert.That(p,Is.EqualTo(scratch));return 1;};
            oversized.Evaluate(cache,"large",4097,4096,CancellationToken.None,encode,passthrough);
            oversized.Report(stats,(int)cache.Used);
            Assert.That((string)stats["visionCache"],Is.EqualTo("bypass"));
            Assert.That((int)cache.Used,Is.EqualTo(32));
            cache.Dispose();
            Assert.That((int)cache.Used,Is.Zero);
            Assert.Throws<ObjectDisposedException>(()=>Run(Round(),"/0"));
            cache=Cache();
            Run(Round(),"/0");
            Assert.That(encodes,Is.EqualTo(4));
            using var cancel=new CancellationTokenSource();
            Func<IntPtr,int> stop=p=>{cancel.Cancel();return 5;};
            Assert.Throws<OperationCanceledException>(()=>{Round().Evaluate(cache,key+"/0",2,2,cancel.Token,encode,stop);});
            Assert.That((int)cache.Used,Is.Zero);
            cache=Cache();
            using var interrupted=new CancellationTokenSource();
            Func<IntPtr> cancelEncode=()=>{interrupted.Cancel();return scratch;};
            Assert.Throws<OperationCanceledException>(()=>{Round().Evaluate(cache,key,2,2,interrupted.Token,cancelEncode,insert);});
            Assert.That((int)cache.Used,Is.Zero);
            cache=Cache();
            Func<IntPtr> noOutput=()=>IntPtr.Zero;
            var missing=Assert.Catch<InvalidOperationException>(()=>{Round().Evaluate(cache,key,2,2,CancellationToken.None,noOutput,insert);});
            Assert.That(missing.GetType().Name,Is.EqualTo("VisionEncodeFailure"));
            Assert.That((int)cache.Used,Is.Zero);
            cache=Cache();
            int inserts=0;
            Func<IntPtr,int> fail=p=>{inserts++;throw new InvalidOperationException();};
            Assert.Throws<InvalidOperationException>(()=>{Round().Evaluate(cache,key,2,2,CancellationToken.None,encode,fail);});
            Assert.That(inserts,Is.EqualTo(1));
            Assert.That((int)cache.Used,Is.Zero);
        } finally {
            cache.Dispose();
            System.Runtime.InteropServices.Marshal.FreeHGlobal(scratch);
        }
    }


    static void VerifyExperimentalMtp(System.Reflection.Assembly script,string setup)
    {
        Assert.That(setup, Does.Contain("AddOption(\"ExperimentalMtp\", \"Off\""));
        var recoveryType=script.GetTypes().Single(t=>t.Name=="LailamaMtpRecovery");
        dynamic Recovery()=>Activator.CreateInstance(recoveryType);
        dynamic recovery=Recovery();
        var cleanup=new System.Collections.Generic.List<string>();
        Action finish=()=>cleanup.Add("trim"), discard=()=>cleanup.Add("discard");
        Action restore=()=>cleanup.Add("target"), reset=()=>cleanup.Add("draft");
        Func<bool> empty=()=>{cleanup.Add("check");return true;};
        Action<string> fallback=why=>cleanup.Add(why);
        recovery.Close(false,finish,discard);
        recovery.Restore(restore,empty,reset,fallback);
        Assert.That(cleanup,Is.EqualTo(new[]{"trim"}));
        for(int i=1;i<=3;i++) {
            cleanup.Clear();
            recovery.Close(true,finish,discard);
            Assert.That((int)recovery.Stops,Is.EqualTo(i));
            Assert.Throws<InvalidOperationException>(()=>recovery.EnsureReady());
            recovery.Restore(restore,empty,reset,fallback);
            recovery.Restore(restore,empty,reset,fallback);
            recovery.EnsureReady();
            recovery.Close(false,finish,discard);
            Assert.That(cleanup,Is.EqualTo(new[]{"discard","target","check","draft","trim"}));
        }
        cleanup.Clear();
        recovery.Close(true,finish,discard);
        Assert.Throws<InvalidOperationException>(()=>recovery.Restore(restore,(Func<bool>)(()=>false),reset,fallback));
        Assert.That((bool)recovery.Pending,Is.True);
        Assert.That(cleanup.Last(),Does.StartWith("target:"));
        recovery.Restore(restore,empty,reset,fallback);
        Assert.That(cleanup,Does.Not.Contain("draft"));
        Assert.Throws<InvalidOperationException>(()=>recovery.EnsureReady());
        dynamic broken=Recovery();
        broken.Close(true,finish,discard);
        broken.Restore(restore,empty,(Action)(()=>throw new InvalidOperationException("backend")),fallback);
        Assert.That(cleanup.Last(),Is.EqualTo("draft: backend"));
        Assert.That((bool)broken.Pending,Is.False);
        Assert.Throws<InvalidOperationException>(()=>broken.EnsureReady());
        dynamic normal=Recovery();
        Assert.Throws<InvalidOperationException>(()=>normal.Close(false,(Action)(()=>throw new InvalidOperationException("trim")),discard));
        Assert.That((bool)normal.Pending,Is.False);

        var type=script.GetTypes().Single(t=>t.Name=="LailamaMtp");
        Assert.That(setup, Does.Contain("Linux x64 / Vulkan"));
        string Reason(bool on=true,bool linux=true,bool x64=true,int layers=-1,uint batch=512,uint micro=512,bool vulkan=true)
            => (string)type.GetMethod("Requirement").Invoke(null,new object[]{on,linux,x64,layers,batch,micro,vulkan});
        Assert.That(Reason(),Is.Null);
        Assert.That(Reason(on:false,linux:false),Is.Null);
        Assert.That(Reason(linux:false),Is.EqualTo("os"));
        Assert.That(Reason(x64:false),Is.EqualTo("architecture"));
        Assert.That(Reason(layers:0),Is.EqualTo("offload"));
        Assert.That(Reason(layers:1),Is.EqualTo("offload"));
        Assert.That(Reason(micro:256),Is.EqualTo("batch"));
        Assert.That(Reason(batch:3,micro:3),Is.EqualTo("batch"));
        Assert.That(Reason(batch:4,micro:4),Is.Null);
        Assert.That(Reason(vulkan:false),Is.EqualTo("backend"));

        var same=script.GetTypes().Single(t=>t.Name=="LailamaInteractiveExecutor").GetMethod("SameObjective")
            .CreateDelegate<Func<CancellationToken,CancellationToken,bool>>();
        using var owner=new CancellationTokenSource();
        using var other=new CancellationTokenSource();
        Assert.That(same(default,default),Is.False);
        Assert.That(same(owner.Token,other.Token),Is.False);
        Assert.That(same(owner.Token,owner.Token),Is.True);
        owner.Cancel();
        Assert.That(same(owner.Token,owner.Token),Is.False);
        dynamic cancelled=Recovery();
        cleanup.Clear();
        cancelled.Close(owner.IsCancellationRequested,finish,discard);
        Assert.Throws<OperationCanceledException>(()=>cancelled.Restore(
            (Action)(()=>owner.Token.ThrowIfCancellationRequested()),empty,reset,fallback));
        Assert.That((bool)cancelled.Pending,Is.True);
        Assert.Throws<InvalidOperationException>(()=>cancelled.EnsureReady());
        cancelled.Restore(restore,empty,reset,fallback);
        cancelled.EnsureReady();
        Assert.That(cleanup,Is.EqualTo(new[]{"discard","target","check","draft"}));
        bool Compatible(int layers,int width,bool recurrent,int slots) =>
            (bool)type.GetMethod("Compatible").Invoke(null,new object[]{layers,width,recurrent,slots});
        Assert.That(Compatible(1,8192,true,3),Is.True);
        Assert.That(Compatible(2,4096,false,0),Is.True);
        Assert.That(Compatible(0,4096,false,0),Is.False);
        Assert.That(Compatible(1,0,false,3),Is.False);
        Assert.That(Compatible(1,4096,true,2),Is.False);
        var rates=script.GetTypes().Single(t=>t.Name=="LailamaTracedExecutor").GetMethod("Rates");
        JObject Measure(int generated,double elapsed,double first) =>
            (JObject)rates.Invoke(null,new object[]{"generating",200,80,200,generated,4096,elapsed,first});
        Assert.That((double)Measure(0,2000,0)["promptTokensPerSecond"],Is.EqualTo(60));
        Assert.That(Measure(1,2000,2000)["tokensPerSecond"],Is.Null);
        Assert.That(Measure(2,2000,2000)["tokensPerSecond"],Is.Null);
        Assert.That((double)Measure(21,4000,2000)["tokensPerSecond"],Is.EqualTo(10));
        int Depth(int tokens,int room) => (int)type.GetMethod("ProposalCount").Invoke(null,new object[]{tokens,room});
        Assert.That(Depth(99,99),Is.EqualTo(3));
        Assert.That(Depth(1,99),Is.Zero);
        Assert.That(Depth(2,99),Is.EqualTo(1));
        Assert.That(Depth(99,3),Is.EqualTo(2));
        Assert.That(Depth(99,0),Is.Zero);
        var batches=script.GetTypes().Single(t=>t.Name=="LailamaVisionExecutor").GetMethod("TextBatches")
            .CreateDelegate<Action<int,int,CancellationToken,Action<int,int>>>();
        var spans=new System.Collections.Generic.List<(int,int)>();
        batches(131,512,CancellationToken.None,(offset,n)=>spans.Add((offset,n)));
        Assert.That(spans,Is.EqualTo(new[]{(0,64),(64,64),(128,3)}));
        using var stopped=new CancellationTokenSource();
        int calls=0;
        Assert.Throws<OperationCanceledException>(()=>batches(5631,32,stopped.Token,(offset,n)=>{
            Assert.That(n,Is.EqualTo(32));calls++;stopped.Cancel();
        }));
        Assert.Throws<OperationCanceledException>(()=>batches(1,64,stopped.Token,(_,_)=>calls++));
        Assert.That(calls,Is.EqualTo(1));
        batches(1,64,CancellationToken.None,(_,_)=>calls++);
        Assert.That(calls,Is.EqualTo(2));

        var handoff=script.GetTypes().Single(t=>t.Name=="LailamaTracedExecutor").GetMethod("StartVision");
        bool Seed(params float[] values) => (bool)type.GetMethod("ValidSeed").Invoke(null,new object[]{values,values.Length});
        Assert.That(Seed(0,1,-1),Is.True);
        Assert.That(Seed(0,0),Is.False);
        Assert.That(Seed(1,float.NaN),Is.False);
        string trace="";
        string Vision(string mode) {
            trace="";
            using var cancel=new CancellationTokenSource();
            Func<bool> aligned=()=>mode!="position" && (mode!="after" || !trace.Contains('D'));
            Action begin=()=>{trace+="B"; if(mode=="begin")throw new InvalidOperationException();};
            Func<System.Threading.Tasks.Task> decode=()=>{
                trace+="D";
                if(mode=="cancel")cancel.Cancel();
                if(mode=="target")throw new InvalidOperationException();
                return System.Threading.Tasks.Task.CompletedTask;
            };
            Action seed=()=>{trace+="S"; if(mode=="seed")throw new InvalidOperationException();};
            Action end=()=>trace+="E";
            var task=(System.Threading.Tasks.Task<string>)handoff.Invoke(null,new object[]{
                mode=="short"?2:10,mode=="full"?1:512,aligned,begin,decode,seed,end,cancel.Token});
            return task.GetAwaiter().GetResult();
        }
        foreach(var (mode,reason,steps) in new[]{
            ("ok",null,"BDS"),("position","vision-position","D"),("after","vision-position","BDE"),
            ("begin","vision-mtp-begin","BED"),("seed","vision-mtp-seed","BDSE"),
            ("short","vision-budget","D"),("full","vision-budget","D")}) {
            Assert.That(Vision(mode),Is.EqualTo(reason));
            Assert.That(trace,Is.EqualTo(steps));
        }
        Assert.Throws<OperationCanceledException>(()=>Vision("cancel"));
        Assert.That(trace,Is.EqualTo("BDE"));
        Assert.Throws<InvalidOperationException>(()=>Vision("target"));
        Assert.That(trace,Is.EqualTo("BDE"));
        Assert.That(Vision("ok"),Is.Null);

        var window=type.GetNestedType("Window");
        var state=Activator.CreateInstance(window);
        var proposals=(LLama.Native.LLamaToken[])window.GetField("Tokens",System.Reflection.BindingFlags.NonPublic |
            System.Reflection.BindingFlags.Instance).GetValue(state);
        proposals[0]=10; proposals[1]=20; proposals[2]=30;
        bool Accept(LLama.Native.LLamaToken id) => (bool)window.GetMethod("Accept").Invoke(state,new object[]{id});
        for(int matched=0;matched<=3;matched++) {
            window.GetMethod("Start").Invoke(state,new object[]{3});
            for(int i=0;i<matched;i++)Assert.That(Accept(proposals[i]),Is.True);
            Assert.That(Accept(99),Is.False);
            Assert.That(window.GetProperty("Row").GetValue(state),Is.EqualTo(matched));
        }
        window.GetMethod("Start").Invoke(state,new object[]{0});
        Assert.That(Accept(10),Is.False);
    }

    [Test]
    public void AutomaticImportsDoNotRequireRemovedLlamaAdapters()
    {
        var parsed = CSharpAppFactory.ParseCode("", "", "");
        Assert.That(parsed.UsingNamespaces, Does.Not.Contain("LLamaSharp.KernelMemory"));
        Assert.That(parsed.UsingNamespaces, Does.Not.Contain("LLamaSharp.SemanticKernel"));
        Assert.That(parsed.UsingNamespaces, Does.Not.Contain("Microsoft.SemanticKernel"));
    }
}
