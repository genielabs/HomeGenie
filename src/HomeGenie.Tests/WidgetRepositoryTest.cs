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

    private HttpClient Catalog(string[] assets, bool missing = false)
    {
        object Item(string id) => new { id, version = "1.0", path = "game", @base = id + "/1.0/", files = assets };
        var index = JsonSerializer.Serialize(new { schemaVersion = 1, widgets = new[] {Item("first"), Item("second")} });
        return new HttpClient(new Files(uri =>
        {
            Assert.That(uri.GetLeftPart(UriPartial.Authority), Is.EqualTo("https://genielabs.github.io"));
            if (uri.AbsolutePath == "/HomeGenie/widgets/index.json")
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(index) };
            if (missing && uri.AbsolutePath.EndsWith("levels.json"))
                return new HttpResponseMessage(HttpStatusCode.NotFound);
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Encoding.UTF8.GetBytes(uri.AbsolutePath)) };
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
        Assert.That(File.ReadAllText(Path.Combine(folder, "data", "levels.json")), Does.EndWith("first/1.0/data/levels.json"));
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
