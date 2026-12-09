using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats;
using SixLabors.ImageSharp.Formats.Webp;

namespace HomeGenie.Service;

internal static class WidgetPreview
{
    internal record State(string path, string revision, long bytes);
    private static readonly object Gate = new();
    private const int MaxBytes = 2 * 1024 * 1024;

    private static string Target(string root, string component)
    {
        if (string.IsNullOrWhiteSpace(component) || component.Length > 1024 ||
            component.Split('/').Any(part => PackagePathGuard.Segment(part).StartsWith('.')))
            throw new InvalidDataException("Invalid widget path.");
        foreach (var ext in new[] { ".html", ".js", ".css" })
            if (!File.Exists(PackagePathGuard.Contained(root, component + ext)))
                throw new InvalidDataException("Missing widget.");
        return PackagePathGuard.Contained(root, component + ".webp");
    }

    internal static State Info(string root, string component)
    {
        lock (Gate)
        {
            var path = Target(root, component);
            if (!File.Exists(path)) return new State(component + ".webp", "", 0);
            using var stream = File.OpenRead(path);
            return new State(component + ".webp", Convert.ToHexString(SHA256.HashData(stream)), stream.Length);
        }
    }

    internal static State Save(string root, string component, string webp, string revision)
    {
        if (string.IsNullOrEmpty(webp) || webp.Length > 4 * ((MaxBytes + 2) / 3) || revision == null)
            throw new InvalidDataException("Invalid preview request.");
        Target(root, component);
        var bytes = Convert.FromBase64String(webp);
        if (bytes.Length > MaxBytes || bytes.Length < 20 || !bytes.AsSpan(0, 4).SequenceEqual("RIFF"u8) ||
            !bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8) ||
            System.Buffers.Binary.BinaryPrimitives.ReadUInt32LittleEndian(bytes.AsSpan(4, 4)) != bytes.Length - 8)
            throw new InvalidDataException("Expected a WebP image.");
        var options = new DecoderOptions { MaxFrames = 2, SkipMetadata = true };
        var info = Image.Identify(options, bytes);
        if (info.Metadata.DecodedImageFormat is not WebpFormat || info.Width > 1600 || info.Height > 1600)
            throw new InvalidDataException("Invalid preview dimensions.");
        using var image = Image.Load(options, bytes);
        if (image.Frames.Count != 1) throw new InvalidDataException("Animated previews are unsupported.");
        lock (Gate)
        {
            var target = Target(root, component);
            if (Info(root, component).revision != revision)
                throw new InvalidDataException("Preview changed. Reload before replacing it.");
            var temp = PackagePathGuard.Contained(root, component + "." + Guid.NewGuid().ToString("N") + ".tmp");
            try
            {
                using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    stream.Write(bytes);
                File.Move(temp, target, revision.Length != 0);
                return Info(root, component);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
    }
}
