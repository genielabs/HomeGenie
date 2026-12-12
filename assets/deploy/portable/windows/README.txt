HomeGenie for Windows
====================

GETTING STARTED
Extract the entire ZIP into a writable folder, then double-click HomeGenie.exe.
It starts the server and opens the HomeGenie interface in your browser.
If SmartScreen shows "Windows protected your PC", select "More info".
Choose "Run anyway" only if the app is HomeGenie.exe and you downloaded the
ZIP from https://github.com/genielabs/HomeGenie/releases.
Windows may separately ask for administrator permission.

FILES AND FOLDERS
HomeGenie.exe  The desktop launcher, with an icon in the notification area.
homegenie/    The server, web interface, configuration, programs and user data.
              Keep this directory beside the launcher.
README.txt    This quick guide.

THE NOTIFICATION-AREA MENU
Open HomeGenie  Opens the web interface.
Restart        Restarts the server.
Logs           Opens the server log or its containing folder.
Stop and exit  Stops HomeGenie and closes the launcher.
Menu labels follow the available UI translations.

Closing the browser window leaves the server running. To stop it, use the
notification-area menu. The icon may be inside the hidden-icons popup.

LOGS AND ADDRESS
Launcher output: homegenie/log/launcher.log
Server log:      homegenie/log/homegenie.log
The actual HTTP port is recorded in homegenie/serviceaddress.txt.

KEEPING YOUR DATA
Keep the extracted folder together when moving it. Back up your installation
before updating; the homegenie directory also contains your saved data.

Documentation: https://genielabs.github.io/HomeGenie
