using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;
using NUnit.Framework;
using HomeGenie.Service;

namespace HomeGenie.Tests;
[TestFixture]
public class WidgetCatalogTest
{
    [TestCase("class Panel extends ControllerInstance { settings = {defaultSize:'dashboard',sizeOptions:[]}; }", true)]
    [TestCase("class Panel extends ControllerInstance { settings = {'defaultSize':'dashboard'}; }", true)]
    [TestCase("class Panel extends ControllerInstance { settings = {defaultSize:'small'}; } // defaultSize: 'dashboard'", false)]
    [TestCase("const x={defaultSize:'dashboard'}; class Panel extends ControllerInstance {settings={defaultSize:'big'};}", false)]
    [TestCase("class Panel extends ControllerInstance {settings={defaultSize:choose()};}", false)]
    [TestCase("class Panel extends ControllerInstance {settings={defaultSize:'dashboard',...override};}", false)]
    [TestCase("class Panel extends ControllerInstance {static settings={defaultSize:'dashboard'};}", false)]
    [TestCase("class Panel extends ControllerInstance {get settings(){return {defaultSize:'dashboard'};}}", false)]
    [TestCase("thisFunctionMustNeverRun(); class Panel extends ControllerInstance {settings={defaultSize:'dashboard'};}", true)]
    [TestCase("class", false)]
    public void ReadsOnlyDeclarativeControllerSettings(string source, bool expected) =>
        Assert.That(WidgetCatalog.IsDashboard(source), Is.EqualTo(expected));

    [Test]
    public void ReadsRoleLabelsDefaultsAndFiltersWithoutRunningTheWidget()
    {
        var roles = WidgetCatalog.ReadBoundModules("""
            class Panel extends ControllerInstance {
                settings = {boundModules: {
                    light: {label:'Light', labelKey:'light_1', typeFilter:'Color', defaultModule:'Demo:1'},
                    camera: {label:'Camera', fieldFilter:'Image.Resolution', includeDomains:'Media.Video'},
                    dynamic: {label:'Unknown', typeFilter:calculateFilter()}
                }};
                onCreate() { throw Error('Must never run'); }
            }
            """);
        Assert.That(roles.Keys, Is.EquivalentTo(new[] { "light", "camera" }));
        Assert.That(roles["light"]["labelKey"], Is.EqualTo("light_1"));
        Assert.That(roles["light"]["defaultModule"], Is.EqualTo("Demo:1"));
        Assert.That(roles["camera"]["includeDomains"], Is.EqualTo("Media.Video"));
    }

    [Test]
    public void ReadsPrimaryModuleFiltersEvenWhenThereAreNoNamedRoles()
    {
        var roles = WidgetCatalog.ReadBoundModules("""
            class Dimmer extends ControllerInstance {
                settings = {moduleSelect: {typeFilter:'Dimmer,Color', fieldFilter:'Status.Level'}};
            }
            """, out var primary);
        Assert.That(roles, Is.Empty);
        Assert.That(primary["typeFilter"], Is.EqualTo("Dimmer,Color"));
        Assert.That(primary["fieldFilter"], Is.EqualTo("Status.Level"));
    }

    [TestCase("settings = {defaultSize:'dashboard'}")]
    [TestCase("settings = {boundModules: other()}")]
    [TestCase("settings = {boundModules: {light:{label:'Lamp'}, ...other}}")]
    public void MissingOrDynamicRoleDeclarationsHaveNoCreationFields(string settings) =>
        Assert.That(WidgetCatalog.ReadBoundModules("class Panel extends ControllerInstance {" + settings + "}"), Is.Empty);

    [Test] public void ListsNestedCompleteDashboardWidgetsAndIgnoresOtherFiles()
    {
        string root=Path.Combine(Path.GetTempPath(),"hg-widget-catalog-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(root,"goals","example"));
        try {
            string panel=Path.Combine(root,"goals","example","panel");
            File.WriteAllText(panel+".html","<div></div>");
            File.WriteAllText(panel+".js","class Panel extends ControllerInstance {settings={defaultSize:'dashboard'};}");
            File.WriteAllText(Path.Combine(root,"ordinary.html"),"<div></div>");
            File.WriteAllText(Path.Combine(root,"ordinary.js"),"class Clock extends ControllerInstance {settings={defaultSize:'small'};}");
            foreach (var flag in new[] {"true", "false", "'true'", "getFlag()"})
            {
                string id = Path.Combine(root, "card" + flag);
                File.WriteAllText(id+".html", "<div></div>");
                File.WriteAllText(id+".js", "class Card extends ControllerInstance {settings={defaultSize:'big',dashboard:"+flag+"};}");
            }
            Assert.That(WidgetCatalog.ListDashboardWidgets(root, out var hybrids), Is.EqualTo(new[]{"goals/example/panel"}));
            Assert.That(hybrids, Is.EqualTo(new[]{"cardtrue"}));
            File.WriteAllText(Path.Combine(root,"missing.html"),"<div></div>");
            Assert.That(WidgetCatalog.ListDashboardWidgets(root),Is.EqualTo(new[]{"goals/example/panel"}));
        } finally {Directory.Delete(root,true);}
    }
    [Test]
    public void BundledDashboardsAndTheirThemeWidgetsHaveAllUiTranslations()
    {
        var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        while (root != null && !Directory.Exists(Path.Combine(root.FullName, "assets", "build", "all")))
            root = root.Parent;
        Assert.That(root, Is.Not.Null, "HomeGenie source assets");
        var assets = Path.Combine(root.FullName, "assets", "build", "all");
        using var index = JsonDocument.Parse(File.ReadAllText(Path.Combine(assets, "app", "assets", "i18n", "index.json")));
        var languages = index.RootElement.EnumerateObject().Select(language => language.Name).ToArray();
        var repository = Path.Combine(root.FullName, "docs", "widgets");
        using var catalogIndex = JsonDocument.Parse(File.ReadAllText(Path.Combine(repository, "index.json")));
        var dashboards = catalogIndex.RootElement.GetProperty("widgets").EnumerateArray()
            .Where(item => item.TryGetProperty("preinstall", out var preinstall) && preinstall.GetBoolean()
                && item.TryGetProperty("dashboard", out var dashboard) && dashboard.GetBoolean()).ToArray();
        Assert.That(dashboards, Is.Not.Empty);
        foreach (var item in dashboards)
        {
            var path = Path.Combine(repository, item.GetProperty("base").GetString(), item.GetProperty("archive").GetString());
            using var archive = ZipFile.OpenRead(path);
            using var info = archive.GetEntry("widget.info").Open();
            using var manifest = JsonDocument.Parse(info);
            var main = manifest.RootElement.GetProperty("path").GetString();
            Assert.That(archive.GetEntry(main + ".i18n.json"), Is.Not.Null, path);
            foreach (var entry in archive.Entries.Where(e => e.FullName.EndsWith(".i18n.json", StringComparison.Ordinal)
                && !e.FullName.StartsWith("programs/", StringComparison.Ordinal)))
            {
                using var stream = entry.Open();
                CheckTranslations(stream, entry.FullName);
            }
        }

        void CheckTranslations(Stream stream, string file)
        {
            using var document = JsonDocument.Parse(stream);
            var entries = document.RootElement.GetProperty("en").EnumerateObject().ToArray();
            Assert.That(entries, Is.Not.Empty, file);
            foreach (var language in languages)
            {
                Assert.That(document.RootElement.TryGetProperty(language, out var catalog), Is.True, $"{file} / {language}");
                foreach (var entry in entries)
                {
                    var location = $"{file} / {language} / {entry.Name}";
                    Assert.That(catalog.TryGetProperty(entry.Name, out var value), Is.True, location);
                    var translation = value.GetString();
                    Assert.That(string.IsNullOrWhiteSpace(translation), Is.False, location);
                    Assert.That(Placeholders(translation), Is.EqualTo(Placeholders(entry.Value.GetString())), location);
                }
            }
        }

        static string[] Placeholders(string text) => Regex.Matches(text, @"\{\w+\}")
            .Select(match => match.Value).OrderBy(value => value, StringComparer.Ordinal).ToArray();
    }

}
