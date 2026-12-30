# Widget archives

## Component resources

Keep the HTML, CSS and JavaScript files together with optional sibling .module.js and .i18n.json files. A directory with the same base name belongs to the component. Its layout is free. For example, a podcast can include a player with resources of its own.

```text
news-podcast.html
news-podcast.css
news-podcast.js
news-podcast.module.js
news-podcast/edition.json
news-podcast/audio/01.wav
news-podcast/player.html
news-podcast/player.css
news-podcast/player.js
news-podcast/player/icons/play.svg
```

In YoT and Panel, a widget controller mounted by HomeGenie can call `this.resource('audio/01.wav')` to resolve a URL. Pass a relative path without a leading slash. The helper does no I/O. Use the result with fetch, media elements or a child loader. A mounted player uses `this.resource('icons/play.svg')` relative to the player. A native zuix.js child loaded via `z-load` does not inherit HomeGenie controller members. In that child use `zuix.getResourcePath(this.context.componentId) + '/icons/play.svg'` or pass the resolved URL from its parent.

Both library lists skip the resource subtree of a complete HTML/CSS/JS component. Direct loads by path still work. Move independent widgets out of that directory before adopting the convention. The YoT editor lists local assets for confirmation before deletion. HG checks the sorted paths again before removing them and prunes empty directories only. Older component-only deletes leave assets alone. Repository installations keep their receipt-based removal.

## Editor files

Open a saved widget in YoT and choose **Files** next to Export. Pick a file and enter its path relative to the component directory, for example audio/01.wav. Uploading an existing path requires a replacement confirmation. Copy inserts a ready-to-use resource expression into the clipboard. Download and delete apply to the selected file. File operations take effect immediately, independently of saving the HTML, CSS and JavaScript buffers.

The editor reads assetRevisions from Widgets.ArchiveInfo. For Widgets.AssetUpload and Widgets.AssetDelete, send the component ID, the relative path and the revision as three individually URL-encoded options. Upload a multipart uploadFile with revision "new" for creation. For deletion POST a JSON object with confirm set to true. A changed timestamp or size invalidates a prior revision. The same scope, translation and size restrictions apply as for export. If the editor reports a conflict, refresh the list and review the current file before retrying.

## Export from YoT

Select a widget or folder, choose the files under Contents and select the component to open in a preview. The choices include complete HTML, CSS and JavaScript sets, including dashboards and composite widgets. Removing a required file clears the selection. Check any dependencies on scripts, images, translations and other widgets. HG does not discover those dependencies automatically.

Editorial fields are optional. The selection, description, author and preview apply only to this download. HG creates a single UTF-8 `widget.info` at the root of the ZIP. It never writes metadata to the widget library. Existing sidecars, hidden files and repository receipts are ignored.

## Format

Version 1 uses paths relative to `data/widgets` with forward slashes. The example below describes a folder containing a dashboard and a second widget.

```json
{
  "schemaVersion": 1,
  "scope": "folder",
  "target": "weather",
  "id": "weather",
  "version": "1.0.0",
  "name": "Weather",
  "author": "Example",
  "category": "information",
  "description": { "en": "Local weather", "it": "Meteo locale" },
  "path": "weather/main",
  "dashboard": true,
  "preview": "weather/preview.png",
  "dashboards": ["weather/main"],
  "components": ["weather/main", "weather/sensor"],
  "files": ["weather/main.css", "weather/main.html", "weather/main.js", "weather/preview.png", "weather/sensor.css", "weather/sensor.html", "weather/sensor.js"]
}
```

The `path` field identifies the chosen component without an extension. HG derives `dashboard`, `dashboards` and `components` from the actual files. An optional preview image must be included. A single `widget` target may include its matching wrapper, translations and recursive resource tree. Its only entry component is the target itself. Older servers that restrict widget scope to component files require a folder export for resources. A `folder` target can include nested widgets and shared assets.

## Import and conflict review

Only import trusted code. HG accepts previous version 1 archives without a path and legacy archives with a root marker, including empty markers and `{}`. YoT displays the available metadata without executing the entry component. The importer installs only local payload files. Confirmed v1 imports keep private package records outside the widget library. The repository and package workflows remain separate.

HG skips byte-identical destinations, adds missing files and requires confirmation for replacements. It rechecks the ZIP and destination hashes on confirmation. Changes invalidate the review. The token is not a publisher signature. Import validates paths, links, duplicate names, translations, payload membership and scope. On a copy failure HG attempts to restore replaced files and remove newly written files. The export limit is 2,048 files and 128 MiB plus a 1 MiB manifest. Upload limits may be lower.

## Commands in the widget configuration API

| Command | Behavior |
| --- | --- |
| Widgets.PackageOwner | POST a component target to resolve its package scope and entry point. |
| Widgets.DeletePackage | POST target, folder and packageId to review. Repeat with the confirmation token to remove. |
| `Widgets.ArchiveInfo` | POST JSON with `target` and boolean `folder` to enumerate files, sizes and components without saving. |
| `Widgets.ExportSelection` | POST `target`, `folder`, an array of selected `files` and a `metadata` object containing `path` and any optional editorial fields. |
| `Widgets.Export` | The single-widget GET names the component explicitly in its first option. |
| `Widgets.ExportFolder` | GET with folder and entry component as two encoded options. |
| `Widgets.ImportPreview` | POST multipart `uploadFile` for metadata, files, unchanged files, conflicts and token. |
| `Widgets.ImportConfirm` | POST the same ZIP with the review token as the first option. |
| `Widgets.Import` | The legacy API refuses replacements without a review. |

See the [roadmap](roadmap.md) for future package support.

## HG programs in a widget ZIP

The author can select one or more user programs (addresses 1000 and above) on export.
The exporter adds native `package.json` and `programs.xml` entries at the ZIP root.
The root directory `programs/` is reserved (case-insensitive). For each selected program,
HG includes only its optional `program.i18n.json` from `data/programs/<PID>/` at
`programs/<PID>/program.i18n.json`. The PID matches `programs.xml`. The `programFiles`
map in `widget.info` stores SHA-256 by stable program ID and relative filename,
so remapping a PID alone does not count as a change. Import checks the dictionary,
shows conflicts and writes it under the final local PID with the same rollback
as the program. Other runtime files stay local.
Both are required together and stay outside the public widget files. Programs should
report their own missing services. A static edition remains usable without the publisher.

HG reserves repository `widgets` for these packages. The package GUID and each item's
GUID identify a program across installations. The address in the ZIP links a program to its bundled files.
HG stores authoring links under the private data directory in `widget-packages`, keyed by
scope and target. Exporting again restores the selection and updates the linked programs’ package metadata. Keep this directory in backups.
Individual authoring records use SHA-256 of `widgets/{target}`. Records with the
previous `widget/` prefix remain readable. Folder keys retain their `folder/` prefix.
Moving or renaming an unpublished target can create a new identity. Pilot archives
from repository `user` get deterministic GUIDs after validation.

YoT shows Summary and Files. Programs is a virtual folder built from the validated
inventory. Review the source of the ZIP before installing. Identical files are skipped.
Replacements require an additional confirmation. For mixed ZIPs only,
`Widgets.ImportConfirm/{token}/install/all` submits the original upload and installs
the whole package. A changed archive or changed reviewed content requires a new review.
HG calls `GeneratePid()` for every new program, even when its archive address is free. A unique unmanaged
program with the same name, group, type and source can be linked in place.
A matching managed program keeps its address. New and replaced programs remain disabled.
Identical programs retain their enabled state. Inspect the code and enable individually
after installation or later under Automation → Programs. A program absent from a newer
ZIP is not removed automatically.

For mixed installations HG stores the validated inventory alongside the program catalog
in `data/packages/widgets/{PackageId}/widget.info`. The two automation editors use
`Config/Widgets.PackageInfo/{PackageId}/{Id}` to resolve the entry component by
catalog membership, independent of the local program address. If the manifest is
missing, the editors show the original identifiers. Export or import once to populate a legacy catalog.

## Re-exporting an installed widget package

`Widgets.ArchiveInfo` restores the installed manifest for the same scope and target.
The editor offers all current files and initially selects the surviving entries of
the original inventory. Select additional assets explicitly. A missing preview is
cleared and a missing entry component must be replaced. The version is editable.
Exporting preserves the package and program GUIDs and updates the local manifest.

## Original downloads and export versions

The first export and a confirmed v1 installation both create a managed package.
HG keeps one Reference in the private widget-packages record. A mixed package
stores its ZIP in data/packages/widgets/{PackageId}/original.zip. Widget-only
packages keep it beside the private record. Widgets.DownloadOriginal checks
the digest before serving the saved bytes. Legacy records migrate on write.
When a previous export has no matching ZIP, export it again to retain a copy.

Widgets.PackageOwner checks the component files against ancestor manifests.
YoT manages the same archive from each component. The file manager opens the
entry widget's resources. Widgets.DeletePackage first returns the exact removal
list and a confirmation token. Only a second request with a matching token
removes the package, its programs, local program data, generated resources,
private metadata and ZIP. A folder package owns all files below its target, including
files left out of the ZIP and components created after export. Check the removal
list carefully. Put unrelated components in a different folder before packaging.
A folder cannot take over an existing nested package by omitting it from the ZIP.

## Folder packages

Export the folder from the library to package peer components together. For
example, choose repository/neon-district/dashboard as the entry point of repository/neon-district. YoT suggests
the only dashboard when there is no saved entry point. The author can change it.
Widgets.List/packages includes folder summaries with the widget list. The original
Widgets.List response is unchanged. The editor resolves each component to the same
package, including newly created components. New files start unselected on export.
The file manager groups component sources visually, leaving ZIP paths unchanged.
Folder edits use the folder option on the asset endpoints and require a managed
folder. A component's own resources still use this.resource(). For siblings copy
the absolute /widgets/ path. The current entry point's required source files
cannot be individually deleted from the file manager.

Checksums are computed from the actual payload. The current file inventory is
compared when opening export. Added files are initially unselected. Selection,
missing files, effective preview, entry point, program sources and selected program
identities, names, descriptions, categories and authors affect version checks.
The widget ID is fixed after the first export or installation. An unchanged
selection can be exported again at the same version. Changes require a higher
version. Export checks run on the server as well as in YoT. A retained version cannot be imported again in place. Exporting and downloading never start programs.

## Widgets Repository descriptions and categories

Write a short description of what someone can do with the widget and what
makes it distinctive. Aim for one or two sentences, roughly 80 to 150
characters in the source language. These are guidelines, not length limits.
Use everyday language, mention interactive demos when available and avoid
repeating the name and type already shown on the card.

Choose the category that best matches the main use. Use `home` for device
controls, `information` for readings, weather and monitoring, `productivity`
for household tasks, `seasonal` for celebrations and `games` for games.
The dashboard flag is independent of the category.

Provide a description for every catalog locale (currently 91). Check that
translations describe the same features and keep measurements and numbers
accurate. For packages, keep the description map and category in `widget.info`
in sync with the catalog entry. Update the ZIP checksum after any change.

### Panel visibility

Set `"panel": false` on an entry in `docs/widgets/index.json` to offer it
only in the HomeGenie Server catalog. Omit the field for normal visibility
or use `true`. Panel applies this filter to saved and downloaded catalogs.
It does not change installed widgets or access through a connected server.
Use it when the widget requires a server program to function. A package
that also works without its programs can stay visible on both platforms.

### Standalone embedding

Set `"standalone": true` in `docs/widgets/index.json` only after testing the
published module on a separate origin with zuix.js alone. The Playground
then offers **Embed it** next to **Try it**. False or omitted keeps the
simulator available without offering an embed. This flag is independent
of Panel visibility and does not change installation or ZIP contents.

The HTML tag defaults to the catalog ID. Set `embedTag` if the module
registers a different custom element. Optional `embedOptions` maps lowercase
attribute names to public string literals. The Playground serializes each
value as a quoted zuix.js option and escapes it for HTML. Never store
credentials or executable expressions in these fields.

For example, the Radio Vulkan entry includes these fields:

```json
{
  "id": "radio-vulkan",
  "standalone": true,
  "embedTag": "multimedia-radio-vulkan",
  "embedOptions": {
    "source": "https://genielabs.github.io/radio-vulkan/"
  }
}
```

Standalone means the embedded widget works without a device, host API,
simulator, or local asset directory. It can still use public network
resources such as Radio Vulkan's published editions. Toggle Switch changes
local state only. When testing, copy the generated HTML to an empty page,
verify the main interaction and check for missing resources and CORS errors.
Load zuix.js only once per page. The module URL uses the catalog version
as its cache key.


#### External dependencies

List additional libraries loaded by the embedded widget in the optional
`embedDependencies` array. The embed dialog displays this information.
The widget controls loading. Keep the metadata in sync with its imports.

```json
"embedDependencies": [
  {"name": "Three.js", "version": "0.186.0", "cdn": "cdn.jsdelivr.net", "global": "THREE"}
]
```

The optional `global` field names a compatible library on `window` that
the widget can reuse. The optional `addons` array lists extra modules.
The 3D games use local assets when the host registers `zx-widget`.
On external pages they reuse Three.js r186 when available or import
the pinned ESM build from jsDelivr. Neon Hyperball 3D always imports
the matching core and postprocessing modules together on external pages.
These games require WebGL 2.

## Widgets Repository previews

Publish a static **960 x 600 pixel PNG (16:10)** named `preview.png` in each
catalog entry's base directory. Capture the running widget or dashboard at
this size or larger when possible. Keep the whole interface visible. For
other aspect ratios, scale proportionally and center on a matching background.
Avoid stretching, cropping controls or adding browser chrome.

Set `"preview": "preview.png"` in `docs/widgets/index.json`. Keep the preview
separate from the catalog's `files` list. For packaged entries, include the
same PNG in the ZIP and list its full archive path in both `preview` and
`files` in `widget.info`. Recompute the catalog's `sha256` after rebuilding
the ZIP. Keep the filename stable across releases. Panel caches files by
widget ID and version, so renaming a preview can leave existing cached
copies without an image until the cache is refreshed.

## Dashboard packages in the Widgets Repository

A catalog entry may provide an `archive` relative to its version directory and
the `sha256` of the ZIP. Keep the static `files` list for clients such as Panel
that load the dashboard without installing server programs. Publish the files
and ZIP before updating the index.

YoT requests `Widgets.RepositoryArchive` with the catalog ID and version.
HomeGenie verifies the download against the catalog. YoT checks the folder,
entry point and version during ZIP review. Check the source before confirming
installation. Review the program code before enabling it. An imported package
takes precedence over an older loose-file installation at the same path.

### Offline defaults for a new server

Set `"preinstall": true` on a catalog entry with a widget-only folder ZIP.
Keep its target at `repository/<id>` and its entry component at
`repository/<id>/<path>`. Include the preview in the archive and keep the
catalog checksum in sync. Packages with programs require manual review.

The HG project selects the archives from `docs/widgets/index.json`, verifies
SHA-256 and embeds them at build time for local builds and release publishing.
The YoT setup wizard calls `Widgets.Preinstall` during fresh setup, before
starting program configuration. It skips this step on backup restore and
when resuming a session. HG leaves existing target directories alone and
imports the other ZIPs using the normal package records and original archives.
Updating HG does not reinstall removed dashboards. Use the repository to
install them again or update an installed version.

## Hybrid widgets

When the same component should work as a card and as an entire dashboard, declare both capabilities in a literal controller field.

```js
settings = {
  defaultSize: 'large',
  sizeOptions: ['small', 'medium', 'large'],
  dashboard: true
};
```

Keep the normal card sizes in `sizeOptions`. Reserve the empty string for free sizing. The host offers **Add to dashboard** for a card and **Create dashboard** for a dedicated page. Only the dedicated page receives `configuration.size === 'dashboard'`. Use `this.context.options().dashboardPage` to detect the live dashboard surface. A preview can have the dashboard size without being a live page.

Reuse the same view, module bindings and subscriptions. On the full page, size the root to `var(--dashboard-page-height, 100%)` and adapt the layout to the available width and height. For example, a weather station can stack readings in portrait and place them side by side in landscape. Verify both orientations and each supported card size.

### Catalog and discovery

Use `"dashboard": false, "hybrid": true` in the repository index for a hybrid entry. A dashboard-only entry has `"dashboard": true` and a controller with `defaultSize: 'dashboard'`. Ordinary cards can omit the hybrid flag.

HomeGenie reads the controller settings without executing JavaScript. Use a literal boolean and avoid computed keys or spreads in the settings object. `Widgets.DashboardList/capabilities` returns separate `dashboards` and `hybrids` arrays. The original `Widgets.DashboardList` response and the archive dashboard list remain limited to dashboard-only components for compatibility. After installation, the controller determines the available actions.

See [Weather Station Landscape](widgets/weather-station-landscape/README.md) for a working example.

## Widget size compatibility

Use `large` for the widest preset in defaultSize and sizeOptions. Updated Server and Panel hosts also accept the deprecated spelling 'big' in controllers and saved preferences. Deploy the host update before installing new widgets on older systems. Dashboard mode and content-driven sizing are unchanged.

Use `free` (legacy `''`) for content-driven sizing. Include it in `sizeOptions` to let users return to Free. With `fillWidth:true` a free preview follows the chat width. The Full width checkbox overrides the preview temporarily without changing the saved widget or dashboard.
