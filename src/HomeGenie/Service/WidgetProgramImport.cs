using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Xml;
using System.Xml.Linq;
using HomeGenie.Automation;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

internal interface IWidgetProgramStore
{
    string DataRoot { get; }
    ProgramBlock[] Programs();

    void Install(PackageData package, List<ProgramBlock> programs, WidgetProgramImport.Choice[] choices, JObject manifest, JObject baseline, string archive);
}

// Only the optional native pair at the ZIP root participates. Never execute Setup to discover dependencies.
internal sealed class WidgetProgramImport
{
    internal sealed record Choice(int address, string name, string group, string type, string description,
        string id, string version, string status, int? localAddress, string localChecksum, bool enabled)
    {
        // Staging paths stay private. The review token covers file hashes separately.
        internal List<WidgetProgramFiles.Resource> Resources { get; } = new();
    }

    internal sealed record Installed(int address, string name, string packageId, string id, string checksum, bool enabled);
    internal Installed[] InstalledPrograms { get; private set; }

    private readonly PackageData package;
    private readonly JObject manifest;
    private readonly List<ProgramBlock> programs = new();
    private WidgetProgramImport(PackageData package, JObject manifest)
    {
        this.package = package;
        this.manifest = manifest;
    }

    internal static WidgetProgramImport Read(string stage, JObject manifest)
    {
        if ((int?)manifest["schemaVersion"] != 1 || string.IsNullOrEmpty((string)manifest["path"]))
            throw new InvalidDataException("A mixed ZIP requires a widget entry point.");
        var json = WidgetArchive.ReadInfo(Path.Combine(stage, "package.json"));
        var data = json.ToObject<PackageData>();
        if (data?.Repository is not ("user" or WidgetPackageIdentity.Repository) || data.Programs == null || data.Programs.Count == 0 ||
            data.Modules?.Count > 0 || data.Groups?.Count > 0 || data.Schedules?.Count > 0 ||
            data.Version != (string)manifest["version"])
            throw new InvalidDataException("Unsupported widget package.");
        PackagePathGuard.Segment(data.Id);
        PackagePathGuard.Segment(data.Version);

        using var reader = XmlReader.Create(Path.Combine(stage, "programs.xml"), new XmlReaderSettings {
            DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null
        });
        var root = XDocument.Load(reader, LoadOptions.PreserveWhitespace).Root;
        if (root?.Name != "ArrayOfProgramBlock" || root.Elements().Count() != data.Programs.Count)
            throw new InvalidDataException("Invalid program inventory.");
        var blocks = new Dictionary<string, XElement>();
        foreach (var block in root.Elements())
        {
            if (block.Name != "ProgramBlock" || block.Elements().GroupBy(e => e.Name).Any(g => g.Count() != 1) ||
                block.Element("PackageInfo") is not XElement info ||
                info.Elements().GroupBy(e => e.Name).Any(g => g.Count() != 1) ||
                !blocks.TryAdd((string)block.Element("Address") ?? "", block))
                throw new InvalidDataException("Invalid program record.");
        }

        data.Groups = new();
        data.Modules = new();
        data.Schedules = new();
        var bundle = new WidgetProgramImport(data, manifest);
        var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in data.Programs)
        {
            if (item == null || item.Repository != data.Repository || item.PackageId != data.Id ||
                item.PackageVersion != data.Version || item.Version != data.Version || item.Required ||
                !ids.Add(PackagePathGuard.Segment(item.Id)) ||
                !int.TryParse(item.Hid, NumberStyles.None, CultureInfo.InvariantCulture, out var address) ||
                address < ProgramManager.USERSPACE_PROGRAMS_START || address == int.MaxValue || address.ToString(CultureInfo.InvariantCulture) != item.Hid ||
                !blocks.Remove(item.Hid, out var block))
                throw new InvalidDataException("Missing, duplicate or unsupported program.");
            string Field(string name) => (string)block.Element(name);
            var info = block.Element("PackageInfo")!;
            if ((string)info.Element("Repository") != item.Repository || (string)info.Element("PackageId") != item.PackageId ||
                (string)info.Element("Id") != item.Id || (string)info.Element("PackageVersion") != item.PackageVersion ||
                (string)info.Element("Version") != item.Version || (string)info.Element("Checksum") != item.Checksum ||
                (string)info.Element("Required") != "false" || string.IsNullOrWhiteSpace(Field("Name")) ||
                Field("Type")?.ToLowerInvariant() is not ("javascript" or "csharp" or "visual" or "python" or "wizard"))
                throw new InvalidDataException("Program identity or type mismatch.");

            // Read only source fields. Never bind IsEnabled, runtime state, features or configuration from XML.
            var p = new ProgramBlock {
                Address = address, Name = Field("Name"), Description = Field("Description"), Group = Field("Group"),
                Type = Field("Type"), ScriptSetup = Field("ScriptSetup"), ScriptSource = Field("ScriptSource"),
                ScriptContext = Field("ScriptContext"), Data = Field("Data"),
                Cloneable = Field("Cloneable") == "true", AutoRestartEnabled = Field("AutoRestartEnabled") == "true"
            };
            if (PackageProgramExport.Checksum(p) != item.Checksum)
                throw new InvalidDataException("Program checksum mismatch.");
            item.Installed = false;
            PackageProgramExport.Assign(p, data, item);
            bundle.programs.Add(p);
        }
        if (data.Repository == "user")
        {
            // Migrate pilot ZIPs without ever accepting the archive's repository as a destination.
            static string LegacyGuid(string value) => new Guid(System.Security.Cryptography.SHA256.HashData(
                System.Text.Encoding.UTF8.GetBytes(value)).AsSpan(0, 16)).ToString("D");
            data.Repository = WidgetPackageIdentity.Repository;
            data.Id = LegacyGuid("widget/" + data.Id);
            foreach (var p in bundle.programs)
            {
                var item = data.Programs.Single(i => i.Id == p.PackageInfo.Id);
                item.Repository = data.Repository;
                item.PackageId = data.Id;
                item.Id = LegacyGuid(data.Id + "/" + item.Id);
                p.PackageInfo.Id = item.Id;
                PackageProgramExport.Assign(p, data, item);
            }
        }
        if (!Guid.TryParseExact(data.Id, "D", out _) || data.Programs.Any(i => !Guid.TryParseExact(i.Id, "D", out _)))
            throw new InvalidDataException("Widget packages require GUIDs.");
        return bundle;
    }

    internal Choice[] Review(IWidgetProgramStore store)
    {
        var existing = store.Programs();
        return programs.Select(p =>
        {
            var match = existing.Where(other => other.PackageInfo?.Repository == package.Repository &&
                other.PackageInfo.PackageId == package.Id && other.PackageInfo.Id == p.PackageInfo.Id).ToArray();
            if (match.Length > 1 || match.Any(m => m.Address < ProgramManager.USERSPACE_PROGRAMS_START))
                throw new InvalidDataException("Ambiguous installed widget program.");
            var local = match.SingleOrDefault();
            // An unowned, identical author copy may be linked after explicit confirmation only.
            if (local == null)
            {
                var same = existing.Where(o => o.Address >= ProgramManager.USERSPACE_PROGRAMS_START &&
                    string.IsNullOrEmpty(o.PackageInfo?.PackageId) && o.Name == p.Name && o.Group == p.Group &&
                    o.Type == p.Type && PackageProgramExport.Checksum(o) == p.PackageInfo.Checksum).Take(2).ToArray();
                if (same.Length == 1) local = same[0];
            }
            string checksum = local == null ? null : PackageProgramExport.Checksum(local);
            string status = local == null ? "new" :
                checksum == p.PackageInfo.Checksum && p.Type == local.Type ? "same" :
                checksum == local.PackageInfo.Checksum ? "replace" : "modified";
            return new Choice(p.Address, p.Name, p.Group, p.Type, p.Description, p.PackageInfo.Id, p.PackageInfo.Version,
                status, local?.Address, checksum, local?.IsEnabled == true);
        }).ToArray();
    }

    internal Action Select(IWidgetProgramStore store, Choice[] choices, string selection, JObject baseline, string archive)
    {
        if (selection != "all" || choices.Where(c => c.localAddress.HasValue)
            .GroupBy(c => c.localAddress).Any(g => g.Count() > 1))
            throw new InvalidDataException("Confirm the complete widget package.");
        return () =>
        {
            store.Install(package, programs, choices, manifest, baseline, archive);
            InstalledPrograms = programs.Select(p => new Installed(p.Address, p.Name, package.Id,
                p.PackageInfo.Id, p.PackageInfo.Checksum, choices.Single(c => c.id == p.PackageInfo.Id) is
                    { status: "same", enabled: true })).ToArray();
        };
    }
}
