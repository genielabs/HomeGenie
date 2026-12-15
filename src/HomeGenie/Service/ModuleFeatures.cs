using System;
using System.Collections.Generic;
using System.Linq;
using HomeGenie.Automation;
using HomeGenie.Data;

namespace HomeGenie.Service;

internal static class ModuleFeatures
{
    // Resolve only the requested key for scripts. The options dialog requests all keys.
    internal static IEnumerable<(ProgramBlock Program, ProgramFeature Feature, ModuleParameter Parameter)> Ensure(
        Module module, IEnumerable<ProgramBlock> programs, IEnumerable<VirtualModule> virtualModules, string key = null)
    {
        var declarations = Applicable(module, programs, virtualModules, key).ToArray();
        if (declarations.Length == 0) yield break;
        // Keep the original display order. A shared key has one owner, with
        // password declarations taking precedence regardless of program order.
        var parameters = new Dictionary<string, ModuleParameter>();
        foreach (var group in declarations.GroupBy(d => d.Feature.Property))
        {
            var owner = group.FirstOrDefault(d => ModuleDiscovery.IsPassword(d.Feature.FieldType), group.First());
            parameters[group.Key] = EnsureParameter(module, owner.Program.Address, owner.Feature);
        }
        foreach (var item in declarations)
            yield return (item.Program, item.Feature, parameters[item.Feature.Property]);
    }

    private static IEnumerable<(ProgramBlock Program, ProgramFeature Feature)> Applicable(
        Module module, IEnumerable<ProgramBlock> programs, IEnumerable<VirtualModule> virtualModules, string key)
    {
        string[] implemented = null;
        foreach (var program in programs)
        {
            if (!program.IsEnabled || program.Features == null || program.Features.Count == 0) continue;
            foreach (var feature in program.Features.ToArray())
            {
                if (string.IsNullOrEmpty(feature?.Property) || (key != null && feature.Property != key)) continue;
                implemented ??= ModuleDiscovery.ImplementedFeatures(module, virtualModules);
                if (ModuleDiscovery.Applies(feature, module, implemented))
                    yield return (program, feature);
            }
        }
    }

    private static ModuleParameter EnsureParameter(Module module, int ownerId, ProgramFeature feature)
    {
        lock (module.Properties.LockObject)
        {
            var parameter = Utility.ModuleParameterGet(module, feature.Property);
            if (parameter == null)
            {
                var type = (feature.FieldType ?? "").Split(':');
                var initial = type.Length > 1 && type[0] == "slider"
                    ? (type.Length > 4 ? type[4] : type[1]) : "";
                parameter = new ModuleParameter { Name = feature.Property, Value = initial };
                SetMetadata(parameter, ownerId, feature);
                module.Properties.Add(parameter);
            }
            else
            {
                SetMetadata(parameter, ownerId, feature);
            }
            return parameter;
        }
    }

    private static void SetMetadata(ModuleParameter parameter, int ownerId, ProgramFeature feature)
    {
        parameter.ParentId = ownerId;
        parameter.Description = feature.Description;
        parameter.FieldType = feature.FieldType;
    }
}
