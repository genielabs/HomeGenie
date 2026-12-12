#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
# Desktop Entry Exec has its own quoting rules, including a literal %% escape.
exec_path="${ROOT//\\/\\\\}"
exec_path="${exec_path//\"/\\\"}"
exec_path="${exec_path//\`/\\\`}"
exec_path="${exec_path//\$/\\\$}"
# Escape the Desktop Entry string layer after quoting the Exec argument.
exec_path="${exec_path//\\/\\\\}"
exec_path="${exec_path//%/%%}"
icon_path="${ROOT//\\/\\\\}/launcher/homegenie.png"
cat > "$APPS/homegenie.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=HomeGenie
Comment=Home automation server and dashboard
Exec=/bin/bash "$exec_path/launcher/desktop-launch.sh"
Icon=$icon_path
Terminal=false
Categories=Utility;Network;
StartupNotify=false
EOF
chmod +x "$APPS/homegenie.desktop" "$ROOT/launcher/desktop-launch.sh"
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" || true
printf 'HomeGenie added to the application menu.\nKeep this installation at %s.\n' "$ROOT"
