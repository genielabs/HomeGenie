# Portable launchers

`prepare.sh` adds the launchers to the release ZIP staging directory. No launcher
installs a service or changes login settings merely by extracting the archive.
Each ZIP includes a platform-specific `README.txt` beside its launchers, with a
quick start guide, file descriptions, controls, log paths and data locations.

## Linux

Run `./install-desktop.sh` once, as your desktop user. HomeGenie then appears in
the application menu. Keep the extracted directory in its final location, or run
the installer again after moving it. Some file managers require marking desktop
shortcuts as trusted before launching them.

The shortcut starts the server without a terminal, writes its output to
`homegenie/log/launcher.log`, and opens the UI. The server's existing
single-instance mechanism handles an already running installation. Stop it from
the web interface, or use systemd when installed as a service.

For unattended operation, stop the terminal/desktop instance first, then run:

```sh
sudo ./install-service.sh "$USER"
systemctl status homegenie.service
sudo systemctl restart homegenie.service
sudo systemctl stop homegenie.service
journalctl -u homegenie.service -f
```

The installer creates and enables a system service running as the supplied
non-root account. That account must already have write access to `homegenie/`
and the required hardware permissions. An existing service for a different
directory is left untouched. The service can bind port 80, restarts on failure or
HomeGenie's restart exit code, and stops gracefully on SIGTERM.

To remove the service, run `sudo systemctl disable --now homegenie.service`,
remove `/etc/systemd/system/homegenie.service`, then run
`sudo systemctl daemon-reload`. The application data is retained.

## macOS

Open `HomeGenie.app`. Keep it beside `homegenie/` and `launcher/`; move the entire
extracted folder together. The menu-bar icon offers the UI, start, stop, restart,
logs, and stop-and-quit. The app uses AppKit through macOS's built-in JavaScript
for Automation runtime, with no Xcode, Node.js or extra runtime installation.
The terminal supervisor forwards shutdown to the server and honors its restart
exit code. Output goes to `homegenie/log/launcher.log`.

The app is currently unsigned and not notarized. macOS may require explicit
approval in Privacy & Security. Signing/notarization belongs in a future release
step on a Mac with the project's Apple signing identity. No quarantine settings
are removed by the launcher.

The menu controls the server it started. If the same installation was already
started externally (for example from a terminal), the existing server opens its
UI and remains controlled by that external session.

## Terminal

`./start.sh` (Linux) and `./start.command` (macOS) remain available. Pass
`--no-browser` to run only the server. Ctrl+C stops it gracefully. Both use the
same foreground supervisor and restart only when HomeGenie requests it.
