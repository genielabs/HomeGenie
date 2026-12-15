using System;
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
public class MqttNetworkProgramTest
{
    private Type gateway;

    [OneTimeSetUp]
    public void CompileGateway()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
        var program = XDocument.Load(Path.Combine(root.FullName, "assets/build/all/data/packages/homegenie/homegenie-base/programs.xml"))
            .Root.Elements().Single(p => (string)p.Element("Address") == "77");
        var directory = Directory.CreateTempSubdirectory("mqtt-test-");
        try
        {
            string file = Path.Combine(directory.FullName, "Gateway.dll");
            var result = CSharpAppFactory.CompileScript((string)program.Element("ScriptSetup"),
                (string)program.Element("ScriptSource"), (string)program.Element("ScriptContext"), file);
            Assert.That(result.Success, Is.True, string.Join(Environment.NewLine,
                result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
            gateway = Assembly.Load(File.ReadAllBytes(file)).GetTypes().Single(t =>
                t.GetMethod("ParseApiRequest", BindingFlags.Static | BindingFlags.NonPublic) != null);
        }
        finally { directory.Delete(true); }
    }

    private object Call(string method, params object[] args) =>
        gateway.GetMethod(method, BindingFlags.Static | BindingFlags.NonPublic).Invoke(null, args);

    [TestCase(false)]
    [TestCase(true)]
    public void Payloads(bool encrypted)
    {
        byte[] key = Encoding.UTF8.GetBytes("panel-test");
        var field = gateway.GetField("encryptionKey", BindingFlags.Static | BindingFlags.NonPublic);
        field.SetValue(null, encrypted ? Convert.ToBase64String(Encoding.UTF8.GetBytes("sample-key")) : "");
        byte[] Filter(byte[] bytes) => (byte[])Call("encryptionFilter", bytes, key);
        object Decode(string fields)
        {
            var json = "{\"Request\":\"Test/0/Test\",\"TransactionId\":\"123\"" + fields + "}";
            var bytes = Encoding.UTF8.GetBytes(json);
            var wire = Filter(bytes.ToArray());
            if (encrypted) Assert.That(wire, Is.Not.EqualTo(bytes));
            var request = (JObject)Call("ParseApiRequest", Encoding.UTF8.GetString(Filter(wire)));
            Assert.That((string)request["TransactionId"], Is.EqualTo("123"));
            return Call("RequestData", request);
        }
        Assert.That(Decode(""), Is.Null);
        Assert.That(Decode(",\"Data\":null"), Is.Null);
        Assert.That(Decode(",\"Data\":\"caffè ☕\""), Is.EqualTo("caffè ☕"));
        Assert.That(Decode(",\"Data\":\"2026-12-15T12:00:00Z\""), Is.TypeOf<string>());
        Assert.That(Decode(",\"Data\":true"), Is.EqualTo(true));
        Assert.That(Decode(",\"Data\":42"), Is.TypeOf<long>());
        Assert.That(Decode(",\"Data\":0.25"), Is.EqualTo(0.25));
        Assert.That(Decode(",\"Data\":{\"x\":1}"), Is.TypeOf<JObject>());
        Assert.That(Decode(",\"Data\":[1,2]"), Is.TypeOf<JArray>());
        Assert.That(Decode(",\"Binary\":false,\"Data\":\"AA==\""), Is.EqualTo("AA=="));
        foreach (var size in new[] {0, 256, 32044, 1920044})
        {
            var bytes = Enumerable.Range(0, size).Select(i => (byte)i).ToArray();
            var decoded = (byte[])Decode(",\"Binary\":true,\"Data\":\"" + Convert.ToBase64String(bytes) + "\"");
            Assert.That(bytes.SequenceEqual(decoded), Is.True);
        }
        var fixture = Environment.GetEnvironmentVariable("PANEL_MQTT_FIXTURE");
        if (!string.IsNullOrEmpty(fixture))
        {
            var json = Encoding.UTF8.GetString(Filter(Filter(File.ReadAllBytes(fixture))));
            var request = (JObject)Call("ParseApiRequest", json);
            Assert.That((string)request["Request"], Is.EqualTo("Test/0/Send"));
            var data = (byte[])Call("RequestData", request);
            Assert.That(data.SequenceEqual(Enumerable.Range(0, 32044).Select(i => (byte)i)), Is.True);
        }
        foreach (var invalid in new[] {",\"Binary\":true", ",\"Binary\":true,\"Data\":123",
                     ",\"Binary\":true,\"Data\":\"!!\"", ",\"Binary\":\"true\",\"Data\":\"AA==\"" })
            Assert.That(() => Decode(invalid), Throws.TypeOf<TargetInvocationException>().With.InnerException.TypeOf<FormatException>());
    }
}
