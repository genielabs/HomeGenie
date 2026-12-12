#!/usr/bin/env bash
# Shared foreground supervisor for the terminal and macOS menu app.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT/homegenie" || exit 1
chmod +x ./HomeGenie
child=""
stop_server() {
    trap '' INT TERM
    if [[ -n "$child" ]]; then
        kill -TERM "$child" 2>/dev/null || true
        wait "$child" 2>/dev/null || true
    fi
    exit 0
}
trap stop_server INT TERM
while true; do
    ./HomeGenie "$@" &
    child=$!
    wait "$child"
    result=$?
    child=""
    # Exit code 1 is HomeGenie's explicit request to restart.
    [[ $result -eq 1 ]] || exit "$result"
    echo "[HomeGenie] Restart requested."
    sleep 1
done
