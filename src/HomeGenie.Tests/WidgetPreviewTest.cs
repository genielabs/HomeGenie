using System;
using System.IO;
using HomeGenie.Service;
using NUnit.Framework;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.PixelFormats;

namespace HomeGenie.Tests;

[TestFixture]
public class WidgetPreviewTest
{
    private string root;
    [SetUp]
    public void Setup()
    {
        root = Directory.CreateTempSubdirectory("hg-preview-").FullName;
        Directory.CreateDirectory(Path.Combine(root, "basic"));
        foreach (var ext in new[] { ".html", ".js", ".css" })
            File.WriteAllText(Path.Combine(root, "basic", "lamp" + ext), "source");
    }
    [TearDown] public void Cleanup() => Directory.Delete(root, true);

    private static string WebP(int width)
    {
        using var img = new Image<Rgba32>(width, 8);
        using var buffer = new MemoryStream();
        img.SaveAsWebp(buffer);
        return Convert.ToBase64String(buffer.ToArray());
    }

    [Test]
    public void WritesSiblingAndRequiresCurrentRevisionForOverwrite()
    {
        const string id = "basic/lamp";
        var first = WebP(10);
        var second = WebP(20);
        Assert.That(WidgetPreview.Info(root, id).revision, Is.Empty);
        var state = WidgetPreview.Save(root, id, first, "");
        Assert.That(state.path, Is.EqualTo("basic/lamp.webp"));
        Assert.Throws<InvalidDataException>(() => WidgetPreview.Save(root, id, second, ""));
        WidgetPreview.Save(root, id, second, state.revision);
        Assert.Throws<InvalidDataException>(() => WidgetPreview.Save(root, id, first, state.revision));
        Assert.That(File.ReadAllBytes(Path.Combine(root, state.path)), Is.EqualTo(Convert.FromBase64String(second)));
        Assert.That(File.ReadAllText(Path.Combine(root, id + ".js")), Is.EqualTo("source"));
    }

    [Test]
    public void RejectsUnknownComponentsInvalidPathsAndInvalidImages()
    {
        foreach (var id in new[] { "basic/missing", "../outside", "basic/../lamp", "basic/lamp.webp" })
            Assert.Catch(() => WidgetPreview.Info(root, id));
        Assert.Throws<InvalidDataException>(() => WidgetPreview.Save(root, "basic/lamp", "AAAA", ""));
        Assert.Throws<InvalidDataException>(() => WidgetPreview.Save(root, "basic/lamp", WebP(1601), ""));
        Assert.That(Directory.GetFiles(root, "*.webp", SearchOption.AllDirectories), Is.Empty);
    }
}
