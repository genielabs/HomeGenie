#nullable enable
using System;
using System.IO;
using System.Threading;
using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text;

namespace HomeGenie;

// Local events let the portable launcher request the server's normal shutdown.
internal sealed class WindowsLauncherControl : IDisposable
{
    private readonly EventWaitHandle stop;
    private readonly EventWaitHandle restart;
    private readonly RegisteredWaitHandle stopRegistration;
    private readonly RegisteredWaitHandle restartRegistration;
    private int requested;

    internal static string Name(string directory, string command)
    {
        string path = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar).ToUpperInvariant();
        string hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(path)));
        return @"Local\HomeGenie.Portable." + hash + "." + command;
    }

    internal static WindowsLauncherControl? Listen(Action<bool> quit)
    {
        return OperatingSystem.IsWindows() ? new WindowsLauncherControl(quit) : null;
    }

    [SupportedOSPlatform("windows")]
    private WindowsLauncherControl(Action<bool> quit)
    {
        stop = new EventWaitHandle(false, EventResetMode.AutoReset, Name(AppContext.BaseDirectory, "Stop"));
        restart = new EventWaitHandle(false, EventResetMode.AutoReset, Name(AppContext.BaseDirectory, "Restart"));
        void Request(bool restarting)
        {
            if (Interlocked.Exchange(ref requested, 1) == 0) quit(restarting);
        }
        stopRegistration = ThreadPool.RegisterWaitForSingleObject(stop, (_, _) => Request(false), null, Timeout.Infinite, false);
        restartRegistration = ThreadPool.RegisterWaitForSingleObject(restart, (_, _) => Request(true), null, Timeout.Infinite, false);
    }

    [SupportedOSPlatform("windows")]
    internal static bool Send(string directory, bool restarting)
    {
        if (!EventWaitHandle.TryOpenExisting(Name(directory, restarting ? "Restart" : "Stop"), out var handle)) return false;
        using (handle) return handle.Set();
    }

    public void Dispose()
    {
        stopRegistration.Unregister(null);
        restartRegistration.Unregister(null);
        stop.Dispose();
        restart.Dispose();
    }
}
