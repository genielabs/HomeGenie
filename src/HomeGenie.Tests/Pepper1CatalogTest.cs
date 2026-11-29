using System.Text.Json;
using MIG.Interfaces.HomeAutomation;
using NUnit.Framework;

namespace HomeGenie.Tests
{
    [TestFixture]
    public class Pepper1CatalogTest
    {
        [Test]
        public void BundledDatabaseRecognizesDeviceBeforeAnyDownload()
        {
            var database = new Pepper1Db();
            Assert.That(database.DbExists, Is.True);
            using var result = JsonDocument.Parse(database.GetDeviceInfo("0001:444d:3330", "01.0a"));
            var device = result.RootElement[0].GetProperty("ZWaveDevice");
            Assert.That(device.GetProperty("deviceDescription").GetProperty("productName").GetString(),
                Is.EqualTo("ZDM230"));
        }
    }
}
