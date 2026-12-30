# Changelog

## Unreleased

- GPIO Pin v.2 (program 700, version 1.0.3) now monitors edges only on inputs. It reports the initial pin level, leaves existing outputs at their boot level where supported and reads the pin before toggling.

## 2.0.58

### Local AI and AI Genie

- Lailama 1.3.117 adds experimental multi-token prediction (MTP) for text generation, including replies to image requests. It is off by default. Enable it in the options for program 940. The chat shows whether MTP is active. The MTP! tooltip explains why standard decoding was selected.
- AI Genie can reuse text context across steps of the same objective. Stop discards pending speculative tokens. If recovery fails, restart Lailama before retrying MTP.
- Chat statistics show generation speed, context use and MTP acceptance. Widget and dashboard generation includes additional checks for bindings, visibility and historical data. Supported dashboard errors offer Fix with AI.

### Lailama compatibility

| HomeGenie build | Standard generation | Experimental MTP | Image embedding reuse |
| --- | --- | --- | --- |
| Linux x64 Vulkan | Yes | Compatible models | Qualified libraries |
| Windows x64 Vulkan | Yes | No | No |
| Linux and Windows x64 CUDA 12 | Yes | No | No |
| Linux and Windows x64 CPU | Yes | No | No |
| Linux ARM64 and macOS x64 | Backend included, hardware testing pending | No | No |
| Linux ARM 32-bit | LLamaSharp excluded | No | No |

Qwen4 35B UD-Q3_K_XL and Q8_0 were tested on Linux x64 Vulkan. Other models need integrated MTP layers and compatible native state handling. Request all GPU layers (`GpuLayerCount: -1`) and equal `BatchSize` and `UBatchSize` values of at least four. The loaded Vulkan library must match the qualified build. The image encoder runs on the CPU even when the language model uses the GPU. Image input requires a compatible projector.

### Energy monitoring

- Energy Monitor 1.0.8 records unchanged power at one-minute intervals while readings remain fresh. Sensor Simulator 1.0.8 restores small fluctuations for active loads and reports zero when switched off.

## 2.0.57

### AI Genie and YoT

- Create a widget from a reference image and keep the attachment visible in chat. Follow tool activity without seeing duplicate results.
- Get more precise feedback on widget bindings, selectors and controller errors. Widget generation uses the selected knowledge topics from AI Genie 0.2.19, including zuix.js recipes and guidance for games and graphics.
- The Lailama catalog now recommends 32 GB of RAM for Qwen4 35B A3B UD-Q3_K_XL.

### Widgets and dashboards

- Add Weather Station Landscape as a card or use it as a full dashboard. Its landscape changes throughout the day.
- Control a dimmable light with Ambient Dimmer. Preview the brightness while dragging and apply it on release.
- Discover hybrid widgets through Widgets.DashboardList/capabilities. The existing dashboard list remains compatible with older clients.

### Downloads

- Resume active downloads after restarting HomeGenie. Failed transfers remain available for manual retry.

### Packages

- Align AI package dependencies with the versions and checksums shipped in the base package.

## 2.0.56

### HomeGenie Server

- Fix package installation, updates and removal when legacy and repository-based packages coexist in the installed package registry.
- Update YamlDotNet to 18.1.2.

### AI Genie and YoT

- Follow tool calls as they happen, reopen a chat during generation and listen to replies as they arrive. Speech pauses between list items and keeps dotted names together.
- Review automatic corrections separately from warnings. Use **Fix with AI** when a generated widget fails in the preview.
- Find devices by type or parameter name. One-time device commands need Devices and Device control. Recurring schedules require Automation.
- Read chat messages in Inter, served locally with YoT. The widget preview keeps its own styling and controls.

### Lailama

- Use image attachments and camera frames with compatible local models. Configure vision and inference options in `models.yaml`.
- Choose from Qwen4 35B A3B, Gemma 4 12B and Qwen3 4B. Model profiles control context size, temperature and backend options.
- Reuse prompt prefixes during widget generation and export conversations without loading a model.

### Widgets

- Try the Neo Chrono clock and the weekly Radio Vulkan shows in the widget catalog.
- Install widget archives with improved checks and error reporting.

### Upgrading

Update the installed AI programs from the package manager to use the bundled [AI Genie 0.2.13](docs/ai-genie-knowledge.md) knowledge base. Review local prompt and model overrides before replacing customized files. If upgrading from a version with Lailama’s former context-sharing checkbox, review **AI Genie → Lailama → Context** before use.

## Earlier changes in 2.0.53–2.0.55

### Lailama context sharing

- **Before using Lailama after upgrading**, review **AI Genie → Lailama → Context**. The chat selections now govern both chat and background requests. The former “Share system and module context with the AI” checkbox has been removed. Its previous value is ignored and saved categories are unchanged. If you had switched sharing off, disable any categories you want to keep private. Devices are enabled by default when no preference is saved.

### Scheduling with AI Genie

- Ask which schedules control a light, preview upcoming times or change a recurring schedule in the same conversation. For example, ask “Turn on the porch light 30 minutes after sunset every weekday.” The server runs the saved action even after the chat closes.
- Reopen supported schedules in the [YoT Wizard](docs/ai-genie-knowledge.md#yot-wizard) with their days, time slots, actions and device bindings intact. Advanced expressions remain available in the cron editor.
- Improve how the Scheduler evaluates combined rules and solar offsets. Calendars follow the selected locale for weekday labels and the first day of the week. AI Genie shows translated scheduling steps in 91 languages.
- Use Lailama from HomeGenie Panel without a separate PanelInference switch.
- Update the Z-Wave JS device catalog to 15.34.1.

## 2.0.52

### AI Genie

- Ask about the current view from a camera, compare two images or create a widget inspired by a snapshot. Allow camera reads with shared device context independently of automation permissions. See [camera snapshots and attachments](docs/guides/chat-attachments.md).
- Let AI Genie inspect permitted sources of existing programs and widgets when answering a question or preparing an edit. Pass the requested references to the creation step.
- Remember device nicknames and lighting presets in a conversation. List control groups and summarize available readings across the home, including gaps in coverage.
- Discover settings declared by the module before changing a timer or another supported option. Validate checkbox and slider values and verify persistent changes. Keep direct commands such as switching a light on or off independent of extra state reads.
- Preserve the reading time as `updateTime`. Exclude `ConfigureOptions.*` and password fields from shared readings. Resolve declared feature metadata consistently and refresh it when definitions change.
- Bundle [AI Genie 0.2.8](docs/ai-genie-knowledge.md) for offline reference lookup. Improve recovery from widget errors and end the waiting state when a model request fails.

### YoT and voice

- Update repository widgets in place. Review the available version and confirm before replacing local changes. Keep dashboard placement, settings and device bindings.
- Combine supported questions and commands in Lingo. Match significant words and allow a short gap in a device name, such as “luce del portico”.
- Expand the AI Genie activity summary to see calls and their combined duration. Show longer times in minutes and seconds. Localize the content creation step and image validation message.
- Follow speech recognition and synthesis status through audio events instead of polling every second. Keep tool progress out of spoken answers.

### Integrations and games

- Send binary API payloads through MQTT Gateway and preserve the original type of JSON values passed to the internal API. Update the Z-Wave JS catalog to 15.34.0.
- Add Solar Marble and Neon Hyperball 3D to the widget catalog. Retire Afterglow Circuit from the catalog and move game controls away from screen edges.

### Upgrade checks

Deploy the matching YoT production build, program packages and offline knowledge archive. Review local program edits before accepting updates. Existing custom prompts should be preserved. See the [release checklist](docs/roadmap.md#release-checklist).

## 2.0.51

### Portable updates

- Install missing launchers and update existing ones on the first server start after an upgrade. Include the Windows tray launcher, Linux startup and desktop/service helpers, the macOS menu bar app and the bundled README when present. This takes effect when upgrading to 2.0.51.
- Keep the Windows tray running during the update. If Windows locks the launcher, finish replacing it when the tray exits. The next launch uses the new executable.
- Explain the Windows SmartScreen prompt in the installation instructions and the portable Windows README.

### Setup and dashboards

- Load the current web interface after a fresh installation and prevent stale browser settings from overriding the initial dashboard preset. Fix the default theme and card appearance.
- Keep the toolbar hidden during setup, remove the duplicate loading indicator and clear setup notifications on completion.
- Remove the UTF-8 byte order mark from seven translation files.

### Widget repository

- Fix the Rotary Dimmer preview, center the control and support small, medium and large sizes.
- Leave room below the Star Catcher basket for touch controls. Allow the page to scroll over the 3D rocker and toggle switches without zooming.

## Earlier changes

- Add Radio Casa, a vintage receiver dashboard with an analog power meter, a live one-hour trace, climate dials and three configurable light presets.

- Add Serra, an illustrated botanical dashboard with configurable climate and light modules. Live illuminance shapes the sky, and the greenhouse lamp follows confirmed light events.

- Add the Neon District and Isometric Room dashboard themes, with configuration programs (651 and 652) installed by the setup wizard from `homegenie-themes`, compatible demo defaults, and live animation settings. Include localized program options and seed both power charts with the previous 24 hours of Energy Monitor statistics before appending live readings.

- Organize bundled widgets by use and theme. Preserve widget translation catalogs when saving, importing or exporting a widget, and include the catalogs when deleting the widget.

- Make the room dashboard animation visibly recognizable with a larger floating/rotating marker above the sideboard, gentle plant sway and window-light variation. Verify Pause/Resume through the declared handler and retain hidden-page pause, reduced-motion behavior and the single capped render loop.

- Update Sensor Simulator (410) to 1.0.6: calculate bounded temperature, humidity and daylight values from local date/time in its ScriptContext, replacing accumulated random drift. Preserve per-module feature/frequency settings and regular zero-power samples; derive power from level and configured maximum without random jitter. Add seven distributed-script regression scenarios and a profile guide.

- Fit the Three.js room dashboard to the host area below the HomeGenie toolbar, sizing the scene from the remaining space and removing outer rounded corners. Preserve scrolling for stacked layouts and small screens. Scale control-card typography, icons, measurements and buttons to the available width/height, and balance the three card rows rather than leaving spare height only in the energy card.

- Add the first Three.js room dashboard prototype, `isometric/isometric-room`, with named light/climate/power bindings, reactive device state, interactive lamp and HTML controls. Reuse local frontend assets, pause hidden/offscreen animation and release owned resources. Include focused controller tests and a setup guide; final device interaction/performance acceptance remains pending.

- Avoid false preset conflicts on the first save after a page reload when only the locally remembered dashboard view differs from the server copy. Limit the navigation exception to the initial content proof; retain complete ordinary save comparisons and exact known-revision checks, including real layout, binding and preference conflicts.

- Do not treat server-discovered modules (including the objective runner itself) as local preset edits when adopting an applied AI dashboard. Keep the ordinary save/revision comparison unchanged and continue protecting actual layout, named bindings, preferences and local connection changes.

- Preserve native JSON/object payloads in Client configuration (111), alongside HTTP byte bodies. This fixes dashboard application from an AI runner discarding its request fields and incorrectly rejecting a valid saved container. Cover the distributed handler with object, dictionary, JSON text and HTTP-byte regressions.

- Let widget objectives create a named dashboard or apply a saved container to an existing dashboard in the initiating client preset. Reuse program 111's atomic revision checks; preserve Standard widgets, theme and same-container bindings. Persist dashboard results separately in task history, offer Open dashboard, and adopt the result only in the originating unchanged page. Conflicts and uncertain application receipts stop the runner while retaining saved widgets. Other clients retain the explicit Preferences update flow.

- Emit revisioned preset-change events from Client configuration (111) after committed saves/deletions. Mark remotely changed selected presets with a Preferences badge and explicit Update/Save As recovery; ignore own, duplicate and older events without automatically replacing local configuration. Preserve notices across fetch failures and newer changes during loading.

- Skip server writes for unchanged applied/confirmed client presets. Ignore live sensor samples and automatic widget-model/responsive-layout adaptation when determining local changes; preserve serialized reversions and conflict protection for real edits.

- Prepare client preset synchronization by capturing immutable preset/server/preference snapshots, serializing local and server saves and coalescing pending writes. Wait for save confirmation before switching/deleting presets or reloading after a language change; prevent loaded-preset save echoes and report failed saves. Add server revisions and atomic conditional writes in the ScriptContext of Client configuration (111), without a new core dependency, retaining local edits on conflicts with Update or Save As recovery in Preferences. Lazily migrate existing presets, ignore runtime field samples for no-op comparison and preserve deletion generations. New clients refuse unprotected writes to older backends. Preset events/badges are implemented; reconnect reconciliation and recoverable history are deferred.

- Add per-instance named widget bindings through `settings.boundModules`, `this.getBoundModule(name)` and the `bm(name)` template alias. Support inherited roles and `:module="bm('role')"` composition, explicit unbound selections and complete MQTT IDs while retaining the existing primary binding.

- Configure named roles centrally for ordinary widgets and custom Dashboard containers. Share module selectors with classic controls, including device icons, names and single-line IDs with leading ellipsis; retain missing/offline selections and hide an empty redundant primary selector without hiding existing associations.

- Restore the editor host configuration menu without requiring a primary module. Use adaptive header spacing for ordinary/embedded widgets, put Settings before Chat Sync on the toolbar, and clarify AI guidance to avoid duplicated settings/association buttons in embedded children. Use a static execution icon on objective titles while retaining spinners for running operations.

- Document named-role generation, reactive state and composition for the Genie. Maintainer confirmed the corrected light/climate composite and its revision adding a second configurable light, including automatic refresh of the already open editor. Preset revision history and cross-browser configuration synchronization remain planned separately.

- Resume chat scroll following when explicitly submitting a widget objective. Clarify flex-axis alignment for generated composites so horizontal child widget slots retain their height.

- Cancel ordinary Gemini chat requests by correlated identity, propagate cancellation through generation and action coordination, fence late replies and acknowledge completion before accepting another turn. Block chat submissions while an objective remains active, retaining editable drafts and cross-browser task synchronization.

- Give new AI widget sets readable folders proposed by the Genie, with host-assigned collision suffixes and persisted ownership. Keep paths stable through revisions and preserve existing GUID-based widget sets.

- Expose adapter-scoped `this.getModule` in YoT widget controllers and editor declarations. Document managed field/module subscriptions and confirmed reactive command feedback for AI-generated multi-device panels.

- Let embedded widget Web Components reuse YoT APIs and inherit the parent bound module. Support explicit zUIx `:module` / `:adapter` options, explicit unbound children, and standalone loading outside YoT; dispose embedded controllers on removal.

- Add selectable Custom Widget dashboard layouts in YoT, preserving the Standard grid. Discover declarative dashboard widgets without executing controllers, provide bounded previews and load-error recovery, and document container composition for AI generation. Recover small-screen vertical scrolling and refresh active dashboard widgets after confirmed runner saves, including conversation resynchronization.

- Add automation programs to bounded Gemini objectives using the existing deployment ledger, compilation and recovery flow. Preserve PIDs during repair/revision, feed compiler diagnostics back to the model, protect manual edits, and list confirmed program results beside saved widgets.

- Reload saved widget sources and preview when a chat Edit link targets the editor already open at the same URL. Preserve unsaved edits on declined confirmation or reload failure; keep ordinary widget navigation unchanged.

- Revise saved widget objectives through an explicit Edit action. Reuse existing widget paths and actual source context, track revisions separately, reject stale/manual source changes and unselected name collisions, and require a confirmed save before completion.

- Narrate live objective replies and completed-step titles using the selected chat speech engine, with queued playback, cancellation and no replay of initial/imported history. Confirm the first live Gemini widget set/composition renders; fix nested widget-ID encoding in runner saves and rollback.

- Add explicit Gemini widget objectives with one automation runner per goal, bounded model continuation/repairs, verified widget saves and editor links in the task card. Preserve completed results and cooperative Stop across browsers; keep ordinary chat behavior unchanged. Real Gemini creation, composition and revision were accepted by the maintainer.

- Add dedicated chat objective cards with expandable operation details and cooperative Stop requests. Preserve Automan for ordinary programs and use informational fallback for unknown renderers. Persist abandoned work as interrupted after history-service restart and keep imported tasks read-only; never resume them implicitly.

- Connect Gemini/Lailama conversation and task routes to persisted `Chat.Changed` notifications. YoT reconciles changed history by stable message ID without clearing drafts or interrupting local streams, and checks revisions after resume and periodically while open to recover missed events.

- Add the first agentic-chat storage checkpoint in Chat History Service 577: persistent conversation/message identity, revisions and task records with concurrent-update checks and clear/import invalidation. Preserve existing history API formats and migrate legacy arrays on successful writes. Provider events and non-blocking YoT revision reconciliation are implemented; task UI and cancellation/recovery are implemented; the deterministic demonstration has been accepted live.

- Refresh bundled YoT with image attachments, chart polling recovery and latest-period selection, restored chart animation behavior, notification management improvements, localized unavailable-provider labels and bounded HTTP interface toggles/module reload recovery. Gemini image description and follow-up were confirmed live; Lailama vision remains deferred.

- Add provider-independent chat image attachments: GUID files under each provider, references in chat history, portable export/import and cleanup on history clear. Gemini accepts image/text turns; YoT adds file selection, clipboard paste, thumbnails and retry preservation. Text-only providers remain compatible; Lailama vision/model integration remains pending. See [chat attachments](docs/guides/chat-attachments.md).

- Reduce redundant work in Lailama: keep stable instructions and capability policies in the system message, supply fresh context once per turn, and warm up the native engine without replaying chat history or collecting device context. Preserve canonical history, stale-data guards, session invalidation and model settings.

- Remove abandoned zero-byte GUID compiler temporaries from `programs/` through an independent post-update step. Preserve numbered assemblies, nonempty files, subdirectories and all `tmp/`/`_update/` contents. Prevent recurrence by removing DLL/PDB outputs after failed C# compilation, while retaining diagnostics and successful compilation behavior.

- Add an early optional core post-update check before interfaces and automation initialization, with durable step revisions. Corrupt/unreadable state and housekeeping errors defer cleanup without blocking HG startup. LLamaSharp verification/legacy cleanup and its publish inventory are excluded from this release; native binaries and existing backups remain untouched. See [post-update checks](docs/guides/post-update-checks.md).

- Notify users when selecting a Lailama model applies YAML option defaults, listing the model and applied values. Structured notifications can request immediate display in YoT using `Presentation: "toast"`; persistent notices remain in the notification archive.

- Add optional YAML defaults for temperature, output budget and context, emitted through Program.Emit only when selecting a different model. Startup, YAML refresh and same-model events preserve user options. The five distributed profiles now record official Qwen sampling recommendations for their current modes; oversized official output recommendations remain documented rather than silently clamped to HG limits. Focused isolated validation: 48 tests passed. The running Vulkan program was not restarted or recompiled by this source change.

### LLamaSharp 0.30.0 preparation â€” 2026-10-26

- Align LLamaSharp, CPU, CUDA12 and Vulkan package references to 0.30.0. Remove discontinued SemanticKernel/KernelMemory adapters and their automatic scripting imports/references; distributed programs have no uses of those adapters.
- Adapt Lailama's memory-mapping option to `LoadMode = LLamaLoadMode.MemoryMap` without changing its RAM profiles, inference settings or model selection. Explicitly reference the .NET expression/dynamic assemblies used by compiled scripts.
- Add an end-to-end compilation regression test for the distributed Lailama script. Isolated Windows validation passed 827 tests, with six platform-dependent symbolic-link cases skipped. A clean framework-dependent linux-x64 Vulkan publish succeeded, and an isolated CPU native probe successfully read `LLamaContextParams.Default` (160-byte managed structure).
- Follow-up 2026-10-27: clean framework-dependent Linux Vulkan binaries were deployed with matching managed/native 0.30.0 versions; previous binaries were isolated and configuration, models, chat history and user data preserved. Real loading/inference succeeded. This confirms deployment and basic inference, not general GPU stability: Intel i915 hangs/native device-lost termination and separate API/WebSocket stalls remain under investigation. Local benchmark observations and the dashboard/widget product priority are recorded in [the evaluation checkpoint](docs/local-llm-evaluation-20261027.md). Include the curated five-model YAML and optional per-model sampler/batch profiles, preserving UI temperature/output limits and existing defaults for omitted fields. Runners 1028/1029 remain development-only. Focused isolated validation passed 35 tests including checksum consistency.

### Filesystem containment and legacy endpoints â€” 2026-10-24

- Confine widget operations and final import copies; fix nested paths, module-file deletion and export metadata preservation. Give widget import/export independent temporary workspaces and close ZIP handles on errors. Isolated Windows fixture passed 72 checks; maintainer confirmed valid export/import on Linux Vulkan.
- Validate Arduino program IDs, types and sketch/project paths (114 isolated Windows checks). Explicitly disable the five legacy Arduino editor endpoints and direct Interface.Import/Interface.Install endpoints pending YoT integration, before any file access. Internal Arduino and interface-install functions remain available, including legacy backup restore; current interface configuration and HomeGenie release updates remain enabled. Interface-install hardening and other import/restore flows remain pending.
- Validate wallpaper upload destinations and deletion paths. MIG 1.3.12 corrects Unicode multipart file offsets (68 isolated parser cases); maintainer confirmed Unicode wallpaper upload and display after updating and rebuilding Vulkan. Complete Linux containment and end-to-end gateway regression coverage is not claimed.

### Follow-up consolidation â€” 2026-10-22

These additions describe the current working tree; they do not assign a new release or imply that all changes below shipped in v2.0.32. The 2026-10-21 consolidation remains below as earlier evidence.

- Generated widgets now expose Saved, Update, Save As and Edit actions. Their association is stored in `metadata.savedWidget` in server-side chat history, not browser storage; Chat History Service 577 is updated to 1.0.8. Validation checks the originating message before patching metadata, and failed persistence restores the previous metadata. Fourteen focused frontend cases and 32 backend history cases passed at implementation checkpoints. On 2026-10-24 the maintainer confirmed reload/second-browser persistence and Edit / Update / Save As acceptance, and confirmed the completed chat widget button/status layout.
- Release-update dialogs distinguish archive verification from extraction and use a responsive minimum width of 360 px. The Update all confirmation lists program address, installed name, current version and target version in aligned columns. On 2026-10-24 the maintainer confirmed the completed Update all visual layout and live acceptance of archive-phase labels and dialog width.
- Optional scripting API references are generated from Doxygen XML. Shared automation guidance clarifies iteration, module access, optional parameters and genuine versus demonstration data. The maintainer confirmed Gemini generated the expected light-counting loop, then repeated the test with program context disabled. This supports that scenario; it is not acceptance of every documented API. Detailed references remain opt-in, not automatic model-driven retrieval.
- HomeGenie Panel notifications add `Notifications.Unregister` (program 580, version 1.0.1). Explicit per-device notification opt-in in Android and Mini notification delivery remain future work; this endpoint alone does not implement either workflow.
- Raspberry Pi update monitoring was confirmed by the maintainer for the published v2.0.31 -> v2.0.32 upgrade, without the previous false installation failure. The old frontend still showed that failure during v2.0.30 -> v2.0.31. Archive-phase labels and dialog width were separately accepted by the maintainer on 2026-10-24.
- Final bundled frontend/cache verification, package consistency, full test suite and release build remain separate maintainer checks. No release is declared by this documentation update.

Consolidated on 2026-10-21. These notes describe work since the previous consolidation; a release version and publication date have not been assigned.

### Added

- Conversational widget presentation mode: render only the interactive widget, without source/Save panels, while preserving ordinary reusable-widget behavior when mode is omitted.
- Correlated widget feedback to the originating AI conversation, with assistant continuation and no extra user-history message; duplicate/busy/cancellation handling and current capability checks.
- Widget speech through `utils.speech.say(sentence)` and `utils.speech.stop()`, sharing chat voice/engine/language preferences and supporting completion, cancellation and errors.
- Local Chart.js, Anime.js and Three.js assets and compact chart-pulse, anime-orbit and three-knot examples. Chart.js is exposed as native ESM to avoid the editor's AMD-loader conflict.
- Explicit widget-authoring guidance for Material Symbols, CSS/library imports, matching fields/events, lifecycle cleanup, responsive layout, speech and feedback. Compact local-provider guidance includes a complete presentation example.

### Changed

- Notification Active/Archive controls moved to the title bar with count badges; selected icons use primary styling. Manage enables selection and bulk Toggle All, Archive/Restore and Delete actions, and resets when the list changes between Active and Archive.
- Notification details use a simpler header/footer, centered content actions, and a footer date with full date/time tooltip. Service messages no longer resize the dialog footer; empty lists show a larger centered secondary message.
- Updateable programs precede Last Update. Update status indicates available updates; history uses aligned columns, status icons, Material expansion icons, a frame and previous/target versions when available. Backup information and cleanup share a row outside History.
- New notification/update labels aligned across 91 languages, translation cache refreshed, and affected dates formatted using the UI language.
- Default Lailama context window increased from 2048 to 8192 for unset options; existing selected values are preserved. Context Window controls actual native context capacity.
- Updated frontend included in the HomeGenie application assets.

### Fixed

- MIG.Audio 1.0.1 exposes only `0` and `service` in both speech interfaces. Request addresses no longer create modules; HTTP results and addressed events remain unchanged. This supersedes the unshipped idle-expiry implementation. HG module automations do not receive events for unregistered addresses. Development Linux Vulkan acceptance passed for chat recognition and synthesis (synthesis from two PCs); the active module list contains only `0`/`service` per audio interface. The maintainer published 1.0.1, updated the package, rebuilt and restarted Vulkan, and reconfirmed both synthesis and recognition. Model-download lifecycle checks remain separate. Both audio domains are hidden from Add widget; engine/service modules retain Generic type. HomeGenie's module-recovery garbage is unchanged and tracked separately.

- Custom-widget component changes discard the previous saved size so the new widget can apply its declared default. Bound-module-only changes preserve the chosen size.
- Free-size chat previews can opt into `fillWidth` to follow both narrowing and widening; fixed-size presets retain their behavior. The reverted dashboard-wide sizing experiment is excluded.
- Chat speech excludes widget source payloads from spoken answers.
- Gemini presentation feedback normalizes persistent context/capability selections consistently with ordinary requests, avoiding false stale-profile rejections.
- Local inference workers retain ownership of native resources until inference/reset completes; initialization failures retain full diagnostics and use bounded cleanup. This addresses concrete lifetime defects, but the historical native core dump has not been conclusively diagnosed.
- DirectML package reference restricted to supported Windows runtime targets, avoiding the unconditional dependency in Linux Vulkan builds; the maintainer reported successful Vulkan tests after a clean rebuild.

### Verification and remaining work

- Maintainer confirmed Gemini presentation/feedback, chart-pulse, chat-preview shrinking/growth, and the notification-detail/updateable-row presentation. Latest Qwen 4B output uses presentation/free-size/import guidance but still contains generated binding/counter/layout defects; it is not recorded as full interaction acceptance.
- Focused backend, speech/audio, sizing and Angular compilation checks passed at implementation checkpoints. Full final release-suite/build and bundled resource/cache verification remain required; the earlier 493-case backend checkpoint is not a new run against this entire release candidate.
- Deferred: intermittent blank local chat after an error/restart, clearer ordinary-chat context-overflow errors, dashboard free-size layout, remaining native lifetime acceptance and optional speech captions. See the [roadmap](docs/roadmap.md) for evidence and scope.

Release publication uses the head commit message plus generated GitHub notes. This file is a maintained summary; no release/tag is created by updating it.
