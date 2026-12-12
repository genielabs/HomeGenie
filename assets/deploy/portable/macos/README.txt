HomeGenie for macOS
==================

GETTING STARTED
Extract the entire ZIP into a writable folder, then open HomeGenie.app.
It starts the server, opens its web interface and adds a menu-bar icon.

FILES AND FOLDERS
HomeGenie.app  The menu-bar app, with start, stop, restart, UI and log controls.
start.command  Alternative startup from Terminal; also opens the web interface.
launcher/      Helper script and icon used by the app and terminal launcher.
homegenie/     Server, web interface, configuration, programs and user data.
README.txt     This quick guide.

Keep HomeGenie.app, launcher/ and homegenie/ beside each other. Move the entire
extracted folder together, rather than copying only the app to Applications.
The app uses tools included in macOS; it does not require Xcode or Node.js.
This release is unsigned and not notarized. macOS may require explicit approval
in System Settings > Privacy & Security before allowing it to open.

THE MENU-BAR ICON
Use its menu to open HomeGenie, start, stop or restart the server, view logs,
or stop and quit. Closing the browser window leaves HomeGenie running.
The menu controls the server started by this app. If you already started the
same installation in Terminal, that terminal remains responsible for stopping it.

TERMINAL
./start.command                 Start the server and open the UI.
./start.command --no-browser    Start only the server.
Ctrl+C                         Stop gracefully.
The terminal launcher automatically restarts when HomeGenie requests it.

LOGS AND DATA
Menu-app output: homegenie/log/launcher.log
Server log:      homegenie/log/homegenie.log
The actual HTTP port is recorded in homegenie/serviceaddress.txt.
Keep the extracted folder together and back it up before updating.

Documentation: https://genielabs.github.io/HomeGenie
