#!/bin/bash
# Linux, Vulkan SDK tools, CMake, Git and C++ compiler. No changes to HomeGenie.
set -euo pipefail
cd "$(dirname "$0")"
if [[ -n "${LLAMA_SERVER:-}" ]]; then
    server=$LLAMA_SERVER
else
    work=$(mktemp -d "${TMPDIR:-/tmp}/hg-mtp.XXXXXXXX")
    echo "Building isolated llama.cpp in $work"
    git clone --depth 1 --branch v1.1.1 https://github.com/ggml-org/llama.cpp.git "$work/src"
    test "$(git -C "$work/src" rev-parse HEAD)" = 1579b02545274244eb159d204218d8dfab37baf0
    cmake -S "$work/src" -B "$work/build" -DCMAKE_BUILD_TYPE=Release \
        -DGGML_VULKAN=ON -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_SERVER=ON \
        -DLLAMA_BUILD_UI=OFF -DLLAMA_USE_PREBUILT_UI=OFF
    cmake --build "$work/build" --target llama-server -j 4
    server=$work/build/bin/llama-server
fi
exec python3 -B benchmark.py --server "$server" "$@"
