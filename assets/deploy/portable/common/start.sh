#!/usr/bin/env bash
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
if [[ "${1:-}" == --no-browser ]]; then
    shift
    exec /bin/bash "$ROOT/launcher/run-server.sh" "$@"
fi
exec /bin/bash "$ROOT/launcher/run-server.sh" --start-browser "$@"
