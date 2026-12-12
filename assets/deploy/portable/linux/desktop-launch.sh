#!/usr/bin/env bash
set -eu
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
mkdir -p "$ROOT/homegenie/log"
# The server's existing single-instance check opens the UI if already running.
nohup /bin/bash "$ROOT/start.sh" >> "$ROOT/homegenie/log/launcher.log" 2>&1 < /dev/null &
