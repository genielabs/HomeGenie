using System;
using System.Collections.Generic;
using System.Linq;
using HomeGenie.Automation;
using HomeGenie.Data;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

/// <summary>Read-only views over existing module/feature metadata; never initializes module fields.</summary>
public static class ModuleDiscovery
{
    public static bool Applies(ProgramFeature feature, Module module, IEnumerable<string> implemented = null)
    {
        if (feature == null || module == null) return false;
        var declared = implemented?.ToArray() ?? Array.Empty<string>();
        if (declared.Length > 0) return declared.Any(pattern => Utility.MatchValues(pattern, feature.Property));
        bool matches = Utility.MatchValues(feature.ForDomains ?? "", module.Domain ?? "");
        string types = feature.ForTypes ?? "", properties = null, expected = null;
        int colon = types.IndexOf(':'), equals = types.IndexOf('=');
        if (equals > colon) { expected = types.Substring(equals + 1); types = types.Substring(0, equals); }
        if (colon >= 0) { properties = types.Substring(colon + 1).Trim(); types = types.Substring(0, colon).Trim(); }
        matches &= Utility.MatchValues(types, module.DeviceType.ToString());
        if (properties != null) {
            var property = module.Properties.ToArray().FirstOrDefault(p => Utility.MatchValues(properties, p.Name));
            matches &= property != null && (expected == null || Utility.MatchValues(expected, property.Value ?? ""));
        }
        return matches;
    }

    public static string[] ImplementedFeatures(Module module, IEnumerable<VirtualModule> virtualModules)
    {
        string parent = module.Properties.ToArray().FirstOrDefault(p => p.Name == Constants.Properties.VirtualModuleParentId)?.Value;
        if (parent == null) return Array.Empty<string>();
        var declared = virtualModules?.FirstOrDefault(v => v.ParentId == parent && v.Domain == module.Domain && v.Address == module.Address);
        return declared?.ImplementFeatures?.ToArray() ?? Array.Empty<string>();
    }

    private static void Page(int offset, int limit)
    { if (offset < 0 || limit < 1 || limit > 200) throw new ArgumentException("Use offset >= 0 and limit between 1 and 200."); }

    private static JObject Owner(ProgramBlock p) => new() {
        ["id"] = p.Address.ToString(), ["name"] = p.Name ?? "", ["enabled"] = p.IsEnabled
    };
    private static JObject Feature(ProgramBlock p, ProgramFeature f) => new() {
        ["property"] = f.Property, ["description"] = f.Description ?? "", ["fieldType"] = f.FieldType ?? "",
        ["program"] = Owner(p), ["appliesTo"] = new JObject { ["domains"] = f.ForDomains ?? "", ["types"] = f.ForTypes ?? "" }
    };

    public static JObject Features(IEnumerable<ProgramBlock> programs, Module module = null,
        IEnumerable<string> implemented = null, int? programId = null, string query = null,
        string property = null, int offset = 0, int limit = 50, bool includeDisabled = false)
    {
        Page(offset, limit);
        var rows = new List<JObject>();
        foreach (var p in programs.ToArray().OrderBy(p => p.Address)) {
            if ((!includeDisabled && !p.IsEnabled) || programId.HasValue && p.Address != programId.Value) continue;
            foreach (var f in (p.Features?.ToArray() ?? Array.Empty<ProgramFeature>()).OrderBy(f => f.Property, StringComparer.Ordinal)) {
                if (string.IsNullOrWhiteSpace(f.FieldType)) continue;
                if (module != null && (!p.IsEnabled || !Applies(f, module, implemented))) continue;
                if (property != null && f.Property != property) continue;
                if (!string.IsNullOrWhiteSpace(query) && !(p.Name + " " + f.Property + " " + f.Description).Contains(query, StringComparison.OrdinalIgnoreCase)) continue;
                rows.Add(Feature(p, f));
            }
        }
        return new JObject { ["version"] = 1, ["total"] = rows.Count, ["offset"] = offset, ["limit"] = limit,
            ["nextOffset"] = offset + limit < rows.Count ? offset + limit : (int?)null,
            ["items"] = new JArray(rows.Skip(offset).Take(limit)) };
    }

    public static JObject ProgramFeatures(IEnumerable<ProgramBlock> programs, string body, int? programId = null, string property = null)
    {
        var filter = string.IsNullOrWhiteSpace(body) ? new JObject() : JObject.Parse(body);
        if (filter.Properties().Any(p => !new[] { "programId", "query", "offset", "limit", "includeDisabled" }.Contains(p.Name)))
            throw new ArgumentException("Unknown feature filter.");
        if (programId.HasValue && filter["programId"] != null && (int)filter["programId"] != programId.Value)
            throw new ArgumentException("Conflicting program ID.");
        int? id = programId ?? (int?)filter["programId"];
        var all = programs.ToArray();
        if (id.HasValue && !all.Any(p => p.Address == id.Value)) throw new ArgumentException("Unknown program.");
        var result = Features(all, programId:id, property:property, query:(string)filter["query"],
            offset:(int?)filter["offset"] ?? 0, limit:(int?)filter["limit"] ?? 50, includeDisabled:programId.HasValue || ((bool?)filter["includeDisabled"] ?? false));
        if (property != null && (int)result["total"] == 0) throw new ArgumentException("Unknown feature.");
        return result;
    }

    internal static bool IsPassword(string type) =>
        string.Equals(type?.Split(':')[0].Trim(), "password", StringComparison.OrdinalIgnoreCase);

    // Some parameters predate the feature that declares their type. Carry that
    // declaration to clients without changing the module or its update time.
    public static ProgramFeature[] PasswordFeatures(IEnumerable<ProgramBlock> programs) =>
        programs.SelectMany(p => p.Features?.ToArray() ?? Array.Empty<ProgramFeature>())
            .Where(f => IsPassword(f.FieldType)).ToArray();

    public static string ModuleJson(Module module, ProgramFeature[] passwords, IEnumerable<VirtualModule> virtualModules)
    {
        if (passwords.Length == 0) return Utility.Module2Json(module, false);
        var fields = module.Properties.ToArray();
        var missing = passwords.Where(f => fields.Any(p => p.Name == f.Property && !IsPassword(p.FieldType))).ToArray();
        if (missing.Length == 0) return Utility.Module2Json(module, false);
        var implemented = ImplementedFeatures(module, virtualModules);
        var data = JObject.FromObject(module.Clone());
        foreach (var feature in missing.Where(f => Applies(f, module, implemented)))
            foreach (var row in data["Properties"].Where(p => (string)p["Name"] == feature.Property))
                row["FieldType"] = feature.FieldType;
        return data.ToString();
    }
}
