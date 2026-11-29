using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Linq;
using HomeGenie.Automation.Engines;
using Microsoft.CodeAnalysis;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class X10RfSensorProgramTest
{
    private Type slotType;
    private Action<Func<string, string>, Action<string, string>> configure;
    private Action<string, Action<string, string>> receive;
    private readonly Dictionary<string, string> options = new();
    private readonly List<(string, string)> modules = new();
    private readonly List<(string, string)> events = new();

    [OneTimeSetUp]
    public void CompilePackagedProgram()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
        Assert.That(root, Is.Not.Null);
        var program = XDocument.Load(Path.Combine(root.FullName,
            "assets/build/all/data/packages/homegenie/homegenie-x10/programs.xml")).Root.Elements()
            .Single(p => (string)p.Element("PackageInfo")?.Element("Id") == "rf-security-sensors");
        Assert.That((string)program.Element("Address"), Is.EqualTo("17"));
        var directory = Directory.CreateTempSubdirectory("hg-x10-test-");
        try
        {
            var dll = Path.Combine(directory.FullName, "Program.dll");
            var result = CSharpAppFactory.CompileScript((string)program.Element("ScriptSetup"),
                (string)program.Element("ScriptSource"), (string)program.Element("ScriptContext"), dll);
            Assert.That(result.Success, Is.True, string.Join(Environment.NewLine,
                result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
            slotType = Assembly.Load(File.ReadAllBytes(dll)).GetTypes().Single(t => t.Name == "RfSlot");
            Assert.That(slotType.GetField("Count").GetRawConstantValue(), Is.EqualTo(5));
        }
        finally
        {
            directory.Delete(true);
        }
    }

    [SetUp]
    public void StartSlot()
    {
        options.Clear();
        modules.Clear();
        events.Clear();
        var slot = Activator.CreateInstance(slotType, 5);
        configure = slotType.GetMethod("Configure")
            .CreateDelegate<Action<Func<string, string>, Action<string, string>>>(slot);
        receive = slotType.GetMethod("Receive").CreateDelegate<Action<string, Action<string, string>>>(slot);
    }

    private void Configure(string type, string normal, string alarmed, string tampered = "")
    {
        options["Sensor5.Type"] = type;
        options["Sensor5.Normal"] = normal;
        options["Sensor5.Alarmed"] = alarmed;
        options["Sensor5.Tampered"] = tampered;
        configure(key => options.GetValueOrDefault(key), (address, kind) => modules.Add((address, kind)));
    }

    private void Receive(string frame) => receive(frame, (path, value) => events.Add((path, value)));

    [TestCase("DoorWindow", "Sensor.DoorWindow")]
    [TestCase("Sensor", "Sensor.MotionDetect")]
    public void CapturedFramesControlAlarmAndTamperIndependently(string type, string property)
    {
        Configure(type, "2012ED20DF", "2012ED00FF", "other");
        Receive("2012ed00ff");
        Assert.That(events, Does.Contain((property, "1")));
        events.Clear();
        Receive("other");
        Assert.That(events, Is.EqualTo(new[] { ("Sensor.Tamper", "1") }));
        events.Clear();
        Receive("unpaired");
        Assert.That(events, Is.Empty);
        Receive("2012ED20DF");
        Assert.That(events, Is.EqualTo(new[] { ("Sensor.Tamper", "0"), (property, "0") }));
        events.Clear();
        Receive("other");
        Receive("2012ED00FF");
        Assert.That(events, Is.EqualTo(new[] { ("Sensor.Tamper", "1"), ("Sensor.Tamper", "0"), (property, "1") }));
    }

    [TestCase("DoorWindow", "", "B", "C")]
    [TestCase("Sensor", "A", " ", "C")]
    [TestCase("Sensor", " A ", "a", "")]
    [TestCase("Sensor", "A", "B", "b")]
    [TestCase("Sensor", "A", "B", "a")]
    [TestCase("Unknown", "A", "B", "")]
    public void InvalidSlotsRemainHiddenAndIgnoreFrames(string type, string normal, string alarmed, string tampered)
    {
        Configure(type, normal, alarmed, tampered);
        Assert.That(modules, Is.EqualTo(new[] { ("RF-Sensor5", (string)null) }));
        foreach (var frame in new[] { "", "A", "B", "C" }) Receive(frame);
        Assert.That(events, Is.Empty);
    }

    [Test]
    public void PairingRetypingAndClearingUseOneStableAddress()
    {
        Configure("DoorWindow", "", "");
        Configure("DoorWindow", "A", "B");
        Configure("DoorWindow", "C", "D");
        Receive("B");
        Receive("");
        Assert.That(events, Is.Empty);
        Configure("Sensor", "D", "C");
        Receive("C");
        Assert.That(events, Does.Contain(("Sensor.MotionDetect", "1")));
        Configure("Sensor", "", "C");
        Assert.That(modules, Is.EqualTo(new[] {
            ("RF-Sensor5", (string)null), ("RF-Sensor5", "DoorWindow"), ("RF-Sensor5", "Sensor"), ("RF-Sensor5", (string)null)
        }));
    }

    [TestCase("HomeAutomation.X10", "RF", true)]
    [TestCase("MQTT:test.HomeAutomation.X10", "RF", true)]
    [TestCase("HomeAutomation.X10", "A1", false)]
    [TestCase("HomeAutomation.Infrared", "RF", false)]
    public void AcceptsOnlyX10Receivers(string domain, string address, bool expected)
    {
        Assert.That(slotType.GetMethod("IsReceiver").Invoke(null, new object[] {domain, address}), Is.EqualTo(expected));
    }
}
