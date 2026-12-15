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

AI Genie (583) uses `Modules.Get` for both discovery and selected reads. With Devices context enabled, `resources.moduleIds` requests descriptions of existing fields. Rows contain the key, description and field type. Fields with a nonempty type appear under `features`, others under `properties`. Descriptions omit values and timestamps.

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

Update AI Action Executor to 1.2.21 or later and AI Genie to 0.27.73 or later before switching to the rebuilt server. Update the bundled HomeGenie Genie instructions alongside the programs. Verify a module description, a timestamped read and a setting change on a test module.
