<p align="center">
  <img src="https://genielabs.github.io/HomeGenie/images/homegenie_logo.svg" alt="HomeGenie Logo" width="150"/>
</p>
<h1 align="center">HomeGenie</h1>
<p align="center">
  <strong>The Programmable Intelligence, with 100% Local Agentic AI.</strong>
  <br />
  <a href="https://homegenie.it"><strong>www.homegenie.it</strong></a>
</p>

<p align="center">
  <a href="https://github.com/genielabs/HomeGenie/actions/workflows/msbuild.yml"><img src="https://github.com/genielabs/HomeGenie/actions/workflows/msbuild.yml/badge.svg" alt="Build Status"></a>
  <a href="https://github.com/genielabs/HomeGenie/releases/latest"><img src="https://img.shields.io/github/v/release/genielabs/HomeGenie" alt="Latest Release"></a>
  <a href="https://github.com/genielabs/HomeGenie/blob/master/LICENSE"><img src="https://img.shields.io/github/license/genielabs/HomeGenie.svg?v1" alt="License"></a>
</p>


HomeGenie is an open-source, cloud-independent ecosystem for smart automation.
It delivers a complete, privacy-focused, local-first experience.
This includes firmware for DIY devices, an efficient backend service,
and dedicated mobile and tablet apps.  
Take absolute control over your environment while keeping your data strictly private.

![HomeGenie Dashboard](https://genielabs.github.io/HomeGenie/images/2.0/homegenie_2_dashboard_01.png)

Create automations easily with the Visual Editor, or activate the built-in AI features
to control devices, build custom widgets, or create complex automations in seconds.

**Getting started is effortless.** HomeGenie's UI supports **more than 90 languages**,
and a **built-in demo** configuration guarantees an immediate, practical experience
from the very first moment.
The entire setup is portable and lightweight: just **download the ZIP, extract, and run.**

## ✨ Key Features

- **100% Local Agentic AI:** Run state-of-the-art LLMs directly on your HomeGenie
  server for autonomous reasoning, context awareness, and natural language control.
  Your data stays private, your intelligence stays local.
- **AI Vision Suite:** Full integration of YOLO (Object Detection, Instance Segmentation,
  Pose Estimation) directly on server, ESP32-CAM modules, and generic IP cameras.
- **Universal API & Programmability:** Automate anything with a fluent API programmable
  in **C#**, **JavaScript**, and **Python**. Create custom programs and widgets with
  full developer tools.
- **Advanced Scheduler with Genie Commands:** Supports extended cron expressions,
  variables, conditions, and AI-driven natural language tasks for flexible automations.
- **Customizable Dashboard & Widgets:** A modern, responsive UI with a powerful built-in
  editor to create and customize your own widgets using HTML, JavaScript, and CSS.
- **Multi-protocol Support:** Integrated drivers for X10, Z-Wave, ZigBee, GPIO, SPI,
  I2C, IR/RF, and more.
- **Smart Display & FPV Car Integration:** Transform ESP32 hardware into interactive
  smart displays or AI-powered FPV robotic platforms.
- **Visual Programming:** Create complex scenarios intuitively with the Visual Program
  editor—no coding skills required.
- **Local Speech Recognition & Synthesis:** Use Whisper recognition and Piper voices
  in AI chats through MIG.Audio, with microphone capture and audio playback in the browser.
- **Voice Control & i18n:** Integrated support for voice commands and a fully localized
  UI across over 90 languages.
- **Extensible:** Features groups, configuration backup, a package repository, and much more.

[Full Features and Image Gallery](./docs/images/2.0/README.md)

## 🧩 Ready-to-use Widgets & Dashboards

Build your interface with widgets and dashboards from the **Widgets Repository**,
available in HomeGenie and HomeGenie Panel.

![Ready-to-use widgets and dashboards: Industrial Console, Daylight, Mini Smart Light and Star Catcher](docs/images/readme-files/ready-to-use.webp)

Open **Custom Widgets → Repository** to browse and install components, then connect
compatible widgets to your devices.

**Make it yours. Create widgets and dashboards with AI Genie.** Customize widgets
with the built-in editor, or share your creations as portable ZIP archives.

##  Documentation

For detailed guides, API references, and tutorials, visit the official documentation website:  
**https://genielabs.github.io/HomeGenie**

<p align="center">
  <a href="https://deepwiki.com/genielabs/HomeGenie"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>
</p>


For local voice setup, model downloads, chat options, and API examples, see
[Local speech recognition and synthesis](docs/local-audio.md).

## 💾 Installation

You can find the latest release assets on the [**GitHub Releases**](https://github.com/genielabs/HomeGenie/releases) page.

### 1. Choose your version
Download the `.zip` archive corresponding to your operating system, architecture, and
**hardware acceleration** needs:

|  Platform   | Architecture | Variant            | Optimized For                | Technical Notes                                                |
|:------------|:-------------|:-------------------|:-----------------------------|:---------------------------------------------------------------|
| **Windows** | x64          | `win-x64`          | Standard (CPU only)          | Maximum stability, no GPU requirements.                        |
|             | x64          | `win-x64-cuda12`   | **NVIDIA GPUs**              | High performance via **CUDA 12** (LLM & Vision).               |
|             | x64          | `win-x64-vulkan`   | **AMD, Intel & NVIDIA**      | LLM via **Vulkan**, Vision via **DirectX 12 (DirectML)**.      |
| **Linux**   | x64          | `linux-x64`        | Standard (CPU only)          | For servers or PCs without dedicated GPUs.                     |
|             | x64          | `linux-x64-cuda12` | **NVIDIA GPUs**              | High performance via **CUDA 12** (LLM & Vision).               |
|             | x64          | `linux-x64-vulkan` | **Generic GPUs**             | LLM via **Vulkan**, **Vision via CPU** (No DirectML on Linux). |
|             | ARM64        | `linux-arm64`      | Raspberry Pi 3, 4, 5, Zero 2 | Optimized for 64-bit ARM SoCs (CPU-based).                     |
|             | ARM          | `linux-arm`        | Raspberry Pi 2               | Legacy 32-bit ARM support.                                     |
| **macOS**   | x64          | `osx-x64`          | Intel Macs                   | x64 build; does not provide native Apple Silicon support.      |

### 2. Which one should I choose?

*   **🚀 NVIDIA Users:** Download the **`cuda12`** variant for the best performance in LLMs
    and Computer Vision. (Requires up-to-date NVIDIA Drivers).
*   **🎮 AMD / Intel / Windows Users:** Use the **`vulkan`** variant to leverage your GPU for AI
    tasks. It's the best choice for non-NVIDIA hardware on Windows (via DirectX 12).
*   **🍎 macOS Users:** The **`osx-x64`** build targets Intel Macs. It is not a native
    Apple Silicon build.
*   **☁️ Server / Older PCs:** If you don't have a dedicated GPU or are running a headless
    server, the **standard versions** (without suffixes) are the most stable and lightweight.
*   **🍓 Raspberry Pi / ARM:** Choose **`linux-arm64`** (for Pi 4/5 64-bit) or **`linux-arm`**
    (for older 32-bit systems).

### 3. Setup

After downloading, unzip the archive to your preferred location. 

### 🚀 Starting HomeGenie

Keep the extracted folder together, including `homegenie` and its launchers.

*   **Windows:** Double-click `HomeGenie.exe`. The notification-area menu opens
    the UI and provides restart, logs, and stop-and-exit controls.
    If SmartScreen shows **Windows protected your PC**, select **More info**.
    Choose **Run anyway** only after confirming the app is `HomeGenie.exe` and
    the ZIP came from [official HomeGenie releases](https://github.com/genielabs/HomeGenie/releases).
*   **macOS:** Open `HomeGenie.app`. The menu-bar icon provides UI, start, stop,
    restart, logs, and quit controls. The app is currently unsigned; macOS may
    require approval in Privacy & Security. Keep it beside `homegenie/` and `launcher/`.
*   **Linux desktop:** Run `./install-desktop.sh` once to add HomeGenie to your
    application menu, then open it from there.
*   **Terminal:** Run `./start.sh` on Linux or `./start.command` on macOS.
    Ctrl+C stops the server gracefully. Pass `--no-browser` for headless operation.

### 🎨 Desktop App Experience (PWA)

By default, HomeGenie now launches as a desktop-style Progressive Web App (PWA).
The Unix startup scripts (`start.sh` and `start.command`) are configured to pass
the `--start-browser` argument to the `HomeGenie` executable, opening the UI in
a dedicated, app-like window for a seamless experience.

**Tip:** If HomeGenie is already running in the background, launching the startup
script again will not start a second server. Instead, it will conveniently open a
new app window connected directly to your existing session.

For a traditional server-only or headless experience, pass `--no-browser` to the
Unix startup script or install the Linux systemd service below.

See [portable launchers](assets/deploy/portable/README.md) for platform behavior,
logs, installation paths, and removal instructions.

### 🛡️ Secure Your Installation

**A fresh installation has no password configured.** Without password protection,
any client able to reach the HTTP service can access administrative APIs, including
program execution. Set a password under **Maintenance → HTTP → Password protected
access** before allowing other clients to connect. The current username is `admin`.

Run HomeGenie under a dedicated, unprivileged account. Automation programs execute
with that account's permissions. Keep the service on a trusted network, restrict
access with firewall rules, and prefer a VPN for remote access instead of forwarding
the HomeGenie port directly to the Internet. HTTPS protects traffic but does not
replace authentication.

See [Securing HomeGenie](docs/guides/securing-homegenie.md) for setup verification,
hardware permissions, containers, updates, and backups. To report a vulnerability,
follow the [security policy](SECURITY.md).

### Running as a System Service

HomeGenie can be run directly from a terminal for easy setup and testing,
or installed as a system service for continuous, unattended operation.

#### Linux (systemd)

Stop any terminal/desktop instance, then run these commands from the extracted
folder in its permanent location:

```shell
sudo ./install-service.sh "$USER"
systemctl status homegenie.service
```

The installer enables automatic startup and runs HomeGenie as the specified
non-root user, with permission to bind port 80. The account must have write access
to the `homegenie` directory and the required hardware permissions. A dedicated
service account can be supplied instead of `$USER` after preparing its ownership
and permissions. Existing services pointing to another directory are preserved.

Use `sudo systemctl restart homegenie.service` to restart,
`sudo systemctl stop homegenie.service` to stop, and
`journalctl -u homegenie.service -f` to inspect the log.

#### Windows

HomeGenie can be installed as a Windows Service using the built-in commands.
Open a Command Prompt **as an Administrator**, navigate to the `homegenie`
directory, and run:
```shell
HomeGenie.exe --service install
HomeGenie.exe --service start
```
For more options, see the [official .NET documentation](https://learn.microsoft.com/en-us/dotnet/core/extensions/windows-service).

### Accessing the UI

Once running, the HomeGenie user interface can be accessed from any web
browser at: `http://<server_ip>:<port>/`

-   `<server_ip>` is the IP address of the machine running HomeGenie.
-   The default `<port>` is **80**, or the first available port starting from **8080**.

You can find the exact address and port used by checking the `serviceaddress.txt`
file in the `homegenie` application folder.

## 🛠️ Post-Installation (Linux)

To grant HomeGenie access to hardware like serial ports, USB devices, and GPIO,
you may need to run additional commands.

#### Legacy Server Audio & Voice Synthesis

These optional tools are used by legacy server-side audio features. The MIG.Audio
chat integration uses its own recognition and synthesis engines and plays audio
in the browser; it does not require Pico TTS, ALSA playback utilities, or LAME.
See the [local audio guide](docs/local-audio.md) for setup and runtime requirements.

```shell
# For audio playback
sudo apt install alsa-utils lame
# For embedded text-to-speech
sudo apt install libttspico-utils
```

#### Serial Port & GPIO Access

Add the `homegenie` user to the `dialout` and `gpio` groups:
```shell
sudo usermod -a -G dialout homegenie
sudo usermod -a -G gpio homegenie
```

#### X10 (CM15/CM19) USB Controller

1.  Install the required library:
    ```shell
    sudo apt install libusb-1.0-0
    ```
2.  Create a udev rule to grant access. Create the file `/etc/udev/rules.d/98-homegenie.rules`
    with the following content:
    ```
    # CM15 and CM19 X10 USB controllers
    SUBSYSTEM=="usb", ATTRS{idVendor}=="0bc7", ATTRS{idProduct}=="0001", MODE="0660", GROUP="dialout"
    SUBSYSTEM=="usb", ATTRS{idVendor}=="0bc7", ATTRS{idProduct}=="0002", MODE="0660", GROUP="dialout"
    ```
3.  Reload the udev rules and reconnect the device:
    ```shell
    sudo udevadm control --reload-rules && sudo udevadm trigger
    ```

## 💻 Development

### Contributing

Contributions are welcome! Please read the [**CONTRIBUTING.md**](https://github.com/genielabs/HomeGenie/blob/master/CONTRIBUTING.md) file for guidelines.

### Repository Structure

The main solution file is `HomeGenie.sln` located in the repository root.
-   `src/HomeGenie`: The main application project, (.NET 10).
-   `src/HomeGenie.Tests`: Unit and integration tests.
-   `src/SupportLibraries`: Utility libraries used by HomeGenie.
-   `assets/`: Contains build assets, UI source code, and deployment scripts.

### Related Projects

- https://github.com/genielabs/mig-audio
- https://github.com/genielabs/mig-service-dotnet
- https://github.com/genielabs/homegenie-mini
- https://play.google.com/store/apps/details?id=com.glabs.homegenieplus
- https://github.com/zuixjs/zuix

---

### Disclaimer

This software is provided "as is", without warranty of any kind.
See the [LICENSE](LICENSE) file for more details.
