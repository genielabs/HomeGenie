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
            energyWh = Assembly.Load(File.ReadAllBytes(dll)).GetTypes().Single(t => t.Name == "ScriptingInstance")
                .GetMethod("EnergyWh").CreateDelegate<Func<IEnumerable<ValueStatistics.StatValue>, DateTime, DateTime, double>>();
        }
        finally
        {
            directory.Delete(true);
        }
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
