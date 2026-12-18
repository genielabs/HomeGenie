using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using HomeGenie.Automation;
using HomeGenie.Data;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

// Widget packages always install as a unit. Leave unlisted programs and generated files alone.
internal sealed class WidgetProgramStore : IWidgetProgramStore
{
    private readonly HomeGenieService hg;
    internal WidgetProgramStore(HomeGenieService hg) => this.hg = hg;

    public string DataRoot => Utility.GetDataFolder();
    public ProgramBlock[] Programs() => hg.ProgramManager.Programs.ToArray();

    internal static JObject WidgetLink(string root, string packageId, string programId)
    {
        if (!Guid.TryParseExact(packageId, "D", out _) || !Guid.TryParseExact(programId, "D", out _))
            return new JObject();
        lock (WidgetRepository.WriteGate)
        {
            var directory = PackagePathGuard.Contained(root, Path.Combine("packages", WidgetPackageIdentity.Repository, packageId));
            var marker = PackagePathGuard.Contained(directory, "widget.info");
            var catalog = PackagePathGuard.Contained(directory, "package.json");
            if (!File.Exists(marker) || !File.Exists(catalog)) return new JObject();
            var package = WidgetArchive.ReadInfo(catalog);
            if ((string)package["id"] != packageId || (string)package["repository"] != WidgetPackageIdentity.Repository ||
                package["programs"] is not JArray items || !items.Any(item => (string)item["id"] == programId))
                return new JObject();
            var manifest = WidgetArchive.ReadInfo(marker);
            var path = (string)manifest["path"];
            if (string.IsNullOrEmpty(path) || manifest["components"] is not JArray components ||
                !components.Values<string>().Contains(path)) return new JObject();
            return new JObject { ["path"] = path };
        }
    }

    private static void ValidateCatalog(string path)
    {
        if (!Directory.Exists(path)) return;
        foreach (var entry in Directory.EnumerateFileSystemEntries(path))
        {
            PackagePathGuard.NotLink(entry);
            if (Path.GetFileName(entry) is not ("programs.xml" or "package.json" or "widget.info" or "original.zip") ||
                Directory.Exists(entry)) throw new InvalidDataException("Unexpected file in widget package catalog.");
        }
    }

    private static string Binary(int address) =>
        Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "programs", address + ".dll");

    internal static void AssignAddresses(PackageData package, List<ProgramBlock> programs,
        IReadOnlyDictionary<string, WidgetProgramImport.Choice> byId, Func<int> generatePid)
    {
        // Archive addresses identify bundled resources only. Reuse an existing installation's local PID.
        foreach (var p in programs)
        {
            p.Address = byId[p.PackageInfo.Id].localAddress ?? generatePid();
            package.Programs.Single(x => x.Id == p.PackageInfo.Id).Hid =
                p.Address.ToString(System.Globalization.CultureInfo.InvariantCulture);
        }
    }

    private static void CopySource(ProgramBlock from, ProgramBlock to)
    {
        to.Name = from.Name;
        to.Group = from.Group;
        to.Description = from.Description;
        to.Type = from.Type;
        to.ScriptSource = from.ScriptSource;
        to.ScriptSetup = from.ScriptSetup;
        to.ScriptContext = from.ScriptContext;
        to.Data = from.Data;
        to.Cloneable = from.Cloneable;
        to.AutoRestartEnabled = from.AutoRestartEnabled;
        to.PackageInfo = from.PackageInfo;
    }

    public void Install(PackageData package, List<ProgramBlock> programs, WidgetProgramImport.Choice[] choices,
        JObject manifest, JObject baseline, string archive)
    {
        Publish(package, programs, choices, manifest, baseline, archive, null);
    }

    internal void PublishExport(WidgetPackageIdentity state, JObject baseline, string archive,
        PackageData package, List<ProgramBlock> copies)
    {
        var manifest = (JObject)baseline.DeepClone();
        foreach (var key in new[] { "checksums", "programs", "archiveHash" }) manifest.Remove(key);
        Publish(package, copies ?? new(), null, manifest, baseline, archive, state);
    }

    private void Publish(PackageData package, List<ProgramBlock> programs, WidgetProgramImport.Choice[] choices,
        JObject manifest, JObject baseline, string archive, WidgetPackageIdentity author)
    {
        bool exporting = author != null;
        if (package != null && (programs.Count == 0 || package.Repository != WidgetPackageIdentity.Repository))
            throw new InvalidDataException("Invalid widget package.");
        var manager = hg.ProgramManager;
        var added = new List<ProgramBlock>();
        var groups = new List<Group>();
        var binaries = new Dictionary<string, byte[]>();
        var restore = new Stack<Action>();
        var byId = choices?.ToDictionary(c => c.id);
        var state = author ?? WidgetPackageIdentity.ForInstall(DataRoot, baseline, package?.Id);
        if (!Guid.TryParseExact(state.Id, "D", out _)) throw new InvalidDataException("Invalid package ID.");
        var catalog = PackagePathGuard.Contained(DataRoot, Path.Combine("packages", WidgetPackageIdentity.Repository, state.Id));
        if (Directory.Exists(catalog) && state.Manifest(DataRoot, (string)baseline["target"],
            (string)baseline["scope"] == "folder") == null)
            throw new InvalidDataException("Another widget owns this program catalog.");
        if (package == null && !Directory.Exists(catalog))
        {
            state.SaveOriginal(DataRoot, baseline, archive);
            return;
        }
        bool published = false;
        string prior = null;
        var registry = PackageManager.PACKAGE_LIST_FILE;
        byte[] previous = File.Exists(registry) ? File.ReadAllBytes(registry) : null;
        bool registering = false;
        var temp = PackagePathGuard.CreateWorkspace(Utility.GetDataFolder());
        try
        {
            // Programs removed from the selection stay runnable, without stale package links.
            var selected = programs.Select(p => p.PackageInfo.Id).ToHashSet();
            foreach (var local in Programs().Where(p => p.PackageInfo?.Repository == WidgetPackageIdentity.Repository &&
                p.PackageInfo.PackageId == state.Id && !selected.Contains(p.PackageInfo.Id)))
            {
                var old = local.PackageInfo;
                restore.Push(() => local.PackageInfo = old);
                local.PackageInfo = new ProgramPackageInfo();
            }
            if (!exporting && package != null)
            {
                lock (manager.Programs.LockObject)
                    AssignAddresses(package, programs, byId, manager.GeneratePid);
            }
            foreach (var p in programs)
            {
                if (exporting)
                {
                    var local = manager.ProgramGet(p.Address);
                    if (local == null || PackageProgramExport.Checksum(local) != p.PackageInfo.Checksum ||
                        (!string.IsNullOrEmpty(local.PackageInfo?.PackageId) &&
                         (local.PackageInfo.Repository != package.Repository || local.PackageInfo.PackageId != package.Id)))
                        throw new InvalidDataException("Program changed or belongs to another package.");
                    var old = local.PackageInfo;
                    restore.Push(() => local.PackageInfo = old);
                    local.PackageInfo = p.PackageInfo;
                    continue;
                }
                var choice = byId[p.PackageInfo.Id];
                var current = choice.localAddress.HasValue ? manager.ProgramGet(choice.localAddress.Value) : null;
                if (choice.localAddress.HasValue)
                {
                    if (current == null || PackageProgramExport.Checksum(current) != choice.localChecksum ||
                        current.IsEnabled != choice.enabled) throw new InvalidDataException("Program changed after review.");
                    var backup = new ProgramBlock();
                    CopySource(current, backup);
                    restore.Push(() =>
                    {
                        CopySource(backup, current);
                        current.Engine.SetHost(hg);
                        if (choice.enabled) current.IsEnabled = true;
                    });
                    if (choice.status == "same")
                    {
                        current.PackageInfo = p.PackageInfo;
                        continue;
                    }
                    current.IsEnabled = false;
                }
                p.Engine.SetHost(hg);
                if (p.Type.ToLowerInvariant() is "csharp" or "visual")
                {
                    var path = Binary(p.Address);
                    foreach (var file in new[] { path, path + ".pdb", Path.ChangeExtension(path, ".pdb") })
                        binaries[file] = File.Exists(file) ? File.ReadAllBytes(file) : null;
                }
                CompileChecked(hg, p);
                if (current != null)
                {
                    CopySource(p, current);
                    current.Engine.SetHost(hg);
                }
            }

            // All addresses are final, including those of unchanged programs and prior installations.
            if (!exporting)
                foreach (var p in programs)
                    WidgetProgramFiles.Install(DataRoot, p.Address, byId[p.PackageInfo.Id], restore);

            // Save the validated inventory together with the remapped program catalog.
            if (package != null)
            {
                WidgetPackageIdentity.CopyOriginal(archive, Path.Combine(temp, "original.zip"), baseline);
                File.WriteAllBytes(Path.Combine(temp, "widget.info"), WidgetArchive.Encode(manifest));
                foreach (var file in PackageProgramExport.Serialize(package, programs))
                    File.WriteAllBytes(Path.Combine(temp, file.Key), file.Value);
                Directory.CreateDirectory(Path.GetDirectoryName(catalog)!);
            }
            if (Directory.Exists(catalog))
            {
                ValidateCatalog(catalog);
                var backup = temp + ".prior";
                Directory.Move(catalog, backup);
                prior = backup;
            }
            if (package != null)
            {
                Directory.Move(temp, catalog);
                published = true;
            }
            foreach (var p in programs)
            {
                state.Include(p, p.PackageInfo.Id);
                if (exporting || byId[p.PackageInfo.Id].status == "same") continue;
                if (!string.IsNullOrWhiteSpace(p.Group) && !hg.AutomationGroups.Any(g => g.Name == p.Group))
                {
                    var group = new Group { Name = p.Group };
                    groups.Add(group);
                    hg.AutomationGroups.Add(group);
                }
                if (byId[p.PackageInfo.Id].localAddress.HasValue) continue;
                lock (manager.Programs.LockObject)
                {
                    if (manager.ProgramGet(p.Address) != null) throw new InvalidDataException("Program address changed.");
                    added.Add(p);
                    manager.ProgramAdd(p);
                }
            }
            if ((groups.Count > 0 && !hg.UpdateGroupsDatabase("Automation")) || !hg.UpdateProgramsDatabase())
                throw new IOException("Unable to persist automation.");
            registering = true;
            if (package == null)
            {
                hg.PackageManager.RemoveInstalledPackage(WidgetPackageIdentity.Repository, state.Id);
                state.SaveOriginal(DataRoot, baseline, archive);
            }
            else
            {
                hg.PackageManager.AddInstalledPackage(new JObject {
                    ["repository"] = package.Repository, ["package"] = package.Id,
                    ["version"] = package.Version, ["install_date"] = DateTime.UtcNow
                });
                state.RecordInstall(DataRoot, baseline);
                state.CleanupStandalone(DataRoot, baseline);
            }
            if (prior != null) PackagePathGuard.RemoveWorkspace(Utility.GetDataFolder(), prior);
        }
        catch
        {
            if (registering)
            {
                if (previous == null) File.Delete(registry);
                else File.WriteAllBytes(registry, previous);
            }
            foreach (var p in added)
                if (manager.ProgramGet(p.Address) == p) manager.ProgramRemove(p);
            foreach (var g in groups) hg.AutomationGroups.Remove(g);
            foreach (var (path, bytes) in binaries)
            {
                if (bytes == null) File.Delete(path);
                else File.WriteAllBytes(path, bytes);
            }
            foreach (var undo in restore) undo();
            if (added.Count > 0 || restore.Count > 0) hg.UpdateProgramsDatabase();
            if (groups.Count > 0) hg.UpdateGroupsDatabase("Automation");
            if (published)
            {
                File.Delete(Path.Combine(catalog, "original.zip"));
                File.Delete(Path.Combine(catalog, "widget.info"));
                File.Delete(Path.Combine(catalog, "programs.xml"));
                File.Delete(Path.Combine(catalog, "package.json"));
                Directory.Delete(catalog);
            }
            if (prior != null) Directory.Move(prior, catalog);
            throw;
        }
        finally { if (!published) PackagePathGuard.RemoveWorkspace(Utility.GetDataFolder(), temp); }
    }

    internal JObject DeletePackage(string root, string target, bool folder, string id, string confirmation)
    {
        lock (WidgetRepository.WriteGate)
        {
            var state = WidgetPackageIdentity.Load(DataRoot, target, folder);
            var record = state.Manifest(DataRoot, target, folder);
            if (record == null || state.Id != id || !Guid.TryParseExact(id, "D", out _))
                throw new InvalidDataException("Unknown package.");
            var files = WidgetArchive.Inventory(root, target, folder, out _);
            WidgetPackageIdentity.CheckOwnership(DataRoot, target, folder, files);
            var ids = state.Items.Values.Where(item => item.Selected).Select(item => item.Id).ToHashSet();
            var programs = Programs().Where(p => p.Address >= ProgramManager.USERSPACE_PROGRAMS_START &&
                p.PackageInfo?.Repository == WidgetPackageIdentity.Repository && p.PackageInfo.PackageId == id &&
                ids.Contains(p.PackageInfo.Id)).OrderBy(p => p.Address).ToArray();
            var review = new JObject {
                ["target"] = target, ["folder"] = folder, ["id"] = id, ["version"] = record["version"],
                ["files"] = new JArray(files),
                ["programs"] = new JArray(programs.Select(p => new JObject {
                    ["address"] = p.Address, ["id"] = p.PackageInfo.Id, ["name"] = p.Name,
                    ["checksum"] = PackageProgramExport.Checksum(p)
                }))
            };
            var key = new StringBuilder(review.ToString(Newtonsoft.Json.Formatting.None));
            foreach (var file in files)
                key.Append('|').Append(WidgetArchive.Digest(PackagePathGuard.Contained(root, file)));
            var token = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key.ToString())));
            if (confirmation == null)
            {
                review["confirmation"] = token;
                return review;
            }
            if (confirmation != token) throw new InvalidDataException("Package changed. Review again.");
            var catalog = PackagePathGuard.Contained(DataRoot, Path.Combine("packages", WidgetPackageIdentity.Repository, id));
            ValidateCatalog(catalog);
            var manager = hg.ProgramManager;
            var moved = new Stack<Action>();
            var backup = PackagePathGuard.CreateWorkspace(DataRoot);
            void Stage(string path)
            {
                var dest = Path.Combine(backup, moved.Count.ToString());
                if (File.Exists(path))
                {
                    File.Move(path, dest);
                    moved.Push(() => File.Move(dest, path));
                }
                else if (Directory.Exists(path))
                {
                    PackagePathGuard.NoLinksInTree(path);
                    Directory.Move(path, dest);
                    moved.Push(() => Directory.Move(dest, path));
                }
            }
            var active = programs.Where(p => p.IsEnabled).ToArray();
            var registry = PackageManager.PACKAGE_LIST_FILE;
            var saved = File.Exists(registry) ? File.ReadAllBytes(registry) : null;
            var modules = hg.VirtualModules.Where(m => programs.Any(p =>
                m.Address == p.Address.ToString() || m.ParentId == p.Address.ToString())).ToArray();
            try
            {
                foreach (var p in active) p.IsEnabled = false;
                foreach (var file in files) Stage(PackagePathGuard.Contained(root, file));
                if (folder && target.StartsWith("repository/", StringComparison.Ordinal) && target.Count(c => c == '/') == 1)
                    Stage(PackagePathGuard.Contained(root, target + "/" + WidgetRepository.Receipt));
                foreach (var file in WidgetPackageIdentity.Records(DataRoot, target, folder)) Stage(file);
                Stage(catalog);
                foreach (var p in programs)
                {
                    if (manager.ProgramGet(p.Address) != p) throw new InvalidDataException("Program changed.");
                    Stage(PackagePathGuard.Contained(DataRoot, "programs/" + p.Address));
                    Stage(Binary(p.Address));
                    Stage(Binary(p.Address) + ".pdb");
                    Stage(Path.ChangeExtension(Binary(p.Address), ".pdb"));
                    manager.ProgramRemove(p);
                }
                if (programs.Length > 0 && !hg.UpdateProgramsDatabase())
                    throw new IOException("Unable to persist automation.");
                if (saved != null) hg.PackageManager.RemoveInstalledPackage(WidgetPackageIdentity.Repository, id);
            }
            catch
            {
                foreach (var undo in moved) undo();
                if (saved != null) File.WriteAllBytes(registry, saved);
                foreach (var p in programs) if (manager.ProgramGet(p.Address) == null) manager.ProgramAdd(p);
                foreach (var module in modules) if (!hg.VirtualModules.Contains(module)) hg.VirtualModules.Add(module);
                foreach (var p in active) p.IsEnabled = true;
                if (programs.Length > 0) hg.UpdateProgramsDatabase();
                PackagePathGuard.RemoveWorkspace(DataRoot, backup);
                throw;
            }
            PackagePathGuard.RemoveWorkspace(DataRoot, backup);
            WidgetArchive.PruneEmpty(root, files, target);
            return new JObject { ["deleted"] = true };
        }
    }

    internal static void CompileChecked(HomeGenieService hg, ProgramBlock program)
    {
        var errors = hg.ProgramManager.ProgramCompile(program);
        if (errors?.Count > 0) throw new InvalidOperationException("Compilation failed: " +
            string.Join("; ", errors.Take(8).Select(e => e.ErrorMessage)));
        if (program.Type.ToLowerInvariant() is "csharp" or "visual" && !File.Exists(Binary(program.Address)))
            throw new IOException("Compiled assembly was not installed.");
    }
}

