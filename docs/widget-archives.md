# Widget archives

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

The `path` field identifies the chosen component without an extension. HG derives `dashboard`, `dashboards` and `components` from the actual files. An optional preview image must be included. A single `widget` target may include its matching `.module.js` and `.i18n.json`. A `folder` target can include nested widgets and shared assets.

## Import and conflict review

Only import trusted code. HG accepts previous version 1 archives without a path and legacy archives with a root marker, including empty markers and `{}`. YoT displays the available metadata without executing the entry component. The importer installs only local payload files. ZIP imports create no installation receipts or metadata sidecars. The repository and package workflows remain separate.

HG skips byte-identical destinations, adds missing files and requires confirmation for replacements. It rechecks the ZIP and destination hashes on confirmation. Changes invalidate the review. The token is not a publisher signature. Import validates paths, links, duplicate names, translations, payload membership and scope. On a copy failure HG attempts to restore replaced files and remove newly written files. The export limit is 2,048 files and 128 MiB plus a 1 MiB manifest. Upload limits may be lower.

## Commands in the widget configuration API

| Command | Behavior |
| --- | --- |
| `Widgets.ArchiveInfo` | POST JSON with `target` and boolean `folder` to enumerate files, sizes and components without saving. |
| `Widgets.ExportSelection` | POST `target`, `folder`, an array of selected `files` and a `metadata` object containing `path` and any optional editorial fields. |
| `Widgets.Export` | The single-widget GET names the component explicitly in its first option. |
| `Widgets.ExportFolder` | GET with folder and entry component as two encoded options. |
| `Widgets.ImportPreview` | POST multipart `uploadFile` for metadata, files, unchanged files, conflicts and token. |
| `Widgets.ImportConfirm` | POST the same ZIP with the review token as the first option. |
| `Widgets.Import` | The legacy API refuses replacements without a review. |

See the [roadmap](roadmap.md) for future package support.

