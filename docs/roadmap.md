# Roadmap

Updated 2026-12-17. This roadmap covers HomeGenie Server, YoT and HomeGenie Panel. Commit references below belong to the named project. See the [server changelog](../CHANGELOG.md).

This is the active task list. Detailed stage-by-stage decisions, earlier API names, test counts and acceptance evidence are preserved in [implementation history](roadmap-history.md); they do not override this status. Completed work is not reopened merely because an earlier checkpoint still says pending.

## Urgent follow-up after the Lailama, LLamaSharp and Qwen4 tests

- [ ] Isolate Lailama native inference in a local worker process. Keep model loading, MTMD and GPU contexts in the worker. Preserve streaming, cancellation, metrics and image support through local IPC. Stop retry loops after a crash and surface a provider error. Verify that terminating the worker leaves schedules, automations and other providers running. A system-wide GPU hang remains a separate risk.
- [ ] Keep Vision on CPU in shipped builds (HG57.52). Before reconsidering GPU encoding, reproduce the Iris Xe device loss in isolation, compare CPU/GPU features and logits, and repeat Q3 and Q8 cold loads, image requests and cancellation with MTP on and off. Require valid outputs and stable operation across reloads.

- [ ] Give HomeGenie Playground a prominent link on the homegenie.it homepage so visitors can try widgets directly.
- [ ] Review the HomeGenie homepage layout using the Playground homepage as a design reference.
- [ ] Introduce and link to Playground in the HomeGenie repository README.
- [ ] Introduce and link back to HomeGenie in both the Radio Vulkan and Playground READMEs.

## Lailama maintenance

- [ ] **At each LLamaSharp upgrade**, check whether its managed executor supports end-to-end Multi-Token Prediction (MTP) for Qwen4, including draft generation, verification and rollback. Loading MTP weights alone is insufficient. Defer integration in Lailama until this support is available. Then compare correctness and speed against standard decoding on Vulkan using the [HG57.36 benchmark](../tools/lailama-mtp/dotnet/README.md) and retain standard decoding for unsupported configurations.

## Portable content and automated previews (2026-12-16)

Next work, in parallel. See the [news edition pilot and acceptance criteria](portable-content.md) and the existing [widget and automation package phases](#portable-widgets-and-automation-packages-2026-12-08). These are plans, not shipped features.

- [ ] **PK1 — Offline edition.** Freeze one four-track bulletin as a portable widget folder with a player, text, relative audio files and a sample visual timeline. Prove export, import and offline playback in YoT and repository installation on Panel before adding a generator.
  - [x] **PK1.1a–c** — Document component resources, include the matching subtree in single-widget archives, hide internal components from discovery and review local asset deletion. Resolve resource paths in YoT and Panel. See [component resources](widget-archives.md#component-resources).
  - [x] **PK1.1d** — Manage component files in the YoT editor. Upload by relative path, replace, copy a resource expression, download and delete.
  - [x] **PK1.1e** — Run the Panel repository fixture with Radio Vulkan, interrupted download, retry and offline file reads. The fixture covers the store, not WebView playback.
  - [x] **PK1.1f** — Ship the AI Genie 0.2.11 resource guidance in both hosts.
  - [ ] **PK1.1g** — Exercise the editor against the updated Server and verify disconnected playback after a cold start on Panel.
- [ ] **PK2 — Managed packages.** Extend the existing server package lifecycle to own widget trees and assets. Deliver a live edition producer with optional programs and explicit service bindings. Test safe updates, rollback, removal and client compatibility. Keep program activation separate from installation.
  - [x] **PK2.1** — [Combined ZIP design and reuse audit](widget-program-packages.md). Verified the widget-only projection and the identities and checksums of two program records in an isolated fixture.
  - [x] **PK2.2** — Export zero, one or several HG programs from YoT without changing the source installation.
  - [x] **PK2.3** — Review the combined archive and confirm installation separately from activation.
  - [x] **PK2.3a–d** — Summary and Files tabs, per-item review, one complete installation, then source inspection and optional activation.
  - [x] **PK2.4a** — Reserve `widgets` and persist package and program GUIDs independently of runtime addresses.
  - [x] **PK2.4b–d** — Preserve and verify the original ZIP, track installed and exported content separately, show local changes and enforce export versions in HG and YoT.
  - [ ] **PK2.4e** — Check incoming versions and offer the appropriate installation or upgrade action.
  - [ ] **PK2.4f** — Restore from a verified original while preserving configuration and generated content.
  - [ ] **PK2.4g** — Exercise upgrades, rollback and removal across both inventories on an isolated server.
  - [ ] **PK2.5–6** — Verify Panel offline compatibility and document the confirmed workflow for AI Genie.
- [ ] **Remote program repositories.** Associate a local repository ID with an HTTPS base URL. Fetch and verify the catalog and package contents before installation, cache the last valid catalog, and reuse the package manager for review and updates. Keep the reserved `widgets` namespace separate. Evaluate integration with the HomeGenie portal.
- [ ] **Widget compatibility.** Specify the minimum HomeGenie Server version required by each widget, including any bundled automation programs. Keep this requirement consistent in the repository catalog and ZIP manifest and show it before installation.
- [ ] **PV1 — Repository.** Automate repeatable preview capture for ordinary widgets, animated scenes and WebGL. Use fixture data, a selected frame and visual review. Retain manual artwork. Run across the catalog, including dashboards.
- [ ] **PV2 — Personal dashboards.** Capture the last usable dashboard view without overlays, cache per local profile and show it in a YoT dashboard drawer. Never publish personal captures to the catalog.
- [ ] **Future AI generation.** Coordinate with the AI Genie roadmap. Let the Master Control Program compose, validate and package illustrated briefings and narrated animated comics. Separate generating an edition, activating an automation and publishing a package. Start with a human-reviewed draft.

## HG program setup audit (2026-12-17)

- [x] **PK3.1–2** — Reserve the programs directory in widget ZIPs. Include program.i18n.json automatically and remap it with its program at install time. Track translation changes across exports and review conflicts before replacing files.
- [x] **PK3.3** — Resolve missing program labels in YoT through ngx-translate and FileManager. Invalidate affected PIDs on package changes and dictionary edits.
- [x] **PK3.4** — Move the 91 translations for programs 651 and 652 into Neon District 1.0.1 and Isometric Room 1.0.3.
- [x] **PK3.5** — Test installation and language fallback, document program dictionaries for contributors and AI Genie.
- [x] **PK3.6** — Separate installation, optional program activation and completion. Offer dashboard creation, widget placement and direct navigation. Retire the legacy theme catalog from new HG builds.
- [ ] Simplify dashboard and widget management in YoT using Panel as a reference. Keep creation and placement accessible from the dashboard toolbar.
- [ ] **PK4 — Program file manager.** Reuse the File Tree in the program editor. Let authors explicitly select individual data files for distribution, persist relative paths in local program.info and reconstruct the selection from the installed inventory. Never include new runtime files or program.info automatically. Keep backup selection independent. Review locally edited files on update.
- [ ] **Reconcile configuration options.** Review the 13 C# programs declaring options outside the single `Program.Setup` callback. Keep run conditions outside it. Check removal of obsolete options after recompilation, new defaults, field metadata and preservation of configured values.
  - `homegenie-base` — 34 OpenWeatherMap, 142 E-Mail Account, 505 Remote Control, 583 AI Genie. Preserve the runtime refresh of the DefaultProvider selector in 583.
  - `homegenie-home` — 26 Color Lights, 27 KNX client, 78 Smart Thermostat.
  - `homegenie-ml-ai` — 910 Object Detection, 911 Pose estimation, 912 Instance Segmentation.
  - `homegenie-zwave` — 39 Level Poll, 40 Meter Watt Poll, 92 Z-Wave Thermostat Poll.
- [ ] **Review related lifecycle cases separately.** Check AddFeature in home (20, 82, 145), X10 (16) and Z-Wave (91), and UseWidget in base (900) and home-demo (401, 402). Verify each runtime's behavior before changing declarations.
- [ ] Check package upgrades and clean installs, including packages absent from the test server. Keep the AI Genie program examples and setup guidance aligned.

## HomeFlix · future review

Keep the current visual editor capture workflow and renderer queries as the baseline. The items below are proposals for a later release.

- [ ] **Playback state.** Evaluate a consistent notification interface for browser and remote playback, including renderer identity, pause, resume, stop, end of track, disconnection and changes from the TV remote. Compare it with polling AvMedia.GetTransportInfo. Avoid duplicate lighting actions and feedback loops. Test captured movie scenes in Server and the corresponding workflow in Panel.
- [ ] **Catalog resilience.** Handle missing TMDB matches, missing posters or release dates, network failures during genre and credits requests, cancellation and partial scans. Keep unmatched media playable by its original title. Preserve the last usable catalog during a failed refresh, offer retries and test a fresh offline client as well as a cached one.
- [ ] **Metadata and privacy.** Improve title and year matching and distinguish TV results from movies before requesting details and credits. Review opt-in metadata queries, document which titles leave the LAN and evaluate local artwork and a local-only mode.
- [ ] **Preview and format support.** Bound the random start and the 42-second preview by available duration. Handle short and unseekable clips, missing duration and browser autoplay restrictions. Select playable resources by declared type, codecs and destination. Test MKV sources with and without MP4/WebM alternatives and explain when a compatible renderer or a DLNA server offering conversion is needed.
- [ ] **Resume and favorites.** Check persistence on pause, exit, interrupted sessions and remote playback. Evaluate optional per-user synchronization of position, watch history and favorites between clients. Handle changed UPnP IDs, conflicts and deletion while retaining local operation. Verify a session resumed from a second device before documenting that behavior.

## HomeGenie ecosystem portal

After PK1, reuse its portable folder and the PV1 previews to replace the redirect at https://genielabs.github.io/HomeGenie/ with a visual storefront. Keep homegenie.it as the official documentation site. Retain the redirect until the portal is ready.

- [ ] Introduce Server, Mini, Panel and AI Genie with screenshots and direct links to the latest Server and Mini releases, downloads and official guides.
- [ ] Browse the existing widget catalog by category and search. Show preview cards, screenshots, requirements and a browser demo on each detail page. Reuse catalog metadata and assets without maintaining a second widget library.
- [ ] Run demos in an isolated browser environment with local module fixtures and simulated events and commands. Label simulated data, keep real devices and credentials out of demos and explain any live services needed for full functionality.
- [ ] Link to contribution instructions for Server, Mini, AI Genie and its knowledge base, widget authoring, review and publication.

## December suite release preparation

- [x] Server and Panel use the same AI Genie 0.2.10 knowledge archive. Both support recurring schedules in chat, occurrence previews and visual editing of supported timing rules and actions. See the [Scheduler guide](ai-genie-knowledge.md#recurring-schedules-in-interactive-chat).
- [x] Bundle YoT with localized calendars, Wizard changes and six schedule activity labels in 91 languages.
- [x] Panel 2.0.17 (366) sends time zone rules to Mini 1.2.71. The device handles seasonal changes locally. Older firmware continues to receive a fixed offset.
- [x] Verify location and schedule persistence after a normal PlatformIO upload on Matrix32.
- [ ] Maintainer release checks. Verify the signed Panel upgrade from 2.0.16, Mini images for supported boards and the packaged Server UI after updating from 2.0.52. Check the installed AI programs and reopen a schedule created in chat in the Wizard.
- [ ] Record publication separately for Server, Mini and Google Play.

### Follow-up

- [ ] Compare the spring transition collision on Server and Mini when a rule matches both a skipped minute and its destination. Server returned two entries for the same instant in the preview.
- [ ] Investigate memory guards for dense schedule previews and script execution on ESP32-C3. Keep the documented limitation visible until verified on hardware.

## Previous release preparation (HomeGenie 2.0.52 and Panel 2.0.15)

### Verified scope

- [x] R1. Rebuilt AI Genie 0.2.8 and compared the offline ZIP and shared contracts against both hosts. Verified 43 catalog topics, 23 available to Panel, 14 AI Genie tests and 328 Server tests with the pinned archive. Older ZIPs remain available separately for rollback.
- [x] R2. The maintainer completed Panel functional checks except live Lailama. Verified server speech and camera-based widget creation. The subsequent generation-time change passed debug compilation and simulated chat and persistence checks.
- [x] R3. The maintainer completed HG and YoT functional checks, including widget updates, camera access, voice and activity summaries. The checks below apply to the actual distribution files.
- [x] R4. Prepared the [Server changelog](../CHANGELOG.md), [camera guide](guides/chat-attachments.md), [knowledge guide](ai-genie-knowledge.md), Panel release notes and Google Play copy in 32 locales.

### Previous release checklist (historical)

- [ ] **Panel on Vulkan.** Test Lailama with a normal conversation, a read-only device query, cancellation and an unavailable server. Check that the selected provider remains unchanged.
- [ ] **AI Genie.** Commit the shared contracts and validation tools. Tag the reviewed commit `0.2.8` and compare the published archive checksum with the pinned copies. See [knowledge deployment](ai-genie-knowledge.md).
- [ ] **YoT.** Build the production UI and include it in the Server distribution. Open the packaged UI on the Server port. Verify the translated activity log, an in-place widget update and event-driven voice status.
- [ ] **HomeGenie.** Verify the final version and package metadata. Check that the build contains the new archive, skills, default prompts, updated programs and the intended MIG.Audio assembly. Test clean startup and an upgrade from 2.0.51. Preserve local program edits and custom prompts. Check a camera read with device context only, then disable sharing and check that access is denied.
- [ ] **Panel.** Build and verify the signed 2.0.15 (364) release, including a 2.0.14 upgrade. Check the generation time in a new chat. See `_stuff_to_check/panel-2.0.15.md` in the Panel repository for signing and rollout checks.
- [ ] Record the Server release and Google Play availability separately after publication.

### After release

- [ ] S1. Distinguish missing references, unavailable readings and size limits. Add optional group and type filters. Highlight anomalies and low batteries without warning about unconfigured devices.
- [ ] Resume the memory investigation separately. Compare the Server baseline, speech recognition, synthesis and video playback over time before attributing any growth to a leak.
- [ ] Review the Master Control Program loop after both releases. Keep the Lingo 2.0 feasibility study separate.

## HomeGenie 2.0.51 — launcher delivery through updates

- [x] Publish the 2.0.49 bridge and verify the actual update from 2.0.48. Publish 2.0.50 with the new portable launchers and verify the update on Raspberry Pi (maintainer, 2026-12-12).
- [x] Install and refresh the portable launcher, platform helpers and bundled README on the first server start after an update. Use a fixed file list for Windows, Linux and macOS. Leave desktop shortcuts and service registration under user control.
- [x] Test first-time installation and subsequent replacement with simulated release archives for all three platforms. Verify the 2.0.50 to 2.0.51 upgrade on Windows x64 Vulkan with a local ZIP and the tray launcher running. Confirm the launcher and README hashes and a successful start from the new launcher.
- [ ] Verify the same upgrade on native Linux and macOS installations, including executable permissions and startup from the updated launchers.

## AI Genie and the Master Control Program (2026-12-09)

Keep AI Genie's knowledge and behavior consistent across HomeGenie Server, standalone Panel and interchangeable models. The Master Control Program (MCP) coordinates the ongoing work of automations and AI Genie. Programs can keep observing and acting while the model is idle and ask it to reason again when needed. The following stages describe the direction. Start with shared knowledge and verify each stage before expanding the runtime.

### 1. Shared rules and knowledge base

- [x] Inventory Server skills, provider templates, compact Lailama instructions, Panel's Java prompts and its widget environment guide. Separate common behavior, reference material, environment-specific APIs and model transport. Preserve user-edited prompts and existing chat behavior.
- [x] Establish [ai-genie](https://github.com/genielabs/ai-genie) as the shared source. Bundle the 0.2.0 catalog with Server and integrate topic selection into the [Context Engine](ai-genie-knowledge.md). Test the common core and widget fundamentals with the cloud and compact prompt builders.
- [ ] Verify live responses with cloud and Lailama models at different context sizes before extending coverage.
- [x] Pin AI Genie 0.2.8 in Server and Panel. Check both hosts against the shared tool definitions and keep the knowledge bundles available offline.
- [x] Test Gemini, OpenAI and Claude request formats and the local Lailama prompt path offline. Check group filtering, device command receipts and automatic widget repairs for syntax and runtime errors.
- [x] After ten Server tool rounds, request a final answer with the previous results and no tools. Reject further calls before dispatch. Panel uses its own configurable call budget.
- [ ] Define how both hosts select the same core rules and relevant topics using available capabilities, target runtime and context budget. Keep device state, permissions, conversation history and personal knowledge outside the distributed bundle. Let adapters handle model-specific formatting. A reference never grants permission to run an action.
- [ ] Pilot one shared topic using the existing widget guides without changing the widget or dashboard UI. Compare the selected rules and references on Server, Lailama and standalone Panel. Check a small context window, missing topics, custom prompts and a provider change. Verify that each host describes only its available APIs. Expand to automation and the API catalog after review.

- [x] Implement `get_system_snapshot` on Server and Panel with a shared AI Genie contract. Summarize the latest available readings by group, flag partial coverage and keep missing values unknown.

### 2. Minimal tools and reusable capabilities

- [ ] Explore three operations for looking up knowledge, reading permitted context and invoking authorized actions. Extend existing context requests to retrieve individual reference topics on demand. Reuse the [shared Genie engine](guides/shared-genie-engine.md) and host APIs.
- [ ] Let AI Genie create, verify, describe and rediscover tools implemented as HG automation programs with registered APIs. Track purpose, inputs, outputs, provenance and lifecycle independently of numeric program IDs. Support inspection, reuse, revision, disabling and removal under the user's permissions.

### 3. Event-driven MCP and continuity

- [ ] Build on the program manager, scheduler, events and [background requests](guides/ai-background-requests.md). Allow a program to request reasoning with a goal, current evidence and a return path. Resume the task from confirmed results. Avoid continuous inference and handle duplicate triggers, recursion, budgets, cancellation, restarts and unavailable providers.
- [ ] Keep reference knowledge, installation-specific experience and reusable procedures distinct. Preserve goals, relevant decisions and verified tools across model changes. Keep personal data scoped to the installation and under user control.
- [ ] Let AI Genie choose how to present results from the capabilities available, including generated interfaces or an optional avatar. Keep any particular persona or visual design out of the mandatory prompt.
- [ ] Demonstrate the full cycle with a long-running automation that handles ordinary events locally, calls AI Genie for an unfamiliar case and reuses a verified solution on recurrence without another model call.

## HomeGenie Server and YoT — December update

- [x] HomeGenie 2.0.48 includes the YoT dashboard layout fixes, native color picker, persistent widget preferences and offline city search with time zones (Server `439e951b`).
- [x] Browse and install widgets from the YoT dashboard editor, configure module bindings and create full-screen dashboards. Preserve Energy Monitor row breaks when reloading a dashboard (YoT `81b3bf64`, `9626f5a2`).
- [x] Show newer widget versions in the YoT repository and update the installed component in place. Keep dashboard placement, settings and bindings. Compare installed files with the receipt, ask before replacing local edits and preserve unrelated files.
- [x] Verify a repository update on Vulkan with an existing dashboard. Check cancellation and confirmation after editing a widget, then reopen the dashboard and verify its layout, settings and module bindings.
- [x] Update the Widgets Repository after 2.0.48. Daylight 1.0.7 uses server solar schedules in YoT. Industrial Console 1.0.1 counts bound lights when the meter lacks a light count. Cyberpunk and Industrial Console now fit shorter landscape tablet screens (Server `cdcb953e`, `a9f1b75f`).

## ZigBee remote controls

- [ ] Revisit ZigBee remote control in a future release. Use an automation program with `Program.AddOption` and/or `Program.AddFeature` to associate the source remote with target modules. Decide whether to extend program 505 or create a separate program after reviewing the configuration workflow. Preserve existing IR/RF associations.
- [ ] Introduce a `Remote` module type for remote controls. Add it to `MIG.HomeAutomation.Commons.ModuleTypes` without renumbering existing types, classify supported remotes in the ZigBee driver, and check the type mapping through MIG, HomeGenie and YoT.
- [ ] Verify the chosen program with the Philips Hue Dimmer on the Raspberry Pi using `Receiver.Action` for `On`, `Off`, repeated `BrightnessUp` / `BrightnessDown` and `BrightnessStop`.

## Demo sensor profile (2026-11-07)

- [x] Sensor Simulator 410 1.0.6 uses a ScriptContext date/time/type helper for bounded seasonal/daytime temperature, humidity and luminance, with stable per-module variation and no cumulative drift. Keep feature/frequency configuration and level-based power with regular off samples. Seven isolated distributed-script scenarios passed; Vulkan updated only 410 through the backed-up program-update flow, with compilation, running state and plausible live night readings confirmed. See [sensor profile](guides/sensor-simulator.md).

## Localized clock times (YoT)

- [ ] Audit user-facing times in the event log, weather widget, scheduler, charts and tooltips. Use the regional short time of the client (LT, or LTS for seconds), preserve milliseconds where needed and verify both 12-hour and 24-hour displays. Keep scheduling time zones, stored timestamps and API formats intact.

## Standard dashboard layout (YoT)

- [x] Fix vertical jitter when a scrolled dashboard reflows. YoT removed redundant delayed layout passes, preserved vertical centering in standard and docked layouts, and added layout regression tests (`f5349d73`). Included in HomeGenie 2.0.48.

## Isometric Room dashboard

- [x] Add `isometric/isometric-room`: procedural isometric room, live light/climate/power cards and named bindings, with optional demo defaults and editable device bindings. Reuse the standard dashboard settings and existing local Three.js distribution.
- [x] Add bounded rendering, visibility/reduced-motion pause, cleanup and 11 focused controller regressions. Verify the scene, bindings, reactive simulated light changes, reload and narrow layout on Vulkan; prepare the isolated `three-room-demo` preset without replacing existing presets.
- [x] Maintainer exercised the room dashboard, its light controls and visible animation on Vulkan.
- [ ] Check hidden-tab resume and GPU usage in a longer session.

## Dashboard theme packages

- [x] Distribute Neon District and Isometric Room with their settings programs through the Widgets Repository. Use the standard ZIP review for repository installs and updates.
- [x] Ship Isometric Room, Neon District, Serra, and Radio Casa with related reusable widgets. Existing installations retain their local theme programs.

### Portable widgets and automation packages (2026-12-08)

- [x] **Phase 1 — Widget archives.** YoT exports the selected files with a user-selected entry component and optional editorial metadata in the ZIP only. Import legacy and versioned archives as local files, skip identical content and require confirmation for replacements. Keep the Widgets Repository workflow separate. See [archive format](widget-archives.md).
- [ ] **Phase 2 — Server packages.** Extend `PackageData` and `package.json` with optional widget files. Keep the installed version, file paths and SHA-256 checksums of the actual installed bytes in the local package record, independent of the incoming manifest. Skip identical files. On first install ask before replacing unrelated files. On upgrade replace unchanged managed files automatically and ask before overwriting local edits or conflicting files. Preserve modified and shared files on removal. Test upgrade, partial selection, cancellation, rollback and uninstall with a test package. Keep existing packages compatible. No global widget registry.

- [ ] **Phase 3 — Automation dependencies.** Support required and optional programs bundled as HGX, installed locally or available from a repository. Resolve by repository, package and logical program ID. Prefer stable API contracts for services and named module bindings for instance properties and events. Resolve local PIDs for options and actions, prompt on ambiguous instances and test occupied IDs, clones, missing dependencies and upgrades. Review dependencies before installation, require explicit consent for code and keep new programs disabled until activation.
- [ ] **Phase 4 — Scheduling and distribution.** Resolve schedule references through the same local bindings, avoid name collisions and require explicit activation. Share the manifest model with Panel, distinguish offline features from those requiring an authorized server connection, and generate the Widgets Repository index from manifests. Include previews, translations, compatibility, license and release information. Validate upgrades, rollback and removal across clients.

## HomeGenie Panel

- [ ] **P3 — Widget automations on Panel.** Explore how Panel can discover and bind compatible automation programs on a connected HomeGenie Server. Evaluate optional installation on a user-selected server with explicit confirmation before installation and activation. Keep standalone widget features available without a server. Panel continues to load only widget assets and leaves program execution to HG Server.

### Panel 2.0.15 (364)

- [x] Add server recognition and synthesis as independent alternatives to Android. Use the existing connection identity and keep chat provider selection separate.
- [x] Support device memory, group and snapshot queries, persistent module settings and visual references from cameras. Keep frame bytes out of the Panel transcript.
- [x] Show total activity time, including generation for new AI replies. Keep tool limits independent of generation and syntax repair. Check portable chat history at the maximum tool allowance.
- [x] Improve name matching in Lingo, keyboard focus in games and binary API transport over HTTP and MQTT.
- [x] Port Lingo improvements to YoT for Server, including multilingual dictionaries, meaningful-word matching and multiple commands.

### Panel 2.0.14 (362)

- [x] Switch dashboards from the side drawer. Show the current title, Edit and Home above the other dashboards. Refresh previews on switch and hide floating controls during capture (`098571a5`, `757a502d`).
- [x] Start new installations with two localized demo dashboards, Studio and Living Room. Open AI Genie from Home or a dashboard, expand the sheet to full screen and pass the current dashboard context to supported requests (`2069ad05`, `757a502d`).
- [x] Keep a pinned Default chat for everyday use and voice commands. In a selected chat, tap the microphone to send or hold it to dictate. Allow local commands without an AI provider (`bf8fb787`, `68fc4d97`).
- [x] Extend Lingo to 42 dictionaries with device-aware examples, local questions, keyword matching and multiple requests per message. Validate the sequence before dispatching device actions (`ca9a373a`, `a3b730d2`).
- [x] Configure tool calls per response, the overall response timeout and chat transparency. Request one final reply without tools when the call budget is exhausted (`757a502d`).
- [ ] Verify the signed 2.0.14 build and record Google Play availability. See `_stuff_to_check/panel-2.0.14.md` in the Panel repository.
- [x] H3. Port Panel’s local commands and questions to the YoT client for HomeGenie Server. Both parsers use 42 dictionaries, match significant words and validate multi-command requests before dispatch. For space-separated names, allow one intervening word between consecutive terms while preserving exact matches and rejecting ambiguous commands.
- [ ] Check the same device, group and program names on Android and the deployed YoT build. Include duplicate names, two-word gaps and mixed questions and commands.

### Lingo 2.0 — lightweight, portable chatbot feasibility study

- [ ] Prototype an offline conversational core that runs independently of Android, the browser and HomeGenie. Keep the existing Lingo command engine as the baseline. Use a shared dictionary format and a common test corpus across runtimes.
- [ ] Compare small dictionaries with larger, megabyte-scale sets. Test synonyms, follow-up references, clarification of ambiguous names and varied responses. Keep dialogue state local and require an unambiguous target before dispatching any action.
- [ ] Measure package size, peak memory, startup time, response latency and recognition accuracy on modest hardware. Track false activations separately. Use the results to decide whether to integrate the prototype into Panel and YoT.

### Earlier releases and follow-up

- [x] Refresh the Security preview in the Widgets Library and include two offline demo cameras in Panel 2.0.0 (`a66ab8a5`).
- [x] Add visual dashboard editing, offline creation, library templates and virtual devices in Panel 2.0.11 (`0e13969b`).
- [x] Publish Panel 2.0.12 (360) on Google Play with the updated Store listing. The maintainer confirmed availability on 2026-12-08. The release includes the new launcher icon, expanded localization, translated switch controls and circular module previews (`7109f218`).
- [x] Prepare HomeGenie Panel 2.0.13 (361, `b6936dc4`) with the shared AI Genie 0.2.4 knowledge package. The chat shows tool calls, results and elapsed time, supports control groups and device commands, and follows new replies unless the user scrolls up.
- [x] Configure and test bound widgets in chat. Request one syntax correction when needed and show the result in the chat and its JSON export. Allow one runtime correction for a newly generated preview. Set the chat read timeout to 15 minutes per request.
- [x] Reconnect re-enabled servers and refresh the current light color when binding a dashboard widget. Keep the current color separate from the three presets.
- [ ] Complete the 2.0.13 upgrade and device checks in the Panel repository (`_stuff_to_check/panel-2.0.13.md`). Verify the signed distribution build and record publication after the Google Play rollout.
- [x] Import and export AI Genie chats as JSON. Default to dashboards for new games unless the user requests a widget. The maintainer verified tilt controls in chat previews and game continuity across screen rotation on the emulator.
- [x] Suspend HomeGenie connections after 60 seconds in the background. Defer WebSocket retries until the app returns to the foreground. The maintainer verified timeout cancellation, suspension and reconnection on the emulator.
- [x] P1. Add **Lailama** to Panel’s AI Genie provider options and route requests through a configured HomeGenie Server connection.
- [ ] Log Gemini `usageMetadata` in debug Logcat for each AI Genie chat round, including input, output and thinking token counts when available.
- [ ] Show a specific message for Gemini `MAX_TOKENS` explaining that the response reached the model output limit. Distinguish it from a timeout or an invalid response.
- [ ] Preserve partial output when available and let AI Genie resume a truncated widget generation without starting over or replaying device commands. Validate the complete result before previewing it.
- [ ] Refresh the built-in **DLNA browser and player** in Panel using **HomeFlix** in HomeGenie Server as the reference. Show cover art and metadata while browsing the media library, and let users choose between local playback and a DLNA renderer.
- [ ] Review obsolete Panel screens, navigation paths, resources and unused code after the 2.0 redesign. Verify upgrades preserve access to saved data.
- [ ] In HomeGenie Panel, add **Remote Access** (working title) after **Preferences** in the Home screen's **Manage** section. Rework the existing **MQTT Network** screen so users can find and manage access to their home devices over the internet.
- [x] Fix interrupted scrolling in custom dashboards as the collapsible header and WebView hand off gestures. The maintainer confirmed smooth scrolling on 2026-12-08.
- [x] Apply the screen preference to Home, dashboards and library playback. Keep the display awake during active games and while AI Genie generates a reply in the foreground. Restore the user's preference when the activity ends. Panel 2.0.12 includes both changes. The generation override was tested with simulated lifecycle events.
- [ ] Verify Tilt Maze on a physical phone with Keep screen on disabled. Play using motion alone beyond the screen timeout in both the library and a dashboard. Check pause, game over, exit and background behavior.
- [x] Open and edit HomeGenie program options from custom dashboard widgets in Panel (`440c4f19`).
- [ ] In Panel, open the Cyberpunk (Neon District) weather settings, save a change and reopen the options to confirm it persisted.

## One-time scheduling

- [x] Run one-time events on the server, including when the chat is closed. Honor the saved local year during execution and occurrence lookup, remove events when their scripts finish, and flag missed events for manual removal.
- [x] Let AI Genies schedule program runs and group matching On, Off and Toggle commands into one event with bound modules. Save a localized action description and confirm the scheduled time. Manage module associations in the Scheduler and in the module scheduling dialog.
- [x] Maintainer verified delayed device actions on Vulkan before and after updating the Genie programs.
- [x] HomeGenie Mini 1.2.70 supports persistent one-time schedules and guards against duplicate execution after restart (Mini `9a021f5`).
- [ ] Verify local execution, cancellation and removal after execution on Mini hardware.
- [x] Add quick scheduling for lights and switches in Panel, including On and Off after 5, 10 or 15 minutes. Panel enables these shortcuts for HomeGenie Server 2.0.39+ and Mini 1.2.70+ (Panel `440c4f19`, `26b97dca`).

## Product dashboards

- [x] Publish Mini Robot Car in the Widgets Repository with a live camera view, touch and gamepad driving, arm and gripper controls. The catalog now serves 1.0.1 (Server `09e74243`, `dcbd3f90`).
- [ ] Verify separate camera and motion controller bindings, live JPEG video, gamepad driving, frozen-feed indication, disconnects and tab switching on Vulkan, then on the car.
- [ ] **Robot Car 3D view.** Evaluate the original Blender files for GLB export once the FPV dashboard works. Use Three.js for the optional secondary view and animate separate wheels, steering, arm and gripper where available. Distinguish commanded positions from measured positions when the firmware supplies feedback.
- [x] Publish Mini Smart Light with light controls, matrix presets, a pixel editor and a preview based on the bound device. The catalog now serves 1.0.1 (Server `76a62429`, `dcbd3f90`).
- [ ] Verify power, brightness, color, effects and strip or matrix previews on Vulkan and a physical Smart Light before bundling. Evaluate optional control of the auxiliary C2 LED where available.
- [x] **Smart Light settings.** The dashboard opens YoT’s standard settings dialog for the bound module. YoT builds numeric and checkbox controls from `Widget.OptionField.*` metadata, applies the declared field limits and saves through the module’s standard options command. The widget uses the module’s LED settings to size its preview and drawing grid.

## HTTP request bodies in MIG and HomeGenie

- [ ] **In-process system APIs (deferred until after the portal launch).** Evaluate replacing the `Api.Call()` localhost HTTP fallback with `MigClientRequest` and the existing `HomeGenieService.HandleSystemApiRequest()` dispatcher. Keep MIG and dynamic program API routing intact. Test JSON strings, anonymous objects and binary payloads, response types, errors, timeouts and commands with no response. Verify each command runs only once. Compare scheduler updates, AI Genie and Radio Vulkan against current behavior. Check archive, backup and CSV downloads both in memory and through HTTP, including content types and attachment headers.

- [ ] Preserve the incoming HTTP `Content-Type` and any declared charset as internal metadata on `MigInterfaceCommand`. Keep the original request body bytes available to existing API handlers.
- [x] Preserve UTF-8 script text when MQTT Network forwards `Script.Run` (Server `76a62429`).
- [ ] Normalize forwarded payloads in MQTT Network (program 77) using the declared charset for text while preserving binary bodies. Test plain text, JSON and binary forwarding before replacing the separate conversions for `Modules.UpdateInfo` and `Script.Run`. Verify updates reach existing Mini connection clones on Vulkan.

## Client preset synchronization (2026-11-06)

- [x] Step 1: capture immutable preset/server/preferences snapshots, serialize local writes and coalesce/serialize server requests per preset. Drain saves before switching/deleting/reloading; suppress application-induced save echoes and report failures.
- [x] Step 2: program 111 owns a coordinated atomic store in its ScriptContext, with no new core dependency, monotonic revisions, read-only legacy migration and normalized no-op comparison. Runtime module-field samples do not create revisions; widget/binding configuration and preferences do. Delete retains a hidden generation tombstone.
- [x] Step 3: reject stale writes without automatic rebasing, retain the latest local edits and offer explicit Update or Save As recovery in Preferences. Preserve recovery after fetch errors/name collisions and after edits during a recovery save. Require the new preset protocol before sending writes to the server.
- [x] Skip unchanged applied/confirmed preset writes at queue dispatch, ignoring live field samples and key order. Capture the applied model/responsive layout as the clean baseline; preserve pending/in-flight reversions and stale-write protection for subsequent real edits.
- Verification at the implementation checkpoint: Angular compilation, **337 focused frontend tests** and **22 isolated server tests** passed, including concurrency, failed publication, and lock sharing across script recompilations.
- [x] Step 4: program 111 (1.0.4) emits post-commit change events with preset/revision/operation and client/request identity. YoT filters own/duplicate/older events and shows Preferences/main-menu badges only for the selected server/preset. Offer explicit Update or Save As, preserve local data and refresh an open preset list. Remote deletion is announced without automatic fallback.
- [x] Maintainer confirmed the two-browser flow after applying an AI dashboard: the originating browser opened the dashboard, the selection persisted after reload, and the other browser used the explicit Preferences update flow.
- [ ] Deferred by maintainer (2026-11-07), Step 5: reconcile revisions after reconnect/resume to recover missed events and handle remote deletion of the selected preset explicitly. Connected clients now receive notices, but missed-event recovery and automatic deletion fallback remain separate.
- [ ] Deferred by maintainer (2026-11-07), Step 6: retain at most ten previous recoverable versions plus current. Restoring an older snapshot creates a new revision. History remains distinct from conditional-write conflict detection and deletion tombstones.

## Named widget bound modules (2026-11-06)

- [x] Add per-instance named bindings, parent inheritance, explicit-unset behavior, controller/template resolvers and configuration selectors for ordinary and custom Dashboard widgets. Preserve primary binding and complete MQTT IDs.
- [x] Share module selector presentation with classic options: device icons, name and single-line ID with leading ellipsis; retain caller filters, reset and persistence behavior. The final focused frontend regression suite passes 290 checks, including primary-selector visibility, editor menu contents and embedded header spacing.
- [x] Verify read-only dashboard instance on Vulkan: initial association and reload persistence; maintainer also confirmed functionality. Cross-browser preset refresh is a separate task above.
- [x] Document named roles and reactive composition in shared/Genie widget guidance and synchronize those prompt files to Vulkan.
- [x] Maintainer accepted the generated `smart-room` light/climate composite after correcting an AI-generated override of the built-in `bm` resolver; clarified the prompt to use the Module object directly and preserve complete IDs. The subsequent objective added a second configurable light under the same widget paths, refreshed the already open editor and retained the existing roles.
- [x] Confirm centralized configuration via the host menu without a primary module: three named selectors, shared icon/name/ID selection style and hidden empty primary selector when appropriate. Keep saved primary selections editable and preserve the classic filter contract.
- [x] Restore the host menu in the editor without requiring a primary module; verify Configure and Size, hiding Remove/Start New Row there. Put the toolbar Settings action on the right before Chat Sync. Keep Custom Dashboard layout Preferences unchanged.
- [x] Add adaptive `--widget-menu-space` header spacing: reserve space only for visible host menus and reset it after zUIx loads embedded children. Update AI guidance to avoid duplicate settings/association buttons in embedded widgets; show informational missing-binding states and configure roles at the container.
- [x] Maintainer accepted the current composite/menu/configuration UI on 2026-11-06. The local `smart-room` examples remain Vulkan test artifacts; they are not bundled product widgets. Preset synchronization is tracked separately above.

## Agentic chat objectives (2026-11-02)

- [x] First storage checkpoint: stable conversation/message IDs, persistent revisions, legacy-history migration and internal task create/read/update operations with concurrency checks, history-clear/import fencing and save rollback. See [agentic chat tasks](guides/chat-agentic-tasks.md).
- [x] Add provider-scoped conversation/task routes, persisted change events and non-blocking conditional revision reconciliation for open YoT chats. Recover dropped events and preserve input, unchanged messages and scroll. Cross-browser updates/Stop and dashboard live revision were accepted by the maintainer.
- [x] Add dedicated YoT task cards, stable expandable operation details and renderer selection via `Program.UiType` / `AI.Task.Id`. Implement cooperative cancellation requests and restart/import recovery; success, failure and cooperative Stop were accepted with the demonstration runner. Restart/import live checks remain separate.
- [x] Prepare the local-only Vulkan demonstration (program 1031, Tests): public task APIs, simulated completion/error/long-run modes, cooperative cancellation and no automatic startup. Eight isolated worker tests and actual script compilation passed; installed idle, without inference/device operations.
- [x] Deterministic runner accepted by the maintainer: success, simulated failure, Stop, refresh and synchronized updates/Stop in two browsers.
- [x] Implement the first bounded Gemini widget objective loop: explicit composer action, one runner per goal, real source saves/readback, owned widget namespace, bounded repairs and persisted editor links.
- [x] First live Gemini set/composition: saved clock, counter and parent Web Component; individual and composite rendering confirmed by maintainer screenshots.
- [x] Implement explicit revision of existing objective results with stable widget paths, source context, separate progress cards and pre-save checks for concurrent/manual changes.
- [x] Live in-place revision accepted by the maintainer: composite changed to horizontal layout using the same widgets. Add explicit same-URL Edit reload, preserving unsaved buffers through confirmation and reload failures.
- [x] Add automation-program steps to objectives by reusing the existing deployment/compilation/recovery pipeline; persist program results and allow revisions of selected owned programs.
- [x] Program/widget objective execution and revision accepted by the maintainer, preserving program IDs and widget paths; same-URL editor reload was exercised during iteration. Dashboard creation and live revision are now accepted separately below.
- [x] Add the Automation goal to the shared objective flow. Gemini creation, compilation and execution, in-place revision of a selected user program, and refresh of the open editor were confirmed on Vulkan. Reuse the Automan program row for live state, messages, progress and controls.
- [x] Enable Gemini cloning with a unique route and history per PID. On Vulkan, the maintainer verified independent chat, image input and an automation objective on clone 1045. The generated RSS program reported 15 articles and completed at 100%.
- [x] Refresh the provider selector from registration and disable/remove events. The maintainer confirmed disable and re-enable on Vulkan. Gemini and the clone emit registration, and Lailama 940 was aligned to the packaged version and verified Ready with the same model and history.
- [ ] Retest live Stop with objectives running on two Gemini instances, and verify a newly cloned provider appears in the open selector while a draft stays on the selected chat.
- [ ] Let users keep several named conversations for one provider and switch between them in chat. Evaluate a provider-specific `chats/` subfolder for storing conversations and their attachments, preserving the existing conversation and import/export flow.
- [x] Let Gemini objectives read multiple URLs or local files in one run. The maintainer verified a two-file comparison on Vulkan.
- [x] Persist objective and step timestamps, show elapsed time per step and the total at completion, and keep the selected goal types after an accepted submission. Vulkan API checks confirmed timestamp persistence and stable step start times.
- [x] Narrate live step title changes and offer Try a fix for failed objectives with partial results. The maintainer confirmed that a manual revision completed the seven-widget chain using the four widgets already saved. Focused checks covered the new button and its disappearance on an accepted revision.
- [ ] Verify objective timing, speech and Try a fix in a live YoT session. Also verify sleep/reconnect, clearing history during an active objective, and recovery of interrupted or imported tasks.
- [ ] Persist the outcome reported by the source runner in each read step. For URL failures, show the actual HTTP status in step details when the server returns one. Ground Genie summaries of access errors in the recorded outcome.
- [ ] Enable Automation objectives for Lailama in stages using the shared runner. Start with URL and local text-file reading, then verify a comparison of two sources with a local model. Keep source results available across steps within the model context budget. Validate program creation, compilation and execution separately.

## AI product direction and local inference checkpoint (2026-10-27)

- [x] Implement shared image-attachment storage/history and capability discovery, Gemini transport and YoT composer/preview support. See [chat attachments](guides/chat-attachments.md).
- [x] Confirm live Gemini image description and follow-up without reattaching the image (maintainer test, 2026-11-02). Attachment API retrieval also verified.
- [ ] Complete second-browser history, portable image export/import and history-clear cleanup acceptance.
- [ ] Deferred by maintainer (2026-11-02): integrate Lailama MTMD/projector lifecycle and validate image-capable models. Keep local attachments disabled while consolidating Gemini/shared attachments.

- [x] Add targeted empty-GUID compiler-output cleanup and fix failed C# emission leaving empty DLL/PDB pairs. Preserve active numeric assemblies; leave `tmp/` Z-Wave cache and `_update/` downloads/recovery backups outside this intervention. Live startup acceptance remains pending.

- [x] Implement early optional core post-update housekeeping before interfaces/automation, with durable step revisions and non-blocking state/filesystem error handling. Keep only empty-GUID compiler temporary cleanup in this release; LLamaSharp binary verification/cleanup and the publish inventory are explicitly excluded by maintainer decision (2026-10-29). See [post-update checks](guides/post-update-checks.md).
- [ ] Confirm the first real Linux startup removes only eligible empty compiler temporaries, preserves active programs and user data, and skips the completed step on a subsequent restart. Confirm cleanup/state errors do not block startup; symbolic-link acceptance remains pending on Linux.

- [x] Record local model evaluations and the clean LLamaSharp 0.30.0 Vulkan deployment with real loading/inference evidence. See [evaluation checkpoint](local-llm-evaluation-20261027.md). Keep GPU/native stability, API/WebSocket stalls and final release validation open; successful inference does not close those issues.
- [ ] Extend dashboard creation and widget placement/configuration to other providers when their capability and tool support can be verified. Gemini is the confirmed baseline.
- [ ] Validate basic generated automation programs through compilation and execution, separately from general reasoning benchmarks.
- Maintainer decision: pause broad local-model selection work after recording results. Ship the five-model catalog with optional sampling/batch profiles; keep runners 1028/1029 development-only and revisit comparisons only for a concrete integration need; do not block dashboard/widget work on finding a perfect small LLM.

## Filesystem operation hardening (2026-10-24)

Context: commit `1e0ed4f2` documents secure deployment and private vulnerability reporting; the preceding `4c08268c` introduces package path containment. Keep this follow-up separate from the package patch already confirmed by Yuan. Initial findings came from static analysis. Subsequent isolated Windows fixtures reproduced widget containment defects and verified the fixes; the maintainer confirmed valid widget export/import and Unicode wallpaper upload/display on Linux Vulkan. No anomalous requests were sent to the running backend. Follow [the security policy](../SECURITY.md) for suspected vulnerabilities.

Use protections scoped to each operation, reusing the package containment guard where appropriate. Do not globally prohibit writes to `programs/`: prevent unrelated operations from reaching it while preserving authorized program editing and code installation. Implement the following blocks in order, as separate, reviewable changes.

1. [x] **Widget confinement.** Guard Add/Save/Delete/Export and final WidgetImport copies; correct nested directory separators, module-file deletion, export metadata preservation and per-request import/export workspaces. Close ZIP resources on failures. Isolated Windows fixture: 72/72 checks; maintainer confirmed valid export/import on Linux Vulkan. This does not claim Linux containment or complete HTTP gateway regression coverage.
2. [x] **Arduino sketch files.** Validate numeric PID and existing Arduino program, contain main/project file access and reject links. Preserve historical editor responses and main alias. Isolated Windows fixture: 114/114 checks. The five legacy editor endpoints are now explicitly disabled at handler entry pending YoT support; internal Arduino engine/factory remain available. No live Arduino compile/upload acceptance is claimed.
3. [x] **Wallpaper uploads.** Validate multipart filename and explicit destination before writing; guard deletion too. MIG 1.3.12 fixes byte offsets for Unicode multipart filenames (68/68 isolated parser cases). Maintainer updated MIG, rebuilt Vulkan and confirmed Unicode wallpaper upload/display. No live byte-for-byte hash comparison or Linux containment regression is claimed.
4. [ ] **Isolated temporary workspaces (deferred by maintainer, 2026-10-24).** Replace shared temporary names/directories in import flows with an operation-owned workspace; limit cleanup to that workspace and prevent concurrent-operation collisions or cross-cleanup. Backup restoration spans multiple requests: retain operation state between steps rather than creating a different directory indiscriminately for each request. Widget import/export are already isolated; other import and backup flows remain pending.
5. [ ] **Final import and restore copies (deferred by maintainer, 2026-10-24).** Audit copies into widgets, data and configuration independently of archive extraction. Enforce permitted final destinations, including symbolic-link checks: safe extraction alone does not establish that subsequent copies are safe. WidgetImport final copies are already guarded; other import/restore paths remain pending.
6. [ ] **Updates and interfaces.** Preserve their authorized ability to install code while checking staging containment and intended final destinations. Review backup/update extraction and copies separately. Inspect TGZ handling against the actual library in use; a different implementation from ZIP is not by itself evidence of a vulnerability. Direct legacy Interface.Import/Interface.Install endpoints are disabled at handler entry. InterfaceInstall remains used internally by legacy package restore; its hardening is still pending. HomeGenie release updates and current interface configuration APIs remain enabled.

- [x] **Disable unsupported legacy endpoints.** Return an explicit error before file access for the five Programs.Arduino.File* commands and Interface.Import/Interface.Install. Keep their hardened implementation for future UI integration and preserve internal functions, including InterfaceInstall via InstallPackageOld during legacy backup restore. The separate legacy Package.Install route is not disabled by this change and must be considered in the remaining import/restore review.
- [ ] **YoT legacy feature integration.** Implement UI flows for Arduino editing and direct interface import/install before re-enabling these endpoints. Require full HTTP and Linux regression/acceptance checks, and complete remaining interface-install path hardening first; do not enable them merely because their internal functions are available.

- **Deferred scope (maintainer decision, 2026-10-24):** revisit temporary-file/workspace management and final-copy containment in the remaining import and backup/restore flows in a later work session. No further implementation is planned in the current consolidation. Preserve the widget workspace/final-copy fixes already completed; do not reopen or revert them. When resumed, retain multi-request restore state and review concurrency, operation-owned cleanup and destination-link checks together.

- [ ] **Acceptance for every block.** Use sentinel files outside the allowed directory to detect unintended reads, writes or deletion; cover absolute and relative paths, Windows/Linux separators, symbolic links and concurrent requests. Alongside rejected inputs, verify valid nested widgets, sketch editing, import, backup restoration and updates. Run security cases in an isolated test environment, not against the development backend. Record results per operation before marking its item complete.

## Confirmed acceptance (2026-10-24)

- [x] Complete the chat widget button/status layout; maintainer accepted the result.
- [x] Confirm HomeGenie Mini 1.2.68 release CI and artifacts; details are tracked in its own roadmap and changelog.
- [x] Confirm the published website distributes the updated configurator, presets and firmware. The classic ESP32-CAM manual IO0 requirement and reported host CPU usage remain separate observations.

## Follow-up consolidation (2026-10-22)

- [x] Add saved-widget status and Update / Save As / Edit actions in YoT, backed by server history metadata through Chat History Service 577 1.0.8. Sources and request telemetry are preserved; UI metadata stays out of model context. Implementation checkpoints passed 14 focused frontend cases and 32 backend history cases.
- [x] Complete live saved-widget acceptance: the maintainer confirmed the saved state survives history reload and use from another browser, with Edit, Update and Save As tested (2026-10-24). Persistence remains in server-side history metadata.
- [x] Generate optional scripting API references from Doxygen and improve essential automation guidance. Maintainer confirmed the Gemini light-counting example, including a repeat with program context disabled. Keep detailed topic loading explicit; automatic retrieval and a complete device-operation catalog are not implemented.
- [x] Implement `Notifications.Unregister` in HomeGenie Panel notifications 580 1.0.1. Server automation programs and schedules can send Panel notifications (Server `4d55d717`).
- [x] Offer opt-in notification registration during Panel connection setup and manage it per connection for Server and Mini (Panel `440c4f19`). Mini 1.2.70 exposes `Program.NotifyPanel` to scripts (Mini `9a021f5`).
- [ ] Verify the Server unregister endpoint live and confirm that the removed registration no longer receives notifications.
- [x] Implement explicit archive verification/extraction labels and responsive 360 px minimum width in YoT's release-update dialog. The maintainer confirmed live acceptance on 2026-10-24; Raspberry Pi restart-monitoring acceptance is also recorded separately.
- [x] Complete the Update all confirmation layout with aligned address / program name / current version / target version columns. The maintainer confirmed the visual refinements and live acceptance on 2026-10-24.
- [ ] Complete final frontend resource/cache, package version/checksum, full-suite and release-build checks against the actual commit candidate. The maintainer is handling these checks; no new full-suite result or release is asserted here.
- HomeGenie Mini compatibility and device acceptance are tracked in its own `CHANGELOG.md` and `ROADMAP.md`; a passing Mini hardware test does not validate a HomeGenie Server or YoT change.

## Release consolidation (2026-10-21)

- [x] Notification list/detail and program-update UI refinements implemented. Maintainer considers updateable-program rows and notification detail satisfactory. Notification management resets when switching Active/Archive; empty lists use a centered secondary message. Dates follow the UI language.
- [x] Align six notification/update labels across all 91 languages and refresh the translation cache (46 to 47). Structural key/count-placeholder checks passed; this is not native-speaker review of every locale.
- [x] Add local Chart.js, Anime.js and Three.js assets, lifecycle/import guidance and three compact examples. Chart.js uses a native ESM bundle to avoid the Monaco AMD-loader conflict; the maintainer confirmed chart-pulse works.
- [x] Reset a custom widget's saved size when its component changes, preserving manual size when only the bound module changes. Chat previews support opt-in fillWidth for free-size widgets; the maintainer confirmed shrinking and growth work. The reverted dashboard-wide free-size layout change is excluded and remains deferred.
- [x] Update shared widget instructions and the compact local text-provider instructions, including presentation selection, exact field/event bindings, required CSS imports, responsive sizing, local libraries, speech and feedback. Base package 1.0.54 / AI Genie 583 0.22.1 installed successfully on development. Latest focused verification: 63 backend cases, 19 speech/audio checks, four widget-size checks and Angular compilation passed at their respective checkpoints; these are not a fresh full release-suite run.
- [x] Maintainer rebuilt the frontend on 2026-10-21. The shipped main bundle was replaced and contains preview-fill-width and speech settings. Final resource/hash checks and release CI remain separate.
- [ ] Finish current live tests and final release verification: production frontend resources/cache manifest, package/version/checksum consistency, full backend suite and release build. Prepare commits without including accidental executable-mode changes or the obsolete free-size test left by reverted work. No tag/publication has been performed.
- [ ] Maintain native Lailama acceptance separately: ordinary inference, failed startup and stop/model change during inference. The historical core-dump cause is unconfirmed without a native stack; do not describe it as definitively fixed.
- [ ] Revisit dashboard free-size sizing separately, with an agreed design before implementation. Do not reapply the reverted broad sizing change as part of consolidation.
- [ ] Review the personal Lailama prompt separately: basic language/device guidance is still useful, but legacy SYSTEM REPORT / SCHEDULED_TASK assumptions and success-before-result examples need review. Keep widget guidance in the shared capability instructions rather than duplicating it in the personal prompt.

## Feature setup (v2.0.41)

- [x] Add resumable feature setup after package installation. VisionCore NVR uses an existing FFmpeg installation when available, offers guided installation on Windows x64 and supported Linux systems, and provides manual instructions on macOS. Video Input and Video Recorder share the detected executables. A skipped NVR step can be opened later from Programs.
- [x] Add the optional AI Genie setup step for cloud providers and Lailama. Both Done and Skip close the AI Genie setup step. Localize both setup widgets in the 91 YoT languages.
- [x] Maintainer confirmed the v2.0.41 wizard on a clean installation and a successful update on Raspberry Pi.
- [ ] **Weather Forecast.** Add an optional setup widget for the existing OpenWeatherMap program (34) before **VisionCore NVR**. Prefill the editable `Location` and `Language` options from choices made in earlier wizard steps and let the user enter the API key (APPID) in the existing password field. Under the **Weather Forecast** title, explain that HomeGenie uses OpenWeatherMap to show current conditions and forecasts for the selected location. Explain that users can obtain a key from their OpenWeather account and link to the [official setup guide](https://openweathermap.org/appid). Localize the widget like the existing feature setup widgets.

## Next activities

- [x] Retire specialized Genie programs 930, 931 and 932 from shipped homegenie-ml-ai manifests/program bundles, preset modules (including the shipped demo client preset) and dedicated prompt files; package version 1.0.69. No other package depends on them. Current program code, checksums, shared skills and optional legacy-disabling support are preserved. Package install/restore remains additive and installed retired programs/clones, options and histories are not removed or disabled. Added update-planner preservation coverage and clarified technical documentation references.

- [x] Consolidate the active roadmap and preserve historical evidence without treating unverified tests as passed. Prepare separate HomeGenie and YoT commit descriptions; the maintainer performs commits.
- [x] Complete AI Genie default-provider settings and scheduler provider labels in all 91 supported languages. Added the six missing keys in the other 89 locales, preserving unrelated values. Structural audit of 728 files across eight catalogs found no missing keys, empty translations, value-type mismatches or interpolation-token mismatches against English. Existing decorative separator duplicates in English/Italian were retained. Distributed and Vulkan HomeGenie catalogs match the source; service-worker translation hashes were refreshed. This is structural completeness validation, not native-speaker review of every existing translation.
- [ ] Review current documentation, website guidance and examples against the public Request APIs. Keep historical Automan examples identified with their actual legacy program; do not silently rewrite their original workflow. Review the longer shared-engine guide's intermediate-stage descriptions as well.
- [x] Local release-readiness assessment (2026-10-18): all 31 owned programs in homegenie-base/homegenie-ml-ai have matching script/XML/manifest checksums and versions; cross-package program versions/checksums agree. Bundled main contains the new scheduler UI/rendering logic, its preset matches YoT, and all referenced application resources/cache hashes pass. The pre-existing missing favicon.svg was fixed in YoT build/test assets, SVG MIME declaration and service-worker configuration, then staged in both bundles with officially regenerated Angular manifests; live /app/favicon.svg returned HTTP 200 and image/svg+xml. Final bundled base-href is /app/ and all 14 dedicated tests passed. Together with 493 backend regressions, translation audit and live provider/scheduler acceptance, no new functional release blocker was identified. Final CI/release artifacts still depend on the actual release build; no tag or publication was performed. Release notes must explain removed APIs and regenerating saved Genie scripts. No intensive local coding test is required.
- [x] Ship OpenAI, Claude, DeepSeek and Qwen alongside Gemini. The four cloud adapters landed in v2.0.40 and appear in the v2.0.41 AI Genie setup widget when installed.

## Completed: shared Genie engine and providers

- [x] Required AI Genie utility 583, shipped in homegenie-base and categorized under AI - Machine Learning. Existing installations retain their chosen program group on package updates; the test installation was moved explicitly.
- [x] Shared context collection/composition, capability policy, canonical contracts, response coordination, device/configuration actions, automation deployment/repair, widget/composite presentation, metrics and final history persistence. Reuse Context Engine, Chat History and Action Executor rather than duplicating their responsibilities.
- [x] Gemini and Lailama connect through in-process Api.Call, including native objects/delegates where needed. Provider adapters retain transport, response strategy and session ownership; Lailama retains model download/loading/disposal. Application features share contracts, not a guarantee of equal model quality or performance.
- [x] Per-provider module preferences for context and capabilities, discovered through Program.Implements. Information sharing and execution permissions remain separate; the model cannot enable them. Profile changes restrict in-flight work and invalidate/rebuild native context as required.
- [x] Module discovery and targeted parameter reads through AI Genie, program feature catalogs and validated checkbox/slider configuration writes through the existing Modules.ParameterSet API. No generic parameter-write permission or unrestricted system-administration API is implied. See [module discovery](guides/module-discovery.md).
- [x] Program lifecycle: Completed leaves reusable helpers enabled; Quit disables without deleting sources. Common bounded compiler repair and confirmed compile-failed abort recovery protect completed/unknown effects from replay.
- [x] Program creation/update and widget/composite paths connected. Gemini composite preview, Save and dashboard persistence passed. Local standalone widget creation/presentation passed, but generated interaction had code defects; local composite functional acceptance is not claimed.
- [x] Shared turn/history projection preserves provider stores and visible/exported/imported messages. Legacy chat import works; do not normalize or rewrite working histories without a concrete requirement.

## Completed: independent requests and scheduler

Public common prefix: System.Utility/AiGenie. Provider prefixes: AI.Genies/Gemini and AI.Genies/Lailama. Public request contract: [background requests](guides/ai-background-requests.md).

- [x] Request.Generate returns generated text without executing it. Request.Execute uses the shared action coordinators. Both use Request.Status/Request.Cancel and independent, bounded in-memory jobs, without altering chat history or publishing background tokens into chat.
- [x] Explicit provider program ID or configured DefaultProvider, resolved at each request. DefaultProvider is a standard AI Genie setting; context/capability preferences stay in each provider module. Disabled/unavailable choices fail without silent fallback. Only one background job per provider; no durable queue.
- [x] Current provider policy applies to both operations. Callers cannot expand permissions. Execute retains action receipts and conservative uncertain-effect information; cancellation stops subsequent work and does not roll back dispatched actions. Do not automatically repeat uncertain requests.
- [x] Scheduler Genie select precedes the natural-language field. Each action, including each/start/end slots, stores its own provider. Explicit choices require an enabled requests.execute descriptor; an empty choice means Default.
- [x] Scheduler uses Request.Execute with native wait=true and timeoutSeconds=600, preserving the asynchronous default. Native waiting owns cancellation because escaping CLR exceptions bypass JavaScript finally in Jint. Stop following commands on a non-completed outcome; no scheduler/core changes.
- [x] Removed unified provider Prompt.Ask, Prompt.Schedule and Gemini Task.Status/queue worker without aliases. Lailama uses AI.Genies/Lailama exclusively. Legacy specialized Automan functionality remains separate.

Migration: reopen and save existing generated Genie schedules to regenerate their stored script. Custom scripts/programs using removed routes need explicit migration to Request.Generate or Request.Execute with status/cancellation handling. Do not automatically rewrite custom code, imported chat histories or saved schedules.

### Verification completed

- [x] 493 backend regressions passed, including actual Jint execution, native timeout/cancellation, disposal followed by thread interruption and subsequent-action ordering. Scheduler frontend regression and TypeScript compilation passed; full distributed 581/583/933/940 scripts compile and package checksums were verified.
- [x] User confirmed Generate for both providers, configured-default resolution and local cancellation. API Execute tests covered fresh reads, real device commands with receipts, disabled deviceControl and cancellation; test device state/preferences were restored.
- [x] Browser scheduler acceptance: Test.AiGenie.Scheduler retained Default/Gemini/Lailama selections on save/reopen. The generated script requires completed results for all three calls; actual scheduler Start at 20:58:00 and End at 20:58:28 had no Error.
- [x] During a later long local request the provider slot was busy. Disabling the event ended the script; a subsequent local Generate completed with SCHEDULER_RESUMED_OK. Both chat-history SHA256 hashes stayed unchanged across this stop/resume test.
- [x] Maintainer updated programs 583 0.20.0, 933 1.0.24 and 940 1.3.8 and reloaded the frontend before scheduler acceptance. Test event retained disabled with cron 0 0 1 1 * and short prompts restored. No remaining "install these test versions" task.

## Completed: release/program update reliability

- [x] 2026-10-22: maintainer confirmed the published v2.0.31 -> v2.0.32 update on Raspberry Pi completed with restart/installation monitoring working and no false final failure. The preceding v2.0.30 -> v2.0.31 update still displayed the old false failure: v2.0.30 shipped the earlier frontend; the corrected bundle was first included in v2.0.31 (addd6651). The already-open update dialog continues running the starting version's frontend. This closes the live Raspberry Pi acceptance check for the bundled monitoring correction.
- [x] 2026-10-19: release-update dialog now verifies the installed release, replacement process and existing System.GetBootProgress API before reporting success. It polls boot progress after observing the replacement process, tolerates transient disconnects/ready states, displays confirmed backend error details, and distinguishes an unconfirmed restart timeout from installation failure. Retry checks status only. Frontend regression coverage includes slow boots, missed events, fractional process timestamps and invalid/overflowing progress; no core changes.
- [x] RPi false release-installation error: identified a startup race in the v2.0.28 HTTP poller (YoT 6fad56b0, 2026-10-16). HTTP is reachable inside Reload() before the HomeGenieService constructor assigns UpdateChecker. On production the first DownloadStatus poll ran at 16:40:17.003 and completed at 17.159, before Reload() logged service ready at 17.969. The Config handler converts the null-updater exception into HTTP 200 with Status: Error; the original poller immediately displayed installation failure and unsubscribed. The same sequence reproduces against the original component and recovers with the corrected component. WebSocket disconnection alone schedules automatic reconnection; HTTP transport failures alone remain pending until the deadline. The actual response body was not captured on the RPi; the startup ordering and matching frontend failure are established by log/source and deterministic reproduction. The initial unsuccessful Update All attempt remains a separate unexplained symptom; the later production retry updated all four programs.

- [x] Persistent GitHub release download state, progress, partial-download/resume handling and reuse of completed downloads. Controlled install/restart tests covered release and required-program reconciliation; only the new required fixture was installed, optional/customized/disabled programs and groups/schedules were preserved, and a second startup did not repeat migration.
- [x] Common backend program update inspection, persistent update notice, Update All, stable updates view, update history and bounded backup retention/cleanup.
- [x] Production Raspberry Pi acceptance reported by the maintainer: v2.0.28 upgrade and package restore completed successfully. Reopen the spinner issue only for a reproduced failure.
- [x] Bundled frontend base-href guard and release-build enforcement. Custom-widget redraw correction consolidated in v2.0.29; do not introduce unrelated rendering optimizations.
- [x] Persistent notifications and optional, consent-based retirement of old specialized Genies. Existing settings/prompts/histories remain; no automatic destructive migration.

## Completed: audio module discovery (2026-10-21)

- [x] Prepare MIG.Audio 1.0.1-preview.1 exposing only stable `0` and `service` modules in both VoiceSynthesizer and VoiceRecognizer. Arbitrary request addresses remain valid and their events retain domain/address/property payloads; HTTP response handling is unchanged. Remove the just-added dynamic channel registry, idle timer and expiry tests rather than shipping two competing policies.
- [x] Update unit coverage and native HTTP smoke-test expectations for a stable module list. Native-free tests exercise request failures and arbitrary-address events for both interfaces. The HTTP self-test covers validation; actual native transcription/WAV generation remains separate live acceptance.
- [x] Install MIG.Audio 1.0.1-preview.1 in the development Linux Vulkan runtime with a verified backup of the previous assembly. Maintainer confirmed chat speech synthesis and recognition, with synthesis exercised from two different PCs. A subsequent read-only Modules.List check showed exactly `0` and `service` for each audio domain, all typed Generic. Both domains are excluded from YoT Add widget > Modules; retain Generic for engine/service nodes rather than reclassifying them as switches/sensors.
- [x] Maintainer published MIG.Audio 1.0.1, updated HomeGenie to that package, rebuilt and restarted the Linux Vulkan backend. Speech synthesis and recognition both continue to work with the rebuilt installation; the candidate was promoted rather than rolled back. Model-download lifecycle acceptance remains separate.
- Compatibility: HG currently routes property updates/automations only for known modules. Unregistered request-address events are still emitted by MIG.Audio but no longer update HG modules or trigger module automations. `0` and `service` retain their module semantics. YoT speech/recognition use direct HTTP results.
- The 30-minute expiry implementation and its 35-case checkpoint belong to the superseded experiment, not the released implementation. HomeGenie's garbage-retention review remains below; no garbage code changed.

## Deferred investigations and optional verification

These are not newly declared release blockers. Keep the original evidence and discuss scope before changing behavior.

- [x] Reconcile native LLamaSharp files in the existing development Vulkan build after a prior attempted upgrade to 0.30.0. Startup on 2026-10-21 failed in LLamaContextParams.Default after weights loaded. Managed 0.27.0 expects 136 bytes; static inspection found an installed CPU avx2 function writing 160 bytes, and its llama/ggml files differ from official 0.27.0. The Vulkan function is consistent with 136 bytes. Maintainer reports fresh installations do not reproduce this issue; record the previous upgrade as a possible source of mixed binaries, not a proven source/version. Confirm loaded paths and clean/rebuild the affected native family before attributing the failure or historical core dumps to this mismatch. Do not generalize this existing-build finding into a fresh-installation regression.
  - 2026-10-26: upgrade preparation now aligns core/CPU/CUDA12/Vulkan to 0.30.0, removes discontinued adapters, updates the memory-map API and passes shipped-Lailama compilation. Isolated tests: 827 passed, six Windows link cases skipped; clean linux-x64 Vulkan publish and native CPU context-defaults probe succeeded. 2026-10-27 follow-up: clean deployment and real loading/inference are now confirmed on Vulkan; prior binaries were isolated and data/configuration/models/history preserved. This closes binary reconciliation only. Intel GPU hangs/native termination and separate API/WebSocket responsiveness remain open; see the evaluation checkpoint above.

- [ ] Review `modulesGarbage` retention and add bounded/age-based cleanup if no suitable mechanism exists. HG already reconciles removals when InterfaceModulesChanged is emitted, but modules_RefreshInterface moves removed modules into this recovery collection. The current source has no periodic expiry; Clear occurs during module-database loading. Preserve deliberately configured module recovery and avoid losing user metadata. Explicitly leave garbage behavior unchanged for this audio-channel fix.

- [ ] Investigate intermittent blank Lailama chat after inference failure and context-size restart (2026-10-21). A second context change recovered the original tab; normal restarts did not reproduce the issue. The template can render an empty covering overlay for Ready/Download + empty LLM.Id + completed download. Ready/Widget.Refresh also skip history reload while a failed prompt is retained; that guard alone does not hide the composer. Verify model/status synchronization across restart/reconnection, prevent empty overlays and preserve retry input. The WebSocket reconnect handler does not itself reload module state; event loss/CPU overload and the actual historical trigger remain unconfirmed. Explicitly deferred by the maintainer; no recovery behavior changed.
- [ ] Improve Lailama context-capacity errors for ordinary chat: identify context overflow, tell the user to increase Context Window or reduce supplied context/history, and retain full exception diagnostics. Background paths already report context_limit, but the generation provider still returns the generic "Local AI inference failed. Please check the logs." Default Context Window is now 8192 (Lailama 1.3.11 / ML package 1.0.72); this is separate from implementing clearer errors.


- [ ] Investigate intermittent loss of earlier reasoning during local multi-round streaming/tool calls. Distinguish transient rendering/reset loss from saved-history loss. Reference: chat-history-1792268747142.json; earlier retention fixes did not settle every observed case.
- [ ] Optionally preserve partial local text after cancellation, marked interrupted and excluded from model context. The maintainer accepts the current saved [STOPPED] behavior; never execute partial commands.
- [x] Close the Vulkan Gemma 4 experiment. Remove the local catalog entry and restore program 940 to the packaged implementation. Gemma 4 is outside the bundled model catalog.
- [ ] Reassess local model-specific discovery/coding quality only when useful. Earlier exact 1.7B/Gemma test cases and post-compiler-recovery context-cleanup acceptance remain historical unconfirmed checks, not inferred passes from later Qwen/Gemini tests. Local composite preview/Save functional acceptance is also separate. Prefer deterministic recorded/fake outputs and brief live tests; intensive local coding is optional. Vulkan GPU use was confirmed, so CPU fan noise alone is not evidence of GPU failure.
- [ ] A real model-download regression and automatic service relaunch through start.sh were not established by the manual test-service restarts. Revisit when those exact paths need verification; do not claim they passed.
- [ ] LoggerFactory disposal versus automation-thread shutdown race: explicitly low priority. Lailama cleanup now works, but does not close this separate host logging-lifetime issue.
- [ ] Profile chat CPU with the same dashboard, chat closed versus empty/unconfigured chat open. Cause of sustained extra CPU remains unestablished; investigate before optimizing.
- [x] Adopt explicit Preferences updates for remote preset changes, with revision checks and local edit preservation. Deferred follow-ups are listed under client preset synchronization.

## Future extensions

- [x] Refine the visual layout of the program-update "Update all" confirmation dialog, including summary/list hierarchy and aligned address, installed program name, current version and target version. The maintainer confirmed completion and live acceptance on 2026-10-24. Local-change warnings, retry selection and update execution behavior are preserved.

- [ ] Optional text-caption overlay for widget speech; utils.speech.say/stop are already implemented.



- [ ] Scheduler code caching per Genie action, not per whole schedule: explicit cacheable flag, original prompt, invalidation/regeneration and wizard round trip. Dynamic reads may live in reusable code. Do not replay partial/uncertain effects. Explicitly deferred; current execution remains unchanged.
- [ ] Optional domain skills and on-demand resource loading/MCP. Fundamental skills already follow capabilities; do not add a duplicate menu for the same choices. A skill must not enable execution permissions.
- [ ] Additional configurable field types beyond checkbox/slider and a searchable HomeGenie API operation catalog. Broader system configuration requires a separate design discussion. Smart Device timeout=0 currently means the 30-second default; disabling SmartLights.Enable affects the whole feature, not just auto-off. Do not invent a narrower setting.
- [ ] Broader mixed-action plans, composite updates and project-scoped Magik workflows, including hardware guidance and dashboard integration. Keep existing preview/Save behavior; broader autonomy is not implied.
- [ ] Durable background jobs/recovery and richer notification filters; per-user read state only if user-scoped accounts exist.
- [ ] General interface capability to opt out of automatic control-group creation, preserving existing/manual groups and module/event routing.
- [ ] RTL support and remaining AI/UX polish, including clearer result-versus-compiler-detail presentation. The chat widget button/status layout was completed and accepted by the maintainer on 2026-10-24; do not reopen it as pending.
- [ ] Revisit import normalization only for a reproduced unsupported format, lost metadata/artifact or concrete contract requirement. Normalize on import if needed, retain the original and never execute historical actions.
- [ ] Complete documentation organization/cross-link review where still needed, without moving published URLs blindly.

HomeGenie and YoT follow deliberate host conventions. Discuss core changes with the maintainer first; do not infer that an unfamiliar design is an optimization opportunity.



## Conversational widget presentation (2026-10-20)

- [x] Add optional widget.mode=presentation to the canonical schema/normalizer and shared structured/text output. Preserve existing widget behavior when omitted.
- [x] Render final presentation widgets inline without sources, Save/editor actions or the host widget menu; preserve mode on history reload and retain the normal widget lifecycle. Automated verification and maintainer acceptance are recorded separately.
- [x] Gemini presentation rendering, interaction and speech accepted by the maintainer; feedback choice retest confirmed working. Chat preview resizing in both directions was also confirmed.
- [ ] Remaining presentation acceptance: refresh pause/resume, history reload/replay, an open widget editor, and Lailama interaction quality. Do not infer these passes from rendering or prompt-contract tests.

Latest Qwen 4B test inspected from saved history on 2026-10-21: generation completed in about 167 seconds and selected presentation mode, free size, fillWidth and both CSS imports correctly. Sources still reference a missing counter_value field, update data-count without displaying the count, use a global button selector, retain fragile percentage/min-width card sizing and English labels for an Italian request. This confirms progress in mode/import selection, not a passed counter or responsive-layout execution test. No browser/runtime execution was performed for this review.

- [x] Expose widget speech synthesis as utils.speech.say(sentence) (2026-10-21). Shared playback uses the configured chat engine/browser voice settings or enabled ready local synthesizer, works with chat closed, and has Promise completion/cancellation/error handling; utils.speech.stop() stops the common channel. Explicit widget speech is independent of the automatic chat-reply toggle. Updated editor declarations and AI widget/unified instructions. Automated verification is separate from live maintainer acceptance; browser/local live widget tests remain pending. Optional caption overlay remains a future extension.
- [ ] Ship a built-in `MIG.Audio` TTS catalog with the current sherpa-onnx voices and their download URLs. Refresh it from the HomeGenie voice-model catalog on Hugging Face Hub when available and cache the last valid copy. If the remote catalog is unavailable and there is no valid cache, use the built-in catalog and its sherpa-onnx download URLs. Publish HomeGenie-converted voices such as Serena as compatible archives and keep `Models.List` as the YoT entry point.
- [ ] Evaluate removing the periodic speech presence timer between YoT tabs. Keep `BroadcastChannel`, announce `idle` on `pagehide`, and request the current state when the chat opens or the tab becomes visible. Verify that Stop works from a second tab and stale state clears on the next check after an abrupt tab exit.
- [x] Implement correlated Chat.Feedback and provider continuation without a user history row. Retain interaction context in metadata, handle duplicate events and busy/cancel states, and keep routing attached to the original provider/conversation.

Feedback continuation: implemented for Gemini and Lailama; automated verification is separate from maintainer acceptance. Gemini presentation and speech were accepted on 2026-10-20, and the maintainer subsequently confirmed feedback works after the profile-normalization fix. Remaining explicit live checks: history reload/replay, provider switch, busy/cancellation and local feedback continuation.


### Feedback profile and local native lifetime fixes (2026-10-20)

- Gemini feedback fills persistent context/capability selections before normalization, using the same preparation as a normal scoped prompt. A genuine profile change still rejects the old presentation. Maintainer's initial choice test exposed this normalization bug; after the fix the maintainer confirmed feedback works.
- Lailama background text generation and request execution now run inference and session reset in an independent worker that owns its native lease. Interrupting the caller cannot release an active inference. Failed initialization ends/transfers its lease before requesting bounded cleanup; full exception and phase logs are retained. Context Window controls actual context capacity; RAM profiles tune batch/cache only.
- Automated ownership/profile/parameter regressions are distinct from live native acceptance. These fixes address concrete defects; the historical core-dump cause remains unconfirmed without a native stack. Pending maintainer checks: failed startup, stop/change model during work, ordinary chat and background requests.

## Custom widget dashboards (2026-11-04)

- [x] Implement Layout / Standard or Custom Widget in YoT dashboard preferences, with persisted per-dashboard selection and retained standard widgets. Introduce the declarative dashboard widget size, a read-only static catalog and bounded previews.
- [x] Maintainer accepted dashboard selection, persistence, small-screen vertical scrolling and in-place revision (20 to 24 cards) without manually reloading the dashboard.
- [x] Embedded widget context accepted by the maintainer: generated custom elements reuse YoT APIs; module inheritance, explicit `:module`, explicit unbound children and `:adapter` are covered by runtime integration tests. Autonomous loading outside YoT is retained.
- [ ] Separate live recovery checks: restore Standard while preserving its widget arrangement, missing/load-failed dashboard recovery, and viewport changes with the chat drawer open.
- [x] Add `this.getModule(id, adapterId?)` to ordinary/embedded controllers, editor declarations and AI guidance; document immediate state rendering and managed module/field event subscriptions instead of polling.
- [x] Maintainer confirmed a Gemini-generated light panel with working controls and reactive light state on Vulkan.
- [ ] Verify pending/error feedback and listener disposal separately.
- [x] Ship the objective card and dashboard UI refinements in 2.0.36, including per-step activity indicators, Markdown details, and a dedicated goal edit action.
- [x] Add the bounded objective action `apply_dashboard`: save the container first, then create a named dashboard or update an explicitly named existing one through program 111's preset CAS. Persist a separate dashboard artifact and Open dashboard action. Preserve Standard widgets and same-container bindings. Only the originating unchanged page adopts the exact confirmed revision; other clients retain Preferences notices. Automated verification is distinct from live Gemini acceptance.
- [x] Maintainer confirmed Gemini dashboard creation, automatic opening, persistence after reload, and in-place refresh on Vulkan. The second browser updates through Preferences. A stale-preset application displayed the conflict and kept the saved widgets available.
- [x] Organize bundled widgets by use and theme. The widget browser supports folders, breadcrumbs, nested editor paths and preview dialogs.

## Readable AI widget paths

- [x] Replace GUID-based folders for new widget objectives with descriptive Genie proposals, host-assigned collision suffixes and persisted folder ownership. Preserve revision paths and legacy sets.
- [x] Accept first readable-path creation live on Vulkan: the clock/counter/composite set was saved under `prova-pannello`.
- [x] Maintainer confirmed in-place revisions that retained the widget paths and refreshed the open editor.
- [ ] Verify an independent goal proposing an existing folder name and editing a legacy GUID-based set.

## Chat cancellation and request ownership

- [x] Add correlated ordinary Gemini prompt cancellation/status, native cancellation propagation, late-result fences and goal-aware composer/backend exclusion while retaining editable drafts.
- [ ] Accept Stop/retry and goal-time draft/send behavior live on Vulkan, including another open browser.


## Animated Genie assistant

- [x] Remove the bundled `local-ai-chat` widget and use the standard program widget for Lailama.
- [x] Use a transparent floating Genie lantern in Isometric Room. Its animations follow chat activity, and interaction stays in the standard AI chat.

## Post-2.0.36 follow-up

- [x] Verify bundled dashboard widgets on a clean Vulkan installation with the shared power-history helper served from YoT assets and no `data/widgets/_shared` directory.
- [ ] Verify the one-time power-history migration on an upgraded 2.0.36 installation. Check that existing themes still render history, other files in `_shared` are preserved, and a subsequent startup skips the completed step.
- [ ] Verify the YoT package manager fix on Vulkan after the Raspberry Pi report. Cover a successful package change and error/timeout completion so the loading indicator clears in each case.
- [x] Update the website Dashboards page with the bundled themes and the Home Metrics example created with Gemini Genie. The local site served the updated example gallery.
