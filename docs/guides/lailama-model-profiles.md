# Lailama model profiles

The distributed catalog is `assets/build/all/data/programs/940/models.yaml`. Runners 1028/1029 remain development-only. Runtime catalogs and compiled program 940 must use a compatible schema; do not copy new keys into an older running program before upgrading it.

## Larger models

| Profile | Status | Suggested RAM | Temperature | Template |
| --- | --- | --- | --- | --- |
| Qwen4 35B UD-Q3_K_XL | Suggested | 64 GB | 0.4 | qwen4-no-think |
| Qwen4 35B SC117 Abliterated UD-Q4_K_M | Experimental | 64 GB | 0.4 | qwen4-no-think |
| Qwen4 35B ISTA GSQ-RCO Q3_K | Experimental | 64 GB | 0.4 | qwen4-no-think |

These profiles use a 32768-token context and batch and microbatch sizes of 512. RAM figures are planning estimates. All three use the Qwen function call syntax through `ChatFormat: "qwen-function"`. Qwen4 uses separate tool messages.

`DefaultWidgets: true` initializes widget generation when the first model is selected and the capability is unset. A saved value, including false from an earlier release, takes precedence across model switches. Check the chat capabilities when upgrading.

## Other sampling profiles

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

Optional `DefaultContextSize` accepts 1024..32768 in steps of 1024. Omitted values leave user settings unchanged. Temperature must be finite and between 0 and 2. Legacy `DefaultMaxTokens` is accepted for compatibility. Output uses the space remaining in the context.

Sampling fields (`TopP`, `TopK`, `MinP`, `PresencePenalty`, `RepeatPenalty`) and optional `BatchSize`/`UBatchSize` are applied directly from the profile on initialization. These are different from user-editable UI defaults. The conservative batch settings retained for the 27B are local hardware tuning, not official model recommendations.

Thinking behavior remains selected by the supported template. This change does not add a generic Thinking UI option, reasoning_effort, preserve_thinking, speculative decoding or arbitrary Jinja execution.

For live validation, start a clean chat per model. Check a device lookup, a command with a verified result, and a widget preview. Repeat with widget generation explicitly disabled and verify that changing models preserves the setting.

When a changed model selection applies option defaults, Lailama emits a persistent version-1 notification with `Presentation: "toast"`, naming the model and listing the emitted option values. YoT shows it immediately until closed and keeps the notice in the archive. The configuration dialog keeps its existing save-and-close behavior. The notice does not imply that model loading or inference has completed.

## Split GGUF models

Use the first shard as both the catalog key and the download URL filename, for example `vendor/model-00001-of-00003.gguf`. Keep the original five-digit numbering. Lailama derives the remaining filenames in the same directory and preserves the URL query string. A single catalog entry covers all shards.

Starting the download fetches missing parts sequentially through Download Manager. Each part contributes an equal share of the displayed progress, even when file sizes differ. Pause and resume apply to the current transfer. Cancelling removes downloads started in this session and leaves pre-existing completed shards intact. Lailama checks that all final files are present before passing the first path to llama.cpp. A .part file alone does not count.

For a two-part model with a shared second file, set `SecondPartUrl` to its full URL. The download manager uses the remote basename inside a model-specific `.parts` directory. Lailama moves the completed file to the numbered second path alongside the first shard. For a manual installation, use the numbered filenames for both parts.

## Qwen4 non-thinking mode

During development tests with LLamaSharp 1.1.1, Qwen4 sometimes confirmed device actions without requesting a tool call. Verify actual tool execution in the logs.

Use `Template: "qwen4-no-think"` for Qwen4 profiles with reasoning disabled. The assistant prompt ends in `<think></think>` in both chat and direct generation. Chat decodes control tokens independently of tool syntax so the existing stream parser can separate reasoning from the visible answer. Start a new conversation if older replies were saved without delimiters.

The Qwen4 template also selects the native tool syntax automatically, including for previously downloaded profiles. Each call wraps one <function=name> block in <tool_call>, with zero or more <parameter=name> values. Each result gets its own ChatML tool message. The assistant message already contains the native calls, so subsequent rounds reuse them once. The existing ChatML JSON and MiniCPM formats remain separate.

## Experimental multi-token prediction

In Lailama (program 940), **Enable Multi-Token Prediction (experimental) · Linux x64 / Vulkan** is off by default. Saving the option reloads Lailama. No separate draft model is needed. Compare the same long prompt in fresh chats. Model loading and prompt processing can take longer. The generated text can differ even with a fixed seed.

Any model with compatible integrated MTP layers can be tried. The experimental backend requires Linux x64 Vulkan, full layer offload requested and equal batch and microbatch sizes of at least four. Lailama checks the loaded library fingerprint, Vulkan device registration, native layer count, state width and availability of rollback snapshots for recurrent and hybrid models. It creates a separate proposal context sharing the model weights. A missing capability or failed initialization selects standard generation. One-token warm-up always uses standard generation. Only Qwen4 35B UD-Q3_K_XL and Q8_0 have benchmark results on this machine.

### Image requests

The MTP! tooltip explains the current fallback. The execution event distinguishes the OS (`os`), process architecture (`architecture`), GPU layer request (`offload`), batch settings (`batch`), backend (`backend`), library verification (`library`), weight loading (`weights`), missing layers (`layers`), unsupported states (`model-state`) and context initialization (`context`). A verifier error (`runtime`) or failed Stop recovery (`recovery`) disables MTP until restart. A failed reset of the target context blocks reuse until it can be cleared safely. Vision fallbacks can apply to a single request.

Only the Linux x64 Vulkan release qualifies for MTP and image embedding reuse. The release workflow checks both native paths and SHA-256 values against the packaged program. Run `python tools/lailama-mtp/verify_bundle.py <zip>` with Python 3.11 or newer to repeat the check. A new native library needs validation before updating its fingerprint.

With experimental MTP enabled, MTMD processes the image and prompt normally. The first generated text token provides the NextN state for a fresh proposal context. Lailama checks the target position before and after that text step, and checks the first draft batch before enabling speculative verification. The target retains the visual context. No image placeholders are sent to the draft.

Lailama keeps uploads in the current request. For recognized Qwen widget creation requests, the initial round, authoring, corrections, retries and camera frames retain Vision. Intermediate planning can use a temporary text view and reuse a text prefix. Only parsed lookups and widget authoring calls can leave this view. A direct answer, narration or other action is discarded and reconsidered with the upload before display or dispatch. A clarification can reuse the original design reference. The text history does not replay old uploads.

On the qualified Linux x64 Vulkan build, Vision processes text in blocks of up to 64 tokens and checks Stop between blocks and media items. A running native image operation still has to return. Other backends retain LLamaSharp's prefill path. With inference logging enabled, visionTextBatches counts completed text blocks (-1 indicates the standard path or an early exit), and the stop record gives the request ID and cancelLatencyMs from token cancellation to cleanup. On Q3 and Q8, stop once during author prefill and again during generation in separate chats. Verify one stop per turn, no subsequent actions and a clean follow-up image request with and without MTP.

The qualified Linux x64 Vulkan path reuses projected image tensors within a single interactive request. It keeps at most 64 MiB in RAM, clears entries on completion, failure or Stop, and never saves them to disk. Text planning, language KV, image positions and MTP state remain separate. A different image set, order, model, projector or visual layout requires a fresh encode. Unqualified libraries retain normal Vision.

In model metrics, visionCache is miss, hit, partial or bypass. visionTokens counts projected rows. visionEmbeddingBytes reports resident cache bytes. visionEncodeMs and visionDecodeMs measure encoder work and insertion into the current context respectively. visionSavedMs estimates avoided encoder time from the first pass. Do not subtract it from measured elapsed time. On bypass, an unsplit native operation has no separate timing.

For Q3 and Q8, compare Weather Station runs with the same upload, prompt, context, temperature and MTP setting. Check initial miss, subsequent visual-review (if present) and author hit, zero encoding time on full hits, and normal text generation. Repeat with MTP off. Compare prefill and total elapsed separately and check actual sensor values. Stop during authoring and verify a new request starts cold. Change one image or reverse two attachments and confirm the correct result. Record any repair and compare the number of rounds before drawing conclusions.

### Vision encoder and GPU offload

Lailama 1.3.117 runs the image encoder on CPU. The former Vision GPU checkbox has been removed. Older saved values are ignored, including On. The language model can still use Vulkan and experimental MTP during text generation. The Vision CPU badge identifies the image encoder only.

A Q3 run on Intel Iris Xe produced 34,003 non-finite image features and a subsequent Vulkan device loss terminated the host process. The underlying cause is unresolved. The experimental encoder code remains for isolated tests. A managed retry cannot contain a native abort or a driver crash.

For a fresh Weather Station request, check for CPU in vision-backend and a cache miss followed by a hit when authoring uses the same image. Check the sensor binding and last update time. An embedding cache hit skips encoding but still requires prompt evaluation.

From the HomeGenie repository, run `python3 tools/lailama-mtp/compare-vision.py` to print per-request measurements from existing Vulkan logs. Inference logging must have been enabled for the test. Its traffic logs may contain private content. The comparison reads only model metrics. The elapsed column covers the first recorded model step through after-turn and excludes startup. A question mark denotes missing evidence. Compare rows with matching models and workloads. A partial or interrupted request is excluded.

#### Numerical diagnostics

In isolated test builds only, the Vulkan encoder requests AUTO for Flash Attention. The text model keeps its configured setting. With inference logging enabled, inspect the `vision-numerics` rows by request ID and round. The diagnostics contain aggregate values only. A second host read on a GPU cache miss checks buffer stability before a pinned copy goes into MTMD. It cannot prove the GPU computation is correct.

The checks reject non-finite values, empty rows, magnitudes above 65504 and constant initial logits. These are conservative diagnostics. Finite, plausible values can still produce wrong answers. The first sampler call checks the unfiltered logits. A failure before sampling clears image cache entries and retries once with a CPU projector. The projector stays on CPU until reload. No retry occurs after sampling starts. MTP handoff failures are recorded separately as `vision-mtp-begin` or `vision-mtp-seed` and retain the existing `vision-state` tooltip.

Only in an isolated build with the GPU encoder enabled, create an empty `vision-compare.flag` in the program 940 data directory before a fresh image request. This deliberately switches to CPU before sampling even if the GPU checks pass. Remove the flag and reload the program after the test. The CPU pass can take several minutes. On either a forced comparison or an automatic retry, up to 64 MiB of GPU features are retained in memory for that round. Compare `finitePairs`, `cosine`, `relativeL2` and `maxAbsError` on matching slices. Non-finite pairs are excluded from error statistics. Check the invalid counts first. Do not count this diagnostic run as a GPU benchmark.

For a language model comparison with CPU vision, start a fresh chat with the same Weather Station prompt and image on each model. Compare Q3 at 16k and Q8 at 32k with their own previous runs. Group model metrics by request ID. Check `visionPolicy` (initial, widget-planning, visual-review, author, repair, retry, camera, mixed-media, visual-context or text), `vision`, `cache`, `cachedTokens`, `prefillMs` and `speculativeDecoding`. The first text round may miss the cache. Include any visual review in total time. Verify the sensor binding and layout, ask a direct image question after a lookup, and repeat with MTP disabled.

The blue Vision indicator covers the whole image request. Green MTP appears only after handoff. An amber indicator means the current round uses standard generation. Hover for the reason. `vision-position` indicates a KV position mismatch, `vision-mtp-begin` a failure to initialize the draft, `vision-mtp-seed` a failed NextN handoff, and `vision-budget` insufficient output or context space. These reasons apply to one round. The next text request can still use MTP.

For a hardware check, send the same image and a detailed question with MTP off and on. Check the answer against the image and compare decode speed separately from time to first token. Cancel a long response, then send a new text-only request and check that Vision clears. Test a short reply and two images as well.

### Chat indicators

The readout appears automatically at the top right of the chat. A green MTP dot means speculative decoding is enabled. Amber with an exclamation mark indicates fallback. Hover for the cause. With MTP off there is no dot. An up arrow marks input processing speed. Generation speed excludes the first token. The percentage is the fraction of proposals accepted by the target model. Context usage includes cached tokens and generated output. Hover for exact token counts. The last measurement dims when a round ends.

`LLM.Execution` exposes `mtpRequested`, `speculativeDecoding` and `mtpFallbackReason`. During a chat request, `LLM.Statistics` reports numeric measurements and identifiers independently of inference logging. Updates occur at phase boundaries and roughly once per second as batches or tokens finish. A slow prefill batch may take longer. Rates describe the current model invocation, so they restart after tool calls. No prompt or reply text is included. Each event carries `requestId`, `startedAt` and a per-request `sequence`. A failed verifier ends the current turn to avoid duplicate output or tool calls. Later requests use standard generation until restart.

For release testing, compare Q3 and Q8 on a long text response, a read-only sensor query with a tool call, a follow-up that reuses history, cancellation followed by a fresh request, and an image. Confirm that switching the option off restores standard generation. Check memory pressure during loading and warm-up. Do not qualify a new native library by changing the fingerprint alone. Recheck the ABI and run the rollback and generation tests in `tools/lailama-mtp` first.

## Prompt reuse and inference measurements

Local tool chat keeps one in-memory LLamaSharp context checkpoint for the rendered system instructions and tool definitions. It excludes user messages, assistant replies and tool results. The executor checks the rendered prefix and the exact token IDs against the complete request, leaving at least one token to evaluate. A change to the instructions or tool schemas replaces the checkpoint on the next eligible round. Clearing history or unloading the model releases it. Panel requests bypass this checkpoint. The full prompt still counts against the context limit.

Detailed inference logging is off by default. To diagnose a problem, enable the option to log prompts, responses and tool results in Lailama settings. This writes daily files under `data/programs/940/model-traffic-YYYY-MM-DD.log` and enables performance metrics. The files can contain personal data, including content from chats you later clear. Turning logging off stops new traces and leaves existing files in place. Chat history is managed separately.

Look for `Lailama metrics` in the HomeGenie log. Compare `cache` (bypass, miss, hit or fallback), `inputTokens`, `cachedTokens`, `evaluatedTokens` and `checkpointBytes` per round. Wall-clock prefill includes tokenization, checkpoint work and sampling the first token. Decode throughput counts subsequent samples and includes streaming overhead. Backend device names describe the registered devices. Check actual offload separately.

### Vulkan CPU measurements with Qwen4 UD-Q3_K_XL

Two passes in opposite order used the same 512 synthetic input tokens with a 4096-token context. Mean prefill times were 20.60 s (64), 19.83 s (128), 18.59 s (256) and 16.92 s (512), with equal batch and microbatch. The experimental Q3 profile used 512 for both. Reduce both on memory-constrained hosts.

A separate deterministic 423-token test produced the same short answer with reuse disabled, on checkpoint creation and on reuse. Time to first token was 13.65 s, 14.13 s and 0.80 s respectively, with 406 tokens reused and a 68.4 MiB checkpoint. Longer histories and tool results increase the uncached portion.
