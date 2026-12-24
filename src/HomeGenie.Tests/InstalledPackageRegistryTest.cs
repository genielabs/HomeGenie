using System;
using System.Dynamic;
using System.IO;
using HomeGenie.Service;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture, NonParallelizable]
public class InstalledPackageRegistryTest
{
    private string previous;
    private DirectoryInfo temporary;
    private PackageManager manager;

    [SetUp]
    public void SetUp()
    {
        previous = Environment.CurrentDirectory;
        temporary = Directory.CreateTempSubdirectory();
        Environment.CurrentDirectory = temporary.FullName;
        manager = new PackageManager(null);
    }

    [TearDown]
    public void TearDown()
    {
        Environment.CurrentDirectory = previous;
        temporary.Delete(true);
    }

    private static JArray Registry() => JArray.Parse(File.ReadAllText(PackageManager.PACKAGE_LIST_FILE));

    [Test]
    public void RepositoryInstallUpdateAndRemovalPreserveLegacyEntry()
    {
        var legacy = JObject.Parse("{'folder_url':'https://example.org/grove','programs':[{'uid':'62'}]}");
        manager.AddInstalledPackageOld(legacy);
        manager.AddInstalledPackage(JObject.Parse("{'repository':'widgets','package':'radio','version':'1'}"));
        manager.AddInstalledPackage(JObject.Parse("{'repository':'other','package':'radio'}"));
        dynamic update = new ExpandoObject();
        update.repository = "widgets";
        update.package = "radio";
        update.version = "2";
        manager.AddInstalledPackage(update);

        var records = Registry();
        Assert.That(records.Count, Is.EqualTo(3));
        Assert.That((string)records[2]["version"], Is.EqualTo("2"));
        manager.RemoveInstalledPackage("widgets", "radio");
        records = Registry();
        Assert.That(records.Count, Is.EqualTo(2));
        Assert.That(JToken.DeepEquals(records[0], legacy), Is.True);
        Assert.That((string)records[1]["repository"], Is.EqualTo("other"));
    }

    [Test]
    public void LegacyLookupAndUpdatePreserveRepositoryEntry()
    {
        var modern = JObject.Parse("{'repository':'widgets','package':'radio'}");
        manager.AddInstalledPackage(modern);
        const string url = "https://example.org/grove";
        Assert.That((object)manager.GetInstalledPackageOld(url), Is.Null);
        manager.AddInstalledPackageOld(new JObject { ["folder_url"] = url });
        manager.AddInstalledPackageOld(new JObject { ["folder_url"] = url, ["version"] = "2" });

        var records = Registry();
        Assert.That(records.Count, Is.EqualTo(2));
        Assert.That(JToken.DeepEquals(records[0], modern), Is.True);
        var found = (JObject)manager.GetInstalledPackageOld(url);
        Assert.That((string)found["version"], Is.EqualTo("2"));
    }
}
