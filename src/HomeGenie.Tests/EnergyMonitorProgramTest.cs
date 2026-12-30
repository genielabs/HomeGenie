using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Linq;
using HomeGenie.Automation.Engines;
using HomeGenie.Data;
using Microsoft.CodeAnalysis;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class EnergyMonitorProgramTest
{
    private static readonly DateTime Start = new(2026, 1, 1, 12, 0, 0, DateTimeKind.Utc);
    private Func<IEnumerable<ValueStatistics.StatValue>, DateTime, DateTime, double> energyWh;

    [OneTimeSetUp]
    public void CompilePackagedProgram()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
        Assert.That(root, Is.Not.Null);
        var program = XDocument.Load(Path.Combine(root.FullName,
            "assets/build/all/data/packages/homegenie/homegenie-home/programs.xml")).Root.Elements()
            .Single(p => (string)p.Element("Address") == "81");
        var directory = Directory.CreateTempSubdirectory("hg-energy-test-");
        try
        {
            var dll = Path.Combine(directory.FullName, "Program.dll");
            var result = CSharpAppFactory.CompileScript((string)program.Element("ScriptSetup"),
                (string)program.Element("ScriptSource"), (string)program.Element("ScriptContext"), dll);
            Assert.That(result.Success, Is.True, string.Join(Environment.NewLine,
                result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
            var script = Assembly.Load(File.ReadAllBytes(dll)).GetTypes().Single(t => t.Name == "ScriptingInstance");
            publish = script.GetMethod("PublishLoad").CreateDelegate<Publish>();
            tryWatts = script.GetMethod("TryMeterWatts").CreateDelegate<TryWatts>();
            read = script.GetMethod("ReadSnapshot").CreateDelegate<Read>();
            write = script.GetMethod("WriteSnapshot").CreateDelegate<Action<BinaryWriter, double, double, ValueStatistics>>();
            counters = script.GetMethod("PublishCounters").CreateDelegate<Func<ModuleParameter, ModuleParameter, double, double, bool, bool, Action<string, string>, bool>>();
            energyWh = script.GetMethod("EnergyWh").CreateDelegate<Func<IEnumerable<ValueStatistics.StatValue>, DateTime, DateTime, double>>();
        }
        finally
        {
            directory.Delete(true);
        }
    }

    private delegate bool Publish(DateTime now, bool measured, double watts, ModuleParameter field,
        ref DateTime due, Action<string, string> send);
    private delegate bool TryWatts(string value, DateTime timestamp, DateTime now, out double watts);
    private delegate void Read(BinaryReader reader, ValueStatistics stats, DateTime now, out double total, out double today);
    private Publish publish;
    private TryWatts tryWatts;
    private Read read;
    private Action<BinaryWriter, double, double, ValueStatistics> write;
    private Func<ModuleParameter, ModuleParameter, double, double, bool, bool, Action<string, string>, bool> counters;

    [TestCase("0", 0, true)]
    [TestCase("75,32", 299, true)]
    [TestCase("75.32", 300, false)]
    [TestCase("0", 301, false)]
    [TestCase("", 0, false)]
    [TestCase(null, 0, false)]
    [TestCase("unknown", 0, false)]
    [TestCase("NaN", 0, false)]
    [TestCase("-1", 0, false)]
    [TestCase("7001", 0, false)]
    public void OnlyRecentValidReadingsContribute(string text, int age, bool valid)
    {
        Assert.That(tryWatts(text, Start.AddSeconds(-age), Start, out _), Is.EqualTo(valid));
    }

    [TestCase(0)]
    [TestCase(75.32)]
    public void ConstantLoadHasSixtyDistinctSamplesPerHour(double watts)
    {
        var field = new ModuleParameter { Name = "EnergyMonitor.WattLoad" };
        var times = new List<int>();
        var next = DateTime.MinValue;
        for (int t = 0; t < 3600; t += 5)
            publish(Start.AddSeconds(t), true, watts, field, ref next, (name, value) =>
            {
                Assert.That(name, Is.EqualTo(field.Name));
                times.Add(t);
                field.SetData(value); // MIG event dispatch
            });
        Assert.That(times, Is.EqualTo(Enumerable.Range(0, 60).Select(i => i * 60)));
        Assert.That(field.Statistics.History.Count, Is.EqualTo(60));
        Assert.That(field.DecimalValue, Is.EqualTo(watts));
    }

    [Test] public void ChangesAndRecoveryPublishImmediatelyWithoutInventingZeros()
    {
        var field = new ModuleParameter();
        var next = DateTime.MinValue;
        bool Tick(int seconds, bool measured, double watts) => publish(Start.AddSeconds(seconds),
            measured, watts, field, ref next, (_, value) => field.SetData(value));
        Assert.That(Tick(0, false, 0), Is.False);
        Assert.That(Tick(5, true, 75.32), Is.True);
        Assert.That(Tick(10, true, 100), Is.True);
        Assert.That(Tick(15, false, 0), Is.False);
        Assert.That(Tick(20, true, 100), Is.True);
        Assert.That(Tick(25, true, 0), Is.True);
        Assert.That(field.Statistics.History.Select(x => x.Value), Is.EqualTo(new[] { 0, 100, 100, 75.32 }));
    }

    [Test] public void OneWritePerCounterAndIndependentResets()
    {
        var total = new ModuleParameter { Name = "total" };
        var today = new ModuleParameter { Name = "today" };
        void Send(string key, string value) => (key == total.Name ? total : today).SetData(value);
        counters(total, today, 5, 0, false, false, Send);
        counters(total, today, 0, 0, false, false, Send);
        counters(total, today, 3, 1, false, true, Send);
        counters(total, today, 0, 0, true, false, Send);
        Assert.That(total.Statistics.History.Select(x => x.Value), Is.EqualTo(new[] { 0, 8, 5 }));
        Assert.That(today.Statistics.History.Select(x => x.Value), Is.EqualTo(new[] { 1, 5 }));
    }

    [Test] public void RestartRestoresCountersAndCollapsesOnlyDuplicatePairs()
    {
        var original = new ValueStatistics();
        original.History.Add(Reading(60, 75.32));
        original.History.Add(new ValueStatistics.StatValue(75.32, Start.AddTicks(53)));
        original.History.Add(Reading(0, 75.32));
        original.History.Add(Reading(-90000, 99));
        using var buffer = new MemoryStream();
        using var writer = new BinaryWriter(buffer);
        write(writer, 1234.5, 17.25, original);
        using var reader = new BinaryReader(buffer);
        var restored = new ValueStatistics();
        for (int n = 0; n < 2; n++)
        {
            buffer.Position = 0;
            read(reader, restored, Start.AddMinutes(2), out double total, out double today);
            Assert.That(total, Is.EqualTo(1234.5));
            Assert.That(today, Is.EqualTo(17.25));
            Assert.That(restored.History.Select(v => v.Timestamp), Is.EqualTo(new[] { Start.AddSeconds(60), Start.AddTicks(53) }));
        }
        buffer.SetLength(buffer.Length - 1);
        buffer.Position = 0;
        Assert.Throws<InvalidDataException>(() => read(reader, restored, Start.AddMinutes(2), out _, out _));
        Assert.That(restored.History.Count, Is.EqualTo(2));
    }


    private static ValueStatistics.StatValue Reading(int second, double watts) => new(watts, Start.AddSeconds(second));

    [TestCase(10, 10)]
    [TestCase(60, 10)]
    [TestCase(10, 60)]
    [TestCase(60, 60)]
    public void ConstantLoadIsIndependentOfReportAndCounterIntervals(int reportInterval, int counterInterval)
    {
        var samples = Enumerable.Range(0, 60 / reportInterval + 1)
            .Select(i => Reading(i * reportInterval, 360)).Reverse().ToArray();
        double total = 0;
        for (int end = counterInterval; end <= 60; end += counterInterval)
        {
            total += energyWh(samples, Start.AddSeconds(end - counterInterval), Start.AddSeconds(end));
        }
        Assert.That(total, Is.EqualTo(6).Within(1e-10));
    }

    [Test]
    public void SwitchingOffPreservesTheEnergyBeforeTheOffReport()
    {
        var samples = new[] { Reading(30, 0), Reading(0, 360) };
        Assert.That(energyWh(samples, Start, Start.AddMinutes(1)), Is.EqualTo(3).Within(1e-10));
    }

    [Test]
    public void ExpiryAndMissingInitialReadingLeaveGaps()
    {
        var samples = new[] { Reading(600, 720), Reading(30, 360) };
        Assert.That(energyWh(samples, Start, Start.AddSeconds(630)), Is.EqualTo(36).Within(1e-10));
    }

    [Test]
    public void InvalidReadingEndsThePreviousInterval()
    {
        var samples = new[] { Reading(40, 360), Reading(10, 7001), Reading(0, 360) };
        Assert.That(energyWh(samples, Start, Start.AddMinutes(1)), Is.EqualTo(3).Within(1e-10));
    }

    [Test]
    public void DailyWindowIncludesOnlyEnergyAfterMidnight()
    {
        var midnight = Start.AddHours(12);
        var samples = new[] { new ValueStatistics.StatValue(360, midnight.AddSeconds(-30)) };
        var end = midnight.AddSeconds(20);
        Assert.That(energyWh(samples, midnight.AddSeconds(-30), end), Is.EqualTo(5).Within(1e-10));
        Assert.That(energyWh(samples, midnight, end), Is.EqualTo(2).Within(1e-10));
    }
}
