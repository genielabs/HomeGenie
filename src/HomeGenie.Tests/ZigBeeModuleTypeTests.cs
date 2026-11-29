using System.IO;
using System.Xml.Serialization;
using HomeGenie.Data;
using MIG.Interfaces.HomeAutomation.Commons;
using Newtonsoft.Json;
using NUnit.Framework;

namespace HomeGenie.Tests;

public class ZigBeeModuleTypeTests
{
    [Test]
    public void AutomaticTypeSurvivesPersistenceAndAManualChangeTakesPrecedence()
    {
        var module = new Module { Domain = "HomeAutomation.ZigBee" };
        module.ApplyInterfaceDeviceType(ModuleTypes.Sensor);
        var snapshot = JsonConvert.DeserializeObject<Module>(JsonConvert.SerializeObject(module));
        var xml = new XmlSerializer(typeof(Module));
        using var output = new StringWriter();
        xml.Serialize(output, snapshot);
        using var input = new StringReader(output.ToString());
        var restored = (Module)xml.Deserialize(input);
        restored.ApplyInterfaceDeviceType(ModuleTypes.DoorWindow);
        Assert.That(restored.DeviceType, Is.EqualTo(ModuleTypes.DoorWindow));
        restored.DeviceType = ModuleTypes.Sensor;
        restored.ApplyInterfaceDeviceType(ModuleTypes.DoorWindow);
        Assert.That(restored.DeviceType, Is.EqualTo(ModuleTypes.Sensor));
    }

    [Test]
    public void ExistingSensorWithoutOwnershipIsPreserved()
    {
        var legacy = new Module { Domain = "HomeAutomation.ZigBee", DeviceType = ModuleTypes.Sensor };
        legacy.ApplyInterfaceDeviceType(ModuleTypes.DoorWindow);
        Assert.That(legacy.DeviceType, Is.EqualTo(ModuleTypes.Sensor));
    }
}
