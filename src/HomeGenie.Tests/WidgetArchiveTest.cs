using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
using HomeGenie.Service;

namespace HomeGenie.Tests;

[TestFixture]
public class WidgetArchiveTest
{
    private string temp, source, root, zip;
    private void Put(string name, string content)
    {
        var path = Path.Combine(source, name);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, content);
    }

    [SetUp]
    public void Setup()
    {
        temp = Directory.CreateTempSubdirectory("hg-widget-").FullName;
        source = Directory.CreateDirectory(Path.Combine(temp, "src")).FullName;
        root = Directory.CreateDirectory(Path.Combine(temp, "root")).FullName;
        zip = Path.Combine(temp, "archive.zip");
        foreach (var id in new[] { "lamp", "room/panel", "room/sub/lamp" })
        {
            Put(id + ".html", "<main></main>");
            Put(id + ".css", "main{}");
            Put(id + ".js", "class Panel extends ControllerInstance {settings={defaultSize:'dashboard'};}");
        }
    }

    [TearDown] public void Cleanup() => Directory.Delete(temp, true);

    private WidgetArchive.Review Review(bool preview = true, string token = null) =>
        WidgetArchive.Import(root, zip, Path.Combine(temp, Guid.NewGuid().ToString("N")), preview, token);

    private void Add(params (string name, string value)[] entries)
    {
        using var archive = ZipFile.Open(zip, ZipArchiveMode.Update);
        foreach (var entry in entries)
        {
            using var writer = new StreamWriter(archive.CreateEntry(entry.name).Open());
            writer.Write(entry.value);
        }
    }

    [Test]
    public void FolderMetadataStaysInsideTheArchive()
    {
        Put("room/preview.png", "sample");
        Put("room/sub/lamp.i18n.json", "{\"it\":{\"x\":\"Luce\"}}");
        Put("room/localize.js", "helper");
        Put("room/.repository-install.json", "private");
        Put("room/.git/config", "private");
        Put("other/skip", "outside");
        var metadata = new JObject { ["name"] = "Giardino", ["author"] = "Giulia", ["version"] = "2.1",
            ["path"] = "room/sub/lamp", ["description"] = new JObject { ["it"] = "Città", ["en"] = "City" },
            ["preview"] = "room/preview.png" };
        WidgetArchive.Export(source, "room", true, zip, metadata: metadata);
        Assert.That(Directory.GetFiles(source, "*.info", SearchOption.AllDirectories), Is.Empty);
        var review = Review();
        Assert.That(review.installed, Is.False);
        Assert.That(Directory.GetFiles(root), Is.Empty);
        Assert.That(review.files, Has.Length.EqualTo(9));
        Assert.That(review.files, Does.Contain("room/localize.js"));
        Assert.That(review.manifest["components"].Count(), Is.EqualTo(2));
        Assert.That((bool)review.manifest["dashboard"], Is.True);
        Assert.That(Review(false, review.token).installed, Is.True);
        Assert.That((string)review.manifest["name"], Is.EqualTo("Giardino"));
        Assert.That((string)review.manifest["path"], Is.EqualTo("room/sub/lamp"));
        Assert.That((string)review.manifest["description"]["it"], Is.EqualTo("Città"));
        Assert.That(Directory.GetFiles(root, "*.info", SearchOption.AllDirectories), Is.Empty);
        Assert.That(File.Exists(Path.Combine(root, "room/.repository-install.json")), Is.False);
        Assert.That(File.Exists(Path.Combine(root, "room/sub/lamp.i18n.json")), Is.True);
        Assert.That(Review().conflicts, Is.Empty);
        Assert.That(Review().unchanged, Is.EquivalentTo(review.files));
    }

    [TestCase("lamp")]
    [TestCase("room/panel")]
    public void SingleExportsKeepLegacyLayout(string id)
    {
        Put(id + ".module.js", "module");
        WidgetArchive.Export(source, id, false, zip);
        using (var z = ZipFile.OpenRead(zip))
            Assert.That(z.Entries.Select(e => e.FullName), Is.EquivalentTo(new[] {
                id + ".html", id + ".css", id + ".js", id + ".module.js", "widget.info" }));
        Assert.That(Review(false).installed, Is.True);
        Assert.That(File.Exists(Path.Combine(root, id + ".html")), Is.True);
    }

    [TestCase("{}\n")]
    [TestCase("")]
    [TestCase("legacy marker")]
    public void LegacyMarkerAndConflictProtection(string marker)
    {
        Add(("widget.info",marker),("lamp.js","js"),("lamp.html","html"),("lamp.css","css"),
            ("extra.txt","ignored"),("sub/helper.js","helper"));
        var existing = Path.Combine(root, "lamp.js");
        File.WriteAllText(existing, "old");
        var review = Review();
        Assert.That(review.conflicts, Is.EqualTo(new[] { "lamp.js" }));
        Assert.Throws<InvalidDataException>(() => Review(false));
        Assert.That(File.ReadAllText(existing), Is.EqualTo("old"));
        File.WriteAllText(existing, "changed");
        Assert.Throws<InvalidDataException>(() => Review(false,review.token));
        Assert.That(File.ReadAllText(existing), Is.EqualTo("changed"));
        Assert.That(File.Exists(Path.Combine(root,"lamp.css")), Is.False);
        var next = Review();
        Assert.That(Review(false,next.token).installed, Is.True);
        Assert.That(File.ReadAllText(existing), Is.EqualTo("js"));
        Assert.That(File.Exists(Path.Combine(root,"extra.txt")), Is.False);
    }

    [TestCase("../escape")]
    [TestCase("folder\\..\\escape")]
    [TestCase("folder/.repository-install.json")]
    [TestCase("folder/widget.info")]
    [TestCase("folder/bad.i18n.json")]
    [TestCase("folder/main.js")]
    [TestCase("FOLDER/Main.js")]
    public void RejectsInvalidEntriesBeforeWriting(string name)
    {
        Add(("widget.info","{}"),("folder/main.js","js"),(name,"bad"));
        Assert.Throws<InvalidDataException>(() => Review(false));
        Assert.That(Directory.GetFileSystemEntries(root), Is.Empty);
    }

    [Test]
    public void BundledCyberpunkIncludesAllEmbeddedControls()
    {
        var repo = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (repo != null && !Directory.Exists(Path.Combine(repo.FullName, "assets", "build", "all")))
            repo = repo.Parent;
        var widgets = Path.Combine(repo!.FullName, "assets", "build", "all", "data", "widgets");
        WidgetArchive.Export(widgets, "cyberpunk", true, zip, metadata: new JObject { ["path"] = "cyberpunk/dashboard" });
        var review = Review();
        Assert.That(review.manifest["components"].Values<string>(), Is.SupersetOf(new[] {
            "cyberpunk/dashboard", "cyberpunk/hud", "cyberpunk/lighting", "cyberpunk/telemetry" }));
        Assert.That((string)review.manifest["path"], Is.EqualTo("cyberpunk/dashboard"));
        Assert.That(review.manifest["dashboards"].Values<string>(), Does.Contain("cyberpunk/dashboard"));
        Assert.That(Review(false, review.token).installed, Is.True);
        foreach (var file in Directory.GetFiles(Path.Combine(widgets, "cyberpunk"), "*.*"))
        {
            var name = Path.GetFileName(file);
            if (name.EndsWith(".info") || name.StartsWith('.')) continue;
            Assert.That(File.Exists(Path.Combine(root, "cyberpunk", name)), Is.True, name);
        }
    }

    [Test]
    public void ChangedUploadAndNewDestinationRequireNewReview()
    {
        WidgetArchive.Export(source, "room", true, zip, metadata: new JObject { ["path"] = "room/panel" });
        var review = Review();
        Directory.CreateDirectory(Path.Combine(root, "room"));
        var target = Path.Combine(root, "room/panel.js");
        File.WriteAllText(target, "new file");
        Assert.Throws<InvalidDataException>(() => Review(false, review.token));
        Assert.That(File.ReadAllText(target), Is.EqualTo("new file"));
        var next = Review();
        File.Delete(zip);
        WidgetArchive.Export(source, "lamp", false, zip);
        Assert.Throws<InvalidDataException>(() => Review(false, next.token));
        Assert.That(File.Exists(Path.Combine(root, "lamp.js")), Is.False);
    }

    [Test]
    public void RejectsMissingMarkerAndTamperedManifest()
    {
        Add(("folder/lamp.js","x"));
        Assert.Throws<InvalidDataException>(() => Review());
        File.Delete(zip);
        WidgetArchive.Export(source, "room", true, zip, metadata: new JObject { ["path"] = "room/panel" });
        Add(("other/external.js", "not in manifest"));
        Assert.Throws<InvalidDataException>(() => Review(false));
        Assert.That(Directory.GetFileSystemEntries(root), Is.Empty);
    }

    [Test]
    public void SelectionRequiresAnExplicitCompleteEntryPoint()
    {
        Put("room/widget.info", "old test metadata");
        Put("room/panel.widget.info", "old test metadata");
        var info = WidgetArchive.Info(source, "room", true);
        Assert.That(info["path"], Is.Null);
        Assert.That(info["sizes"].Count(), Is.EqualTo(6));
        var files = new[] { "room/panel.html", "room/panel.js", "room/panel.css" };
        foreach (var path in new[] { null, "", "room/sub/lamp", "../lamp", "room/panel.js" })
            Assert.Throws<InvalidDataException>(() => WidgetArchive.Export(source, "room", true, zip,
                files, new JObject { ["path"] = path }));
        var metadata = new JObject { ["path"] = "room/panel" };
        Assert.Throws<InvalidDataException>(() => WidgetArchive.Export(source, "room", true, zip, files[..2], metadata));
        Assert.Throws<InvalidDataException>(() => WidgetArchive.Export(source, "room", true, zip, files.Append("lamp.js").ToArray(), metadata));
        Assert.Throws<InvalidDataException>(() => WidgetArchive.Export(source, "room", true, zip, files.Append(files[0]).ToArray(), metadata));
        Assert.Throws<InvalidDataException>(() => WidgetArchive.Export(source, "lamp", false, zip, new[] { "lamp.js", "lamp.css", "lamp.html" }));
        Assert.That(File.Exists(zip), Is.False);
        WidgetArchive.Export(source, "room", true, zip, files, metadata);
        var review = Review();
        Assert.That(review.files, Is.EquivalentTo(files));
        Assert.That(review.manifest["components"].Values<string>(), Is.EqualTo(new[] { "room/panel" }));
        Assert.That(File.ReadAllText(Path.Combine(source, "room/widget.info")), Is.EqualTo("old test metadata"));
        Assert.That(File.ReadAllText(Path.Combine(source, "room/panel.widget.info")), Is.EqualTo("old test metadata"));
    }

    [TestCase(true)]
    [TestCase(false)]
    public void PreviousVersionOneArchivesWithOrWithoutAnEntryPoint(bool withPath)
    {
        Put("room/sub/lamp.js", "class Lamp extends ControllerInstance {}");
        var old = WidgetArchive.Info(source, "room", true);
        old.Remove("sizes");
        old.Remove("requiresEntryPoint");
        old.Remove("dashboards");
        if (withPath) old["path"] = "room/sub/lamp";
        Add(old["files"].Values<string>().Select(f => (f, File.ReadAllText(Path.Combine(source, f))))
            .Append(("widget.info", old.ToString())).ToArray());
        var review = Review();
        Assert.That((string)review.manifest["path"], Is.EqualTo(withPath ? "room/sub/lamp" : null));
        Assert.That(review.manifest["dashboards"].Values<string>(), Is.EqualTo(new[] { "room/panel" }));
        Assert.That(Review(false, review.token).installed, Is.True);
        Assert.That(Directory.GetFiles(root, "*.info", SearchOption.AllDirectories), Is.Empty);
        Assert.That(WidgetArchive.Info(root, "room", true)["path"], Is.Null);
    }

    [Test]
    public void OnlyDifferentFilesNeedConfirmationAndIdenticalFilesKeepTimestamps()
    {
        WidgetArchive.Export(source, "lamp", false, zip);
        var same = Path.Combine(root, "lamp.js");
        var changed = Path.Combine(root, "lamp.css");
        File.Copy(Path.Combine(source, "lamp.js"), same);
        File.SetLastWriteTimeUtc(same, DateTime.UtcNow.AddDays(-2));
        var stamp = File.GetLastWriteTimeUtc(same);
        File.WriteAllText(changed, "custom");
        var review = Review();
        Assert.That(review.unchanged, Is.EqualTo(new[] { "lamp.js" }));
        Assert.That(review.conflicts, Is.EqualTo(new[] { "lamp.css" }));
        Assert.Throws<InvalidDataException>(() => Review(false));
        Assert.That(File.Exists(Path.Combine(root, "lamp.html")), Is.False);
        Assert.That(Review(false, review.token).installed, Is.True);
        Assert.That(File.GetLastWriteTimeUtc(same), Is.EqualTo(stamp));
        Assert.That(File.ReadAllText(changed), Is.EqualTo("main{}"));
        Assert.That(Review(false).unchanged.Length, Is.EqualTo(3));
        Assert.That(File.Exists(Path.Combine(root, "lamp.widget.info")), Is.False);
    }
}

