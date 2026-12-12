using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using Newtonsoft.Json;

namespace HomeGenie.Service;

internal static class PortableLauncherUpdate
{
    internal const string WaitOption = "--finish-launcher-update";

    private static string[] Files(string runtime) => runtime.Split('-')[0] switch
    {
        "win" => ["README.txt", "HomeGenie.exe"],
        "linux" => ["README.txt", "start.sh", "install-desktop.sh", "install-service.sh",
            "launcher/run-server.sh", "launcher/homegenie.png", "launcher/desktop-launch.sh",
            "launcher/homegenie.service.in"],
        "osx" => ["README.txt", "start.command", "launcher/run-server.sh", "launcher/homegenie.png",
            "HomeGenie.app/Contents/Info.plist", "HomeGenie.app/Contents/MacOS/HomeGenie",
            "HomeGenie.app/Contents/Resources/HomeGenie.icns", "HomeGenie.app/Contents/Resources/launcher.js"],
        _ => []
    };

    // The previous server installed only the inner homegenie/ directory.
    // Its download journal and the outer files survive the restart.
    internal static void Run(string baseDirectory, Action<string> log, bool allowHelper = true)
    {
        try
        {
            var server = new DirectoryInfo(baseDirectory);
            if (server.Parent == null || !server.Name.Equals("homegenie", StringComparison.OrdinalIgnoreCase)) return;
            string root = server.Parent.FullName;
            string update = Path.Combine(server.FullName, "_update");
            string journal = Path.Combine(update, "download", "state.json");
            if (!File.Exists(journal)) return;

            // Keep the waiting apphost out of the tray's HomeGenie.exe server discovery.
            string helper = Path.Combine(server.FullName, "HomeGenie.LauncherUpdate.exe");
            if (OperatingSystem.IsWindows() && allowHelper && File.Exists(helper))
            {
                try { File.Delete(helper); }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return; }
            }
            string backup = Path.Combine(update, "HomeGenie.launcher.old");
            if (OperatingSystem.IsWindows() && File.Exists(backup))
            {
                if (!File.Exists(Path.Combine(root, "HomeGenie.exe")))
                    File.Move(backup, Path.Combine(root, "HomeGenie.exe"));
                else
                    File.Delete(backup);
            }

            string stage = Path.Combine(update, "files");
            string marker = Path.Combine(stage, ".launcher-installed");
            if (!Directory.Exists(stage) || File.Exists(marker)) return;
            var state = JsonConvert.DeserializeObject<ReleaseDownloadState>(File.ReadAllText(journal));
            if (state?.State != "installed" || state.Release?.Version == null || state.Files == null) return;
            var release = UpdateChecker.GetReleaseFile(Path.Combine(server.FullName, "release_info.xml"));
            if (release?.Runtime == null || release.Runtime != state.Release.Runtime ||
                release.Version?.TrimStart('v') != state.Release.Version.TrimStart('v')) return;

            foreach (string name in Files(release.Runtime))
            {
                if (!state.Files.TryGetValue(name.Replace('/', Path.DirectorySeparatorChar), out var hash)) continue;
                string source = PackagePathGuard.Contained(stage, name);
                string target = PackagePathGuard.Contained(root, name);
                try
                {
                    Install(source, target, hash, name == "HomeGenie.exe" ? backup : null);
                }
                catch (Exception e) when (allowHelper && OperatingSystem.IsWindows() && name == "HomeGenie.exe"
                    && e is IOException or UnauthorizedAccessException)
                {
                    if (!WaitForLauncher(target, helper)) throw;
                    log?.Invoke("Post-update: launcher replacement deferred until tray exit.");
                    return;
                }
            }
            File.WriteAllText(marker, state.ArchiveHash);
            log?.Invoke("Post-update: portable launcher files checked for " + release.Version);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException
            or JsonException or Win32Exception or InvalidOperationException)
        {
            log?.Invoke("Post-update: launcher update pending: " + e.Message);
        }
    }

    private static string Hash(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(stream));
    }

    private static void Install(string source, string target, string hash, string backup)
    {
        bool changed = !File.Exists(target) || Hash(target) != hash;
        string temp = target + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            if (changed)
            {
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                File.Copy(source, temp);
                if (Hash(temp) != hash) throw new InvalidDataException("Launcher file changed: " + source);
            }
            if (!OperatingSystem.IsWindows() && (target.EndsWith(".sh") || target.EndsWith(".command") ||
                target.EndsWith("/MacOS/HomeGenie")))
            {
                string script = changed ? temp : target;
                var mode = File.GetUnixFileMode(script);
                var executable = mode | UnixFileMode.UserExecute | UnixFileMode.GroupExecute | UnixFileMode.OtherExecute;
                if (mode != executable) File.SetUnixFileMode(script, executable);
            }
            if (!changed) return;
            if (OperatingSystem.IsWindows() && backup != null && File.Exists(target))
            {
                File.Move(target, backup);
                try { File.Move(temp, target); }
                catch { File.Move(backup, target); throw; }
            }
            else File.Move(temp, target, true);
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }

    private static bool WaitForLauncher(string target, string helperPath)
    {
        foreach (var process in Process.GetProcessesByName("HomeGenie"))
        {
            using (process)
            {
                try
                {
                    if (!string.Equals(process.MainModule?.FileName, target, StringComparison.OrdinalIgnoreCase)) continue;
                }
                catch (Exception e) when (e is Win32Exception or InvalidOperationException) { continue; }
                File.Copy(Path.Combine(Path.GetDirectoryName(helperPath), "HomeGenie.exe"), helperPath);
                using var helper = Process.Start(new ProcessStartInfo(helperPath)
                {
                    UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Path.GetDirectoryName(helperPath),
                    ArgumentList = { WaitOption, process.Id.ToString() }
                });
                return helper != null;
            }
        }
        return false;
    }

    internal static void Finish(int pid)
    {
        try
        {
            using var launcher = Process.GetProcessById(pid);
            launcher.WaitForExit();
        }
        catch (ArgumentException) { } // Already closed.
        // Windows may still be releasing the executable when the process signals exit.
        string result = null;
        for (int attempt = 0; attempt < 4; attempt++)
        {
            result = null;
            Run(AppContext.BaseDirectory, message => result = message, allowHelper: false);
            if (result == null || File.Exists(Path.Combine(AppContext.BaseDirectory, "_update/files/.launcher-installed"))) break;
            System.Threading.Thread.Sleep(250);
        }
        if (result == null) return;
        try { File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "_update", "launcher.log"), result); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Console.Error.WriteLine(result); }
    }
}
