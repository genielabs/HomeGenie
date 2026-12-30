using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;
using HomeGenie.Automation.Engines;
using Microsoft.CodeAnalysis;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class GpioPinProgramTest
{
    private Type probe;

    private static Type Compile(string setup, string source, string context)
    {
        var temp = Directory.CreateTempSubdirectory("gpio700-");
        try
        {
            string path = Path.Combine(temp.FullName, "Program.dll");
            var result = CSharpAppFactory.CompileScript(setup, source, context, path);
            Assert.That(result.Success, Is.True, string.Join(Environment.NewLine,
                result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
            return Assembly.Load(File.ReadAllBytes(path)).GetType("HomeGenie.Automation.Scripting.ScriptingInstance");
        }
        finally { temp.Delete(true); }
    }

    [OneTimeSetUp]
    public void CompileDistributedProgram()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
        Assert.That(root, Is.Not.Null);
        string folder = Path.Combine(root.FullName, "assets/build/all/data/packages/homegenie/homegenie-iot-net");
        var node = XDocument.Load(Path.Combine(folder, "programs.xml")).Root.Elements()
            .Single(p => (string)p.Element("Address") == "700");
        string setup = (string)node.Element("ScriptSetup"), source = (string)node.Element("ScriptSource"),
            context = (string)node.Element("ScriptContext"), data = (string)node.Element("Data");
        string digest = Convert.ToHexString(MD5.HashData(Encoding.UTF8.GetBytes(
            JsonConvert.SerializeObject(new { setup, source, context, data }))));
        var info = node.Element("PackageInfo");
        var package = JObject.Parse(File.ReadAllText(Path.Combine(folder, "package.json")));
        var entry = package["programs"].Single(p => (string)p["hid"] == "700");
        Assert.That((string)info.Element("Checksum"), Is.EqualTo(digest));
        Assert.That((string)entry["checksum"], Is.EqualTo(digest));
        Assert.That((string)entry["version"], Is.EqualTo((string)info.Element("Version")));
        Assert.That((string)entry["packageVersion"], Is.EqualTo((string)package["version"]));
        Assert.That((string)info.Element("PackageVersion"), Is.EqualTo((string)package["version"]));
        Compile(setup, source, context);

        // Run the distributed pin and API logic with a simulated line, without opening hardware.
        probe = Compile("", "", """
            public class Probe {
                public int Level = -1, Writes, Modes;
                public bool High, FailWrite, FailOpen, Disposed;
                public string Error;
                public PinMode Mode;
                public PinChangeEventHandler Edge;
                public Func<string, ResponseStatus> Command;
                public Probe Instance => this;
                public ModuleTypes DeviceType;
                public void Emit(string name, object value) { if (name == "Status.Level") Level = (int)value; }
                public void Notify(string text) => Error = text;
                public void Handle(string path, Func<string, ResponseStatus> handler) => Command = handler;
                public (string Command, string Other) Parse(string command) => (command, "");
                public void GoBackground() {}
                public void Pause(int seconds) {}
                public class GpioController : IDisposable {
                    readonly Probe p;
                    public GpioController(Probe parent) => p = parent;
                    public void OpenPin(int n) { if (p.FailOpen) throw new Exception("busy"); }
                    public PinMode GetPinMode(int n) => p.Mode;
                    public void SetPinMode(int n, PinMode mode) { p.Mode = mode; p.Modes++; p.High = false; }
                    public PinValue Read(int n) => p.High ? PinValue.High : PinValue.Low;
                    public void Write(int n, PinValue v) {
                        if (p.FailWrite) throw new Exception("write failed");
                        p.High = v == PinValue.High;
                        p.Writes++;
                    }
                    public void RegisterCallbackForPinValueChangedEvent(int n, PinEventTypes events, PinChangeEventHandler cb) {
                        if (p.Mode == PinMode.Output || events != (PinEventTypes.Rising | PinEventTypes.Falling))
                            throw new Exception("invalid edge registration");
                        p.Edge = cb;
                    }
                    public void Dispose() => p.Disposed = true;
                }
                public void Start(int mode) {
                    var Program = this; var mod = this; var Api = this;
                    int pin = 23; var pinMode = (PinMode)mode;
                    string moduleDomain = "RaspberryPi.GPIO", moduleAddress = "23", notificationButtons = "";
            """ + source[source.IndexOf("GpioController controller;", StringComparison.Ordinal)..]
                .Replace("new GpioController()", "new GpioController(this)") + " } }").GetNestedType("Probe");
    }

    [TestCase(true)]
    [TestCase(false)]
    public void PreserveBootOutputAndToggleFromPin(bool high)
    {
        dynamic p = Activator.CreateInstance(probe);
        p.Mode = System.Device.Gpio.PinMode.Output;
        p.High = high;
        p.Start(1);
        Assert.That((string)p.Error, Is.Null);
        Assert.That((int)p.Modes, Is.Zero);
        Assert.That((int)p.Writes, Is.Zero);
        Assert.That((int)p.Level, Is.EqualTo(high ? 1 : 0));
        Assert.That((object)p.Edge, Is.Null);
        p.High = !high;
        p.Command("Control.Toggle");
        Assert.That((bool)p.High, Is.EqualTo(high));
        p.Command("Control.On");
        Assert.That((int)p.Level, Is.EqualTo(1));
        p.Command("Control.Off");
        Assert.That((int)p.Level, Is.Zero);
        Assert.That((int)p.Writes, Is.EqualTo(3));
    }

    [Test]
    public void InputBecomesOutputAndFailedWriteDoesNotPublish()
    {
        dynamic p = Activator.CreateInstance(probe);
        p.Start(1);
        Assert.That((int)p.Mode, Is.EqualTo(1));
        p.FailWrite = true;
        p.Command("Control.On");
        Assert.That((int)p.Level, Is.Zero);
        Assert.That((string)p.Error, Does.Contain("Control.On"));
    }

    [TestCase(0)]
    [TestCase(2)]
    [TestCase(3)]
    public void InputReportsBothEdges(int mode)
    {
        dynamic p = Activator.CreateInstance(probe);
        p.Start(mode);
        Assert.That((int)p.Mode, Is.EqualTo(mode));
        Assert.That((int)p.Level, Is.Zero);
        Assert.That((object)p.Command, Is.Null);
        p.Edge(p, new System.Device.Gpio.PinValueChangedEventArgs(System.Device.Gpio.PinEventTypes.Rising, 23));
        Assert.That((int)p.Level, Is.EqualTo(1));
        p.Edge(p, new System.Device.Gpio.PinValueChangedEventArgs(System.Device.Gpio.PinEventTypes.Falling, 23));
        Assert.That((int)p.Level, Is.Zero);
    }

    [Test]
    public void OpenFailureIdentifiesPinAndReleasesController()
    {
        dynamic p = Activator.CreateInstance(probe);
        p.FailOpen = true;
        p.Start(1);
        Assert.That((string)p.Error, Does.Contain("GPIO 23").And.Contain("open pin").And.Contain("busy"));
        Assert.That((bool)p.Disposed, Is.True);
        Assert.That((object)p.Command, Is.Null);
    }
}
