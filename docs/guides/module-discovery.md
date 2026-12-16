# Module data and program features

The HTTP prefix is `/api/HomeAutomation.HomeGenie/`. Internal `Api.Call` commands omit `/api/`.

| Route | Purpose |
| --- | --- |
| `Config/Modules.Get/{domain}/{address}` | Read a module with its existing properties, including values and field types |
| `Config/Modules.ParameterGet/{domain}/{address}/{property}` | Read a single existing parameter |
| `Config/Modules.FeaturesGet/{domain}/{address}` | Build the settings UI from applicable features declared by active programs |
| `Automation/Programs.List/Features` | Search the paged catalog of program features |
| `Automation/Programs.Get/{programId}/Features` | Read the declarations of one program, including disabled owners |
| `Automation/Programs.Get/{programId}/Features/{feature}` | Read an exact declaration by property name |

Module and parameter reads reject extra path options. Remove the former `Schema` and `Context` suffixes when migrating a client. The standard responses can contain private values. Select the data intended for the recipient before forwarding it.

`Modules.FeaturesGet` initializes missing fields for applicable declarations and refreshes existing metadata while preserving values and timestamps. Scripts using `module.Parameter(key)` keep the existing parameter when present. For a missing key the helper applies an active matching feature's defaults or creates an ordinary empty parameter.

## Program feature views

The catalog accepts optional JSON filters programId, query, offset, limit and includeDisabled. The default catalog includes enabled owners; includeDisabled=true includes inactive ones. A program-specific view includes its inactive definitions, independently of runtime applicability. An unknown program/feature is rejected. Conflicting route/body program IDs and unknown filters are rejected.

Results use version, total, offset, limit, nextOffset and items. Items contain property, description, fieldType, program and appliesTo. Definitions with empty FieldType are properties and are excluded from these feature views. Feature names are exact property keys, not human descriptions. Default limit is 50, maximum 200.

Example body for Automation/Programs.List/Features:

```json
{"query":"timeout","offset":0,"limit":20}
```

## Current values and AI integration

With Devices context enabled, AI Genie (583) exposes `list_module_features` for one shared module ID. It calls `Modules.FeaturesGet` and returns the declaring program, key, description, type and slider bounds and step. Values and timestamps stay out of this response. The standard call can initialize missing declared fields, just like opening module settings.

Structured requests with `resources.moduleIds` combine the same active features with other public property descriptions from `Modules.Get`. Ordinary module search, snapshots and targeted value reads do not trigger feature initialization.

`resources.parameterIds` requests specific values by domain, address and property. Results include `updateTime` when available. AI Genie excludes `ConfigureOptions.*` and fields declared as `password`, and limits individual values to 4096 UTF-8 bytes. Program source access requires Automation Programs context.

## Validated setting changes

AI Action Executor (581) checks that the parameter exists via `Modules.ParameterGet` before calling `Modules.FeaturesGet`. It validates the value against every active applicable declaration. Only checkboxes and bounded sliders are writable. The executor excludes `ConfigureOptions.*` and password fields independently of the provider.

Writes use the unchanged API:

```text
HomeAutomation.HomeGenie/Config/Modules.ParameterSet/HomeAutomation.PhilipsHue/3/HomeGenie.SmartLights.SwitchOffTimeout/60
```

The executor reads the prior value, rechecks it before writing, calls ParameterSet, checks its response and independently rereads the setting. This is optimistic checking, not an atomic compare-and-set across other clients. Standard ParameterSet owns saving; its response plus readback does not independently prove a durable disk flush. The action ledger reserves identities before side effects and records prior/requested/observed values. Validation errors fail before writing; uncertain post-dispatch outcomes are not automatically retried or rolled back.

Smart Device (145) remains the pilot. Timeout=0 means its 30-second default; disabling SmartLights.Enable disables the whole feature, not just auto-off. Do not infer such semantics from field type alone.

## Deployment

Install the AI Genie 0.2.8 knowledge archive and update Context Engine to 1.0.18, AI Action Executor to 1.2.21 and AI Genie to 0.27.76 or later before switching to the rebuilt server. Update the bundled HomeGenie Genie instructions alongside the programs. Verify a module description, a timestamped read and a setting change on a test module.

## Interactive resource reads

Device sharing alone enables read_module_resource. Neither automation nor device control is required to read a camera image or another public module resource. For a VideoInput the host resolves Camera.GetPicture directly. For a nonstandard source, specify a public parameter name instead of supplying a route. The host reads that parameter afresh. Binary results are sent as reference files to the selected provider for the current turn. A provider with image support is required for visual answers.

Automation is required to execute an extraction script, including on a module resource, or to use read_source for a user-supplied URL or absolute path in the current or preceding request. Existing folder, HTTP, format and size settings apply. A maximum source size of zero disables both tools.

## Inspecting shared sources in AI Genie

Use read_program_source or read_widget_source without arguments to discover IDs, then pass the exact string id to inspect one source. Each tool requires its own context sharing option. Reading does not require device access or authoring permission. The same context limits apply as in the editor.

For combined requests, finish lookups before calling author_artifact alone. The coordinator receives tool results and media as reference data for this turn. Editing still requires the corresponding capability.
