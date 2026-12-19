using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using HomeGenie.Automation;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

// Private authoring state. Never enumerate this folder as a package catalog or a widget asset.
internal sealed class WidgetPackageIdentity
{
    internal const string Repository = "widgets";
    public string Id { get; set; } = Guid.NewGuid().ToString("D");
    public Dictionary<int, Link> Items { get; set; } = new();
    public sealed record Link(string Id, string Name, string Group, string Checksum, bool Selected, string Fingerprint = null);

    private static string Location(string root, string target, bool folder, bool legacy = false)
    {
        var key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes((folder ? "folder/" : legacy ? "widget/" : "widgets/") + target)));
        return PackagePathGuard.Contained(root, "widget-packages/" + key + ".json");
    }

    internal static WidgetPackageIdentity Load(string root, string target, bool folder)
    {
        var path = Location(root, target, folder);
        // Older authoring records used the singular prefix. Save writes only the new key.
        if (!folder && !File.Exists(path)) path = Location(root, target, false, true);
        if (!File.Exists(path)) return new WidgetPackageIdentity();
        using var reader = new JsonTextReader(new StringReader(File.ReadAllText(path))) { DateParseHandling = DateParseHandling.None };
        var json = JObject.Load(reader);
        // Old exports had no retained ZIP. Never offer an older installation as their original.
        if (json["Reference"] == null)
        {
            var installed = json["Installed"] as JObject;
            var exported = json["LastExport"] as JObject;
            json["Reference"] = installed != null && (exported == null ||
                ((string)installed["version"] == (string)exported["version"] && SameContent(installed, exported)))
                ? installed : exported;
        }
        return json.ToObject<WidgetPackageIdentity>() ?? throw new InvalidDataException("Invalid widget identity.");
    }

    private static JObject Summary(string target, bool folder, JObject record) =>
        new JObject { ["target"] = target, ["folder"] = folder, ["path"] = record["path"],
            ["version"] = record["version"], ["name"] = record["name"] };

    internal static JArray ListPackages(string root, IEnumerable<string> components)
    {
        var result = new JArray();
        lock (WidgetRepository.WriteGate)
        {
            var folders = new HashSet<string>(StringComparer.Ordinal);
            foreach (var component in components)
            {
                if (File.Exists(Location(root, component, false)) || File.Exists(Location(root, component, false, true)))
                {
                    var widget = Load(root, component, false).Manifest(root, component, false);
                    if (widget != null) result.Add(Summary(component, false, widget));
                }
                var parent = component;
                for (int slash = parent.LastIndexOf('/'); slash > 0; slash = parent.LastIndexOf('/'))
                {
                    parent = parent[..slash];
                    if (!folders.Add(parent)) break;
                }
            }
            foreach (var target in folders)
            {
                if (!File.Exists(Location(root, target, true))) continue;
                var record = Load(root, target, true).Manifest(root, target, true);
                if (record != null) result.Add(Summary(target, true, record));
            }
        }
        return result;
    }

    internal static JObject Owner(string root, string component) =>
        Owner(root, component, new Dictionary<(string, bool), JObject>());

    private static JObject Owner(string root, string component, Dictionary<(string, bool), JObject> cache)
    {
        WidgetArchive.Relative(component);
        lock (WidgetRepository.WriteGate)
        {
            JObject result = null;
            for (var target = component; target.Length > 0;)
            {
                foreach (var folder in new[] { false, true })
                {
                    if (folder && target == component) continue;
                    if (!cache.TryGetValue((target, folder), out var record))
                    {
                        if (File.Exists(Location(root, target, folder)) ||
                            (!folder && File.Exists(Location(root, target, false, true))))
                            record = Load(root, target, folder).Manifest(root, target, folder);
                        cache[(target, folder)] = record;
                    }
                    if (record?["files"] is not JArray files ||
                        (!folder && !files.Values<string>().Any(f => WidgetArchive.IsComponentFile(f, component)))) continue;
                    if (result != null) throw new InvalidDataException("Component belongs to multiple packages.");
                    result = Summary(target, folder, record);
                }
                var slash = target.LastIndexOf('/');
                if (slash < 0) break;
                target = target[..slash];
            }
            return result ?? new JObject();
        }
    }

    internal static void CheckOwnership(string root, string target, bool folder, IEnumerable<string> files,
        string widgetRoot = null)
    {
        // Folder ownership also covers local components omitted from the ZIP.
        if (folder && widgetRoot != null && Directory.Exists(PackagePathGuard.Contained(widgetRoot, target)))
            files = files.Union(WidgetArchive.Inventory(widgetRoot, target, true, out _), StringComparer.Ordinal);
        // Share ancestor lookups only within this operation.
        var cache = new Dictionary<(string, bool), JObject>();
        foreach (var component in WidgetArchive.Components(files))
        {
            var owner = Owner(root, component, cache);
            if (owner.HasValues && ((string)owner["target"] != target || (bool)owner["folder"] != folder))
                throw new InvalidDataException("This component already belongs to another package.");
        }
    }

    internal static IEnumerable<string> Records(string root, string target, bool folder)
    {
        var path = Location(root, target, folder);
        yield return path;
        yield return path + ".zip";
        if (!folder) yield return Location(root, target, false, true);
    }

    internal void Save(string root, string target, bool folder)
    {
        var file = Location(root, target, folder);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        string temporary = file + "." + Guid.NewGuid().ToString("N");
        try
        {
            File.WriteAllText(temporary, JsonConvert.SerializeObject(this));
            File.Move(temporary, file, true);
        }
        finally { File.Delete(temporary); }
    }

    internal bool Matches(ProgramBlock p, Link link) => p != null &&
        (p.PackageInfo?.Repository == Repository && p.PackageInfo.PackageId == Id
            ? p.PackageInfo.Id == link.Id
            : (p.Name == link.Name && p.Group == link.Group) || PackageProgramExport.Checksum(p) == link.Checksum);

    internal void ClearSelection()
    {
        foreach (var key in Items.Keys.ToArray()) Items[key] = Items[key] with { Selected = false };
    }

    internal string Include(ProgramBlock p, string installedId = null)
    {
        var id = installedId ?? (p.PackageInfo?.Repository == Repository && p.PackageInfo.PackageId == Id
            ? p.PackageInfo.Id : Items.TryGetValue(p.Address, out var link) && Matches(p, link)
                ? link.Id : Guid.NewGuid().ToString("D"));
        Items[p.Address] = new Link(id, p.Name, p.Group, PackageProgramExport.Checksum(p), true, Fingerprint(p));
        return id;
    }

    // Local records only. Incoming archives cannot supply trusted hashes or author history.
    public JObject Reference { get; set; }

    private static string Fingerprint(ProgramBlock p) => Convert.ToHexString(SHA256.HashData(
        Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(new {
            p.Name, p.Group, p.Description, p.Type, p.Domain, p.Cloneable, p.AutoRestartEnabled,
            source = PackageProgramExport.Checksum(p)
        }))));

    private JArray Programs() => new(Items.Where(pair => pair.Value.Selected).Select(pair =>
        new JObject { ["id"] = pair.Value.Id, ["name"] = pair.Value.Name, ["hash"] = pair.Value.Fingerprint }));

    private static bool Compare(string a, string b, out int result)
    {
        static string Normalize(string v) => !string.IsNullOrEmpty(v) && v.All(char.IsAsciiDigit) ? v + ".0" : v;
        return ProgramUpdateChecker.TryCompareVersions(Normalize(a), Normalize(b), out result);
    }

    internal static bool SameVersion(string root, JObject manifest)
    {
        if (root == null || (int?)manifest["schemaVersion"] != 1) return false;
        var state = Load(root, (string)manifest["target"], (string)manifest["scope"] == "folder");
        var prior = state.Reference;
        return prior?["archiveHash"] != null && (string)prior["id"] == (string)manifest["id"] &&
            Compare((string)prior["version"], (string)manifest["version"], out int order) && order == 0 &&
            File.Exists(OriginalPath(root, prior, state.Id));
    }

    private static bool SameContent(JObject a, JObject b)
    {
        foreach (var key in new[] {"name", "category", "author", "description", "path", "preview", "checksums", "programFiles"})
            if (!JToken.DeepEquals(a[key], b[key])) return false;
        static IEnumerable<string> Keys(JObject value) =>
            value["programs"].Select(p => (string)p["id"] + "/" + (string)p["hash"]).OrderBy(id => id, StringComparer.Ordinal);
        return Keys(a).SequenceEqual(Keys(b));
    }

    private void CheckExport(JObject next)
    {
        string version = (string)next["version"];
        if (!Compare(version, version, out _)) throw new InvalidDataException("Invalid package version.");
        if (Reference is JObject prior)
        {
            if ((string)prior["id"] != (string)next["id"])
                throw new InvalidDataException("The widget identifier cannot change.");
            if (Compare(version, (string)prior["version"], out int order) &&
                (order < 0 || (order == 0 && !SameContent(prior, next))))
                throw new InvalidDataException("Increase the package version before exporting changes.");
        }
    }

    private static string OriginalPath(string root, JObject record, string id)
    {
        if ((bool?)record["standalone"] == true)
            return Location(root, (string)record["target"], (string)record["scope"] == "folder") + ".zip";
        if (!Guid.TryParseExact(id, "D", out _)) throw new InvalidDataException("Invalid widget package.");
        return PackagePathGuard.Contained(root, Path.Combine("packages", Repository, id, "original.zip"));
    }

    internal static void CopyOriginal(string archive, string destination, JObject baseline)
    {
        File.Copy(archive, destination);
        if (WidgetArchive.Digest(destination) != (string)baseline["archiveHash"])
            throw new InvalidDataException("Archive changed during installation.");
    }

    internal static FileStream OpenOriginal(string root, string target, bool folder)
    {
        lock (WidgetRepository.WriteGate)
        {
            var state = Load(root, target, folder);
            var baseline = state.Reference;
            if (baseline?["archiveHash"] == null) throw new InvalidDataException("Original ZIP unavailable.");
            var file = File.OpenRead(OriginalPath(root, baseline, state.Id));
            try
            {
                if (Convert.ToHexString(SHA256.HashData(file)) != (string)baseline["archiveHash"])
                    throw new InvalidDataException("The original ZIP failed verification.");
                file.Position = 0;
                return file;
            }
            catch { file.Dispose(); throw; }
        }
    }

    internal static WidgetPackageIdentity ForInstall(string root, JObject baseline, string packageId)
    {
        var old = Load(root, (string)baseline["target"], (string)baseline["scope"] == "folder");
        if (packageId != null && old.Id != packageId)
        {
            if (old.Reference != null && (bool?)old.Reference["standalone"] != true)
                throw new InvalidDataException("Another package owns this widget.");
            return new WidgetPackageIdentity { Id = packageId };
        }
        old.ClearSelection();
        return old;
    }

    internal void RecordInstall(string root, JObject baseline)
    {
        baseline["programs"] = Programs();
        Reference = baseline;
        Save(root, (string)baseline["target"], (string)baseline["scope"] == "folder");
    }

    internal static void InstallWidget(string root, JObject baseline, string archive)
    {
        // Widget-only ZIPs have no program catalog. Keep their original next to the private record.
        var state = ForInstall(root, baseline, null);
        state.SaveOriginal(root, baseline, archive);
    }

    internal void SaveOriginal(string root, JObject baseline, string archive)
    {
        baseline["standalone"] = true;
        var path = OriginalPath(root, baseline, Id);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temp = path + "." + Guid.NewGuid().ToString("N");
        var backup = temp + ".prior";
        try
        {
            CopyOriginal(archive, temp, baseline);
            if (File.Exists(path)) File.Replace(temp, path, backup);
            else File.Move(temp, path);
            try { RecordInstall(root, baseline); }
            catch
            {
                if (File.Exists(backup)) File.Move(backup, path, true);
                else File.Delete(path);
                throw;
            }
            // The new record is committed. A cleanup error must not roll back only the widget files.
            try { File.Delete(backup); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
        finally { File.Delete(temp); }
    }

    private void DescribeChanges(JObject info, string root, string dataRoot, JObject prior, Func<int, ProgramBlock> resolve)
    {
        var hashes = (JObject)prior["checksums"];
        var current = info["files"].Values<string>().ToHashSet(StringComparer.Ordinal);
        var changes = new JObject();
        foreach (var path in current)
        {
            if (hashes[path] == null) changes[path] = "added";
            else if ((string)hashes[path] != WidgetArchive.Digest(PackagePathGuard.Contained(root, path)))
                changes[path] = "modified";
        }
        foreach (var file in hashes.Properties())
            if (!current.Contains(file.Name)) changes[file.Name] = "missing";
        info["fileChanges"] = changes;
        var programs = new JArray();
        foreach (var old in prior["programs"])
        {
            var pair = Items.FirstOrDefault(i => i.Value.Selected && i.Value.Id == (string)old["id"]);
            var p = pair.Value == null ? null : resolve(pair.Key);
            if (p != null && !Matches(p, pair.Value)) p = null;
            programs.Add(new JObject { ["address"] = p?.Address, ["name"] = p?.Name ?? (string)old["name"],
                ["group"] = p?.Group, ["modified"] = p != null && (Fingerprint(p) != (string)old["hash"] ||
                    WidgetProgramFiles.Modified(dataRoot, p.Address, pair.Value.Id, (JObject)prior["programFiles"])) });
        }
        info["programBaseline"] = programs;
        info["includedPrograms"] = new JArray(programs.Where(p => p["address"].Type == JTokenType.Integer));
        var reference = new JObject();
        foreach (var key in new[] {"id", "version", "name", "author", "category", "description", "path", "preview"})
            reference[key] = prior[key];
        info["reference"] = reference;
    }


    internal JObject Manifest(string root, string target, bool folder) =>
        Reference ?? InstalledManifest(root, target, folder);

    internal void CleanupStandalone(string root, JObject record)
    {
        try { File.Delete(Location(root, (string)record["target"], (string)record["scope"] == "folder") + ".zip"); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private JObject InstalledManifest(string dataRoot, string target, bool folder)
    {
        if (!Guid.TryParseExact(Id, "D", out _)) return null;
        var path = PackagePathGuard.Contained(dataRoot, Path.Combine("packages", Repository, Id, "widget.info"));
        if (!File.Exists(path)) return null;
        var manifest = WidgetArchive.ReadInfo(path);
        return (int?)manifest["schemaVersion"] == 1 && (string)manifest["target"] == target &&
            (string)manifest["scope"] == (folder ? "folder" : "widget") ? manifest : null;
    }

    internal static JObject Info(string root, string target, bool folder, Func<int, ProgramBlock> resolve,
        string dataRoot = null)
    {
        dataRoot ??= Utility.GetDataFolder();
        lock (WidgetRepository.WriteGate)
        {
            var state = Load(dataRoot, target, folder);
            var prior = state.Reference;
            var defaults = state.Manifest(dataRoot, target, folder);
            var info = WidgetArchive.Info(root, target, folder, defaults);
            info["hasOriginal"] = prior?["archiveHash"] != null && File.Exists(OriginalPath(dataRoot, prior, state.Id));
            info["fixedId"] = defaults != null;
            if (defaults != null) info["packageId"] = state.Id;
            if (prior != null)
            {
                state.DescribeChanges(info, root, dataRoot, prior, resolve);
                return info;
            }
            var selected = new JArray();
            foreach (var pair in state.Items.Where(i => i.Value.Selected))
            {
                var p = resolve(pair.Key);
                if (state.Matches(p, pair.Value))
                    selected.Add(new JObject { ["address"] = p.Address, ["name"] = p.Name, ["group"] = p.Group });
            }
            info["includedPrograms"] = selected;
            return info;
        }
    }

    internal static void Export(string root, string target, bool folder, string destination, string[] files,
        JObject metadata, JToken automation, Func<int, ProgramBlock> resolve, string dataRoot = null,
        WidgetProgramStore store = null)
    {
        dataRoot ??= Utility.GetDataFolder();
        lock (WidgetRepository.WriteGate)
        {
            var state = Load(dataRoot, target, folder);
            state.ClearSelection();
            PackageData catalog = null;
            List<ProgramBlock> copies = null;
            var package = PackageProgramExport.Build(automation, metadata, resolve, state,
                (data, programs) => { catalog = data; copies = programs; });
            var programFiles = package == null ? null : WidgetProgramFiles.Export(dataRoot, copies, package);
            var next = WidgetArchive.ExportBundle(root, target, folder, destination, files, metadata, package, programFiles);
            CheckOwnership(dataRoot, target, folder, next["files"].Values<string>(), root);
            next["programs"] = state.Programs();
            if (state.Reference == null &&
                state.InstalledManifest(dataRoot, target, folder) is JObject legacy)
            {
                if ((string)legacy["id"] != (string)next["id"] ||
                    Compare((string)next["version"], (string)legacy["version"], out int order) && order < 0)
                    throw new InvalidDataException("Invalid widget identity or version.");
            }
            state.CheckExport(next);
            next["archiveHash"] = WidgetArchive.Digest(destination);
            if (store != null)
                store.PublishExport(state, next, destination, catalog, copies);
            else
                state.SaveOriginal(dataRoot, next, destination);
        }
    }
}
