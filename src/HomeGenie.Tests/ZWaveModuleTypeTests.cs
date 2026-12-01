using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Serialization;
using HomeGenie.Service.Constants;
using MIG.Interfaces.HomeAutomation.Commons;
using Newtonsoft.Json;
using NUnit.Framework;
using ZWaveLib;
using ZWaveLib.CommandClasses;
using Module = HomeGenie.Data.Module;
using ZWaveInterface = MIG.Interfaces.HomeAutomation.ZWave;

namespace HomeGenie.Tests;

public class ZWaveModuleTypeTests
{
    private sealed class TestController : ZWaveController
    {
        internal void Receive(NodeEvent report) =>
            OnNodeUpdated(new NodeUpdatedEventArgs(report.Node.Id, report));
    }

    [TestCase("33021F", ModuleTypes.Color)]
    [TestCase("330203", ModuleTypes.Dimmer)]
    public void ColorSwitchInterviewUpdatesTheDefaultTypeFromMig(string supported, ModuleTypes expected)
    {
        using var controller = new TestController();
        var zwave = (ZWaveInterface)Activator.CreateInstance(typeof(ZWaveInterface),
            BindingFlags.Instance | BindingFlags.NonPublic, null, new object[] { controller }, null);
        var node = new ZWaveNode(controller, 12, (byte)GenericType.SwitchMultilevel);
        node.ProtocolInfo.SpecificType = 0x02; // Color Tunable Multilevel.
        node.NodeInformationFrame = new byte[] { 0x04, 0x11, 0x02, 0x26, 0x33 };
        controller.Nodes.Add(node);
        var module = new Module { Domain = Domains.HomeAutomation_ZWave, Address = "12" };
        ModuleTypes ReadType() => (ModuleTypes)zwave.GetModules().Single().CustomData.Type;

        module.ApplyInterfaceDeviceType(ReadType());
        Assert.That(module.DeviceType, Is.EqualTo(ModuleTypes.Dimmer));
        Assert.That(module.CanApplyInterfaceDeviceType, Is.True);

        zwave.InterfaceModulesChanged += (_, _) => module.ApplyInterfaceDeviceType(ReadType());
        controller.Receive(new ColorSwitch().GetEvent(node, Convert.FromHexString(supported)));
        Assert.That(module.DeviceType, Is.EqualTo(expected));
    }

    [Test]
    public void AutomaticTypeSurvivesPersistenceAndStartupFallback()
    {
        var module = new Module { Domain = Domains.HomeAutomation_ZWave };
        module.ApplyInterfaceDeviceType(ModuleTypes.Dimmer);
        var json = JsonConvert.DeserializeObject<Module>(JsonConvert.SerializeObject(module.Clone()));
        var xml = new XmlSerializer(typeof(Module));
        using var output = new StringWriter();
        xml.Serialize(output, json);
        using var input = new StringReader(output.ToString());
        var restored = (Module)xml.Deserialize(input);

        restored.ApplyInterfaceDeviceType(ModuleTypes.Color);
        restored.ApplyInterfaceDeviceType(ModuleTypes.Dimmer);
        Assert.That(restored.DeviceType, Is.EqualTo(ModuleTypes.Color));
        Assert.That(restored.FollowsZWaveDeviceType, Is.True);
    }

    [Test]
    public void ManualTypeTakesPrecedenceUntilGenericIsSelected()
    {
        var module = new Module { Domain = Domains.HomeAutomation_ZWave };
        module.ApplyInterfaceDeviceType(ModuleTypes.Dimmer);
        module.DeviceType = ModuleTypes.Switch;
        module.ApplyInterfaceDeviceType(ModuleTypes.Color);
        Assert.That(module.DeviceType, Is.EqualTo(ModuleTypes.Switch));
        Assert.That(module.CanApplyInterfaceDeviceType, Is.False);

        module.DeviceType = ModuleTypes.Generic;
        module.ApplyInterfaceDeviceType(ModuleTypes.Color);
        Assert.That(module.DeviceType, Is.EqualTo(ModuleTypes.Color));
        Assert.That(module.FollowsZWaveDeviceType, Is.True);
    }

    [Test]
    public void ExistingDimmerWithoutTypeProvenanceIsPreserved()
    {
        const string saved = """{"Domain":"HomeAutomation.ZWave","DeviceType":"Dimmer"}""";
        var module = JsonConvert.DeserializeObject<Module>(saved);
        module.ApplyInterfaceDeviceType(ModuleTypes.Color);
        Assert.That(module.DeviceType, Is.EqualTo(ModuleTypes.Dimmer));
        Assert.That(module.FollowsZWaveDeviceType, Is.False);
    }
}
