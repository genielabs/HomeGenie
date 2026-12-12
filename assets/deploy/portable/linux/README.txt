HomeGenie for Linux
==================

GETTING STARTED
Extract the entire ZIP into a writable folder in its permanent location.
Choose desktop, terminal or system-service operation below.

FILES AND FOLDERS
install-desktop.sh  Adds HomeGenie to your application menu for this user.
install-service.sh  Installs and enables the optional systemd system service.
start.sh            Starts HomeGenie in a terminal and opens its web interface.
launcher/           Helper scripts, service template and icon. Keep this folder.
homegenie/          Server, web interface, configuration, programs and user data.
README.txt          This quick guide.

DESKTOP
Run ./install-desktop.sh once, without sudo, then open HomeGenie from your
application menu. Closing the browser leaves the server running; stop it from
the HomeGenie web interface. Run the installer again if you move the folder.

TERMINAL
./start.sh                 Start the server and open the UI.
./start.sh --no-browser    Start only the server, for headless operation.
Ctrl+C                    Stop gracefully.
Both modes automatically restart when HomeGenie requests a restart.

SYSTEMD (OPTIONAL, FOR AUTOMATIC STARTUP)
Stop any desktop or terminal instance first. From the extracted folder, run:
sudo ./install-service.sh "$USER"
The named non-root account needs write access to homegenie/ and permission
to access your hardware. An existing service for another location is preserved.

systemctl status homegenie.service          Check status.
sudo systemctl restart homegenie.service    Restart.
sudo systemctl stop homegenie.service       Stop.
journalctl -u homegenie.service -f          Follow service logs.

LOGS AND DATA
Desktop-launcher output: homegenie/log/launcher.log
Server log:              homegenie/log/homegenie.log
The actual HTTP port is recorded in homegenie/serviceaddress.txt.
Keep the extracted folder together and back it up before updating.

Documentation: https://genielabs.github.io/HomeGenie
