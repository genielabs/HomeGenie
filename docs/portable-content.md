# Portable content and automated previews

Design proposal, 2026-12-16. No runtime or archive format changes are implied.

## Pilot on Vulkan

The RSS program observed at local address 1100 publishes an edition via `News.Edition`. Its current four tracks contain text and an audio route. The generated WAV files for this edition total 8,414,640 bytes. The `cyberpunk-news/city-news` widget binds to that program, fetches blobs via `News.Audio` and advances through the tracks. The server rotates editions. Neither an absolute audio route nor a local program number is a durable reference.

Build two deliverables from the same player.

1. **A published episode.** A self-contained widget folder plays one immutable edition. No server, model, voice engine or network access is required after installation. Use a short original test script and cleared assets for distribution.
2. **A live channel.** An HG package supplies the player plus the program that refreshes the edition. The target installation resolves the AI and voice services, feed configuration and optional schedule. Bind by capability and logical identity. Keep credentials and instance IDs local. Panel can play a published edition independently or bind to an authorized server for live updates.

## PK1 — A real round trip with existing tools

- Read the edition ID once, copy all tracks to staging and verify the edition has not changed before committing. On rotation, retry or keep the last complete edition. Replace API routes with relative paths. No edits to the live producer are needed for the initial experiment.
- Use the existing [folder archive](widget-archives.md) with a root entry component and an assets directory. The player reads a content file. The following fragment illustrates a single track, with times in seconds relative to its audio file. It is application data, not a new packaging standard.

```json
{
  "tracks": [
    {
      "text": "The last train crosses the bridge at dusk.",
      "audio": "assets/01.wav",
      "cues": [
        { "at": 0, "image": "assets/bridge.webp" },
        { "at": 3.2, "image": "assets/train.webp" }
      ]
    }
  ]
}
```

- Start with one manually drawn scene per track. Drive animation, subtitles and speech balloons from the audio playback position. Recompute the active cue on pause, seek and replay. Use track boundaries until reliable finer timing is available. If audio is unavailable, let readers step through text and images. Keep a reduced-motion mode.
- Reinstall in a clean HG library and test a staged Panel catalog entry. Check relative path resolution, audio MIME types, seeking, nested assets, offline start, missing files and preview rendering. Panel currently budgets 16 MiB including the preview. HG repository installation allows 128 files and 64 MiB total with a 16 MiB response limit. Folder ZIP import has separate limits. Measure actual package size before considering alternative audio encodings or streaming. Keep the four WAVs as the initial baseline.
- Pass when the player survives a server shutdown and edition rotation, contains no live routes or private configuration, and reproduces all four sections after transfer. A narrated comic should use the same player with different scenes and cues. A separate component per scene is optional.

### PK1 verification, 2026-12-17

A local test froze a different four-track edition after checking it had not rotated during capture. The WAVs totalled 7,528,684 bytes. The pilot adapted a copy of the player to use relative files resolved from the loaded zuix component, removed the live program binding and host stylesheet import, and added two test SVG cues per track. The host supplied zuix locally.

- Server archive test using the existing WidgetArchive implementation. Exporting just the component included zero WAVs. Exporting the folder produced a 6,706,056-byte ZIP with widget.info and 18 payload files. Review and import into a clean library preserved all 18 SHA-256 hashes. Always select the folder for this pilot.
- Local browser test with external resources blocked. Both the custom element and direct zuix loading started each imported track, paused and sought to five seconds, and displayed the second cue. Track changes were manual. The live producer was untouched.
- The 7,553,003-byte payload fits Panel's 16 MiB budget before adding the catalog preview. Still verify YoT import and playback, staged Panel catalog installation and offline restart, automatic transitions, missing audio and preview capture. Keep PK1 open until these checks pass. The local sample is private and is not part of the public catalog.

### PK1.1 — Component resources

Single-widget archives now include the matching [component resource directory](widget-archives.md#component-resources). Prefer this layout for new editions. The earlier experiment used a shared folder beside the component and still requires folder export. Test the updated pilot on both hosts before closing PK1.

## PK2 — One definition of contents, different installation targets

Reuse `widget.info` for component identity and selection, `package.json` for HG-managed dependencies and lifecycle, and the repository index for discovery. Generate catalog data from validated contents. Keep plain widget ZIPs and existing catalog entries compatible. Do not silently run an embedded program on import.

First test the existing theme package upgrade path, then add a live news producer. List required and optional programs, services and schedules before installation. Resolve occupied program addresses and conflicting files before writing. Stage and verify files, record the installed hashes locally and retain user changes during upgrades and removal. Inject a failed update and verify recovery of the previous version and bindings. Test Panel against an offline episode, a live channel without a server and one with an authorized server.

## PV1 — Public previews

The catalog currently has 31 referenced preview files, including 15 dashboard entries. YoT Preview Lab already compares native, SVG and DOM capture. HG stores component WebP previews with revision checks. Reuse these experiments and compare them with browser screenshots in a controlled renderer.

1. Start with a simple control, Room Air, Daylight, a WebGL game and the news player. Load each in an isolated browser profile without credentials, device writes, audio output or live data. Fix viewport, language, demo data, clock and animation position.
2. Wait for fonts, images and a meaningful frame. Allow an optional readiness signal and a bounded timeout. Capture the component only. Check blank frames, missing resources, clipping and animation stability. Compare two runs.
3. Produce a contact sheet for review. Keep an existing approved preview on failure and respect manual overrides. Rebuild only when relevant files, dependencies, fixtures or renderer settings change. Publish the selected output at the path declared in the catalog.
4. Validate all 31 entries. Keep the current catalog image format until both clients have been tested. Use the same pipeline for manually authored and AI-generated packages.

## PV2 — Personal dashboard previews

A component preview is reusable. A dashboard thumbnail represents one configured instance, including layout, bindings and theme. Key it by server, user/profile and stable dashboard identity. Capture before leaving a dashboard, including drawer switches, without controls or overlays. Keep the previous image if capture fails. Use a neutral placeholder for sensitive views and omit camera frames by default. Invalidate on relevant edits, clear private cached images on profile removal and never upload them to the public repository. Test two dashboards built from the same component, different profiles and rapid navigation.

## Future MCP workflow

Use the same explicit steps a human can review. Prepare the script, render voice tracks, derive scene timing, create or reuse visual assets, validate offline playback, package and preview. Resume failed work at the affected step. Retain the previous edition until the replacement passes checks. A generated draft is not approval to publish or enable recurring automation.
