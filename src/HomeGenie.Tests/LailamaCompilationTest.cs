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
            VerifyPanelIsolation(System.Reflection.Assembly.Load(File.ReadAllBytes(Path.Combine(directory, "Lailama.dll"))));
        }
        finally
        {
            foreach (string file in Directory.GetFiles(directory)) File.Delete(file);
            Directory.Delete(directory);
        }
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
