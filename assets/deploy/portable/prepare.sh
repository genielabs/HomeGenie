#!/usr/bin/env bash
# Add platform launchers to a staged ZIP root containing homegenie/.
set -euo pipefail
SOURCE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
RUNTIME="$1"
DESTINATION="$2"
mkdir -p "$DESTINATION/launcher"
cp "$SOURCE/common/run-server.sh" "$DESTINATION/launcher/"
cp "$SOURCE/common/homegenie.png" "$DESTINATION/launcher/"
case "$RUNTIME" in
    linux-*)
        cp "$SOURCE/linux/README.txt" "$DESTINATION/README.txt"
        cp "$SOURCE/common/start.sh" "$DESTINATION/start.sh"
        cp "$SOURCE/linux/desktop-launch.sh" "$SOURCE/linux/homegenie.service.in" "$DESTINATION/launcher/"
        cp "$SOURCE/linux/install-desktop.sh" "$SOURCE/linux/install-service.sh" "$DESTINATION/"
        chmod +x "$DESTINATION/start.sh" "$DESTINATION/install-desktop.sh" "$DESTINATION/install-service.sh" "$DESTINATION/launcher/desktop-launch.sh"
        ;;
    osx-*)
        cp "$SOURCE/macos/README.txt" "$DESTINATION/README.txt"
        cp "$SOURCE/common/start.sh" "$DESTINATION/start.command"
        cp -R "$SOURCE/macos/HomeGenie.app" "$DESTINATION/"
        chmod +x "$DESTINATION/start.command" "$DESTINATION/HomeGenie.app/Contents/MacOS/HomeGenie"
        ;;
    *) echo "Unsupported portable runtime: $RUNTIME" >&2; exit 1 ;;
esac
chmod +x "$DESTINATION/launcher/run-server.sh"
