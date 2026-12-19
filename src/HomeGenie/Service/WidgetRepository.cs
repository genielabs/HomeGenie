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
    internal const string Receipt = ".repository-install.json";
    private sealed record Installation(string Id, string Version, string Path, Dictionary<string, string> Files);

    internal static readonly object WriteGate = new();
    internal sealed record Result(string path, string conflict = null, string[] modified = null);

    // Only the fresh setup wizard requests the archives selected at build time.
    internal static void Preinstall(string widgetRoot, string tempRoot, IWidgetProgramStore store)
    {
        const string prefix = "HomeGenie.WidgetDefaults.";
        var assembly = typeof(WidgetRepository).Assembly;
        lock (WriteGate)
        {
            foreach (var name in assembly.GetManifestResourceNames())
            {
                if (!name.StartsWith(prefix, StringComparison.Ordinal) || !name.EndsWith(".zip", StringComparison.Ordinal)) continue;
                var target = "repository/" + name[prefix.Length..^4];
                // Retrying setup must leave an existing installation or local edits alone.
                if (Directory.Exists(PackagePathGuard.Contained(widgetRoot, target))) continue;
                var workspace = PackagePathGuard.CreateWorkspace(tempRoot);
                try
                {
                    var archive = Path.Combine(workspace, "package.zip");
                    using (var input = assembly.GetManifestResourceStream(name))
                    using (var output = File.Create(archive)) input.CopyTo(output);
                    WidgetArchive.ImportBundle(widgetRoot, archive, Path.Combine(workspace, "contents"), false, null, store, null);
                }
                finally { PackagePathGuard.RemoveWorkspace(tempRoot, workspace); }
            }
        }
    }

    internal static Dictionary<string, string> Versions(string widgetRoot)
    {
        var versions = new Dictionary<string, string>();
        var root = PackagePathGuard.Contained(widgetRoot, "repository");
        if (!Directory.Exists(root)) return versions;
        foreach (var dir in Directory.EnumerateDirectories(root))
        {
            try
            {
                PackagePathGuard.NotLink(dir);
                var info = ReadReceipt(dir);
                if (info?.Id == Path.GetFileName(dir) && info.Path?.StartsWith($"repository/{info.Id}/", StringComparison.Ordinal) == true)
                    versions[info.Path] = info.Version;
            }
            catch (Exception e) when (e is IOException or InvalidDataException or JsonException or UnauthorizedAccessException)
            {
                // A broken receipt is not an update candidate.
            }
        }
        return versions;
    }

    internal static async Task<string> Install(string widgetRoot, string id, string version, HttpClient client = null)
        => (await Publish(widgetRoot, id, version, null, null, client).ConfigureAwait(false)).path;

    internal static Task<Result> Update(string widgetRoot, string id, string version, string installed, string confirmation, HttpClient client = null)
    {
        if (!Version.TryParse(installed, out var current) || !Version.TryParse(version, out var target) || target <= current)
            throw new InvalidDataException("A newer widget version is required.");
        return Publish(widgetRoot, id, version, installed, confirmation, client);
    }

    private static async Task<JsonElement> Resolve(string id, string version, HttpClient client, CancellationToken cancel)
    {
        if (id == null || !Regex.IsMatch(id, @"\A[a-z0-9][a-z0-9-]*\z") || string.IsNullOrWhiteSpace(version))
            throw new InvalidDataException("Invalid widget selection.");
        var index = await client.GetByteArrayAsync(new Uri(Root, "index.json"), cancel).ConfigureAwait(false);
        using var catalog = JsonDocument.Parse(index);
        var root = catalog.RootElement;
        if (root.GetProperty("schemaVersion").GetInt32() != 1)
            throw new InvalidDataException("Unsupported repository catalog.");
        var item = root.GetProperty("widgets").EnumerateArray().SingleOrDefault(w => w.GetProperty("id").GetString() == id);
        if (item.ValueKind != JsonValueKind.Object || item.GetProperty("version").GetString() != version)
            throw new InvalidDataException("The catalog has changed. Refresh the repository.");
        return item.Clone();
    }

    // Download only. Installation requires the same review and confirmation as a local ZIP.
    private static Uri AssetUri(string directory, string file, string version) =>
        new(Root, directory + "/" + RepositoryPath(file) + "?v=" + Uri.EscapeDataString(version));

    internal static async Task<byte[]> DownloadArchive(string id, string version, HttpClient client = null)
    {
        client ??= Client;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        var cancel = deadline.Token;
        var item = await Resolve(id, version, client, cancel).ConfigureAwait(false);
        var directory = RepositoryPath(item.GetProperty("base").GetString()?.TrimEnd('/'));
        var archive = item.GetProperty("archive").GetString();
        var bytes = await client.GetByteArrayAsync(AssetUri(directory, archive, version), cancel).ConfigureAwait(false);
        if (!string.Equals(Convert.ToHexString(SHA256.HashData(bytes)), item.GetProperty("sha256").GetString(),
                StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Widget archive checksum mismatch.");
        return bytes;
    }

    private static async Task<Result> Publish(string widgetRoot, string id, string version, string installed, string confirmation, HttpClient client)
    {
        client ??= Client;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        var cancel = deadline.Token;
        var item = await Resolve(id, version, client, cancel).ConfigureAwait(false);
        if (item.TryGetProperty("archive", out _))
            throw new InvalidDataException("Open the widget archive for review before installation.");

        var name = PackagePathGuard.Segment(item.GetProperty("path").GetString());
        var component = $"repository/{id}/{name}";
        var destination = PackagePathGuard.Contained(widgetRoot, $"repository/{id}");
        lock (WriteGate)
        {
            if (installed == null && Directory.Exists(destination)) return new(Existing(widgetRoot, component, id));
            if (installed != null && CheckUpdate(destination, id, component, installed, confirmation) is Result conflict)
                return conflict;
        }

        var remoteDirectory = RepositoryPath(item.GetProperty("base").GetString()?.TrimEnd('/'));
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
                var uri = AssetUri(remoteDirectory, file, version);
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
            lock (WriteGate)
            {
                if (installed != null)
                {
                    if (CheckUpdate(destination, id, component, installed, confirmation) is Result conflict) return conflict;
                    Replace(destination, stage, stagingRoot);
                }
                else
                {
                    try { Directory.Move(stage, destination); }
                    catch (IOException) when (Directory.Exists(destination)) { return new(Existing(widgetRoot, component, id)); }
                }
                return new(component);
            }
        }
        finally { PackagePathGuard.RemoveWorkspace(stagingRoot, stage); }
    }

    // Bind overwrite consent to the exact edits. Check again after downloading.
    private static Result CheckUpdate(string folder, string id, string component, string installed, string confirmation)
    {
        var info = ReadReceipt(folder);
        if (info?.Id != id || info.Path != component || info.Version != installed || info.Files == null)
            throw new InvalidDataException("Widget installation changed. Refresh the repository.");
        var edits = new SortedDictionary<string, string>(StringComparer.Ordinal);
        foreach (var (file, hash) in info.Files)
        {
            RepositoryPath(file);
            var path = PackagePathGuard.Contained(folder, file);
            if (!File.Exists(path)) edits[file] = null;
            else
            {
                using var input = File.OpenRead(path);
                var actual = Convert.ToHexString(SHA256.HashData(input));
                if (actual != hash) edits[file] = actual;
            }
        }
        if (edits.Count == 0) return null;
        var token = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { component, installed, edits })));
        return confirmation == token ? null : new(null, token, edits.Keys.ToArray());
    }

    private static void Replace(string folder, string stage, string stagingRoot)
    {
        PackagePathGuard.NoLinksInTree(folder);
        var managed = ReadReceipt(folder).Files;
        // Only remove obsolete package files. Never overwrite unrelated user assets.
        foreach (var file in Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories))
        {
            var key = Path.GetRelativePath(folder, file).Replace(Path.DirectorySeparatorChar, '/');
            if (key == Receipt || managed.ContainsKey(key)) continue;
            var target = PackagePathGuard.Contained(stage, key);
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            File.Copy(file, target, overwrite: false);
        }

        var backup = PackagePathGuard.CreateWorkspace(stagingRoot);
        var previous = Path.Combine(backup, "previous");
        try
        {
            Directory.Move(folder, previous);
            try { Directory.Move(stage, folder); }
            catch
            {
                Directory.Move(previous, folder);
                throw;
            }
        }
        catch
        {
            // Keep the original in the workspace if even restoration failed.
            if (!Directory.Exists(previous)) PackagePathGuard.RemoveWorkspace(stagingRoot, backup);
            throw;
        }
        PackagePathGuard.RemoveWorkspace(stagingRoot, backup);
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
