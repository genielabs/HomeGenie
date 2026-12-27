# HG57.36 · Qwen4 MTP benchmark with the Lailama Vulkan libraries

Leave Lailama disabled. Run from the HomeGenie checkout on the Linux x64 host.

```sh
bash tools/lailama-mtp/run-dotnet.sh
```

The default runs three paired seeds per profile at 256 tokens, then one paired seed at 1024. Append `long` to skip the 256-token stage, or `smoke` for one 64-token sample per profile. All modes include the initial diagnostics. The process uses the existing Q3 split GGUF and the pinned Vulkan and AVX2 libraries. It does not start a server. The .NET 10 runtime suffices with the staged DLL. To restage from source using a .NET 10 SDK:

```sh
dotnet publish tools/lailama-mtp/dotnet/Mtp.csproj -c Release -o src/HomeGenie/bin/Vulkan/net10.0/tmp/hg5736-dotnet
```

The native declarations match llama.cpp 1579b025 on x64. If the native hash changes, review the ABI before updating the fingerprint.

Weights are shared, including the MTP head. Each run has fresh contexts and samplers. OFF is standard decoding. RS requests six rollback slots with no NextN output or draft. MTP1 through MTP6 use one rollback slot per draft token. The short greedy diagnostic also isolates NextN alone and RS with NextN. It uses the first 64 prompt tokens and generates 16 tokens. The timed runs use the complete 2397-token Retro Racer prompt. The benchmark uses host copies of NextN states and greedy draft proposals. Target sampling uses temperature 0.4, top-k 20, top-p 0.8 and presence penalty 1.5 over 64 generated tokens. Settings match the reference run's 32k context, 512 batch and microbatch, 8/20 threads, Q8 K, F16 V and flash attention off.

Results are in the printed tmp/mtp-net36-* directory.

- setup.json and native.log record configuration, model load, Engram mapping, Vulkan buffer and rs_replay.
- divergence.jsonl compares each profile to OFF and RS for the same phase and seed. firstToken is one-based and null for a matching compared prefix. At the first mismatch, A refers to the reference, B to the current profile. AatB is the raw reference logit for B's chosen token. MaxAbs and Rms cover the vocabulary before sampling. Margin measures the top-two gap. A stochastic difference alone does not establish a decoding defect.
- rollback.jsonl tests partial acceptance for depths 2–6. After trimming the rejected suffix, three fixed continuation tokens are decoded and their logits are compared with an independent clean context. Nonzero deltas require inspection, particularly if top-1 changes.
- samples.jsonl records timing, acceptance, partial rollbacks, memory and token hash. Reference buffers use up to 1.9 GiB on the long run. Logit capture and comparison are excluded from decoding time. RSS includes managed buffers and may exclude device allocations.
- summary.txt reports median throughput relative to OFF and prefill plus decoding time. The first generated token belongs to prefill. Incomplete samples are flagged. The long run is a single measurement per profile.
