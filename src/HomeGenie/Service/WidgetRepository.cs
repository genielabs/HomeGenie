using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace HomeGenie.Service;

internal static class WidgetRepository
{
    private static readonly Uri Root = new("https://genielabs.github.io/HomeGenie/widgets/");
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        MaxResponseContentBufferSize = 16 * 1024 * 1024
    };
    private const string Receipt = ".repository-install.json";
    private sealed record Installation(string Id, string Version, string Path, Dictionary<string, string> Files);

    internal static async Task<string> Install(string widgetRoot, string id, string version, HttpClient client = null)
    {
        if (id == null || !Regex.IsMatch(id, @"\A[a-z0-9][a-z0-9-]*\z") || string.IsNullOrWhiteSpace(version))
            throw new InvalidDataException("Invalid widget selection.");
        client ??= Client;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        var cancel = deadline.Token;
        var index = await client.GetByteArrayAsync(new Uri(Root, "index.json"), cancel).ConfigureAwait(false);
        using var catalog = JsonDocument.Parse(index);
        var root = catalog.RootElement;
        if (root.GetProperty("schemaVersion").GetInt32() != 1)
            throw new InvalidDataException("Unsupported repository catalog.");
        var item = root.GetProperty("widgets").EnumerateArray().SingleOrDefault(w => w.GetProperty("id").GetString() == id);
        if (item.ValueKind != JsonValueKind.Object || item.GetProperty("version").GetString() != version)
            throw new InvalidDataException("The catalog has changed. Refresh the repository.");

        var name = PackagePathGuard.Segment(item.GetProperty("path").GetString());
        var component = $"repository/{id}/{name}";
        var destination = PackagePathGuard.Contained(widgetRoot, $"repository/{id}");
        if (Directory.Exists(destination)) return Existing(widgetRoot, component, id);

        var remoteDirectory = RepositoryPath(item.GetProperty("base").GetString()?.TrimEnd('/'));
        var source = new Uri(Root, remoteDirectory + "/");
        var files = item.GetProperty("files").EnumerateArray().Select(f => f.GetString()).ToArray();
        if (files.Length > 128 || files.Distinct(StringComparer.OrdinalIgnoreCase).Count() != files.Length ||
            !new[]{".html", ".js", ".css"}.All(ext => files.Contains(name + ext)))
            throw new InvalidDataException("Incomplete or invalid widget package.");

        // Keep incomplete downloads outside Widgets.List. Publish the entire directory in a single rename.
        var stagingRoot = Directory.GetParent(Path.GetFullPath(widgetRoot))!.FullName;
        var stage = PackagePathGuard.CreateWorkspace(stagingRoot);
        try
        {
            var hashes = new Dictionary<string, string>();
            long bytes = 0;
            foreach (var file in files)
            {
                var uri = new Uri(source, RepositoryPath(file));
                var target = PackagePathGuard.Contained(stage, file);
                var content = await client.GetByteArrayAsync(uri, cancel).ConfigureAwait(false);
                bytes += content.Length;
                if (bytes > 64 * 1024 * 1024) throw new InvalidDataException("Widget package is too large.");
                if (file.EndsWith(".i18n.json", StringComparison.Ordinal))
                {
                    var text = WidgetCatalog.EscapeTranslationCatalogMarkup(Encoding.UTF8.GetString(content));
                    if (!WidgetCatalog.IsTranslationCatalog(text)) throw new InvalidDataException("Invalid widget translations.");
                    content = Encoding.UTF8.GetBytes(text);
                }
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                await File.WriteAllBytesAsync(target, content, cancel).ConfigureAwait(false);
                hashes[file] = Convert.ToHexString(SHA256.HashData(content));
            }
            // HG names the custom element after the installed path, as does Widgets.Save.
            var wrapper = WidgetCatalog.CreateModule(widgetRoot, component);
            var wrapperBytes = Encoding.UTF8.GetBytes(wrapper);
            File.WriteAllBytes(PackagePathGuard.Contained(stage, name + ".module.js"), wrapperBytes);
            hashes[name + ".module.js"] = Convert.ToHexString(SHA256.HashData(wrapperBytes));
            File.WriteAllText(Path.Combine(stage, Receipt), JsonSerializer.Serialize(new Installation(id, version, component, hashes)));

            Directory.CreateDirectory(PackagePathGuard.Contained(widgetRoot, "repository"));
            destination = PackagePathGuard.Contained(widgetRoot, $"repository/{id}");
            try { Directory.Move(stage, destination); }
            catch (IOException) when (Directory.Exists(destination)) { return Existing(widgetRoot, component, id); }
            return component;
        }
        finally { PackagePathGuard.RemoveWorkspace(stagingRoot, stage); }
    }

    private static string RepositoryPath(string relative)
    {
        // Encode path segments individually. A catalog entry cannot choose an external URL or a hidden file.
        if (string.IsNullOrEmpty(relative)) throw new InvalidDataException("Invalid repository path.");
        var parts = relative.Split('/');
        foreach (var part in parts)
        {
            PackagePathGuard.Segment(part);
            if (part.StartsWith('.')) throw new InvalidDataException("Invalid repository path.");
        }
        return string.Join("/", parts.Select(Uri.EscapeDataString));
    }

    private static string Existing(string widgetRoot, string component, string id)
    {
        var folder = PackagePathGuard.Contained(widgetRoot, $"repository/{id}");
        var info = ReadReceipt(folder);
        if (info?.Id == id && info.Path == component && File.Exists(PackagePathGuard.Contained(widgetRoot, component + ".html")))
            return component;
        throw new IOException("The destination is already in use.");
    }

    private static Installation ReadReceipt(string folder)
    {
        var file = PackagePathGuard.Contained(folder, Receipt);
        return File.Exists(file) ? JsonSerializer.Deserialize<Installation>(File.ReadAllText(file)) : null;
    }

    // Integrate with the standard editor's Delete. Preserve files added separately by the user.
    internal static bool DeleteIfInstalled(string widgetRoot, string component)
    {
        var parts = component?.Split('/');
        if (parts?.Length != 3 || parts[0] != "repository") return false;
        var folder = PackagePathGuard.Contained(widgetRoot, "repository/" + PackagePathGuard.Segment(parts[1]));
        var info = ReadReceipt(folder);
        if (info?.Path != component || info.Id != parts[1]) return false;
        var paths = info.Files.Keys.Select(key => PackagePathGuard.Contained(folder, key)).ToArray();
        foreach (var file in paths) File.Delete(file);
        File.Delete(Path.Combine(folder, Receipt));
        var dirs = new HashSet<string>();
        foreach (var file in paths)
            for (var dir = Path.GetDirectoryName(file); dir != folder; dir = Path.GetDirectoryName(dir))
                dirs.Add(dir);
        foreach (var dir in dirs.OrderByDescending(d => d.Length).Append(folder))
            if (Directory.Exists(dir) && !Directory.EnumerateFileSystemEntries(dir).Any()) Directory.Delete(dir);
        return true;
    }
}
