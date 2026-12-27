#!/usr/bin/env bash
# Standalone .NET 10 benchmark. No build, download, package install or HG restart.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
runtime="$here/../../src/HomeGenie/bin/Vulkan/net10.0"
native="$runtime/runtimes/linux-x64/native"
model="$runtime/data/programs/940/unsloth/Qwen4-35B-A3B-UD-Q3_K_XL-00001-of-00002.gguf"
app="$runtime/tmp/hg5736-dotnet/Mtp.dll"
mode=${1:-full}
if [[ $# -gt 1 || ( "$mode" != full && "$mode" != smoke && "$mode" != long ) ]]; then
    echo "Usage: bash tools/lailama-mtp/run-dotnet.sh [full|smoke|long]" >&2
    exit 2
fi
cd "$runtime"
if ! command -v dotnet >/dev/null; then
    echo 'Use a terminal with the .NET 10 runtime on PATH.' >&2
    exit 1
fi
for file in "$app" "$model" "${model/00001-of/00002-of}" "$native/avx2/libggml-cpu.so" "$native/vulkan/libllama.so" "$native/vulkan/libggml-vulkan.so" "$here/racer.txt"; do
    [[ -r "$file" ]] || { echo "Missing file: $file" >&2; exit 1; }
done
if ! awk '/^MemAvailable:/ {exit !($2 >= 24*1024*1024)}' /proc/meminfo; then
    echo 'Less than 24 GiB available. Close other workloads first.' >&2
    exit 1
fi
out=$(mktemp -d "$runtime/tmp/mtp-net36-XXXXXXXX")
echo "Results: $(realpath "$out")"
export LD_LIBRARY_PATH="$native/vulkan:$native/avx2${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
ulimit -c 0
dotnet "$app" "$native/vulkan" "$model" "$here/racer.txt" "$out" "$mode" 2>&1 | tee "$out/console.log"
