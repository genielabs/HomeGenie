using System;
using System.Linq;
using HomeGenie.Automation;
using HomeGenie.Data;
using HomeGenie.Service;
using MIG.Interfaces.HomeAutomation.Commons;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class ModuleDiscoveryTest
{
    private static Module Light() => new() { Domain="Test.Lights", Address="1", Name="Porch Light", DeviceType=ModuleTypes.Light };
    private static ProgramBlock Program(bool enabled=true) => new() { Address=145, Name="Smart Device", IsEnabled=enabled,
        ScriptSource="PRIVATE SOURCE MUST NOT LEAK", Data="PRIVATE DATA MUST NOT LEAK",
        Features = new() { new ProgramFeature { ForDomains="", ForTypes="Switch,Light,Dimmer,Color", Property="HomeGenie.SmartLights.Enable", Description="Enable Smart Light Control", FieldType="checkbox" } } };

    [TestCase("Modules.Get/Test.Lights/1/Schema")]
    [TestCase("Modules.ParameterGet/Test.Lights/1/Status.Level/Context")]
    [TestCase("Modules.Get/Test.Lights/1/Unexpected")]
    [TestCase("Modules.ParameterGet/Test.Lights/1/Status.Level/Unexpected")]
    public void ExtraReadOptionsDoNotFallBackToRawModuleData(string route)
    {
        var request = new MIG.MigClientRequest(null, new MIG.MigInterfaceCommand("HomeAutomation.HomeGenie/Config/" + route));
        var handler = new HomeGenie.Service.Handlers.Config(null);
        handler.ProcessRequest(request);
        var response = JObject.FromObject(request.ResponseData);
        Assert.That((string)response["Message"], Does.Contain("Unexpected module read option"));
    }

    [Test] public void FeatureCatalogDoesNotIncludeProgramSourceOrData()
    {
        var json = ModuleDiscovery.ProgramFeatures(new[] { Program() }, null).ToString();
        Assert.That(json, Does.Not.Contain("PRIVATE SOURCE").And.Not.Contain("PRIVATE DATA"));
    }

    [TestCase("Light",true)] [TestCase("Sensor",false)]
    public void TypeAndDomainFiltersMatchExistingUiRules(string type,bool expected)
    {
        var module=Light();module.DeviceType=Enum.Parse<ModuleTypes>(type);var feature=Program().Features[0];
        Assert.That(ModuleDiscovery.Applies(feature,module),Is.EqualTo(expected));
        feature.ForDomains="Other.Domain";Assert.That(ModuleDiscovery.Applies(feature,module),Is.False);
    }
    [Test] public void PropertyFiltersRequirePresenceAndMatchingValue()
    {
        var module=Light();var feature=Program().Features[0];feature.ForTypes="Light:Mode=Automatic";
        Assert.That(ModuleDiscovery.Applies(feature,module),Is.False);
        module.Properties.Add(new ModuleParameter{Name="Mode",Value="Manual"});Assert.That(ModuleDiscovery.Applies(feature,module),Is.False);
        module.Properties[0].Value="Automatic";Assert.That(ModuleDiscovery.Applies(feature,module),Is.True);
    }
    [Test] public void ExplicitVirtualFeaturesMatchAnyDeclaredPatternAndOverrideTypeFilters()
    {
        var module=Light();module.DeviceType=ModuleTypes.Sensor;var feature=Program().Features[0];
        Assert.That(ModuleDiscovery.Applies(feature,module,new[]{feature.Property,"Unrelated"}),Is.True);
        Assert.That(ModuleDiscovery.Applies(feature,module,new[]{"Unrelated",feature.Property}),Is.True);
        Assert.That(ModuleDiscovery.Applies(feature,module,new[]{"Unrelated"}),Is.False);
    }
    [Test] public void DisabledOwnerIsNotAnApplicableFeatureAndCatalogCanDescribeItsInactiveDefinition()
    {
        var owner=Program(false);Assert.That((int)ModuleDiscovery.Features(new[]{owner})["total"],Is.Zero);
        var result=ModuleDiscovery.Features(new[]{owner},includeDisabled:true);
        Assert.That((int)result["total"],Is.EqualTo(1));Assert.That((bool)result["items"][0]["program"]["enabled"],Is.False);
    }
    [Test] public void LiveRegistrationAndUpdatesAreReflectedWithoutASeparateCatalog()
    {
        var owner=Program();owner.Features.Add(new ProgramFeature{ForTypes="Light",Property="New.Feature",Description="New option",FieldType="slider:0:100:5"});
        Assert.That((int)ModuleDiscovery.Features(new[]{owner},Light())["total"],Is.EqualTo(2));
        owner.Features.RemoveAt(0);Assert.That((int)ModuleDiscovery.Features(new[]{owner},Light())["total"],Is.EqualTo(1));
    }
    [Test] public void PagingAndSearchAreDeterministicAndBounded()
    {
        var owner=Program();owner.Features.Add(new ProgramFeature{ForTypes="Light",Property="Another.Option",Description="Different option"});
        var page=ModuleDiscovery.Features(new[]{owner},offset:0,limit:1);Assert.That((int)page["total"],Is.EqualTo(2));Assert.That((int)page["nextOffset"],Is.EqualTo(1));
        Assert.That((string)page["items"][0]["property"],Is.EqualTo("Another.Option"));
        Assert.That((int)ModuleDiscovery.Features(new[]{owner},query:"different")["total"],Is.EqualTo(1));
        Assert.That((int)ModuleDiscovery.Features(new[]{owner},programId:999)["total"],Is.Zero);
        Assert.Throws<ArgumentException>(()=>ModuleDiscovery.Features(new[]{owner},limit:201));
        Assert.Throws<ArgumentException>(()=>ModuleDiscovery.Features(new[]{owner},offset:-1));
    }

    [Test] public void DeclaredPasswordTypeIsProjectedWithoutChangingStoredValuesOrCreatingFields()
    {
        var module = Light();
        var owner = Program();
        owner.Features.Add(new ProgramFeature { Property = "Custom.Field", FieldType = "Password:optional", ForTypes = "Light" });
        owner.Features.Add(new ProgramFeature { Property = "Other.Field", FieldType = "password", ForTypes = "Sensor" });
        owner.Features.Add(new ProgramFeature { Property = "Missing", FieldType = "password", ForTypes = "Light" });
        module.Properties.Add(new ModuleParameter { Name = "Custom.Field", Value = "stored" });
        module.Properties.Add(new ModuleParameter { Name = "Other.Field", Value = "public" });
        var before = JsonConvert.SerializeObject(module);
        var json = ModuleDiscovery.ModuleJson(module, ModuleDiscovery.PasswordFeatures(new[] { owner }), Array.Empty<VirtualModule>());
        var fields = JObject.Parse(json)["Properties"].ToDictionary(p => (string)p["Name"]);
        Assert.That(fields.Count, Is.EqualTo(2));
        Assert.That((string)fields["Custom.Field"]["FieldType"], Is.EqualTo("Password:optional"));
        Assert.That((string)fields["Custom.Field"]["Value"], Is.EqualTo("stored"));
        Assert.That((string)fields["Other.Field"]["FieldType"], Is.Empty);
        Assert.That(JsonConvert.SerializeObject(module), Is.EqualTo(before));
    }

    [Test] public void ProgramCatalogOmitsUntypedProperties()
    {
        var owner = Program();
        owner.Features.Add(new ProgramFeature { Property = "Declared.Property", FieldType = "", ForTypes = "Light" });
        Assert.That((int)ModuleDiscovery.ProgramFeatures(new[] { owner }, null, 145)["total"], Is.EqualTo(1));
    }

    [Test] public void ProgramViewsSupportCatalogExactFeatureDisabledOwnersAndRejectUnknownTargets() {
        var owner=Program(false);
        Assert.That((int)ModuleDiscovery.ProgramFeatures(new[]{owner},null)["total"],Is.Zero);
        Assert.That((int)ModuleDiscovery.ProgramFeatures(new[]{owner},null,145)["total"],Is.EqualTo(1));
        Assert.That((int)ModuleDiscovery.ProgramFeatures(new[]{owner},null,145,"HomeGenie.SmartLights.Enable")["total"],Is.EqualTo(1));
        Assert.Throws<ArgumentException>(()=>ModuleDiscovery.ProgramFeatures(new[]{owner},null,999));
        Assert.Throws<ArgumentException>(()=>ModuleDiscovery.ProgramFeatures(new[]{owner},null,145,"Missing"));
        Assert.Throws<ArgumentException>(()=>ModuleDiscovery.ProgramFeatures(new[]{owner},"{\"source\":true}"));
        Assert.Throws<ArgumentException>(()=>ModuleDiscovery.ProgramFeatures(new[]{owner},"{\"programId\":146}",145));
    }
}
