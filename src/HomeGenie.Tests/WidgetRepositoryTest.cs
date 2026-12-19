using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using HomeGenie.Service;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class WidgetRepositoryTest
{
    private string data, widgets;
    private readonly string[] files = ["game.html", "game.css", "game.js", "data/levels.json"];

    [SetUp]
    public void SetUp()
    {
        data = Directory.CreateTempSubdirectory("hg-widget-repository-").FullName;
        widgets = Directory.CreateDirectory(Path.Combine(data, "widgets")).FullName;
        File.WriteAllText(Path.Combine(widgets, ".template.module.js"), "{{CustomId}}/{{WidgetName}}");
    }

    [TearDown]
    public void TearDown() => Directory.Delete(data, true);

    private sealed class Files(Func<Uri, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
            => Task.FromResult(respond(request.RequestUri));
    }

    [Test]
    public async Task RepositoryArchiveRequiresReviewAndVerifiedBytes()
    {
        var bytes = Encoding.UTF8.GetBytes("archive");
        var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes));
        var index = JsonSerializer.Serialize(new { schemaVersion = 1, widgets = new[] {
            new { id = "room", version = "1.0", @base = "room/", archive = "package.zip", sha256 = hash } } });
        using var client = new HttpClient(new Files(uri =>
        {
            if (uri.AbsolutePath.EndsWith("/index.json"))
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(index) };
            Assert.That(uri.AbsolutePath, Is.EqualTo("/HomeGenie/widgets/room/package.zip"));
            Assert.That(uri.Query, Is.EqualTo("?v=1.0"));
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(bytes) };
        }));
        Assert.That(await WidgetRepository.DownloadArchive("room", "1.0", client), Is.EqualTo(bytes));
        _ = Assert.ThrowsAsync<InvalidDataException>(() => WidgetRepository.Install(widgets, "room", "1.0", client));
        bytes[0]++;
        _ = Assert.ThrowsAsync<InvalidDataException>(() => WidgetRepository.DownloadArchive("room", "1.0", client));
        Assert.That(Directory.Exists(Path.Combine(widgets, "repository", "room")), Is.False);
    }

    private HttpClient Catalog(string[] assets, bool missing = false, string version = "1.0")
    {
        object Item(string id) => new { id, version, path = "game", @base = id + "/", files = assets };
        var index = JsonSerializer.Serialize(new { schemaVersion = 1, widgets = new[] {Item("first"), Item("second")} });
        return new HttpClient(new Files(uri =>
        {
            Assert.That(uri.GetLeftPart(UriPartial.Authority), Is.EqualTo("https://genielabs.github.io"));
            if (uri.AbsolutePath == "/HomeGenie/widgets/index.json")
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(index) };
            Assert.That(uri.Query, Is.EqualTo("?v=" + version));
            if (missing && uri.AbsolutePath.EndsWith("levels.json"))
                return new HttpResponseMessage(HttpStatusCode.NotFound);
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Encoding.UTF8.GetBytes(uri.PathAndQuery)) };
        }));
    }

    [Test]
    public async Task InstallPublishesAssetsAndIndependentComponentsWithoutOverwritingEdits()
    {
        using var http = Catalog(files);
        var installs = await Task.WhenAll(WidgetRepository.Install(widgets, "first", "1.0", http),
            WidgetRepository.Install(widgets, "second", "1.0", http), WidgetRepository.Install(widgets, "first", "1.0", http));
        Assert.That(installs, Is.EqualTo(new[] {"repository/first/game", "repository/second/game", "repository/first/game"}));
        var folder = Path.Combine(widgets, "repository", "first");
        Assert.That(File.ReadAllText(Path.Combine(folder, "data", "levels.json")), Does.EndWith("first/data/levels.json?v=1.0"));
        Assert.That(File.ReadAllText(Path.Combine(folder, "game.module.js")), Is.EqualTo("repository-first-game/game"));
        File.WriteAllText(Path.Combine(folder, "game.js"), "user edit");
        await WidgetRepository.Install(widgets, "first", "1.0", http);
        Assert.That(File.ReadAllText(Path.Combine(folder, "game.js")), Is.EqualTo("user edit"));
        File.WriteAllText(Path.Combine(folder, "notes.txt"), "keep");
        Assert.That(WidgetRepository.DeleteIfInstalled(widgets, installs[0]), Is.True);
        Assert.That(File.Exists(Path.Combine(folder, "notes.txt")), Is.True);
        Assert.That(Directory.Exists(Path.Combine(folder, "data")), Is.False);
        Assert.That(File.Exists(Path.Combine(widgets, installs[1] + ".html")), Is.True);
    }

    [Test]
    public async Task UpdatePreservesComponentAndExtraFilesAndRequiresCurrentConsent()
    {
        using var first = Catalog(files);
        using var next = Catalog(["game.html", "game.css", "game.js", "new.txt"], version: "1.1");
        var component = await WidgetRepository.Install(widgets, "first", "1.0", first);
        var folder = Path.GetDirectoryName(Path.Combine(widgets, component))!;
        var js = Path.Combine(folder, "game.js");
        var notes = Path.Combine(folder, "data", "notes.txt");
        File.WriteAllText(notes, "keep");
        File.WriteAllText(js, "edit");
        Assert.That(WidgetRepository.Versions(widgets)[component], Is.EqualTo("1.0"));
        Task<WidgetRepository.Result> Update(string token) =>
            WidgetRepository.Update(widgets, "first", "1.1", "1.0", token, next);
        var review = await Update(null);
        Assert.That(review.modified, Is.EqualTo(new[] { "game.js" }));
        Assert.That(File.ReadAllText(js), Is.EqualTo("edit"));
        File.WriteAllText(js, "later edit");
        var changed = await Update(review.conflict);
        Assert.That(changed.conflict, Is.Not.EqualTo(review.conflict));
        Assert.That(File.ReadAllText(js), Is.EqualTo("later edit"));
        Assert.That((await Update(changed.conflict)).path, Is.EqualTo(component));
        Assert.That(File.ReadAllText(notes), Is.EqualTo("keep"));
        Assert.That(File.ReadAllText(js), Does.EndWith("first/game.js?v=1.1"));
        Assert.That(File.Exists(Path.Combine(folder, "data", "levels.json")), Is.False);
        Assert.That(File.Exists(Path.Combine(folder, "new.txt")), Is.True);
        Assert.That(WidgetRepository.Versions(widgets)[component], Is.EqualTo("1.1"));
        await Assert.ThrowsAsync<InvalidDataException>(() => Update(null));
        Assert.Throws<InvalidDataException>(() => WidgetRepository.Update(widgets, "first", "1.0", "1.1", null, first));
        Assert.That(Directory.GetDirectories(data), Is.EqualTo(new[] { widgets }));
    }

    [Test]
    public async Task FailedUpdateAndAssetCollisionKeepInstalledVersion()
    {
        using var first = Catalog(files);
        var component = await WidgetRepository.Install(widgets, "first", "1.0", first);
        using var broken = Catalog(files, missing: true, version: "2.0");
        await Assert.ThrowsAsync<HttpRequestException>(() => WidgetRepository.Update(widgets, "first", "2.0", "1.0", null, broken));
        var note = Path.Combine(widgets, "repository", "first", "local.txt");
        File.WriteAllText(note, "keep");
        using var collision = Catalog([..files, "local.txt"], version: "2.0");
        await Assert.ThrowsAsync<IOException>(() => WidgetRepository.Update(widgets, "first", "2.0", "1.0", null, collision));
        Assert.That(File.ReadAllText(note), Is.EqualTo("keep"));
        Assert.That(WidgetRepository.Versions(widgets)[component], Is.EqualTo("1.0"));
        Assert.That(File.ReadAllText(Path.Combine(widgets, component + ".js")), Does.EndWith("first/game.js?v=1.0"));
        Assert.That(Directory.GetDirectories(data), Is.EqualTo(new[] { widgets }));
    }

    [Test]
    public async Task FailedDownloadLeavesNoPublishedOrTemporaryFiles()
    {
        using var http = Catalog(files, missing: true);
        await Assert.ThrowsAsync<HttpRequestException>(() => WidgetRepository.Install(widgets, "first", "1.0", http));
        Assert.That(Directory.GetDirectories(data), Is.EqualTo(new[] {widgets}));
        Assert.That(Directory.GetDirectories(widgets), Is.Empty);
    }

    [Test]
    public async Task RejectsUnknownVersionAndOccupiedDestination()
    {
        using var http = Catalog(files);
        await Assert.ThrowsAsync<InvalidDataException>(() => WidgetRepository.Install(widgets, "first", "2.0", http));
        var folder = Directory.CreateDirectory(Path.Combine(widgets, "repository", "first")).FullName;
        File.WriteAllText(Path.Combine(folder, "game.js"), "existing");
        await Assert.ThrowsAsync<IOException>(() => WidgetRepository.Install(widgets, "first", "1.0", http));
        Assert.That(File.ReadAllText(Path.Combine(folder, "game.js")), Is.EqualTo("existing"));
    }
}
