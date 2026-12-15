using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

/// <summary>Portable widget archives. All payload names are relative to data/widgets.</summary>
internal static class WidgetArchive
{
    private const int MaxFiles = 2048;
    private const int MaxInfo = 1024 * 1024;
    private const long MaxBytes = 128L * 1024 * 1024;
    private static readonly string[] Extensions = { ".html", ".css", ".js", ".module.js", ".i18n.json" };
    private static readonly object Gate = WidgetRepository.WriteGate;

    private static string Relative(string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 1024 || name.Any(char.IsControl))
            throw new InvalidDataException("Invalid widget path.");
        foreach (var part in name.Split('/'))
            if (PackagePathGuard.Segment(part).StartsWith('.'))
                throw new InvalidDataException("Private widget path.");
        return name;
    }

    private static bool Metadata(string file) =>
        Path.GetFileName(file).Equals("widget.info", StringComparison.OrdinalIgnoreCase) ||
        file.EndsWith(".widget.info", StringComparison.OrdinalIgnoreCase);

    private static IEnumerable<string> Walk(string root, string folder)
    {
        var path = PackagePathGuard.Contained(root, Relative(folder));
        foreach (var entry in Directory.EnumerateFileSystemEntries(path))
        {
            var name = Path.GetFileName(entry);
            if (name.StartsWith('.') || Metadata(name)) continue;
            PackagePathGuard.NotLink(entry);
            var relative = Relative(folder + "/" + name);
            if (Directory.Exists(entry))
            {
                foreach (var child in Walk(root, relative)) yield return child;
            }
            else yield return relative;
        }
    }

    private static string[] Components(IEnumerable<string> names)
    {
        var files = names.ToHashSet(StringComparer.Ordinal);
        return files.Where(f => f.EndsWith(".html", StringComparison.Ordinal))
            .Select(f => f[..^5]).Where(id => files.Contains(id + ".css") && files.Contains(id + ".js"))
            .OrderBy(id => id, StringComparer.Ordinal).ToArray();
    }

    private static string[] Dashboards(string root, string[] components) =>
        components.Where(id =>
        {
            var controller = new FileInfo(PackagePathGuard.Contained(root, id + ".js"));
            return controller.Length <= MaxInfo && WidgetCatalog.IsDashboard(File.ReadAllText(controller.FullName));
        }).ToArray();

    private static JObject ReadInfo(string path)
    {
        var file = new FileInfo(path);
        if (!file.Exists || file.Length == 0) return new JObject();
        if (file.Length > MaxInfo) throw new InvalidDataException("Oversized widget.info.");
        using var reader = new JsonTextReader(File.OpenText(path)) { DateParseHandling = DateParseHandling.None, MaxDepth = 16 };
        var value = JObject.Load(reader, new JsonLoadSettings { DuplicatePropertyNameHandling = DuplicatePropertyNameHandling.Error });
        if (reader.Read()) throw new InvalidDataException("Invalid widget.info.");
        return value;
    }

    private static byte[] Encode(JObject value)
    {
        var json = JsonConvert.SerializeObject(value, new JsonSerializerSettings { StringEscapeHandling = StringEscapeHandling.EscapeHtml });
        if (Encoding.UTF8.GetByteCount(json) > MaxInfo) throw new InvalidDataException("Oversized widget.info.");
        return Encoding.UTF8.GetBytes(json);
    }

    private static JObject Describe(string root, string target, bool folder, string[] files, JObject data, bool strict)
    {
        var components = Components(files);
        if (components.Length == 0 || (!folder && !components.Contains(target)))
            throw new InvalidDataException("A widget needs HTML, CSS and JavaScript.");
        string Field(string key, string fallback, int limit = 256)
        {
            if (data[key] == null || data[key].Type == JTokenType.Null) return fallback;
            if (data[key].Type != JTokenType.String || data[key].Value<string>() is not string value || value.Length > limit)
                throw new InvalidDataException("Invalid " + key);
            return value.Trim();
        }
        var descriptions = data["description"] ?? new JObject();
        if (descriptions is not JObject translations || translations.Properties().Any(p =>
                string.IsNullOrWhiteSpace(p.Name) || p.Name.Length > 40 || p.Value.Type != JTokenType.String ||
                ((string)p.Value).Length > 4096))
            throw new InvalidDataException("Invalid widget descriptions.");
        var entryPoint = Field("path", "", 1024);
        var preview = Field("preview", "", 1024);
        if (preview.Length > 0 && !files.Contains(preview))
        {
            if (strict) throw new InvalidDataException("Missing preview.");
            preview = "";
        }
        var dashboards = Dashboards(root, components);
        var info = new JObject {
            ["schemaVersion"] = 1, ["scope"] = folder ? "folder" : "widget", ["target"] = target,
            ["id"] = Field("id", target, 1024), ["version"] = Field("version", "1.0.0"),
            ["name"] = Field("name", Path.GetFileName(target)), ["author"] = Field("author", ""),
            ["description"] = translations, ["category"] = Field("category", ""),
            ["preview"] = preview, ["dashboards"] = new JArray(dashboards),
            ["components"] = new JArray(components), ["files"] = new JArray(files)
        };
        // Older archives may have no entry point. Never run or trust a path from the archive.
        if (components.Contains(entryPoint))
        {
            info["path"] = entryPoint;
            info["dashboard"] = dashboards.Contains(entryPoint);
        }
        return info;
    }

    private static string[] Inventory(string root, string target, bool folder, out long[] sizes)
    {
        Relative(target);
        var names = folder ? Walk(root, target) : Extensions.Select(ext => target + ext)
            .Where(file => File.Exists(PackagePathGuard.Contained(root, file)));
        var files = names.Take(MaxFiles + 1).OrderBy(f => f, StringComparer.Ordinal).ToArray();
        sizes = files.Select(f => new FileInfo(PackagePathGuard.Contained(root, f)).Length).ToArray();
        if (files.Length > MaxFiles || files.Distinct(StringComparer.OrdinalIgnoreCase).Count() != files.Length ||
            sizes.Sum() > MaxBytes)
            throw new InvalidDataException("Folder too large or ambiguous names.");
        return files;
    }

    internal static JObject Info(string root, string target, bool folder)
    {
        lock (Gate)
        {
            var files = Inventory(root, target, folder, out var sizes);
            var info = Describe(root, target, folder, files, new JObject(), false);
            info["sizes"] = new JArray(sizes);
            info["requiresEntryPoint"] = true;
            return info;
        }
    }

    internal static void Export(string root, string target, bool folder, string destination,
        string[] selection = null, JObject metadata = null)
    {
        lock (Gate)
        {
            var files = Inventory(root, target, folder, out _);
            if (selection != null)
            {
                var selected = selection.ToHashSet(StringComparer.Ordinal);
                if (selected.Count != selection.Length || !selected.IsSubsetOf(files))
                    throw new InvalidDataException("Unknown or duplicate widget file.");
                files = files.Where(selected.Contains).ToArray();
            }
            // The original single-widget GET already names the exact component.
            if (metadata == null && !folder && selection == null)
                metadata = new JObject { ["path"] = target };
            var info = Describe(root, target, folder, files, metadata ?? new JObject(), true);
            if (info["path"] == null)
                throw new InvalidDataException("Select a complete component in the archive.");
            var manifest = Encode(info);
            using var zip = ZipFile.Open(destination, ZipArchiveMode.Create);
            foreach (string file in info["files"])
                zip.CreateEntryFromFile(PackagePathGuard.Contained(root, file), file);
            using var marker = zip.CreateEntry("widget.info").Open();
            marker.Write(manifest);
        }
    }

    private static string[] Extract(string archive, string stage)
    {
        using var zip = ZipFile.OpenRead(archive);
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long remaining = MaxBytes + MaxInfo;
        foreach (var entry in zip.Entries)
        {
            var name = entry.FullName.Replace('\\', '/');
            if (((entry.ExternalAttributes >> 16) & 0xf000) == 0xa000)
                throw new InvalidDataException("Symbolic link in archive.");
            if (name.StartsWith("./", StringComparison.Ordinal)) name = name[2..];
            if (name.Length == 0) continue;
            if (name.EndsWith('/'))
            {
                Relative(name[..^1]);
                continue;
            }
            Relative(name);
            if (!names.Add(name) || names.Count > MaxFiles + 1 || entry.Length > remaining ||
                (name == "widget.info" && entry.Length > MaxInfo))
                throw new InvalidDataException("Duplicate entry or archive too large.");
            var dest = PackagePathGuard.Contained(stage, name);
            Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
            using var input = entry.Open();
            using var output = File.Open(dest, FileMode.CreateNew, FileAccess.Write);
            var buffer = new byte[32768];
            int read;
            while ((read = input.Read(buffer)) != 0)
            {
                remaining -= read;
                if (remaining < 0 || output.Length + read > entry.Length)
                    throw new InvalidDataException("Invalid entry size.");
                output.Write(buffer, 0, read);
            }
            if (output.Length != entry.Length) throw new InvalidDataException("Incomplete archive.");
        }
        if (!names.Remove("widget.info") || !File.Exists(Path.Combine(stage, "widget.info")))
            throw new InvalidDataException("Missing widget.info.");
        return names.OrderBy(n => n, StringComparer.Ordinal).ToArray();
    }

    private static JObject Prepare(string stage, List<string> files)
    {
        var marker = Path.Combine(stage, "widget.info");
        JObject data;
        try { data = ReadInfo(marker); }
        catch (JsonReaderException) when (!File.ReadAllText(marker).Contains("schemaVersion", StringComparison.Ordinal))
        {
            // Pre-manifest exporters could use an opaque marker.
            data = new JObject();
        }
        if (data["schemaVersion"] == null)
        {
            // Old ZIPs used only a marker. Retain the original allowlist at the root.
            var components = Components(files);
            files.RemoveAll(f => !f.Contains('/') && !components.Any(c => Extensions.Any(ext => c + ext == f)));
            if (files.Count == 0) throw new InvalidDataException("Empty widget archive.");
            return new JObject { ["schemaVersion"] = 0, ["components"] = new JArray(components),
                ["dashboards"] = new JArray(Dashboards(stage, components)) };
        }
        if (data["schemaVersion"].Type != JTokenType.Integer || (int)data["schemaVersion"] != 1 ||
            data["files"] is not JArray declared || declared.Count != files.Count ||
            !new HashSet<string>(files, StringComparer.Ordinal).SetEquals(declared.Values<string>()) ||
            data["scope"]?.ToString() is not ("folder" or "widget"))
            throw new InvalidDataException("Invalid widget manifest.");
        var target = Relative((string)data["target"]);
        var folder = (string)data["scope"] == "folder";
        if (files.Any(f => folder ? !f.StartsWith(target + "/", StringComparison.Ordinal)
                                  : !Extensions.Any(ext => f == target + ext)))
            throw new InvalidDataException("File outside widget scope.");
        return Describe(stage, target, folder, files.ToArray(), data, true);
    }

    private static string Digest(string file)
    {
        using var stream = File.OpenRead(file);
        return Convert.ToHexString(SHA256.HashData(stream));
    }

    internal sealed record Review(JObject manifest, string[] files, string[] conflicts, string[] unchanged, string token, bool installed);

    // Re-open the upload and recompute the review on confirmation. No server-side ticket or retained upload.
    internal static Review Import(string root, string archive, string stage, bool preview, string token = null)
    {
        Directory.CreateDirectory(stage);
        var files = Extract(archive, stage).ToList();
        if (files.Any(Metadata)) throw new InvalidDataException("Reserved metadata file.");
        foreach (var name in files.Where(n => n.EndsWith(".i18n.json", StringComparison.Ordinal)))
        {
            var path = PackagePathGuard.Contained(stage, name);
            if (new FileInfo(path).Length > WidgetCatalog.TranslationCatalogMaxBytes)
                throw new InvalidDataException("Translation catalog too large.");
            var raw = File.ReadAllText(path);
            var catalog = WidgetCatalog.EscapeTranslationCatalogMarkup(raw);
            if (!WidgetCatalog.IsTranslationCatalog(catalog)) throw new InvalidDataException("Invalid translations.");
            if (catalog != raw) File.WriteAllText(path, catalog);
        }
        var manifest = Prepare(stage, files);
        lock (Gate)
        {
            var conflicts = new List<string>();
            var unchanged = new HashSet<string>(StringComparer.Ordinal);
            var snapshot = new StringBuilder(Digest(archive));
            foreach (var name in files)
            {
                var dest = PackagePathGuard.Contained(root, name);
                if (Directory.Exists(dest)) throw new InvalidDataException("A folder occupies a file path.");
                for (var parent = Path.GetDirectoryName(name); !string.IsNullOrEmpty(parent); parent = Path.GetDirectoryName(parent))
                    if (File.Exists(PackagePathGuard.Contained(root, parent)))
                        throw new InvalidDataException("A file occupies a folder path.");
                if (File.Exists(dest))
                {
                    string current = Digest(dest);
                    if (current == Digest(PackagePathGuard.Contained(stage, name))) unchanged.Add(name);
                    else conflicts.Add(name);
                    snapshot.Append('\n').Append(name).Append(':').Append(current);
                }
            }
            var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(snapshot.ToString())));
            if (!preview)
            {
                if (token != null && token != hash) throw new InvalidDataException("Archive or installed files changed.");
                if (token == null && conflicts.Count != 0)
                    throw new InvalidDataException("Confirm the conflicting files before importing.");
                var changes = files.Where(name => !unchanged.Contains(name)).ToList();
                if (changes.Count > 0) Publish(root, stage, changes, conflicts);
            }
            return new Review(manifest, files.ToArray(), conflicts.ToArray(), unchanged.ToArray(), hash, !preview);
        }
    }

    private static void Publish(string root, string stage, List<string> files, List<string> conflicts)
    {
        var backup = PackagePathGuard.CreateWorkspace(Path.GetDirectoryName(stage)!);
        var written = new Stack<string>();
        try
        {
            foreach (var name in conflicts)
            {
                var copy = PackagePathGuard.Contained(backup, name);
                Directory.CreateDirectory(Path.GetDirectoryName(copy)!);
                File.Copy(PackagePathGuard.Contained(root, name), copy);
            }
            foreach (var name in files)
            {
                var dest = PackagePathGuard.Contained(root, name);
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                var temp = Path.Combine(Path.GetDirectoryName(dest)!, "." + Guid.NewGuid().ToString("N"));
                try
                {
                    File.Copy(PackagePathGuard.Contained(stage, name), temp);
                    File.Move(temp, PackagePathGuard.Contained(root, name), conflicts.Contains(name));
                    written.Push(name);
                }
                finally { if (File.Exists(temp)) File.Delete(temp); }
            }
        }
        catch
        {
            foreach (var name in written)
            {
                var dest = PackagePathGuard.Contained(root, name);
                if (conflicts.Contains(name)) File.Copy(PackagePathGuard.Contained(backup, name), dest, true);
                else File.Delete(dest);
            }
            throw;
        }
        finally { PackagePathGuard.RemoveWorkspace(Path.GetDirectoryName(stage)!, backup); }
    }
}

