using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using HomeGenie;

namespace HomeGenieLauncher;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        string directory = Path.Combine(AppContext.BaseDirectory, "homegenie");
        string name = WindowsLauncherControl.Name(directory, "Launcher");
        using var mutex = new Mutex(true, name, out bool first);
        using var open = new EventWaitHandle(false, EventResetMode.AutoReset, name + ".Open");
        if (!first) { open.Set(); return; }
        try
        {
            if (!File.Exists(Path.Combine(directory, "HomeGenie.exe")))
                throw new FileNotFoundException("Place this launcher beside the homegenie folder containing HomeGenie.exe.");
            using var context = new LauncherApplication(directory, open);
            Application.Run(context);
        }
        catch (Exception ex)
        {
            MessageBox.Show(ex.Message, "HomeGenie", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        finally { mutex.ReleaseMutex(); }
    }
}

internal sealed class LauncherApplication : ApplicationContext
{
    private readonly string directory;
    private readonly EventWaitHandle openSignal;
    private readonly NotifyIcon tray;
    private readonly ContextMenuStrip menu = new();
    private readonly ToolStripMenuItem status;
    private readonly ToolStripMenuItem open;
    private readonly ToolStripMenuItem start;
    private readonly ToolStripMenuItem restart;
    private readonly ToolStripMenuItem exit;
    private readonly System.Windows.Forms.Timer timer = new() { Interval = 750 };
    private readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(2) };
    private readonly Dictionary<string, string> translations;
    private readonly object logGate = new();
    private readonly Icon icon;
    private readonly Action<Uri> showBrowser;
    private Process? server;
    private Uri? address;
    private DateTime startedAt;
    private bool launched;
    private bool firstTick = true;
    private bool polling;
    private bool openWhenReady = true;
    private bool exiting;
    private bool disposed;
    private bool starting;
    private bool longStartupReported;

    internal LauncherApplication(string directory, EventWaitHandle openSignal, Action<Uri>? showBrowser = null)
    {
        this.directory = directory;
        this.openSignal = openSignal;
        this.showBrowser = showBrowser ?? LaunchBrowser;
        translations = ReadTranslations();
        icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
        status = new ToolStripMenuItem("HomeGenie") { Enabled = false };
        open = new ToolStripMenuItem(Text("open", "Open") + " HomeGenie", null, (_, _) => OpenUi());
        start = new ToolStripMenuItem(Text("start", "Start"), null, (_, _) => StartServer());
        restart = new ToolStripMenuItem(Text("restart", "Restart"), null, (_, _) => RequestExit(true));
        exit = new ToolStripMenuItem(Text("stop", "Stop") + " / " + Text("exit", "Exit"), null, (_, _) => RequestExit(false));
        menu.Items.AddRange([status, new ToolStripSeparator(), open, start, restart,
            new ToolStripMenuItem("Log", null, (_, _) => OpenLogs()), new ToolStripSeparator(), exit]);
        tray = new NotifyIcon { Icon = icon, Text = "HomeGenie", ContextMenuStrip = menu, Visible = true };
        tray.DoubleClick += (_, _) => OpenUi();
        timer.Tick += async (_, _) => await Poll();
        SetState(Text("start", "Start"), false);
        timer.Start();
    }

    private Dictionary<string, string> ReadTranslations()
    {
        try
        {
            string folder = Path.Combine(directory, "app", "assets", "i18n");
            string culture = CultureInfo.CurrentUICulture.Name;
            string file = Path.Combine(folder, culture + ".json");
            if (!File.Exists(file)) file = Path.Combine(folder, CultureInfo.CurrentUICulture.TwoLetterISOLanguageName + ".json");
            if (!File.Exists(file)) file = Path.Combine(folder, "en.json");
            using var json = JsonDocument.Parse(File.ReadAllText(file));
            return json.RootElement.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.String)
                .ToDictionary(p => p.Name, p => p.Value.GetString()!, StringComparer.Ordinal);
        }
        catch { return new Dictionary<string, string>(); }
    }

    private string Text(string key, string fallback) => translations.GetValueOrDefault(key, fallback);

    private void SetState(string text, bool ready)
    {
        status.Text = text;
        tray.Text = ("HomeGenie · " + text)[..Math.Min(63, 12 + text.Length)];
        open.Enabled = ready;
        start.Enabled = server == null && !exiting;
        restart.Enabled = server != null && !exiting && !starting;
        exit.Enabled = !exiting;
    }

    private Process? FindServer()
    {
        string executable = Path.Combine(directory, "HomeGenie.exe");
        foreach (var process in Process.GetProcessesByName("HomeGenie"))
        {
            try
            {
                if (!process.HasExited && string.Equals(process.MainModule?.FileName, executable, StringComparison.OrdinalIgnoreCase))
                    return process;
            }
            catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException) { }
            process.Dispose();
        }
        return null;
    }

    private void StartServer()
    {
        if (server != null || exiting) return;
        try
        {
            server = FindServer();
            launched = server == null;
            startedAt = DateTime.UtcNow;
            if (server == null)
            {
                var info = new ProcessStartInfo(Path.Combine(directory, "HomeGenie.exe"))
                {
                    WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true,
                    RedirectStandardOutput = true, RedirectStandardError = true
                };
                server = Process.Start(info) ?? throw new InvalidOperationException("HomeGenie could not start.");
                // Drain both streams so console output cannot block the server.
                server.ErrorDataReceived += (_, e) => { if (!string.IsNullOrEmpty(e.Data)) WriteLog(e.Data); };
                server.BeginOutputReadLine();
                server.BeginErrorReadLine();
            }
            address = null;
            starting = true;
            longStartupReported = false;
            SetState(Text("start", "Start") + "…", false);
        }
        catch (Exception ex)
        {
            server?.Dispose(); server = null; starting = false;
            SetState(Text("error", "Error"), false);
            Report(ex.Message);
        }
    }

    private async Task Poll()
    {
        if (polling || disposed) return;
        polling = true;
        try
        {
            if (firstTick) { firstTick = false; StartServer(); }
            if (openSignal.WaitOne(0)) OpenUi();
            if (server == null) return;
            if (server.HasExited)
            {
                int code = server.ExitCode;
                bool failedStartup = starting;
                server.Dispose(); server = null; address = null; starting = false;
                if (exiting) { ExitThread(); return; }
                if (code == 1) { StartServer(); return; }
                SetState(Text("stop", "Stop"), false);
                if (failedStartup) Report("HomeGenie stopped before its web interface became available. Inspect the log from the tray menu.");
                else if (code != 0) Report("HomeGenie exited with code " + code + ".");
                return;
            }
            if (!starting) return;
            var candidate = ReadAddress();
            if (candidate != null)
            {
                try
                {
                    using var response = await http.GetAsync(candidate, HttpCompletionOption.ResponseHeadersRead);
                    if (disposed || server == null || server.HasExited) return;
                    if (response.IsSuccessStatusCode || response.StatusCode is System.Net.HttpStatusCode.Unauthorized or System.Net.HttpStatusCode.Forbidden)
                    {
                        address = candidate; starting = false;
                        SetState(Text("connected", "Connected"), true);
                        if (openWhenReady) OpenUi();
                    }
                }
                catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException) { }
            }
            if (starting && !longStartupReported && DateTime.UtcNow - startedAt > TimeSpan.FromSeconds(60))
            {
                longStartupReported = true;
                Report("HomeGenie is still starting. You can inspect the log from the tray menu.");
            }
        }
        catch (Exception ex)
        {
            if (!disposed) Report(ex.Message);
        }
        finally { polling = false; }
    }

    private Uri? ReadAddress()
    {
        string file = Path.Combine(directory, "serviceaddress.txt");
        try
        {
            if (launched && File.GetLastWriteTimeUtc(file) < startedAt.AddSeconds(-1)) return null;
            string? port = File.ReadLines(file).FirstOrDefault(line => line.StartsWith("HG_SERVICE_PORT="))?.Split('=', 2)[1].Trim();
            return int.TryParse(port, out int number) && number is > 0 and <= 65535 ? new Uri("http://localhost:" + number + "/") : null;
        }
        catch (IOException) { return null; }
    }

    private void OpenUi()
    {
        openWhenReady = true;
        if (server == null && !exiting) StartServer();
        if (address == null) return;
        try
        {
            // A previous YoT worker may still control localhost after a fresh extraction.
            // Fetch the entry page from this installation. Hashed bundles remain cacheable.
            var index = Path.Combine(directory, "app", "index.html");
            showBrowser(File.Exists(index)
                ? new Uri(address, $"app/index.html?ngsw-bypass={File.GetLastWriteTimeUtc(index).Ticks}")
                : address);
            openWhenReady = false;
        }
        catch (Exception ex) { Report(ex.Message); }
    }

    private static void LaunchBrowser(Uri uri)
    {
            string[] browsers = [
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google", "Chrome", "Application", "chrome.exe")
            ];
            string? browser = browsers.FirstOrDefault(File.Exists);
            if (browser == null) Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
            else
            {
                var info = new ProcessStartInfo(browser) { UseShellExecute = false };
                info.ArgumentList.Add("--app=" + uri.AbsoluteUri);
                Process.Start(info);
            }
    }

    private void RequestExit(bool restarting)
    {
        if (server == null) { if (!restarting) ExitThread(); return; }
        try
        {
            if (!WindowsLauncherControl.Send(directory, restarting))
            {
                Report("This server does not expose launcher controls. Update HomeGenie or use its web interface.");
                return;
            }
            exiting = !restarting;
            SetState((restarting ? Text("restart", "Restart") : Text("stop", "Stop")) + "…", false);
        }
        catch (Exception ex) { Report(ex.Message); }
    }

    private void OpenLogs()
    {
        try
        {
            string path = Path.Combine(directory, "log", "homegenie.log");
            Process.Start(new ProcessStartInfo(File.Exists(path) ? path : directory) { UseShellExecute = true });
        }
        catch (Exception ex) { Report(ex.Message); }
    }

    private void Report(string message)
    {
        WriteLog(message);
        tray.ShowBalloonTip(7000, "HomeGenie", message, ToolTipIcon.Warning);
    }

    private void WriteLog(string message)
    {
        try
        {
            string folder = Path.Combine(directory, "log");
            Directory.CreateDirectory(folder);
            lock (logGate) File.AppendAllText(Path.Combine(folder, "launcher.log"), DateTimeOffset.Now + " " + message + Environment.NewLine);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing && !disposed)
        {
            disposed = true; timer.Stop(); timer.Dispose(); http.Dispose();
            tray.Visible = false; tray.Dispose(); menu.Dispose(); icon.Dispose(); server?.Dispose();
        }
        base.Dispose(disposing);
    }
}
