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

/// <summary>Portable widget archives. Widget payloads are separate from program data.</summary>
internal static class WidgetArchive
{
    private const int MaxFiles = 2048;
    private const int MaxInfo = 1024 * 1024;
    internal const long MaxBytes = 128L * 1024 * 1024;
    private static readonly string[] Extensions = { ".html", ".css", ".js", ".module.js", ".i18n.json" };
    private static readonly object Gate = WidgetRepository.WriteGate;

    internal static bool IsComponentFile(string path, string component) =>
        Extensions.Any(ext => path == component + ext);

    internal static string Relative(string name)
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

    internal static string[] Components(IEnumerable<string> names)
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

    internal static JObject ReadInfo(string path)
    {
        var file = new FileInfo(path);
        if (!file.Exists || file.Length == 0) return new JObject();
        if (file.Length > MaxInfo) throw new InvalidDataException("Oversized widget.info.");
        using var reader = new JsonTextReader(File.OpenText(path)) { DateParseHandling = DateParseHandling.None, MaxDepth = 16 };
        var value = JObject.Load(reader, new JsonLoadSettings { DuplicatePropertyNameHandling = DuplicatePropertyNameHandling.Error });
        if (reader.Read()) throw new InvalidDataException("Invalid widget.info.");
        return value;
    }

    internal static byte[] Encode(JObject value)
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
        // A nested controller is an implementation detail of a single widget.
        if (!folder) components = new[] { target };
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

    private static IEnumerable<string> WidgetFiles(string root, string target)
    {
        foreach (var ext in Extensions)
            if (File.Exists(PackagePathGuard.Contained(root, target + ext)))
                yield return target + ext;

        if (Directory.Exists(PackagePathGuard.Contained(root, target)))
            foreach (var file in Walk(root, target)) yield return file;
    }

    // A legacy delete never implies consent to remove a pre-existing directory.
    // Only delete the inventory reviewed by the editor. Never recursively delete a directory.
    internal static bool DeleteLocal(string root, string target, string[] reviewedAssets)
    {
        Relative(target);
        var files = Extensions.Select(ext => PackagePathGuard.Contained(root, target + ext))
            .Where(File.Exists).ToList();
        if (files.Count == 0) return false;
        var dirs = new HashSet<string>();
        if (reviewedAssets is { Length: > 0 })
        {
            var inventory = Inventory(root, target, false, out _);
            var assets = inventory.Where(f => f.StartsWith(target + "/", StringComparison.Ordinal)).ToArray();
            if (!inventory.Contains(target + ".html") || !inventory.Contains(target + ".css") ||
                !inventory.Contains(target + ".js") || !assets.SequenceEqual(reviewedAssets))
                throw new InvalidDataException("Widget files changed. Review the widget again.");
            foreach (var asset in assets)
            {
                files.Add(PackagePathGuard.Contained(root, asset));
                var dir = asset[..asset.LastIndexOf('/')];
                while (dirs.Add(dir) && dir != target)
                    dir = dir[..dir.LastIndexOf('/')];
            }
        }
        // Also check the immediate container, never the widget library root.
        int separator = target.LastIndexOf('/');
        if (separator > 0) dirs.Add(target[..separator]);
        foreach (var file in files) File.Delete(file);
        foreach (var dir in dirs.OrderByDescending(d => d.Length))
        {
            var path = PackagePathGuard.Contained(root, dir);
            if (Directory.Exists(path) && !Directory.EnumerateFileSystemEntries(path).Any())
                Directory.Delete(path);
        }
        return true;
    }

    internal static void PruneEmpty(string root, string[] files, string target)
    {
        var directories = new HashSet<string>();
        foreach (var file in files)
        {
            var dir = Path.GetDirectoryName(file);
            while (!string.IsNullOrEmpty(dir) && directories.Add(dir) && dir.Length >= target.Length)
                dir = Path.GetDirectoryName(dir);
        }
        foreach (var dir in directories.OrderByDescending(d => d.Length))
        {
            try
            {
                var path = PackagePathGuard.Contained(root, dir);
                if (Directory.Exists(path) && !Directory.EnumerateFileSystemEntries(path).Any()) Directory.Delete(path);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    internal static string[] Inventory(string root, string target, bool folder, out long[] sizes)
    {
        Relative(target);
        WidgetProgramFiles.CheckWidgetPath(target);
        var names = folder ? Walk(root, target) : WidgetFiles(root, target);
        var files = names.Take(MaxFiles + 1).OrderBy(f => f, StringComparer.Ordinal).ToArray();
        sizes = files.Select(f => new FileInfo(PackagePathGuard.Contained(root, f)).Length).ToArray();
        if (files.Length > MaxFiles || files.Distinct(StringComparer.OrdinalIgnoreCase).Count() != files.Length ||
            sizes.Sum() > MaxBytes)
            throw new InvalidDataException("Folder too large or ambiguous names.");
        return files;
    }

    internal static JObject Info(string root, string target, bool folder, JObject defaults = null)
    {
        lock (Gate)
        {
            var files = Inventory(root, target, folder, out var sizes);
            var info = Describe(root, target, folder, files, defaults ?? new JObject(), false);
            if (defaults?["files"] is JArray installed)
            {
                var original = installed.Values<string>().ToHashSet(StringComparer.Ordinal);
                info["selectedFiles"] = new JArray(files.Where(original.Contains));
            }
            info["sizes"] = new JArray(sizes);
            info["assetRevisions"] = new JObject(files.Where(path => path.StartsWith(target + "/", StringComparison.Ordinal))
                .Select(path => new JProperty(path, Revision(PackagePathGuard.Contained(root, path)))));
            info["requiresEntryPoint"] = true;
            info["supportsPrograms"] = true;
            return info;
        }
    }

    // Optimistic editor concurrency without hashing every media file on each listing.
    private static string Revision(string path)
    {
        var file = new FileInfo(path);
        return file.Exists ? $"{file.LastWriteTimeUtc.Ticks}-{file.Length}" : "new";
    }

    private static string AssetName(string target, string relative)
    {
        Relative(target);
        Relative(relative);
        if (relative.Split('/').Any(Metadata))
            throw new InvalidDataException("Invalid widget asset.");
        return Relative(target + "/" + relative);
    }

    private static void RequireWidget(string root, string target)
    {
        Relative(target);
        foreach (var ext in new[] { ".html", ".css", ".js" })
            if (!File.Exists(PackagePathGuard.Contained(root, target + ext)))
                throw new InvalidDataException("Save the widget before accessing its files.");
    }

    internal static string[] ListAssets(string root, string target)
    {
        lock (Gate)
        {
            RequireWidget(root, target);
            return Inventory(root, target, false, out _)
                .Where(name => name.StartsWith(target + "/", StringComparison.Ordinal))
                .Select(name => name[(target.Length + 1)..]).ToArray();
        }
    }

    internal static T ReadAsset<T>(string root, string target, string relative, Func<string, T> read)
    {
        lock (Gate)
        {
            RequireWidget(root, target);
            return read(PackagePathGuard.Contained(root, AssetName(target, relative)));
        }
    }

    internal static void EditAsset(string root, string target, string relative, string revision, string upload, string folderDataRoot = null)
    {
        if (string.IsNullOrWhiteSpace(revision)) throw new InvalidDataException("Invalid widget asset.");
        ChangeAsset(root, target, relative, revision, upload, null, folderDataRoot);
    }

    // Only the in-process scripting helper can write without an editor revision.
    internal static void WriteAsset(string root, string target, string relative, byte[] content) =>
        ChangeAsset(root, target, relative, null, null, content ?? throw new ArgumentNullException(nameof(content)));

    internal static void DeleteAsset(string root, string target, string relative) =>
        ChangeAsset(root, target, relative, null, null, null);

    private static void ChangeAsset(string root, string target, string relative, string revision, string upload, byte[] content, string folderDataRoot = null)
    {
        lock (Gate)
        {
            var name = AssetName(target, relative);
            bool folder = folderDataRoot != null;
            if (folder)
            {
                var record = WidgetPackageIdentity.Load(folderDataRoot, target, true).Manifest(folderDataRoot, target, true);
                if (record == null) throw new InvalidDataException("This folder is not a managed package.");
                if (upload == null && record["path"]?.Value<string>() is string entry &&
                    (name == entry + ".html" || name == entry + ".css" || name == entry + ".js"))
                    throw new InvalidDataException("Select another entry point before deleting this file.");
            }
            var files = Inventory(root, target, folder, out var sizes);
            if (!folder && !Components(files).Contains(target))
                throw new InvalidDataException("Save the widget before editing its files.");
            var path = PackagePathGuard.Contained(root, name);
            int index = Array.IndexOf(files, name);
            if (revision != null && (Revision(path) != revision || (index < 0) != (revision == "new")))
                throw new InvalidDataException("Widget file changed. Refresh the list.");
            if (upload == null && content == null)
            {
                if (index < 0) throw new FileNotFoundException(name);
                File.Delete(path);
                return;
            }
            if (index < 0 && (files.Length >= MaxFiles || files.Contains(name, StringComparer.OrdinalIgnoreCase)))
                throw new InvalidDataException("Too many files or ambiguous name.");
            var remaining = MaxBytes - sizes.Sum() + (index < 0 ? 0 : sizes[index]);
            if ((content?.LongLength ?? new FileInfo(upload).Length) > remaining)
                throw new InvalidDataException("Widget size limit exceeded.");
            var dir = Path.GetDirectoryName(path)!;
            Directory.CreateDirectory(dir);
            var temp = Path.Combine(dir, "." + Guid.NewGuid().ToString("N"));
            try
            {
                if (content == null) File.Copy(upload, temp);
                else File.WriteAllBytes(temp, content);
                ValidateTranslation(temp, name);
                if (new FileInfo(temp).Length > remaining)
                    throw new InvalidDataException("Widget size limit exceeded.");
                File.Move(temp, path, index >= 0);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
    }

    internal static void Export(string root, string target, bool folder, string destination,
        string[] selection = null, JObject metadata = null) =>
        ExportBundle(root, target, folder, destination, selection, metadata, null);

    internal static JObject ExportBundle(string root, string target, bool folder, string destination,
        string[] selection, JObject metadata, IReadOnlyDictionary<string, byte[]> package, JObject programFiles = null)
    {
        lock (Gate)
        {
            var files = Inventory(root, target, folder, out var sizes);
            long bytes = sizes.Sum();
            if (selection != null)
            {
                var selected = selection.ToHashSet(StringComparer.Ordinal);
                if (selected.Count != selection.Length || !selected.IsSubsetOf(files))
                    throw new InvalidDataException("Unknown or duplicate widget file.");
                bytes = sizes.Where((_, i) => selected.Contains(files[i])).Sum();
                files = files.Where(selected.Contains).ToArray();
            }
            if (package != null)
            {
                if (package.Count != 2 + (programFiles?.Count ?? 0) || !package.ContainsKey("package.json") || !package.ContainsKey("programs.xml") ||
                    files.Intersect(package.Keys, StringComparer.OrdinalIgnoreCase).Any() ||
                    files.Length + package.Count > MaxFiles || bytes + package.Values.Sum(value => value.LongLength) > MaxBytes)
                    throw new InvalidDataException("Invalid or oversized widget package.");
            }
            // The original single-widget GET already names the exact component.
            if (metadata == null && !folder && selection == null)
                metadata = new JObject { ["path"] = target };
            var info = Describe(root, target, folder, files, metadata ?? new JObject(), true);
            if (info["path"] == null)
                throw new InvalidDataException("Select a complete component in the archive.");
            if (programFiles?.Count > 0) info["programFiles"] = programFiles;
            var manifest = Encode(info);
            using var zip = ZipFile.Open(destination, ZipArchiveMode.Create);
            var hashes = new JObject();
            var buffer = new byte[81920];
            foreach (string file in info["files"])
            {
                using var input = File.OpenRead(PackagePathGuard.Contained(root, file));
                using var output = zip.CreateEntry(file).Open();
                using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
                int count;
                while ((count = input.Read(buffer, 0, buffer.Length)) > 0)
                {
                    output.Write(buffer, 0, count);
                    hash.AppendData(buffer, 0, count);
                }
                hashes[file] = Convert.ToHexString(hash.GetHashAndReset());
            }
            if (package != null)
            {
                foreach (var entry in package)
                {
                    using var stream = zip.CreateEntry(entry.Key).Open();
                    stream.Write(entry.Value);
                }
            }
            using var marker = zip.CreateEntry("widget.info").Open();
            marker.Write(manifest);
            info["checksums"] = hashes;
            return info;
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
        WidgetProgramFiles.CheckWidgetPath(target);
        var folder = (string)data["scope"] == "folder";
        if (files.Any(f => f.StartsWith(target + "/", StringComparison.Ordinal)
                ? !folder && Metadata(f)
                : folder || !Extensions.Any(ext => f == target + ext)))
            throw new InvalidDataException("File outside widget scope.");
        var manifest = Describe(stage, target, folder, files.ToArray(), data, true);
        if (data["programFiles"] != null)
            manifest["programFiles"] = data["programFiles"] as JObject
                ?? throw new InvalidDataException("Invalid program file inventory.");
        return manifest;
    }

    private static void ValidateTranslation(string path, string name)
    {
        if (!name.EndsWith(".i18n.json", StringComparison.Ordinal)) return;
        if (new FileInfo(path).Length > WidgetCatalog.TranslationCatalogMaxBytes)
            throw new InvalidDataException("Translation catalog too large.");
        var raw = File.ReadAllText(path);
        var catalog = WidgetCatalog.EscapeTranslationCatalogMarkup(raw);
        if (!WidgetCatalog.IsTranslationCatalog(catalog)) throw new InvalidDataException("Invalid translations.");
        if (catalog != raw) File.WriteAllText(path, catalog);
    }

    internal static string Digest(string file)
    {
        using var stream = File.OpenRead(file);
        return Convert.ToHexString(SHA256.HashData(stream));
    }

    internal sealed record Review(JObject manifest, string[] files, string[] conflicts, string[] unchanged, string token, bool installed)
    {
        public bool sameVersion { get; init; }
        public long[] sizes { get; init; }
        public string previewData { get; init; }
        public WidgetProgramImport.Choice[] programs { get; init; }
        public WidgetProgramImport.Installed[] installedPrograms { get; init; }
    }

    // Recompute the review from the upload on confirmation. A preview never changes the reference.
    internal static Review Import(string root, string archive, string stage, bool preview, string token = null) =>
        ImportBundle(root, archive, stage, preview, token, null, null);

    internal static Review ImportBundle(string root, string archive, string stage, bool preview, string token,
        IWidgetProgramStore store, string selection)
    {
        Directory.CreateDirectory(stage);
        var files = Extract(archive, stage).ToList();
        bool mixed = files.Remove("package.json");
        if (files.Remove("programs.xml") != mixed ||
            files.Any(f => f.Equals("package.json", StringComparison.OrdinalIgnoreCase) ||
                f.Equals("programs.xml", StringComparison.OrdinalIgnoreCase)) ||
            (mixed && (store == null || (!preview && string.IsNullOrEmpty(token)))) ||
            (!string.IsNullOrEmpty(selection) && (preview || !mixed)))
            throw new InvalidDataException("Invalid widget program package or confirmation.");
        var programFiles = files.Where(WidgetProgramFiles.Reserved).ToArray();
        files.RemoveAll(WidgetProgramFiles.Reserved);
        if (programFiles.Length > 0 && !mixed) throw new InvalidDataException("Missing program package.");
        if (files.Any(Metadata)) throw new InvalidDataException("Reserved metadata file.");
        foreach (var name in files.Where(n => n.EndsWith(".i18n.json", StringComparison.Ordinal)))
            ValidateTranslation(PackagePathGuard.Contained(stage, name), name);
        var manifest = Prepare(stage, files);
        var bundle = mixed ? WidgetProgramImport.Read(stage, manifest) : null;
        lock (Gate)
        {
            var conflicts = new List<string>();
            var unchanged = new HashSet<string>(StringComparer.Ordinal);
            var archiveHash = Digest(archive);
            var snapshot = new StringBuilder(archiveHash);
            var hashes = new JObject();
            foreach (var name in files)
            {
                var dest = PackagePathGuard.Contained(root, name);
                if (Directory.Exists(dest)) throw new InvalidDataException("A folder occupies a file path.");
                for (var parent = Path.GetDirectoryName(name); !string.IsNullOrEmpty(parent); parent = Path.GetDirectoryName(parent))
                    if (File.Exists(PackagePathGuard.Contained(root, parent)))
                        throw new InvalidDataException("A file occupies a folder path.");
                string incoming = null;
                if (!preview || File.Exists(dest))
                {
                    incoming = Digest(PackagePathGuard.Contained(stage, name));
                    hashes[name] = incoming;
                }
                if (File.Exists(dest))
                {
                    string current = Digest(dest);
                    if (current == incoming) unchanged.Add(name);
                    else conflicts.Add(name);
                    snapshot.Append('\n').Append(name).Append(':').Append(current);
                }
            }
            if (store?.DataRoot != null && (int?)manifest["schemaVersion"] == 1)
                WidgetPackageIdentity.CheckOwnership(store.DataRoot, (string)manifest["target"],
                    (string)manifest["scope"] == "folder", files, root);
            var sameVersion = WidgetPackageIdentity.SameVersion(store?.DataRoot, manifest);
            if (!preview && sameVersion) throw new InvalidDataException("This version is already installed.");
            var choices = bundle?.Review(store);
            var widgetConflicts = conflicts.ToList();
            WidgetProgramFiles.Inspect(stage, store?.DataRoot, programFiles, (JObject)manifest["programFiles"],
                choices, conflicts, unchanged, snapshot);
            if (mixed) snapshot.Append('\n').Append(JsonConvert.SerializeObject(choices));
            var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(snapshot.ToString())));
            if (!preview)
            {
                if (token != null && token != hash) throw new InvalidDataException("Archive or installed files changed.");
                if (token == null && conflicts.Count != 0)
                    throw new InvalidDataException("Confirm the conflicting files before importing.");
                var changes = files.Where(name => !unchanged.Contains(name)).ToList();
                Action commit = null;
                if (store != null && (int?)manifest["schemaVersion"] == 1)
                {
                    var baseline = (JObject)manifest.DeepClone();
                    baseline["checksums"] = hashes;
                    baseline["archiveHash"] = archiveHash;
                    commit = mixed ? bundle.Select(store, choices, selection, baseline, archive)
                        : store is WidgetProgramStore local
                            ? () => local.Install(null, new(), Array.Empty<WidgetProgramImport.Choice>(), manifest, baseline, archive)
                            : () => WidgetPackageIdentity.InstallWidget(store.DataRoot, baseline, archive);
                }
                if (changes.Count > 0) Publish(root, stage, changes, widgetConflicts, commit);
                else commit?.Invoke();
            }
            files.AddRange(programFiles);
            return new Review(manifest, files.ToArray(), conflicts.ToArray(), unchanged.ToArray(), hash, !preview) {
                sizes = files.Select(n => new FileInfo(PackagePathGuard.Contained(stage, n)).Length).ToArray(),
                previewData = preview ? PreviewData(stage, (string)manifest["preview"]) : null,
                sameVersion = sameVersion, programs = choices, installedPrograms = bundle?.InstalledPrograms
            };
        }
    }

    private static string PreviewData(string stage, string preview)
    {
        if (string.IsNullOrEmpty(preview)) return null;
        var mime = Path.GetExtension(preview).ToLowerInvariant() switch {
            ".jpg" or ".jpeg" => "image/jpeg", ".png" => "image/png", ".webp" => "image/webp",
            ".gif" => "image/gif", _ => null
        };
        var file = PackagePathGuard.Contained(stage, preview);
        return mime == null || new FileInfo(file).Length > 4 * MaxInfo ? null :
            "data:" + mime + ";base64," + Convert.ToBase64String(File.ReadAllBytes(file));
    }

    private static void Publish(string root, string stage, List<string> files, List<string> conflicts, Action commit = null)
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
            commit?.Invoke();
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

