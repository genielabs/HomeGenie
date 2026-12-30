# Qwen4 MTP benchmark on Linux Vulkan

Run from the HomeGenie checkout on an idle machine with the two Q3 splits already in the Vulkan runtime. Do not start Local AI requests during measurement.

```sh
bash tools/lailama-mtp/run.sh
```

The launcher builds llama-server v1.1.1 in a fresh temporary directory. It requires Git, CMake, a C++ compiler, Vulkan development libraries, glslc and Python 3. Use an existing compatible server by setting LLAMA_SERVER to its absolute path. No packages are installed. For a smoke test append `--tokens 64 --repeats 1`.

Each depth uses a new localhost server, one warmup, then three 256-token samples of the same captured Retro Racer prompt. The seeds are paired across depths. This measures decoding, not complete widget generation or quality. Flash attention is off, with Q8 K and F16 V, matching the original reference run. Do not compare the absolute results to a different Lailama build or profile.

The printed output directory contains native logs, setup.json and samples.jsonl. Inspect per_layer_token_embd lazy-read messages, the mapped and resident size of the second split and Vulkan0 model buffers. Absence of a log line is inconclusive. Process RSS excludes some GPU allocations. Startup includes server initialization and warmup. Memory snapshots do not measure disk traffic. Only the standalone server uses speculative decoding.

Run unit tests with `python3 -B -m unittest discover -s tools/lailama-mtp`.

## HG57.37 — DFlash2 feasibility on Vulkan

Unload the active model and keep Lailama idle. From the repository root run

```sh
bash tools/lailama-mtp/run-dflash2.sh
```

For a quick check add `--tokens 64 --repeats 1`. The launcher uses the official Ubuntu x64 Vulkan archive at b12977 (commit 1579b02545274244eb159d204218d8dfab37baf0). On first run it downloads the archive into the Vulkan runtime's `tmp/hg5737`, checks its SHA-256 and extracts it under /tmp. Set LLAMA_SERVER to use an existing compatible server. No Vulkan SDK or build is needed.

[Unsloth Q4_K_M DFlash2 drafter](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/3260a77d6f04ad2a5b227b1915b6a1d148140fad/MTP/dflash-Qwen4-35B-A3B-Q4_K_M.gguf) must be saved in the same `tmp/hg5737` directory under its original filename. The runner verifies the hash before starting any model. The launcher uses the two installed Q3 splits by default. To compare all three modes with Q8, unload the active model and run a short check first.

```sh
bash tools/lailama-mtp/run-dflash2.sh --quant q8 --tokens 64 --repeats 1
```

For the full comparison omit `--tokens 64 --repeats 1`. Both Q8 splits must be installed. On a 64 GB system monitor available memory and swap during the test, especially when loading the drafter. Paging can dominate the measured speed. The .NET launcher still targets Q3.

One server at a time runs the baseline, MTP (3) and DFlash2 (7) on Vulkan0 with Flash Attention enabled for all three. No HomeGenie settings are changed. Compare within this run since the older .NET run used different settings. The 32-token greedy probe is stored separately in greedy.jsonl. Different sampled hashes at temperature 0.4 do not by themselves imply an error. Check server logs for actual placement and any CPU fallback. Memory figures are snapshots after requests and a process RSS high-water mark, not total device allocations. Reject short outputs, missing draft counters and zero drafted tokens. The test measures feasibility and throughput, not game quality.

Lailama currently uses LLamaSharp 1.1.2 with a single executor. This test exercises the speculative driver in llama-server. Calling the same driver directly from .NET would require additional bindings or a native bridge for draft state, verification and rollback. Existing MTP-only calls do not provide that driver.
