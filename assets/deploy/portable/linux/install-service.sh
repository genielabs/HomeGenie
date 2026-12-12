#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
SERVER="$ROOT/homegenie"
if [[ $EUID -ne 0 ]]; then
    echo 'Run with sudo: sudo ./install-service.sh [service-user]' >&2
    exit 1
fi
SERVICE_USER="${1:-${SUDO_USER:-}}"
if [[ -z "$SERVICE_USER" ]] || [[ "$(id -u "$SERVICE_USER")" == 0 ]]; then
    echo 'Specify an existing non-root account that owns this installation.' >&2
    exit 1
fi
command -v systemctl >/dev/null
runuser -u "$SERVICE_USER" -- test -w "$SERVER" || {
    echo "The service account needs write access to $SERVER." >&2
    exit 1
}
# systemd supports quoted paths; percent signs must be escaped as specifiers.
unit_quote() {
    local value="${1//\\/\\\\}"
    value="${value//\"/\\\"}"
    value="${value//%/%%}"
    if [[ "${2:-}" == exec ]]; then value="${value//\$/\$\$}"; fi
    printf '"%s"' "$value"
}
UNIT=/etc/systemd/system/homegenie.service
if [[ -f "$UNIT" ]] && ! grep -Fxq "WorkingDirectory=$(unit_quote "$SERVER")" "$UNIT"; then
    echo 'A HomeGenie service for a different installation already exists.' >&2
    echo 'Remove or migrate that service before installing this one.' >&2
    exit 1
fi
chmod +x "$SERVER/HomeGenie"
while IFS= read -r line; do
    case "$line" in
        User=*) printf 'User=%s\n' "$SERVICE_USER" ;;
        WorkingDirectory=*) printf 'WorkingDirectory=%s\n' "$(unit_quote "$SERVER")" ;;
        ExecStart=*) printf 'ExecStart=%s\n' "$(unit_quote "$SERVER/HomeGenie" exec)" ;;
        *) printf '%s\n' "$line" ;;
    esac
done < "$ROOT/launcher/homegenie.service.in" > "$UNIT"
systemctl daemon-reload
systemctl enable --now homegenie.service
echo 'HomeGenie service installed. Use systemctl status homegenie.service to check it.'
