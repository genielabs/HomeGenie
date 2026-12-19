using System.Collections.Generic;
using HomeGenie.Automation;
using System.Xml.Linq;
using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using Newtonsoft.Json.Linq;
using NUnit.Framework;
using HomeGenie.Service;
using HomeGenie.Automation.Scripting;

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

    [TestCase("lamp-other/file.wav")]
    [TestCase("lamp/widget.info")]
    [TestCase("lamp/sub/private.widget.info")]
    public void WidgetScopeRejectsSiblingsAndReservedMetadata(string injected)
    {
        WidgetArchive.Export(source, "lamp", false, zip);
        var info = Review().manifest;
        ((JArray)info["files"]).Add(injected);
        using (var archive = ZipFile.Open(zip, ZipArchiveMode.Update))
            archive.GetEntry("widget.info").Delete();
        Add(("widget.info", info.ToString()), (injected, "extra"));
        Assert.Throws<InvalidDataException>(() => Review());
    }

    [Test]
    public void ScriptResourcesRoundTripThroughWidgetZip()
    {
        const string id = "room/panel", audio = "2026-12-17/audio/01.wav";
        var widgets = new WidgetsHelper(source);
        var panel = widgets.WithName(id);
        var lamp = widgets.WithName("lamp");
        Assert.That(panel.ListFiles(), Is.Empty);
        Assert.That(panel.FileExists(audio), Is.False);
        var bytes = new byte[] { 0, 1, 200, 255 };
        panel.WriteFile(audio, bytes);
        panel.WriteFile("index.json", "old");
        panel.WriteFile("index.json", "Notizie Â· cittÃ ");
        Assert.That(lamp.FileExists("index.json"), Is.False);
        Assert.That(panel.ListFiles(), Is.EqualTo(new[] { audio, "index.json" }));
        WidgetArchive.Export(source, id, false, zip, null, new JObject { ["path"] = id });
        var review = Review();
        Review(false, review.token);
        var installed = new WidgetsHelper(root).WithName(id);
        Assert.That(installed.ReadText("index.json"), Is.EqualTo("Notizie Â· cittÃ "));
        Assert.That(installed.ReadFile(audio), Is.EqualTo(bytes));
        installed.DeleteFile(audio);
        Assert.That(installed.FileExists(audio), Is.False);
        Assert.That(panel.FileExists(audio), Is.True);
        Assert.That(installed.ListFiles(), Is.EqualTo(new[] { "index.json" }));
    }

    [Test]
    public void FailedScriptWriteKeepsPreviousFileAndEditorStillRequiresRevision()
    {
        const string id = "room/panel", name = "labels.i18n.json";
        var panel = new WidgetsHelper(source).WithName(id);
        Put(id + "/" + name, "{}");
        Assert.Throws<InvalidDataException>(() => panel.WriteFile(name, "invalid"));
        Assert.That(panel.ReadText(name), Is.EqualTo("{}"));
        Assert.That(Directory.GetFiles(Path.Combine(source, id)), Has.Length.EqualTo(1));
        Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, id, name, null, null));
        Assert.That(panel.FileExists(name), Is.True);
    }

    [TestCase("../panel.js")]
    [TestCase("/absolute")]
    [TestCase("assets/.hidden")]
    [TestCase("widget.info")]
    [TestCase("sub.widget.info/private")]
    public void ScriptOperationsShareAssetPathChecks(string path)
    {
        var panel = new WidgetsHelper(source).WithName("room/panel");
        Assert.Throws<InvalidDataException>(() => panel.FileExists(path));
        Assert.Throws<InvalidDataException>(() => panel.ReadFile(path));
        Assert.Throws<InvalidDataException>(() => panel.WriteFile(path, "x"));
        Assert.Throws<InvalidDataException>(() => panel.DeleteFile(path));
    }

    [Test]
    public void ScriptCannotUseACategoryAsAWidget()
    {
        var category = new WidgetsHelper(source).WithName("room");
        Assert.Throws<InvalidDataException>(() => category.ReadText("panel.js"));
        Assert.Throws<InvalidDataException>(() => category.WriteFile("panel.js", "x"));
        Assert.Throws<InvalidDataException>(() => category.DeleteFile("panel.js"));
        Assert.That(File.Exists(Path.Combine(source, "room/panel.js")), Is.True);
    }

    [Test]
    public void EditorManagesNestedBinaryAssetsWithoutOverwritingStaleChanges()
    {
        const string id = "room/panel", name = "audio/demo.wav";
        string Revision() => (string)WidgetArchive.Info(source, id, false)["assetRevisions"][id + "/" + name];
        var bytes = new byte[] { 0, 1, 200, 255 };
        File.WriteAllBytes(zip, bytes);
        WidgetArchive.EditAsset(source, id, name, "new", zip);
        var path = Path.Combine(source, id, name);
        Assert.That(File.ReadAllBytes(path), Is.EqualTo(bytes));
        var old = Revision();
        Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, id, name, "new", zip));
        File.WriteAllText(zip, "replacement");
        WidgetArchive.EditAsset(source, id, name, old, zip);
        Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, id, name, old, null));
        Assert.That(File.ReadAllText(path), Is.EqualTo("replacement"));
        foreach (var invalid in new[] { "../outside", "sub/../../bad", ".secret", "widget.info", "a/.x", "nested/a.widget.info" })
            Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, id, invalid, "new", zip));
        Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, "room", name, "new", zip));
        WidgetArchive.EditAsset(source, id, name, Revision(), null);
        Assert.That(File.Exists(path), Is.False);
        Assert.That(File.Exists(Path.Combine(source, id + ".html")), Is.True);
    }

    [Test]
    public void DeletePrunesOnlyTheEmptyImmediateContainer()
    {
        Assert.That(WidgetArchive.DeleteLocal(source, "room/panel", null), Is.True);
        Assert.That(File.Exists(Path.Combine(source, "room/sub/lamp.js")), Is.True);
        Assert.That(WidgetArchive.DeleteLocal(source, "room/sub/lamp", null), Is.True);
        Assert.That(Directory.Exists(Path.Combine(source, "room/sub")), Is.False);
        Assert.That(Directory.Exists(Path.Combine(source, "room")), Is.True);

        File.WriteAllText(Path.Combine(root, "single.js"), "");
        Assert.That(WidgetArchive.DeleteLocal(root, "single", null), Is.True);
        Assert.That(Directory.Exists(root), Is.True);
    }

    [TestCase(".hidden")]
    [TestCase("other.json")]
    public void DeletePreservesUnrelatedContainerFiles(string name)
    {
        Put("room/sub/" + name, "keep");
        Assert.That(WidgetArchive.DeleteLocal(source, "room/sub/lamp", null), Is.True);
        Assert.That(File.ReadAllText(Path.Combine(source, "room/sub", name)), Is.EqualTo("keep"));
    }

    [Test]
    public void WidgetTreeTravelsWithParentButIsNotAnIndependentLibraryEntry()
    {
        const string id = "room/panel";
        Put(id + "/audio/01.wav", "audio");
        Put(id + "/image.html", "partial");
        Put(id + "/.hidden", "private");
        Put(id + "/widget.info", "private");
        Put(id + "-extra/file", "sibling");
        foreach (var ext in new[] { ".html", ".js", ".css" })
            File.Copy(Path.Combine(source, id + ext), Path.Combine(source, id + "/player" + ext));
        Put(id + "/player/icons/play.svg", "icon");
        var info = WidgetArchive.Info(source, id, false);
        Assert.That(info["components"].Values<string>(), Is.EqualTo(new[] { id }));
        WidgetArchive.Export(source, id, false, zip);
        var review = Review();
        Assert.That(review.files, Is.EquivalentTo(info["files"].Values<string>()));
        Assert.That(review.files.Length, Is.EqualTo(9));
        Assert.That(Review(false, review.token).installed, Is.True);
        Assert.That(File.ReadAllText(Path.Combine(root, id + "/player/icons/play.svg")), Is.EqualTo("icon"));
        Assert.That(WidgetCatalog.ListWidgets(root), Is.EqualTo(new[] { id }));
        Assert.That(WidgetCatalog.ListDashboardWidgets(root), Is.EqualTo(new[] { id }));
        Assert.That(WidgetCatalog.ListWidgets(source), Does.Contain("room/sub/lamp"));
        var assets = review.files.Where(f => f.StartsWith(id + "/")).OrderBy(f => f, StringComparer.Ordinal).ToArray();
        Put(id + "/added.txt", "later");
        Assert.Throws<InvalidDataException>(() => WidgetArchive.DeleteLocal(source, id, assets));
        Assert.That(File.Exists(Path.Combine(source, id + ".html")), Is.True);
        Assert.That(WidgetArchive.DeleteLocal(root, id, assets), Is.True);
        Assert.That(Directory.Exists(Path.Combine(root, id)), Is.False);
        Assert.That(Directory.Exists(Path.Combine(root, "room")), Is.False);
        Assert.That(WidgetArchive.DeleteLocal(source, id, null), Is.True);
        Assert.That(File.Exists(Path.Combine(source, id + "/audio/01.wav")), Is.True);
        Assert.That(File.Exists(Path.Combine(source, id + "-extra/file")), Is.True);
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
            ["path"] = "room/sub/lamp", ["description"] = new JObject { ["it"] = "CittÃ ", ["en"] = "City" },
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
        Assert.That((string)review.manifest["description"]["it"], Is.EqualTo("CittÃ "));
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

    private static string WidgetRepositoryFolder()
    {
        var repo = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (repo != null && !File.Exists(Path.Combine(repo.FullName, "docs", "widgets", "index.json")))
            repo = repo.Parent;
        return Path.Combine(repo!.FullName, "docs", "widgets");
    }

    [TestCase(false)]
    [TestCase(true)]
    public void RepositoryDashboardIncludesConfigurationProgram(bool upgrade)
    {
        const string id = "neon-district";
        const string marker = "Dashboard.Theme.Cyberpunk";
        var widgets = WidgetRepositoryFolder();
        var item = JObject.Parse(File.ReadAllText(Path.Combine(widgets, "index.json")))["widgets"]
            .Single(w => (string)w["id"] == id);
        var folder = Path.Combine(widgets, (string)item["base"]);
        File.Copy(Path.Combine(folder, (string)item["archive"]), zip, true);
        Assert.That(Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(File.ReadAllBytes(zip))),
            Is.EqualTo((string)item["sha256"]).IgnoreCase);
        var target = "repository/" + id;
        var store = new TestStore { Entry = target + "/" + (string)item["path"], DataRoot = temp };
        if (upgrade)
        {
            var installed = Directory.CreateDirectory(Path.Combine(root, target)).FullName;
            File.WriteAllText(Path.Combine(root, store.Entry + ".js"), "// previous loose-file installation");
            File.WriteAllText(Path.Combine(installed, WidgetRepository.Receipt), "{}");
        }
        var review = Inspect(store);
        Assert.That((string)review.manifest["version"], Is.EqualTo((string)item["version"]));
        if (upgrade) Assert.That(review.conflicts, Does.Contain(store.Entry + ".js"));
        Assert.That(review.manifest["dashboards"].Values<string>(), Does.Contain(store.Entry));
        foreach (var part in new[] { "dashboard", "hud", "lighting", "telemetry" })
            Assert.That(review.manifest["components"].Values<string>(), Does.Contain(target + "/" + part));
        Assert.That(Inspect(store, review.token, "all").installed, Is.True);
        Assert.That(store.Added.Single().Address, Is.GreaterThanOrEqualTo(1000));
        Assert.That(store.Added.Single().ScriptSetup, Does.Contain(marker));
        var pid = store.Added.Single().Address;
        var dictionary = Path.Combine(temp, "programs", pid.ToString(), "program.i18n.json");
        Assert.That(JObject.Parse(File.ReadAllText(dictionary)).Count, Is.EqualTo(91));
        Assert.That(File.ReadAllText(Path.Combine(root, store.Entry + ".js")), Does.Contain(marker));
        foreach (var file in item["files"].Values<string>())
            Assert.That(File.ReadAllBytes(Path.Combine(root, target, file)), Is.EqualTo(File.ReadAllBytes(Path.Combine(folder, file))));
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

    private static JObject Automation(JArray programs) => new()
    {
        ["programs"] = programs
    };

    [TestCase(0)]
    [TestCase(1)]
    [TestCase(2)]
    public void ExportProgramsKeepsWidgetInventoryAndOriginals(int count)
    {
        var metadata = new JObject { ["path"] = "room/panel", ["id"] = "room/panel", ["version"] = "1.2.3" };
        var programs = Enumerable.Range(1, count).Select(i => new ProgramBlock {
            Address = 999 + i, Name = "Publisher " + i, Type = "Javascript", ScriptSource = "test" + i
        }).ToArray();
        foreach (var p in programs) p.PackageInfo.PackageId = "original";
        if (count > 0) programs[0].PackageInfo.Id = "original-id";
        var selection = new JArray(programs.Select(p => new JObject { ["address"] = p.Address }));
        var entries = PackageProgramExport.Build(Automation(selection), metadata, address => programs.Single(p => p.Address == address));
        WidgetArchive.ExportBundle(source, "room/panel", false, zip, null, metadata, entries);
        using var archive = ZipFile.OpenRead(zip);
        string Read(string path)
        {
            using var reader = new StreamReader(archive.GetEntry(path)!.Open());
            return reader.ReadToEnd();
        }
        Assert.That(JObject.Parse(Read("widget.info"))["files"]!.Count(), Is.EqualTo(3));
        Assert.That(archive.Entries.Count, Is.EqualTo(count == 0 ? 4 : 6));
        if (count == 0) return;
        var manifest = JObject.Parse(Read("package.json"));
        var blocks = XDocument.Parse(Read("programs.xml")).Root!.Elements().ToArray();
        Assert.That(blocks.Length, Is.EqualTo(count));
        Assert.That(manifest["programs"]!.Count(), Is.EqualTo(count));
        for (var i = 0; i < count; i++)
        {
            Assert.That(programs[i].PackageInfo.PackageId, Is.EqualTo("original"));
            Assert.That(blocks[i].Element("IsEnabled")!.Value, Is.EqualTo("false"));
            Assert.That(blocks[i].Element("ScriptSource")!.Value, Is.EqualTo(programs[i].ScriptSource));
            var id = (string)manifest["programs"]![i]!["id"];
            Assert.That(id, Is.EqualTo(blocks[i].Element("PackageInfo")!.Element("Id")!.Value));
            Assert.That(Guid.TryParse(id, out _), Is.True);
        }
    }

    [Test]
    public void ExportIdentityDoesNotDependOnPidOrVersion()
    {
        var state = WidgetPackageIdentity.Load(temp, "room/panel", false);
        var p = new ProgramBlock { Address = 1000, Name = "News Publisher", Group = "Radio", Type = "javascript" };
        var id = state.Include(p);
        state.Save(temp, "room/panel", false);
        var next = WidgetPackageIdentity.Load(temp, "room/panel", false);
        Assert.That(next.Id, Is.EqualTo(state.Id));
        Assert.That(Guid.TryParse(next.Id, out _), Is.True);
        Assert.That(WidgetPackageIdentity.Load(temp, "room/other", false).Id, Is.Not.EqualTo(state.Id));
        p.ScriptSource = "changed";
        Assert.That(next.Include(p), Is.EqualTo(id));
        p.Address = 1190;
        Assert.That(next.Include(p, id), Is.EqualTo(id));
        Assert.That(WidgetPackageIdentity.Repository, Is.EqualTo("widgets"));
    }

    [Test]
    public void WidgetLinkRequiresCatalogMembershipAndUsesFolderEntryPoint()
    {
        string package = Guid.NewGuid().ToString(), program = Guid.NewGuid().ToString();
        var dir = Directory.CreateDirectory(Path.Combine(temp, "packages", "widgets", package)).FullName;
        File.WriteAllBytes(Path.Combine(dir, "package.json"), WidgetArchive.Encode(new JObject {
            ["repository"] = "widgets", ["id"] = package, ["programs"] = new JArray(new JObject { ["id"] = program })
        }));
        Assert.That(WidgetProgramStore.WidgetLink(temp, package, program).HasValues, Is.False);
        File.WriteAllBytes(Path.Combine(dir, "widget.info"), WidgetArchive.Encode(new JObject {
            ["scope"] = "folder", ["target"] = "radio", ["path"] = "radio/main",
            ["components"] = new JArray("radio/main", "radio/extra")
        }));
        Assert.That((string)WidgetProgramStore.WidgetLink(temp, package, program)["path"], Is.EqualTo("radio/main"));
        Assert.That(WidgetProgramStore.WidgetLink(temp, package, Guid.NewGuid().ToString()).HasValues, Is.False);
        Assert.That(WidgetProgramStore.WidgetLink(temp, "../", program).HasValues, Is.False);
    }

    [Test]
    public void ReexportRestoresInstalledPropertiesAndRefreshesFiles()
    {
        const string target = "room";
        var state = new WidgetPackageIdentity();
        state.Save(temp, target, true);
        var dir = Directory.CreateDirectory(Path.Combine(temp, "packages", "widgets", state.Id)).FullName;
        Put("room/cover.png", "art");
        var metadata = new JObject {
            ["id"] = "station", ["version"] = "2.3.4", ["name"] = "News", ["author"] = "Author",
            ["category"] = "multimedia", ["description"] = new JObject { ["it"] = "Radio", ["en"] = "News" },
            ["path"] = "room/sub/lamp", ["preview"] = "room/cover.png"
        };
        WidgetArchive.Export(source, target, true, zip, null, metadata);
        using (var z = ZipFile.OpenRead(zip))
            z.GetEntry("widget.info").ExtractToFile(Path.Combine(dir, "widget.info"));
        Put("room/extra.wav", "audio");
        JObject Info() => WidgetPackageIdentity.Info(source, target, true, _ => null, temp);
        var current = Info();
        foreach (var field in metadata.Properties())
            Assert.That(JToken.DeepEquals(field.Value, current[field.Name]), Is.True, field.Name);
        Assert.That(current["files"].Values<string>(), Does.Contain("room/extra.wav"));
        Assert.That(current["selectedFiles"].Values<string>(), Does.Not.Contain("room/extra.wav"));
        File.Delete(Path.Combine(source, "room/cover.png"));
        File.Delete(Path.Combine(source, "room/sub/lamp.js"));
        current = Info();
        Assert.That((string)current["preview"], Is.Empty);
        Assert.That(current["path"], Is.Null);
        Assert.That(current["selectedFiles"].Values<string>(), Does.Not.Contain("room/cover.png"));
        state.Save(temp, "lamp", false);
        Assert.That((string)WidgetPackageIdentity.Info(source, "lamp", false, _ => null, temp)["name"], Is.EqualTo("lamp"));
    }

    [Test]
    public void ReexportKeepsPackageAndProgramIdsAfterSourceChanges()
    {
        var programs = new[] {1000,1001}.ToDictionary(a => a, a => new ProgramBlock {
            Address = a, Name = "News " + a, Type = "javascript", Group = "Radio", ScriptSource = "test" + a
        });
        var meta = new JObject { ["path"] = "lamp", ["version"] = "2.1.0" };
        JObject Export(params int[] addresses)
        {
            var destination = Path.Combine(temp, Guid.NewGuid() + ".zip");
            var choices = Automation(new JArray(addresses.Select(a => new JObject { ["address"] = a })));
            WidgetPackageIdentity.Export(source, "lamp", false, destination, null, meta, choices,
                a => programs[a], temp);
            using var z = ZipFile.OpenRead(destination);
            using var reader = new StreamReader(z.GetEntry("package.json").Open());
            return JObject.Parse(reader.ReadToEnd());
        }
        var original = Export(1000, 1001);
        var state = WidgetPackageIdentity.Load(temp, "lamp", false);
        foreach (var p in programs.Values)
        {
            p.PackageInfo.Repository = "widgets";
            p.PackageInfo.PackageId = state.Id;
            p.PackageInfo.Id = state.Items[p.Address].Id;
        }
        programs[1000].ScriptSource = "changed";
        Assert.Throws<InvalidDataException>(() => Export(1000, 1001));
        meta["version"] = "2.1.1";
        var next = Export(1000, 1001);
        Assert.That((string)next["id"], Is.EqualTo(state.Id));
        for (int i = 0; i < 2; i++)
            Assert.That((string)next["programs"][i]["id"], Is.EqualTo((string)original["programs"][i]["id"]));
        Assert.That((string)next["programs"][0]["checksum"], Is.Not.EqualTo((string)original["programs"][0]["checksum"]));
        Assert.That(WidgetPackageIdentity.Info(source, "lamp", false, a => programs[a], temp)["includedPrograms"].Count(), Is.EqualTo(2));
    }

    [Test]
    public void InstallAndExportShareOneVerifiedOriginal()
    {
        var meta = new JObject { ["path"] = "lamp", ["id"] = "station", ["version"] = "1.0.0" };
        Put("lamp/before.wav", "audio");
        WidgetArchive.Export(source, "lamp", false, zip, null, meta);
        var store = new TestStore { DataRoot = temp };
        var review = Inspect(store);
        Assert.That(WidgetPackageIdentity.Load(temp, "lamp", false).Reference, Is.Null);
        Inspect(store, review.token);
        JObject Info() => WidgetPackageIdentity.Info(root, "lamp", false, _ => null, temp);
        string last = null;
        void Export(string[] selection = null) => WidgetPackageIdentity.Export(root, "lamp", false,
            last = Path.Combine(temp, Guid.NewGuid() + ".zip"), selection, meta, null, _ => null, temp);
        var duplicate = Inspect(store);
        Assert.That(duplicate.sameVersion, Is.True);
        Assert.Throws<InvalidDataException>(() => Inspect(store, duplicate.token));
        var selected = Info()["files"].Values<string>().ToArray();
        Assert.That((bool)Info()["hasOriginal"], Is.True);
        Assert.That(Info()["fileChanges"].HasValues, Is.False);
        Export();
        File.WriteAllText(Path.Combine(root, "lamp/after.wav"), "new edition");
        Assert.That((string)Info()["fileChanges"]["lamp/after.wav"], Is.EqualTo("added"));
        Export(selected);
        Assert.Throws<InvalidDataException>(() => Export());
        File.Delete(Path.Combine(root, "lamp/before.wav"));
        Assert.That((string)Info()["fileChanges"]["lamp/before.wav"], Is.EqualTo("missing"));
        File.WriteAllText(Path.Combine(root, "lamp.css"), "edit{}");
        Assert.That((string)Info()["fileChanges"]["lamp.css"], Is.EqualTo("modified"));
        Assert.Throws<InvalidDataException>(() => Export());
        meta["version"] = "1.1.0";
        Export();
        Assert.That((string)Info()["version"], Is.EqualTo("1.1.0"));
        Assert.That((string)WidgetPackageIdentity.Load(temp, "lamp", false).Reference["version"], Is.EqualTo("1.1.0"));
        Assert.That(Info()["fileChanges"].HasValues, Is.False);
        using var buffer = new MemoryStream();
        string original;
        using (var stream = WidgetPackageIdentity.OpenOriginal(temp, "lamp", false))
        {
            original = stream.Name;
            stream.CopyTo(buffer);
        }
        Assert.That(buffer.ToArray(), Is.EqualTo(File.ReadAllBytes(last)));
        File.AppendAllText(original, "corrupt");
        Assert.Throws<InvalidDataException>(() => WidgetPackageIdentity.OpenOriginal(temp, "lamp", false));
        Inspect(store, Inspect(store).token);
        Assert.That((string)Info()["version"], Is.EqualTo("1.0.0"));
        using var restored = WidgetPackageIdentity.OpenOriginal(temp, "lamp", false);
        Assert.That(restored.Length, Is.EqualTo(new FileInfo(zip).Length));
    }

    [Test]
    public void FirstExportTracksNestedComponentsAndKeepsOriginalOnFailure()
    {
        foreach (var ext in new[] { ".html", ".js", ".css" }) Put("lamp/widgets/player" + ext, "x");
        var meta = new JObject { ["path"] = "lamp", ["version"] = "1.0.0" };
        WidgetPackageIdentity.Export(source, "lamp", false, zip, null, meta, null, _ => null, temp);
        foreach (var path in new[] { "lamp", "lamp/widgets/player" })
            Assert.That((string)WidgetPackageIdentity.Owner(temp, path)["target"], Is.EqualTo("lamp"));
        Assert.That(WidgetPackageIdentity.Owner(temp, "lamp/widgets/player2").HasValues, Is.False);
        Put("lamp/new/episode.wav", "audio");
        Assert.That(WidgetArchive.Inventory(source, "lamp", false, out _), Does.Contain("lamp/new/episode.wav"));
        Assert.Throws<InvalidDataException>(() => WidgetPackageIdentity.Export(source, "lamp", false,
            zip + ".failed", null, meta, null, _ => null, temp));
        using var saved = WidgetPackageIdentity.OpenOriginal(temp, "lamp", false);
        Assert.That(File.ReadAllBytes(saved.Name), Is.EqualTo(File.ReadAllBytes(zip)));
    }

    [Test]
    public void LegacyExportDoesNotAdvertiseAnOlderOriginal()
    {
        var meta = new JObject { ["path"] = "lamp", ["version"] = "1.0.0" };
        WidgetPackageIdentity.Export(source, "lamp", false, zip, null, meta, null, _ => null, temp);
        var path = Directory.GetFiles(Path.Combine(temp, "widget-packages"), "*.json").Single();
        var legacy = JObject.Parse(File.ReadAllText(path));
        legacy["Installed"] = legacy["Reference"];
        legacy["LastExport"] = legacy["Reference"];
        legacy.Remove("Reference");
        ((JObject)legacy["LastExport"]).Remove("archiveHash");
        File.WriteAllText(path, legacy.ToString());
        using (var original = WidgetPackageIdentity.OpenOriginal(temp, "lamp", false))
            Assert.That(original.Length, Is.EqualTo(new FileInfo(zip).Length));
        legacy["LastExport"]["version"] = "1.1.0";
        File.WriteAllText(path, legacy.ToString());
        Assert.Throws<InvalidDataException>(() => WidgetPackageIdentity.OpenOriginal(temp, "lamp", false));
        var state = WidgetPackageIdentity.Load(temp, "lamp", false);
        Assert.That((string)state.Reference["version"], Is.EqualTo("1.1.0"));
        state.Save(temp, "lamp", false);
        var saved = JObject.Parse(File.ReadAllText(path));
        Assert.That(saved["Installed"] ?? saved["LastExport"], Is.Null);
    }

    [TestCase(true)]
    [TestCase(false)]
    public void NestedPackagePreventsParentExportEvenWhenExcluded(bool folder)
    {
        var target = folder ? "room/sub" : "room/sub/lamp";
        var meta = new JObject { ["path"] = "room/sub/lamp", ["version"] = "1.0.0" };
        WidgetPackageIdentity.Export(source, target, folder, zip, null, meta, null, _ => null, temp);
        var packages = WidgetPackageIdentity.ListPackages(temp, new[] { "room/panel", "room/sub/lamp" });
        Assert.That(packages.Count, Is.EqualTo(1));
        Assert.That((string)packages[0]["target"], Is.EqualTo(target));
        Assert.That((bool)packages[0]["folder"], Is.EqualTo(folder));
        Assert.Throws<InvalidDataException>(() => WidgetPackageIdentity.CheckOwnership(temp, "room", true,
            new[] { "room/panel.html", "room/panel.js", "room/panel.css" }, source));
    }

    [Test]
    public void FolderOwnershipIncludesExcludedAndNewComponentsWithoutChangingSelection()
    {
        var meta = new JObject { ["path"] = "room/panel", ["version"] = "1.0.0" };
        var files = new[] { "room/panel.html", "room/panel.css", "room/panel.js" };
        WidgetPackageIdentity.Export(source, "room", true, zip, files, meta, null, _ => null, temp);
        Assert.That((bool)WidgetPackageIdentity.Owner(temp, "room/panel")["folder"], Is.True);
        Assert.That((string)WidgetPackageIdentity.Owner(temp, "room/sub/lamp")["target"], Is.EqualTo("room"));
        Assert.Throws<InvalidDataException>(() => WidgetPackageIdentity.CheckOwnership(temp, "room/panel", false, files));
        foreach (var ext in new[] { ".html", ".js", ".css" }) Put("room/security" + ext, "x");
        Assert.That((string)WidgetPackageIdentity.Owner(temp, "room/security")["path"], Is.EqualTo("room/panel"));
        Assert.That(WidgetPackageIdentity.Owner(temp, "room2/security").HasValues, Is.False);
        var packages = WidgetPackageIdentity.ListPackages(temp, new[] { "room/panel", "room/sub/lamp", "room/security" });
        Assert.That(packages.Count, Is.EqualTo(1));
        Assert.That((string)packages[0]["version"], Is.EqualTo("1.0.0"));
        var info = WidgetPackageIdentity.Info(source, "room", true, _ => null, temp);
        Assert.That(info["selectedFiles"].Values<string>(), Is.EquivalentTo(files));
        Assert.That((string)info["fileChanges"]["room/security.js"], Is.EqualTo("added"));
        var upload = Path.Combine(temp, "new.wav");
        File.WriteAllText(upload, "audio");
        WidgetArchive.EditAsset(source, "room", "audio/new.wav", "new", upload, temp);
        Assert.That(File.Exists(Path.Combine(source, "room/audio/new.wav")), Is.True);
        Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, "room/sub", "file", "new", upload, temp));
        Assert.Throws<InvalidDataException>(() => WidgetArchive.EditAsset(source, "room", "panel.js",
            (string)info["assetRevisions"]["room/panel.js"], null, temp));
        WidgetArchive.EditAsset(source, "room", "security.js", (string)info["assetRevisions"]["room/security.js"], null, temp);
        Assert.That(File.Exists(Path.Combine(source, "room/security.js")), Is.False);
    }

    [Test]
    public void FolderCannotAbsorbAnotherPackageByExcludingItsFiles()
    {
        WidgetPackageIdentity.Export(source, "room/sub/lamp", false, zip, null,
            new JObject { ["path"] = "room/sub/lamp" }, null, _ => null, temp);
        Assert.Throws<InvalidDataException>(() => WidgetPackageIdentity.Export(source, "room", true,
            zip + ".folder", new[] { "room/panel.html", "room/panel.js", "room/panel.css" },
            new JObject { ["path"] = "room/panel" }, null, _ => null, temp));
    }

    [Test]
    public void VersionAndIdValidationCoversMetadataAndSelection()
    {
        var meta = new JObject { ["path"] = "lamp", ["id"] = "station", ["version"] = "1.9.0" };
        void Export() => WidgetPackageIdentity.Export(source, "lamp", false,
            Path.Combine(temp, Guid.NewGuid() + ".zip"), null, meta, null, _ => null, temp);
        Export();
        Export();
        meta["version"] = "1.8.9";
        Assert.Throws<InvalidDataException>(Export);
        meta["version"] = "1.9.0+build";
        meta["name"] = "New name";
        Assert.Throws<InvalidDataException>(Export);
        meta["version"] = "1.10.0";
        meta["id"] = "different";
        Assert.Throws<InvalidDataException>(Export);
        meta["id"] = "station";
        Export();
        var info = WidgetPackageIdentity.Info(source, "lamp", false, _ => null, temp);
        Assert.That((string)info["name"], Is.EqualTo("New name"));
        Assert.That((bool)info["fixedId"], Is.True);
        meta["description"] = new JObject { ["it"] = "Nuova descrizione" };
        Assert.Throws<InvalidDataException>(Export);
    }

    [Test]
    public void MixedPackageDownloadUsesTheCatalogOriginal()
    {
        Mixed();
        var store = new TestStore { DataRoot = temp };
        var preview = Inspect(store);
        Inspect(store, preview.token, "all");
        var data = store.Added;
        JObject Info() => WidgetPackageIdentity.Info(root, "lamp", false, n => data.Find(p => p.Address == n), temp);
        Assert.That((bool)Info()["hasOriginal"], Is.True);
        Assert.That(Info()["includedPrograms"].Count(), Is.EqualTo(2));
        using var original = WidgetPackageIdentity.OpenOriginal(temp, "lamp", false);
        Assert.That(WidgetArchive.Digest(original.Name), Is.EqualTo(WidgetArchive.Digest(zip)));
        data[0].ScriptSource = "edited";
        Assert.That((bool)Info()["programBaseline"][0]["modified"], Is.True);
        data.RemoveAt(1);
        Assert.That(Info()["includedPrograms"].Count(), Is.EqualTo(1));
        Assert.That(Info()["programBaseline"].Count(), Is.EqualTo(2));
    }


    [Test]
    public void LegacyWidgetKeyPreservesAuthorIdentity()
    {
        var state = new WidgetPackageIdentity();
        string Key(string prefix) => Path.Combine(temp, "widget-packages", Convert.ToHexString(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(prefix + "radio/main"))) + ".json");
        state.Save(temp, "radio/main", false);
        File.Move(Key("widgets/"), Key("widget/"));
        var loaded = WidgetPackageIdentity.Load(temp, "radio/main", false);
        Assert.That(loaded.Id, Is.EqualTo(state.Id));
        loaded.Save(temp, "radio/main", false);
        Assert.That(File.Exists(Key("widgets/")), Is.True);
    }

    [Test]
    public void RejectsSystemProgramsBeforeReadingSource()
    {
        var metadata = new JObject { ["id"] = "demo", ["version"] = "1" };
        Assert.Throws<InvalidDataException>(() => PackageProgramExport.Build(
            Automation(JArray.Parse("[{address:999}]")), metadata, _ => throw new InvalidOperationException()));
    }

    [Test]
    public void RejectsInvalidProgramSelections()
    {
        var metadata = new JObject { ["id"] = "demo", ["version"] = "1" };
        foreach (var json in new[] {
            "[{address:1000},{address:1000}]",
            "[{address:1002}]", "[{address:1003}]", "[{address:1000},null]", "[{address:'1000'}]"
        })
            Assert.Throws<InvalidDataException>(() => PackageProgramExport.Build(Automation(JArray.Parse(json)), metadata,
                n => n == 1003 ? null : new ProgramBlock { Address = n, Name = "Test",
                    Type = n == 1002 ? "arduino" : "javascript" }));
    }

    private const string DictionaryPath = "programs/1190/program.i18n.json";
    private const string Translation = "{\"it\":{\"title\":\"Notizie\"}}";

    private void ExportDictionary(string destination, string text)
    {
        var folder = Directory.CreateDirectory(Path.Combine(temp, "programs", "1190")).FullName;
        File.WriteAllText(Path.Combine(folder, "program.i18n.json"), text);
        File.WriteAllText(Path.Combine(folder, "runtime.txt"), "local");
        WidgetPackageIdentity.Export(source, "lamp", false, destination, null,
            new JObject { ["path"] = "lamp", ["version"] = "1.0.0" },
            Automation(JArray.Parse("[{address:1190}]")), n => new ProgramBlock {
                Address = n, Name = "News", Group = "Radio", Type = "javascript", ScriptSource = "test"
            }, temp);
    }

    [Test]
    public void ProgramTranslationsFollowRemappedPidAndParticipateInReviewAndRollback()
    {
        ExportDictionary(zip, Translation);
        using (var z = ZipFile.OpenRead(zip))
            Assert.That(z.Entries.Where(e => e.FullName.StartsWith("programs/")).Select(e => e.FullName),
                Is.EqualTo(new[] { DictionaryPath }));
        var store = new TestStore { DataRoot = Directory.CreateDirectory(Path.Combine(temp, "receiver")).FullName };
        var review = Inspect(store);
        Assert.That(review.files, Does.Contain(DictionaryPath));
        Inspect(store, review.token, "all");
        store.Local = store.Added.ToArray();
        Assert.That(store.Local.Single().Address, Is.EqualTo(1191));
        var installed = Path.Combine(store.DataRoot, "programs", "1191", "program.i18n.json");
        Assert.That(File.ReadAllText(installed), Is.EqualTo(Translation));
        Assert.That(Directory.Exists(Path.Combine(root, "programs")), Is.False);
        Assert.That(Inspect(store).unchanged, Does.Contain(DictionaryPath));
        bool Modified() => (bool)WidgetPackageIdentity.Info(root, "lamp", false, _ => store.Local.Single(),
            store.DataRoot)["programBaseline"][0]["modified"];
        Assert.That(Modified(), Is.False);
        File.WriteAllText(installed, "{}");
        Assert.That(Modified(), Is.True);
        review = Inspect(store);
        Assert.That(review.conflicts, Does.Contain(DictionaryPath));
        var restore = new Stack<Action>();
        WidgetProgramFiles.Install(store.DataRoot, 1191, review.programs.Single(), restore);
        Assert.That(File.ReadAllText(installed), Is.EqualTo(Translation));
        while (restore.Count > 0) restore.Pop()();
        Assert.That(File.ReadAllText(installed), Is.EqualTo("{}"));
        File.Delete(installed);
        Assert.That(Modified(), Is.True);
        Assert.Throws<InvalidDataException>(() =>
            WidgetProgramFiles.Install(store.DataRoot, 1191, review.programs.Single(), restore));
        Assert.Throws<InvalidDataException>(() => ExportDictionary(Path.Combine(temp, "changed.zip"), "{}"));
    }

    [TestCase("programs/1190/runtime.txt")]
    [TestCase("programs/1200/program.i18n.json")]
    [TestCase(DictionaryPath)]
    [TestCase(null)]
    public void RejectsUnexpectedMissingOrAlteredProgramData(string entry)
    {
        ExportDictionary(zip, Translation);
        using (var z = ZipFile.Open(zip, ZipArchiveMode.Update))
        {
            z.GetEntry(DictionaryPath).Delete();
            if (entry != null)
            {
                using var writer = new StreamWriter(z.CreateEntry(entry).Open());
                writer.Write("{}");
            }
        }
        Assert.Throws<InvalidDataException>(() => Inspect(new TestStore { DataRoot = temp }));
    }

    [Test]
    public void ReservesOnlyRootProgramsAndValidatesTranslations()
    {
        Assert.Throws<InvalidDataException>(() => WidgetArchive.Info(source, "PrOgRaMs/demo", false));
        WidgetProgramFiles.CheckWidgetPath("room/programs/demo");
        Assert.Throws<InvalidDataException>(() => ExportDictionary(zip, "{\"it\":42}"));
    }

    [Test]
    public void SetupImportsBundledDashboardsOfflineAndPreservesLocalChangesOnRetry()
    {
        var store = new TestStore { DataRoot = temp };
        WidgetRepository.Preinstall(root, temp, store);
        var widgets = WidgetCatalog.ListWidgets(root).ToArray();
        var packages = WidgetPackageIdentity.ListPackages(temp, widgets);
        var dashboards = WidgetCatalog.ListDashboardWidgets(root);
        var index = JObject.Parse(File.ReadAllText(Path.Combine(WidgetRepositoryFolder(), "index.json")));
        var defaults = index["widgets"].Where(w => (bool?)w["preinstall"] == true).ToArray();
        Assert.That(packages.Count, Is.EqualTo(defaults.Length));
        foreach (var item in defaults)
        {
            var target = "repository/" + (string)item["id"];
            var component = target + "/" + (string)item["path"];
            var package = packages.Single(p => (string)p["target"] == target);
            Assert.That((string)package["path"], Is.EqualTo(component));
            Assert.That((string)package["version"], Is.EqualTo((string)item["version"]));
            Assert.That(dashboards.Contains(component), Is.EqualTo((bool)item["dashboard"]));
            using var original = WidgetPackageIdentity.OpenOriginal(temp, target, true);
            Assert.That(Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(original)),
                Is.EqualTo((string)item["sha256"]).IgnoreCase);
            Assert.That(File.Exists(Path.Combine(root, target, (string)item["preview"])), Is.True);
        }
        if (defaults.Length == 0) return;
        var file = Path.Combine(root, (string)packages[0]["path"] + ".css");
        File.WriteAllText(file, "/* local */");
        WidgetRepository.Preinstall(root, temp, store);
        Assert.That(File.ReadAllText(file), Is.EqualTo("/* local */"));
        Assert.That(WidgetPackageIdentity.ListPackages(temp, widgets).Count, Is.EqualTo(packages.Count));
    }

    private sealed class TestStore : IWidgetProgramStore
    {
        public string DataRoot { get; set; }
        public string Entry = "lamp";
        public ProgramBlock[] Local = Array.Empty<ProgramBlock>();
        public List<ProgramBlock> Added;
        public bool Fail;
        public ProgramBlock[] Programs() => Local;
        public int NextPid = 1191;
        public void Install(PackageData package, List<ProgramBlock> programs, WidgetProgramImport.Choice[] choices, JObject manifest, JObject baseline, string archive)
        {
            Assert.That((string)manifest["path"], Is.EqualTo(Entry));
            Assert.That(package.Programs.Count, Is.EqualTo(programs.Count));
            Assert.That(programs.All(p => !p.IsEnabled), Is.True);
            if (Fail) throw new IOException("test");
            WidgetProgramStore.AssignAddresses(package, programs, choices.ToDictionary(c => c.id), () => NextPid++);
            foreach (var p in programs)
                Assert.That(package.Programs.Single(item => item.Id == p.PackageInfo.Id).Hid, Is.EqualTo(p.Address.ToString()));
            if (DataRoot != null)
            {
                foreach (var p in programs)
                    WidgetProgramFiles.Install(DataRoot, p.Address, choices.Single(c => c.id == p.PackageInfo.Id), new Stack<Action>());
                var state = WidgetPackageIdentity.ForInstall(DataRoot, baseline, package.Id);
                foreach (var p in programs) state.Include(p, p.PackageInfo.Id);
                var dir = Directory.CreateDirectory(Path.Combine(DataRoot, "packages", "widgets", package.Id)).FullName;
                WidgetPackageIdentity.CopyOriginal(archive, Path.Combine(dir, "original.zip"), baseline);
                state.RecordInstall(DataRoot, baseline);
            }
            Added = programs;
        }
    }

    private void Mixed(Action<Dictionary<string, byte[]>> change = null)
    {
        var meta = new JObject { ["path"] = "lamp", ["id"] = "lamp", ["version"] = "1" };
        var bundle = PackageProgramExport.Build(Automation(JArray.Parse("[{address:1190},{address:1191}]")), meta,
            n => new ProgramBlock { Address = n, Name = "News " + n, Type = "javascript", Group = "Radio",
                ScriptSetup = "throw Error('setup');\r\n", ScriptSource = "throw Error('main'); // " + n });
        change?.Invoke(bundle);
        WidgetArchive.ExportBundle(source, "lamp", false, zip, null, meta, bundle);
    }

    private WidgetArchive.Review Inspect(TestStore store, string token = null, string selected = null) =>
        WidgetArchive.ImportBundle(root, zip, Path.Combine(temp, Guid.NewGuid().ToString("N")),
            token == null, token, store, selected);

    [Test]
    public void MixedImportRequiresEntirePackage()
    {
        Mixed();
        var store = new TestStore();
        var review = Inspect(store);
        Assert.That(review.programs.Length, Is.EqualTo(2));
        Assert.That(review.programs.All(p => p.status == "new"), Is.True);
        Assert.That(store.NextPid, Is.EqualTo(1191));
        Assert.That(store.Added, Is.Null);
        Assert.That(Directory.GetFiles(root), Is.Empty);
        Assert.Throws<InvalidDataException>(() => Review(false));
        var result = Inspect(store, review.token, "all");
        Assert.That(result.installedPrograms.Length, Is.EqualTo(2));
        Assert.That(store.Added.Select(p => p.Address), Is.EqualTo(new[] {1191, 1192}));
        Assert.That(store.Added.All(p => p.PackageInfo.Repository == "widgets"), Is.True);
        store.Local = store.Added.ToArray();
        var again = Inspect(store);
        Assert.That(again.programs.All(p => p.status == "same"), Is.True);
        store.Local[0].ScriptSource = "changed";
        Assert.That(Inspect(store).programs[0].status, Is.EqualTo("modified"));
        Assert.Throws<InvalidDataException>(() => Inspect(store, again.token, "all"));
        Assert.That(Directory.GetFiles(root).Length, Is.EqualTo(3));
        Assert.That(File.Exists(Path.Combine(root, "package.json")), Is.False);
        Assert.That(File.Exists(Path.Combine(root, "programs.xml")), Is.False);
    }

    [Test]
    public void WidgetProgramIdsComeFromGeneratorOnlyForNewInstalls()
    {
        Mixed();
        var store = new TestStore { NextPid = 1400 };
        var first = Inspect(store);
        Assert.That(store.NextPid, Is.EqualTo(1400));
        Inspect(store, first.token, "all");
        Assert.That(store.Added.Select(p => p.Address), Is.EqualTo(new[] {1400, 1401}));

        // The first program is already installed. Only the second needs a new address.
        store.Local = new[] { store.Added.First() };
        var update = Inspect(store);
        Assert.That(update.programs.Select(p => p.status), Is.EqualTo(new[] {"same", "new"}));
        Inspect(store, update.token, "all");
        Assert.That(store.Added.Select(p => p.Address), Is.EqualTo(new[] {1400, 1402}));
        Assert.That(store.NextPid, Is.EqualTo(1403));
    }

    [Test]
    public void ChangedSelectionAndConflictsDoNotPublish()
    {
        Mixed();
        var store = new TestStore();
        var token = Inspect(store).token;
        foreach (var selection in new[] {null, "1190", "1191,1191", "1190,1191", "1192"})
            Assert.Throws<InvalidDataException>(() => Inspect(store, token, selection));
        File.WriteAllText(Path.Combine(root, "lamp.html"), "modified");
        Assert.Throws<InvalidDataException>(() => Inspect(store, token, "all"));
        Assert.That(store.Added, Is.Null);
    }

    [Test]
    public void MixedImportRollbackAndIdenticalWidget()
    {
        Mixed();
        var store = new TestStore { Fail = true };
        var existing = Path.Combine(root, "lamp.html");
        File.WriteAllText(existing, "before");
        var token = Inspect(store).token;
        Assert.Throws<IOException>(() => Inspect(store, token, "all"));
        Assert.That(File.ReadAllText(existing), Is.EqualTo("before"));
        Assert.That(Directory.GetFiles(root).Length, Is.EqualTo(1));
        store.Fail = false;
        Inspect(store, token, "all");
        var next = Inspect(store);
        Assert.That(next.unchanged.Length, Is.EqualTo(3));
        Inspect(store, next.token, "all");
        Assert.That(store.Added.Count, Is.EqualTo(2));
    }

    [TestCase("main", "tampered")]
    [TestCase("<Address>1191", "<Address>1190")]
    [TestCase("<Type>javascript", "<Type>arduino")]
    public void RejectsMismatchedProgramRecords(string before, string after)
    {
        Mixed(files => files["programs.xml"] = System.Text.Encoding.UTF8.GetBytes(
            System.Text.Encoding.UTF8.GetString(files["programs.xml"]).Replace(before, after)));
        Assert.Throws<InvalidDataException>(() => Inspect(new TestStore()));
    }

    [TestCase("package.json")]
    [TestCase("programs.xml")]
    public void RequiresBothInventories(string name)
    {
        Mixed();
        using (var z = ZipFile.Open(zip, ZipArchiveMode.Update)) z.GetEntry(name)!.Delete();
        Assert.Throws<InvalidDataException>(() => Inspect(new TestStore()));
    }

    [Test]
    public void MixedImportRejectsChangedArchiveAndIgnoresEnabledFlag()
    {
        Mixed();
        var store = new TestStore();
        var token = Inspect(store).token;
        File.Delete(zip);
        Mixed(files => files["programs.xml"] = System.Text.Encoding.UTF8.GetBytes(
            System.Text.Encoding.UTF8.GetString(files["programs.xml"]).Replace("<IsEnabled>false", "<IsEnabled>true")));
        Assert.Throws<InvalidDataException>(() => Inspect(store, token, "all"));
        Assert.That(store.Added, Is.Null);
        var review = Inspect(store);
        Inspect(store, review.token, "all");
        Assert.That(store.Added.All(p => !p.IsEnabled), Is.True);
    }

    [Test]
    public void ExistingUnmanagedProgramIsNotReplaced()
    {
        Mixed();
        var store = new TestStore { Local = new[] { new ProgramBlock { Name = "News 1190", Group = "Radio", Address = 1200 } } };
        var review = Inspect(store);
        Assert.That(review.programs[0].localAddress, Is.Null);
        Inspect(store, review.token, "all");
        Assert.That(store.Added.All(p => p.Address != 1200), Is.True);
    }
}
