# Distributing widgets and HG programs together

Current behavior through PK3.5. See the [roadmap](roadmap.md) for pending upgrade and removal tests.

## One ZIP, two existing inventories

Use a normal [v1 widget archive](widget-archives.md) when no programs are selected. With one or more Server programs, use the same component or folder layout and add the two native HG package files at the root.

```text
widget.info
package.json
programs.xml
programs/1190/program.i18n.json
multimedia/radio-vulkan.html
multimedia/radio-vulkan.css
multimedia/radio-vulkan.js
multimedia/radio-vulkan.module.js
multimedia/radio-vulkan/index.json
multimedia/radio-vulkan/2026-12-17/edition.json
multimedia/radio-vulkan/2026-12-17/audio/...
multimedia/radio-vulkan/2026-12-17/images/...
```

- Keep the existing widget scope, entry component, component selection and file list. Only widget payload belongs in `widget.info.files`. The two HG files never enter the widget tree or the public web root. An HGX in a resource folder remains inert as far as the installer is concerned.
- Use the existing `PackageData` and `PackageDataItem` JSON shape with `programs[]` and one XML list of `ProgramBlock` records. Leave modules, groups and schedules empty in the first version. Do not copy program data directories, local options, device bindings or runtime files. Keep source data needed by the program type. Review exported source for embedded secrets.
- In the widget import path, require both package files or neither. Validate the union of root metadata and declared payload exactly. Reject missing, duplicate, ambiguous, out-of-scope or undeclared entries. Apply existing path checks and archive limits to the whole upload before splitting it. Preserve legacy widget-only and package-only workflows.
- An older widget importer rejects the extra files. A legacy package uploader may accept them without widget review. Route both updated HG entry points through the same review when both formats occur. Never send a combined ZIP to a legacy package installer. Offer ordinary widget-only export for older clients and publish only the validated widget payload to the Panel catalog.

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

## Program translations

For a portable HG program, keep translated labels in `program.i18n.json` inside `Data.GetFolder()`. Use a UTF-8 object keyed by locale with flat string keys, for example `{"en":{"Title":"News","Description":"Daily news","ConfigureOptions.Feed":"News feed"}}`. Match option names exactly. Keep usable defaults in the program source. Never key the dictionary by numeric program address or overwrite local edits during setup. Widget ZIP export includes this file automatically if present. Keep credentials and runtime data out of it.

YoT uses the standard ngx-translate missing translation handler. On the first
missing program label it reads `<PID>/program.i18n.json` through FileManager,
then merges missing labels into `HOMEGENIE.$options.<PID>` for the active language.
An exact locale overrides the base language and English. Existing built-in labels
take precedence. A missing key leaves the original program text available.
`Programs.List` is independent of localization. YoT invalidates the affected
entries after package installation, update, removal, program deletion or a
dictionary edit in the file editor. Reload the page after external changes.

## Package identity and installation

The package catalog and program XML are required together and stay outside the public widget files. Programs should
report their own missing services. A static edition remains usable without the publisher.

HG reserves repository `widgets` for these packages. The package GUID and each item's
GUID identify a program across installations. The address in the ZIP links a program to its bundled files.
HG stores authoring links under the private data directory in `widget-packages`, keyed by
scope and target. Exporting again on the same server restores the selection and
updates program ownership and the catalog without restarting programs. Keep this directory in backups.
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
Identical programs retain their enabled state. YoT offers to enable inactive programs together.
The checkbox starts selected only for an archive downloaded through the official repository.
For a local ZIP it starts cleared. To inspect the code first, leave it cleared and choose Next.
Review and enable programs later under Automation → Programs.
The final screen reports the outcome and offers to create or open a dashboard or add a widget.
A program absent from a newer
ZIP is not removed automatically.

## Original implementation audit (PK2.1)

| Existing code | Reuse | Change required |
| --- | --- | --- |
| WidgetArchive.Export, Extract, Prepare, Import | Widget inventory, translations, path checks, SHA-256 review and conflict detection | Separate root package files during staging, before exact widget inventory validation. Bind review to the original ZIP and all selected operations. |
| Programs.Export and ProgramImport | HGX serializes one ProgramBlock. Reuse its serializer and source representation. | Avoid repeated individual imports. They allocate new addresses without package ownership. Exclude special Arduino bundles from the pilot. |
| PackageManager.CreatePackage and YoT programs-packager-dialog | Program selection, identity, version and checksum calculation | Extract a side-effect-free builder over copies. Today CreatePackage changes live PackageInfo, writes the catalog and collects modules, groups and schedules. Widget export registers ownership without changing sources, settings or activation. |
| PackageManager.AddPackage and InstallPackageCore | Catalog lookup, package matching, address allocation and compile flow | AddPackage replaces the local catalog directory. Stage first. Null or empty installList means all programs. Non-program data is processed independently. Check every compile result and prevent activation during import. |
| PackageManager.ProgramUpdates.UpdateStore | Selected XML block validation, forcing IsEnabled false before deserialization, baseline checks, backup and recovery | Share these operations with fresh installs. Cover widget files and catalog changes in the same recovery plan. Do not apply a forced update to locally edited code. |
| UninstallPackageCore | Match program ownership | Track widget ownership and installed hashes locally. Require explicit confirmation of the reviewed files, generated assets and owned programs before removal. |

The old InstallPackageOld/WidgetImport path downloaded widget files separately. Keep the current package and widget validation paths. A checksum detects changes and does not establish publisher trust.

## Remaining checks

- **PK2.4** Rehearse a real two-program theme upgrade on an isolated instance. Test local edits, rollback after the second compile fails, preservation of generated media and removal.
- **PK2.5** Verify Panel's offline catalog and cold start with no HG connection. Remote installation on HG requires a separate authorized operation.
- **PK2.6** Teach AI Genie the verified export and review contract. Keep trust and activation decisions with the user.
