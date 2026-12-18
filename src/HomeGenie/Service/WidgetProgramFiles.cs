using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using HomeGenie.Automation;
using Newtonsoft.Json.Linq;

namespace HomeGenie.Service;

// ZIP paths use the source PID. Version comparisons use stable program IDs instead.
internal static class WidgetProgramFiles
{
    private static readonly string[] Distributed = { "program.i18n.json" };
    private static string Prefix(int pid) => "programs/" + pid.ToString(CultureInfo.InvariantCulture) + "/";
    internal static bool Reserved(string path) =>
        path.Equals("programs", StringComparison.OrdinalIgnoreCase) ||
        path.StartsWith("programs/", StringComparison.OrdinalIgnoreCase);

    internal static void CheckWidgetPath(string path)
    {
        if (Reserved(path)) throw new InvalidDataException("The programs folder is reserved.");
    }

    private static byte[] Read(string path)
    {
        if (new FileInfo(path).Length > WidgetCatalog.TranslationCatalogMaxBytes)
            throw new InvalidDataException("Program translation catalog too large.");
        var bytes = File.ReadAllBytes(path);
        string text;
        try { text = new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF'); }
        catch (DecoderFallbackException e) { throw new InvalidDataException("Invalid translation encoding.", e); }
        if (!WidgetCatalog.IsTranslationCatalog(text))
            throw new InvalidDataException("Invalid program translations.");
        return bytes;
    }

    private static IEnumerable<(string name, string path)> Local(string root, int address)
    {
        foreach (var name in Distributed)
        {
            var path = PackagePathGuard.Contained(root, Prefix(address) + name);
            if (File.Exists(path)) yield return (name, path);
        }
    }

    internal static JObject Export(string root, IEnumerable<ProgramBlock> programs, Dictionary<string, byte[]> package)
    {
        var hashes = new JObject();
        long remaining = WidgetArchive.MaxBytes;
        foreach (var p in programs)
        foreach (var (name, path) in Local(root, p.Address))
        {
            var bytes = Read(path);
            if ((remaining -= bytes.Length) < 0) throw new InvalidDataException("Program data too large.");
            package.Add(Prefix(p.Address) + name, bytes);
            hashes[p.PackageInfo.Id + "/" + name] = Convert.ToHexString(SHA256.HashData(bytes));
        }
        return hashes;
    }

    internal static bool Modified(string root, int address, string id, JObject hashes)
    {
        var current = Local(root, address).ToArray();
        return current.Length != (hashes?.Properties().Count(p => p.Name.StartsWith(id + "/", StringComparison.Ordinal)) ?? 0)
            || current.Any(file => WidgetArchive.Digest(file.path) != (string)hashes?[id + "/" + file.name]);
    }

    internal sealed record Resource(string Name, string Source, string Hash, string Previous);

    internal static void Inspect(string stage, string root, string[] paths, JObject inventory,
        WidgetProgramImport.Choice[] choices, List<string> conflicts, HashSet<string> unchanged, StringBuilder snapshot)
    {
        if ((inventory?.Count ?? 0) != paths.Length)
            throw new InvalidDataException("Incomplete program file inventory.");
        if (paths.Length == 0) return;
        if (choices == null || root == null) throw new InvalidDataException("Missing program package.");
        var allowed = choices.SelectMany(c => Distributed.Select(name => (choice: c, name)))
            .ToDictionary(item => Prefix(item.choice.address) + item.name, StringComparer.Ordinal);
        foreach (var path in paths)
        {
            if (!allowed.TryGetValue(path, out var item))
                throw new InvalidDataException("Unexpected file or unknown program address.");
            var choice = item.choice;
            var source = PackagePathGuard.Contained(stage, path);
            var hash = Convert.ToHexString(SHA256.HashData(Read(source)));
            var key = choice.id + "/" + item.name;
            if (inventory[key]?.Type != JTokenType.String || (string)inventory[key] != hash)
                throw new InvalidDataException("Program file checksum mismatch.");
            string previous = null;
            if (choice.localAddress is int pid)
            {
                var dest = PackagePathGuard.Contained(root, Prefix(pid) + item.name);
                if (Directory.Exists(dest)) throw new InvalidDataException("Program file occupied by a directory.");
                if (File.Exists(dest))
                {
                    previous = WidgetArchive.Digest(dest);
                    if (previous == hash) unchanged.Add(path);
                    else conflicts.Add(path);
                }
            }
            snapshot.Append('\n').Append(path).Append(':').Append(previous);
            choice.Resources.Add(new Resource(item.name, source, hash, previous));
        }
    }

    internal static void Install(string root, int address, WidgetProgramImport.Choice choice, Stack<Action> restore)
    {
        foreach (var file in choice.Resources)
        {
            var dest = PackagePathGuard.Contained(root, Prefix(address) + file.Name);
            var previous = File.Exists(dest) ? WidgetArchive.Digest(dest) : null;
            if (previous != file.Previous) throw new InvalidDataException("Program file changed after review.");
            if (previous == file.Hash) continue;

            var folder = Path.GetDirectoryName(dest)!;
            var created = !Directory.Exists(folder);
            Directory.CreateDirectory(folder);
            if (created) restore.Push(() => {
                if (Directory.Exists(folder) && !Directory.EnumerateFileSystemEntries(folder).Any()) Directory.Delete(folder);
            });
            var backup = file.Source + ".previous";
            if (previous != null) File.Copy(dest, backup);
            var temp = Path.Combine(folder, "." + Guid.NewGuid().ToString("N"));
            try
            {
                File.Copy(file.Source, temp);
                File.Move(temp, dest, previous != null);
            }
            finally { File.Delete(temp); }
            restore.Push(() => {
                if (previous == null) File.Delete(dest);
                else File.Copy(backup, dest, true);
            });
        }
    }
}
