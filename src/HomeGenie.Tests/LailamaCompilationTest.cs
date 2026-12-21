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
            VerifyPanelIsolation(script);
            VerifyQwen4(script);
            VerifyHistoryWindow(script);
            VerifyTranscript(script);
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
        Assert.Throws<FormatException>(() => Parse(list + list + list + list + list));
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

    [Test]
    public void AutomaticImportsDoNotRequireRemovedLlamaAdapters()
    {
        var parsed = CSharpAppFactory.ParseCode("", "", "");
        Assert.That(parsed.UsingNamespaces, Does.Not.Contain("LLamaSharp.KernelMemory"));
        Assert.That(parsed.UsingNamespaces, Does.Not.Contain("LLamaSharp.SemanticKernel"));
        Assert.That(parsed.UsingNamespaces, Does.Not.Contain("Microsoft.SemanticKernel"));
    }
}
