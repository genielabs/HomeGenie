using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Xml;
using System.Xml.Serialization;
using HomeGenie.Automation;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

/// <summary>Build native HG package entries without enrolling the source programs in a package.</summary>
internal static class PackageProgramExport
{
    // Standard package creation commits these fields. Widget export applies them only to new blocks.
    internal static void Assign(ProgramBlock program, PackageData package, PackageDataItem item)
    {
        var info = program.PackageInfo;
        info.Repository = package.Repository;
        info.PackageId = package.Id;
        info.PackageVersion = package.Version;
        info.Id ??= item.Id;
        info.Version = item.Version;
        info.Required = item.Required;
        item.Checksum = info.Checksum = Checksum(program);
    }

    internal static string Checksum(ProgramBlock program) => Utility.GetObjectChecksum(new
    {
        setup = program.ScriptSetup, source = program.ScriptSource,
        context = program.ScriptContext, data = program.Data
    });

    internal static Dictionary<string, byte[]> Build(JToken selection, JObject metadata, Func<int, ProgramBlock> resolve,
        WidgetPackageIdentity identity = null, Action<PackageData, List<ProgramBlock>> prepared = null)
    {
        if (selection == null) return null;
        if (selection is not JObject automation || automation["programs"] is not JArray items)
            throw new InvalidDataException("Invalid program selection.");
        if (items.Count == 0) return null;

        static string Identifier(JToken token)
        {
            if (token?.Type != JTokenType.String) throw new InvalidDataException("Missing package identifier.");
            var value = PackagePathGuard.Segment(((string)token).Trim());
            if (Encoding.UTF8.GetByteCount(value) > 255) throw new InvalidDataException("Package identifier too long.");
            return value;
        }

        var version = Identifier(metadata?["version"]);
        string widgetId = metadata["id"]?.Type == JTokenType.String ? ((string)metadata["id"]).Trim() : "";
        if (widgetId.Length == 0 && metadata["path"]?.Type == JTokenType.String)
            widgetId = ((string)metadata["path"]).Trim();
        if (widgetId.Length == 0 || widgetId.Length > 1024) throw new InvalidDataException("Missing or invalid widget ID.");
        identity ??= new WidgetPackageIdentity();
        var package = new PackageData {
            Repository = WidgetPackageIdentity.Repository, Id = identity.Id, Version = version,
            Description = metadata["name"]?.Type == JTokenType.String ? (string)metadata["name"] : "",
            Programs = new(), Modules = new(), Groups = new(), Schedules = new()
        };
        var programs = new List<ProgramBlock>();
        var addresses = new HashSet<int>();
        var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var token in items)
        {
            if (token is not JObject entry || entry["address"]?.Type != JTokenType.Integer ||
                !int.TryParse(entry["address"].ToString(), out int address) || address < ProgramManager.USERSPACE_PROGRAMS_START ||
                !addresses.Add(address))
                throw new InvalidDataException("Invalid or duplicate program selection.");
            var source = resolve(address);
            if (source == null || source.Address != address ||
                string.Equals(source.Type, "arduino", StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Missing or unsupported program.");
            var key = identity.Include(source);
            if (!ids.Add(key)) throw new InvalidDataException("Duplicate program identity.");
            // Never deserialize a live IsEnabled setter. Do not copy runtime errors, module options or features.
            var copy = new ProgramBlock {
                Address = address, Name = source.Name, Description = source.Description, Group = source.Group,
                Type = source.Type, Domain = source.Domain, Cloneable = source.Cloneable,
                AutoRestartEnabled = source.AutoRestartEnabled,
                ScriptSetup = source.ScriptSetup, ScriptSource = source.ScriptSource,
                ScriptContext = source.ScriptContext, Data = source.Data
            };
            var item = new PackageDataItem {
                Repository = package.Repository, PackageId = package.Id, PackageVersion = version,
                Hid = address.ToString(CultureInfo.InvariantCulture), Id = key, Version = version
            };
            Assign(copy, package, item);
            programs.Add(copy);
            package.Programs.Add(item);
        }

        prepared?.Invoke(package, programs);
        return Serialize(package, programs);
    }

    internal static Dictionary<string, byte[]> Serialize(PackageData package, List<ProgramBlock> programs)
    {
        using var buffer = new MemoryStream();
        // Preserve CR/LF in sources: XML newline normalization must not change program checksums.
        using (var writer = XmlWriter.Create(buffer, new XmlWriterSettings {
            Encoding = new UTF8Encoding(false), NewLineHandling = NewLineHandling.Entitize
        }))
            new XmlSerializer(typeof(List<ProgramBlock>)).Serialize(writer, programs);
        return new Dictionary<string, byte[]> {
            ["package.json"] = Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(package)),
            ["programs.xml"] = buffer.ToArray()
        };
    }
}
