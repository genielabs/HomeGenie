# Lailama model profiles

The distributed catalog is `assets/build/all/data/programs/940/models.yaml`. Runners 1028/1029 remain development-only. Runtime catalogs and compiled program 940 must use a compatible schema; do not copy new keys into an older running program before upgrading it.

## Official sampling profiles

| Model | Current mode | DefaultTemperature | TopP | TopK | MinP | PresencePenalty | RepeatPenalty |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Qwen3-4B-Instruct-2507 | Native non-thinking | 0.7 | 0.8 | 20 | 0 | 0 | 1 |
| Qwen3-1.7B | Default thinking-capable ChatML | 0.6 | 0.95 | 20 | 0 | 0 | 1 |
| Qwen3-4B | Default thinking-capable ChatML | 0.6 | 0.95 | 20 | 0 | 0 | 1 |
| Qwen3-30B-A3B-Thinking-2507 | Thinking-only | 0.6 | 0.95 | 20 | 0 | 0 | 1 |
| Qwen3.8-27B | Non-thinking (`qwen35-no-think`) | 0.7 | 0.8 | 20 | 0 | 1.5 | 1 |

References: official Qwen model cards and generation configurations linked beside each YAML entry. Qwen3 repetition penalty 1 and presence penalty 0 leave those penalties neutral; a non-neutral repetition penalty of 1.2 was the historical HG fallback, not an official Qwen3 recommendation. Qwen3.8 explicitly recommends repetition penalty 1 and presence penalty 1.5 for its non-thinking profile. This is configuration alignment, not a claim of improved benchmark results.

## UI defaults versus profile overrides

`DefaultTemperature` is applied through `Program.Emit` when the model selection changes to a different known model. The user can then change it in the normal Lailama options. Restarting the program, saving models.yaml or receiving the same selection again does not reset that value. Loading an existing selected model at startup also preserves its options; switch to a different model and back to apply its defaults explicitly.

Optional `DefaultMaxTokens` accepts 64..4096. Optional `DefaultContextSize` accepts 1024..32768 in steps of 1024. Omitted values leave user settings unchanged. Invalid defaults are rejected before emitting any option. Temperature must be finite and between 0 and 2.

The five profiles deliberately omit those output/context defaults. Official Qwen recommendations include 16384 or 32768 output tokens (and larger budgets for complex reasoning), above HG's current 4096-token output limit. Native maximum context is not a universally suitable local default. The implementation neither silently clamps those recommendations nor expands native buffers on model selection.

Sampling fields (`TopP`, `TopK`, `MinP`, `PresencePenalty`, `RepeatPenalty`) and optional `BatchSize`/`UBatchSize` are applied directly from the profile on initialization. These are different from user-editable UI defaults. The conservative batch settings retained for the 27B are local hardware tuning, not official model recommendations.

Thinking behavior remains selected by the supported template. This change does not add a generic Thinking UI option, reasoning_effort, preserve_thinking, speculative decoding or arbitrary Jinja execution.

Validation: 48 focused isolated tests passed, covering shipped script compilation, official catalog deserialization, sampling application, defaults on changed/same/unknown selections, invalid defaults, invariant number formatting, stop policy and package checksum. Live acceptance of switching models and UI defaults is separate. The Vulkan runtime was left unchanged during this source update.

When a changed model selection applies option defaults, Lailama emits a persistent version-1 notification with `Presentation: "toast"`, naming the model and listing the emitted option values. YoT shows it immediately until closed and keeps the notice in the archive. The configuration dialog keeps its existing save-and-close behavior. The notice does not imply that model loading or inference has completed.

## Split GGUF models

Use the first shard as both the catalog key and the download URL filename, for example `vendor/model-00001-of-00003.gguf`. Keep the original five-digit numbering. Lailama derives the remaining filenames in the same directory and preserves the URL query string. A single catalog entry covers all shards.

Starting the download fetches missing parts sequentially through Download Manager. Each part contributes an equal share of the displayed progress, even when file sizes differ. Pause and resume apply to the current transfer. Cancelling removes downloads started in this session and leaves pre-existing completed shards intact. Lailama checks that all final files are present before passing the first path to llama.cpp. A .part file alone does not count.

## Experimental Qwen4 non-thinking mode

The distributed catalog excludes Qwen4. The following notes describe development tests with LLamaSharp 1.1.1. The model sometimes confirmed device actions without requesting a tool call.

Use `Template: "qwen4-no-think"` for Qwen4 profiles with reasoning disabled. The assistant prompt ends in `<think></think>` in both chat and direct generation. Chat decodes control tokens independently of tool syntax so the existing stream parser can separate reasoning from the visible answer. Start a new conversation if older replies were saved without delimiters.

The Qwen4 template also selects the native tool syntax automatically, including for previously downloaded profiles. Each call wraps one <function=name> block in <tool_call>, with zero or more <parameter=name> values. Each result gets its own ChatML tool message. The assistant message already contains the native calls, so subsequent rounds reuse them once. The existing ChatML JSON and MiniCPM formats remain separate.

## Prompt reuse and inference measurements

Local tool chat keeps one in-memory LLamaSharp context checkpoint for the rendered system instructions and tool definitions. It excludes user messages, assistant replies and tool results. The executor checks the rendered prefix and the exact token IDs against the complete request, leaving at least one token to evaluate. A change to the instructions or tool schemas replaces the checkpoint on the next eligible round. Clearing history or unloading the model releases it. Panel requests bypass this checkpoint. The full prompt still counts against the context limit.

Look for `Lailama metrics` in the HomeGenie log. Compare `cache` (bypass, miss, hit or fallback), `inputTokens`, `cachedTokens`, `evaluatedTokens` and `checkpointBytes` per round. Wall-clock prefill includes tokenization, checkpoint work and sampling the first token. Decode throughput counts subsequent samples and includes streaming overhead. Backend device names describe the registered devices. Check actual offload separately.

### Vulkan CPU measurements with Qwen4 UD-Q3_K_XL

Two passes in opposite order used the same 512 synthetic input tokens with a 4096-token context. Mean prefill times were 20.60 s (64), 19.83 s (128), 18.59 s (256) and 16.92 s (512), with equal batch and microbatch. The experimental Q3 profile used 512 for both. Reduce both on memory-constrained hosts.

A separate deterministic 423-token test produced the same short answer with reuse disabled, on checkpoint creation and on reuse. Time to first token was 13.65 s, 14.13 s and 0.80 s respectively, with 406 tokens reused and a 68.4 MiB checkpoint. Longer histories and tool results increase the uncached portion.
