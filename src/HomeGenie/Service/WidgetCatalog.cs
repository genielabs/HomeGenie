using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using Esprima;
using Esprima.Ast;

namespace HomeGenie.Service;

/// <summary>Reads declarative widget capabilities without executing controller code.</summary>
public static class WidgetCatalog
{
    internal static string CreateModule(string widgetRoot, string component)
    {
        return File.ReadAllText(Path.Combine(widgetRoot, ".template.module.js"))
            .Replace("{{CustomId}}", component.Replace('/', '-'))
            .Replace("{{WidgetName}}", Path.GetFileName(component));
    }

    internal const int TranslationCatalogMaxBytes = 512 * 1024;

    // MIG currently serves JSON files as HTML. Preserve literal text while preventing
    // a directly opened catalog from being interpreted as HTML markup.
    internal static string EscapeTranslationCatalogMarkup(string source) => source?.Replace("<", "\\u003c");

    internal static bool IsTranslationCatalog(string source)
    {
        if (string.IsNullOrWhiteSpace(source) || Encoding.UTF8.GetByteCount(source) > TranslationCatalogMaxBytes)
            return false;
        try
        {
            using var document = JsonDocument.Parse(source);
            return document.RootElement.ValueKind == JsonValueKind.Object &&
                document.RootElement.EnumerateObject().All(locale =>
                    !string.IsNullOrWhiteSpace(locale.Name) && locale.Value.ValueKind == JsonValueKind.Object &&
                    locale.Value.EnumerateObject().All(message =>
                        !string.IsNullOrWhiteSpace(message.Name) && message.Value.ValueKind == JsonValueKind.String));
        }
        catch (JsonException) { return false; }
    }

    static ObjectExpression ControllerSettings(string source)
    {
        try
        {
            var controllers = new JavaScriptParser().ParseScript(source).Body.OfType<ClassDeclaration>()
                .Where(c => c.SuperClass is Identifier { Name: "ControllerInstance" }).ToArray();
            if (controllers.Length != 1) return null;
            var field = controllers[0].Body.Body.OfType<PropertyDefinition>()
                .LastOrDefault(p => !p.Static && !p.Computed && Key(p.Key) == "settings");
            return PlainObject(field?.Value);
        }
        catch (ParserException) { return null; }
    }

    static ObjectExpression PlainObject(Node node) => node is ObjectExpression obj &&
        obj.Properties.All(p => p is Property { Computed: false }) ? obj : null;

    static Node Value(ObjectExpression obj, string key) =>
        obj?.Properties.OfType<Property>().LastOrDefault(p => Key(p.Key) == key)?.Value;

    // Dashboard-only widgets keep their legacy classification in archives and older clients.
    public static bool IsDashboard(string source) => DashboardMode(source) == DashboardKind.Exclusive;

    enum DashboardKind { None, Exclusive, Hybrid }

    static DashboardKind DashboardMode(string source)
    {
        var settings = ControllerSettings(source);
        if (Value(settings, "defaultSize") is Literal { Value: "dashboard" }) return DashboardKind.Exclusive;
        return Value(settings, "dashboard") is Literal { Value: true } ? DashboardKind.Hybrid : DashboardKind.None;
    }

    static Dictionary<string, string> StringFields(Node value)
    {
        var obj = PlainObject(value);
        if (obj == null) return null;
        var fields = new Dictionary<string, string>();
        foreach (var field in obj.Properties.OfType<Property>())
        {
            if (field.Value is not Literal { Value: string text }) return null;
            var key = Key(field.Key);
            if (key != null) fields[key] = text;
        }
        return fields;
    }

    public static Dictionary<string, Dictionary<string, string>> ReadBoundModules(string source) =>
        ReadBoundModules(source, out _);

    public static Dictionary<string, Dictionary<string, string>> ReadBoundModules(string source, out Dictionary<string, string> moduleSelect)
    {
        var settings = ControllerSettings(source);
        moduleSelect = StringFields(Value(settings, "moduleSelect"));
        var result = new Dictionary<string, Dictionary<string, string>>();
        var roles = PlainObject(Value(settings, "boundModules"));
        if (roles == null) return result;
        foreach (var role in roles.Properties.OfType<Property>())
        {
            var name = Key(role.Key);
            if (string.IsNullOrEmpty(name)) continue;
            result.Remove(name);
            var fields = StringFields(role.Value);
            if (fields != null && fields.TryGetValue("label", out var label) && !string.IsNullOrWhiteSpace(label))
                result[name] = fields;
        }
        return result;
    }

    static string Key(Node node) => node is Identifier identifier ? identifier.Name :
        node is Literal { Value: string text } ? text : null;

    // A complete component owns the directory with its exact base name.
    // Skip that subtree during discovery, while keeping direct component URLs usable.
    internal static IEnumerable<string> ListWidgets(string root)
    {
        if (!Directory.Exists(root)) yield break;
        var options = new EnumerationOptions { IgnoreInaccessible = true,
            AttributesToSkip = FileAttributes.ReparsePoint };
        var pending = new Stack<string>();
        pending.Push(root);
        while (pending.Count > 0)
        {
            var folder = pending.Pop();
            foreach (var file in Directory.EnumerateFiles(folder, "*.html", options))
            {
                if (Path.GetFileName(file).StartsWith(".template.", StringComparison.Ordinal)) continue;
                yield return Path.GetRelativePath(root, file)[..^5].Replace(Path.DirectorySeparatorChar, '/');
            }
            foreach (var dir in Directory.EnumerateDirectories(folder, "*", options))
                if (!(File.Exists(dir + ".html") && File.Exists(dir + ".css") && File.Exists(dir + ".js")))
                    pending.Push(dir);
        }
    }

    public static string[] ListDashboardWidgets(string root) => ListDashboardWidgets(root, out _);

    public static string[] ListDashboardWidgets(string root, out List<string> hybrids)
    {
        hybrids = new List<string>();
        if (!Directory.Exists(root)) return Array.Empty<string>();
        var result = new List<string>();
        foreach (var id in ListWidgets(root))
        {
            try
            {
                PackagePathGuard.Contained(root, id + ".html");
                string controller = PackagePathGuard.Contained(root, id + ".js");
                if (!File.Exists(controller) || new FileInfo(controller).Length > 1024 * 1024) continue;
                switch (DashboardMode(File.ReadAllText(controller)))
                {
                    case DashboardKind.Exclusive: result.Add(id); break;
                    case DashboardKind.Hybrid: hybrids.Add(id); break;
                }
            }
            catch (IOException) { } // A widget can be concurrently saved, removed or inaccessible.
            catch (UnauthorizedAccessException) { }
        }
        hybrids.Sort(StringComparer.Ordinal);
        return result.OrderBy(id => id, StringComparer.Ordinal).ToArray();
    }
}
