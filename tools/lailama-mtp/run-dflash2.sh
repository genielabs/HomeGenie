#!/usr/bin/env bash
# HG57.37: run manually when Local AI is idle and the active model has been unloaded.
set -euo pipefail
script_dir="$(cd -- "$(dirname -- "$0")" && pwd -P)"
runtime="$(realpath "$script_dir/../../src/HomeGenie/bin/Vulkan/net10.0")"
cache="$runtime/tmp/hg5737"
draft="$cache/dflash-Qwen4-35B-A3B-Q4_K_M.gguf"
[[ -f "$draft" ]] || { echo "Missing DFlash2 drafter: $draft" >&2; exit 1; }
if [[ -n "${LLAMA_SERVER:-}" ]]; then
    server="$(realpath "$LLAMA_SERVER")"
else
    archive=llama-b12977-bin-ubuntu-vulkan-x64.tar.gz
    digest=0c594d3959fc30b3bec61f7a6a488552bc78d97f3793ebd9e96400a4c168381a
    if [[ ! -f "$cache/$archive" ]]; then
        curl --fail --location --retry 3 --output "$cache/$archive.part" \
            "https://github.com/ggml-org/llama.cpp/releases/download/b12977/$archive"
        echo "$digest  $cache/$archive.part" | sha256sum --check
        mv "$cache/$archive.part" "$cache/$archive"
    fi
    echo "$digest  $cache/$archive" | sha256sum --check
    work="$(mktemp -d "${TMPDIR:-/tmp}/hg5737.XXXXXXXX")"
    echo "Isolated llama-server b12977: $work"
    tar -xzf "$cache/$archive" -C "$work" --no-same-owner
    server="$(find "$work" -name llama-server -type f -print -quit)"
    [[ -x "$server" ]] || { echo "No executable llama-server in archive" >&2; exit 1; }
    export LD_LIBRARY_PATH="$(dirname "$server")"
fi
"$server" --list-devices 2>&1 | grep -F Vulkan0
exec python3 -B "$script_dir/benchmark.py" --server "$server" --dflash2 "$draft" "$@"
