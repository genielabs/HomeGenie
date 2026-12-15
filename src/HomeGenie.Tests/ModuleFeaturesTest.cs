using System;
using System.Linq;
using HomeGenie.Automation;
using HomeGenie.Automation.Scripting;
using HomeGenie.Data;
using HomeGenie.Service;
using MIG.Interfaces.HomeAutomation.Commons;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class ModuleFeaturesTest
{
    private static Module Light() => new() { Domain = "Test", Address = "1", DeviceType = ModuleTypes.Light };

    private static ProgramBlock Owner(string type = "slider:20:80:1:40") => new()
    {
        Address = 123, IsEnabled = true,
        Features = new()
        {
            new ProgramFeature { Property = "Level", ForTypes = "Light", FieldType = type, Description = "Brightness" },
            new ProgramFeature { Property = "Enable", ForTypes = "Light", FieldType = "checkbox" }
        }
    };

    [TestCase(true)]
    [TestCase(false)]
    public void FirstAccessDeterminesScopeButNotDefaults(bool scriptFirst)
    {
        var module = Light();
        var programs = new[] { Owner() };
        var first = ModuleFeatures.Ensure(module, programs, null, scriptFirst ? "Level" : null).ToArray();
        Assert.That(module.Properties.Count, Is.EqualTo(scriptFirst ? 1 : 2));
        var level = first.Single(f => f.Feature.Property == "Level").Parameter;
        Assert.That(level.Value, Is.EqualTo("40"));
        Assert.That(level.FieldType, Is.EqualTo("slider:20:80:1:40"));
        Assert.That(level.ParentId, Is.EqualTo(123));
        Assert.That(level.Description, Is.EqualTo("Brightness"));
        var second = ModuleFeatures.Ensure(module, programs, null, scriptFirst ? null : "Level").ToArray();
        Assert.That(second.Single(f => f.Feature.Property == "Level").Parameter, Is.SameAs(level));
        Assert.That(module.Properties.Count, Is.EqualTo(2));
    }

    [TestCase("")]
    [TestCase("62")]
    public void RefreshOnlyChangesMetadata(string value)
    {
        var module = Light();
        var field = new ModuleHelper(null, module).Parameter("Level");
        field.Value = value;
        field.FieldType = "text";
        field.Description = "Old";
        field.UpdateTime = DateTime.UnixEpoch;
        var current = ModuleFeatures.Ensure(module, new[] { Owner() }, null, "Level").Single().Parameter;
        Assert.That(current, Is.SameAs(field));
        Assert.That(current.Value, Is.EqualTo(value));
        Assert.That(current.UpdateTime, Is.EqualTo(DateTime.UnixEpoch));
        Assert.That(current.ParentId, Is.EqualTo(123));
        Assert.That(current.Description, Is.EqualTo("Brightness"));
        Assert.That(current.FieldType, Is.EqualTo("slider:20:80:1:40"));
    }

    [Test]
    public void InactiveAndUnrelatedFeaturesAreIgnoredAndScriptsCanCreateOrdinaryParameters()
    {
        var module = Light();
        var disabled = Owner();
        disabled.IsEnabled = false;
        var other = Owner();
        other.Features[0].ForTypes = "Sensor";
        other.Features[1].ForDomains = "Other";
        Assert.That(ModuleFeatures.Ensure(module, new[] { disabled, other }, null).ToArray(), Is.Empty);
        Assert.That(ModuleFeatures.Ensure(module, new[] { Owner() }, null, "Custom").ToArray(), Is.Empty);
        Assert.That(module.Properties.Count, Is.Zero);
        var helper = new ModuleHelper(null, module);
        var field = helper.Parameter("Custom");
        Assert.That(field.Value, Is.Empty);
        Assert.That(helper.Parameter("Custom"), Is.SameAs(field));
    }

    [Test]
    public void SliderWithoutExplicitDefaultUsesMinimum()
    {
        var field = ModuleFeatures.Ensure(Light(), new[] { Owner("slider:20:80:1") }, null, "Level").Single();
        Assert.That(field.Parameter.Value, Is.EqualTo("20"));
    }

    [Test]
    public void VirtualModuleCanExplicitlySelectFeatures()
    {
        var module = Light();
        module.Properties.Add(new ModuleParameter
        {
            Name = HomeGenie.Service.Constants.Properties.VirtualModuleParentId, Value = "2"
        });
        var virtualModule = new VirtualModule
        {
            ParentId = "2", Domain = module.Domain, Address = module.Address, ImplementFeatures = new() { "Level" }
        };
        var owner = Owner();
        owner.Features[0].ForTypes = "Sensor";
        var item = ModuleFeatures.Ensure(module, new[] { owner }, new[] { virtualModule }).Single();
        Assert.That(item.Parameter.Name, Is.EqualTo("Level"));
        Assert.That(module.Properties.Count, Is.EqualTo(2));
    }

    [Test]
    public void SharedPropertyKeepsPasswordMetadata()
    {
        var module = Light();
        var secure = Owner("password");
        secure.Address = 456;
        var fields = ModuleFeatures.Ensure(module, new[] { Owner("text"), secure }, null, "Level").ToArray();
        Assert.That(fields.Length, Is.EqualTo(2));
        Assert.That(fields[0].Parameter, Is.SameAs(fields[1].Parameter));
        Assert.That(fields[0].Parameter.FieldType, Is.EqualTo("password"));
        Assert.That(fields[0].Parameter.ParentId, Is.EqualTo(456));
    }
}
