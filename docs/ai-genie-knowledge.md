# AI Genie knowledge in HomeGenie Server

Server ships `data/ai/ai-genie-0.2.13.zip`. The Context Engine verifies its SHA-256 before using it. It reads the ZIP in memory and reuses the parsed catalog for the verified digest. No separate checkout, network request or extraction is needed.

Deploy the ZIP and skills together with Context Engine 1.0.25 (578), Chat History Service 1.0.30 (577), AI Action Executor 1.2.35 (581) and AI Genie service 0.27.118 (583). Update existing installations through the usual program update flow. Check local overrides before replacing modified files. User prompt files are left in place.

### Checking the release

The 0.2.13 archive has SHA-256 `be13b65fa666d2dd835935ce280ab621e00749a16b9935c67ee21e9963679456`. Run the following in the AI Genie repository with the two host checkouts alongside it.

~~~sh
python3 tools/kb.py --pack --tag 0.2.13 --check-server ../HomeGenie
python3 tools/contracts.py --check-server ../HomeGenie --check-panel ../homegenie-panel
~~~

The checks compare the Server archive, tool definitions and default prompts. For a runtime check, unset the development override before starting Server. Ask about an automatic shutoff timer or a camera snapshot. See [camera permissions and image handling](guides/chat-attachments.md).

## Selection

`homegenie-core` includes `core.identity` and `core.behavior`. Widget, dashboard and automation objectives start with their minimal examples from the `goals.*` topics. All providers use the same `search_knowledge` tool to retrieve further guidance, including `widgets.fundamentals`, `widgets.bindings` and `widgets.composition`. Provider schemas, permissions, device context and action validation stay in Server.

Use a directive on its own line outside a code fence, alongside `#use-skill` and `#use-kb`. The lower-level `System.Utility/ContextEngine/Prompt.Compose` operation also accepts an explicit list. This example only assembles text and does not invoke a model.

```json
{
  "version": 1,
  "template": "#use-skill homegenie-core\n#use-topic widgets.fundamentals",
  "topics": ["core.behavior"]
}
```

Expect `knowledgeVersion` equal to `0.2.13` and `topics` equal to `["core.identity","core.behavior","widgets.fundamentals"]`. Without a topic, the old response shape and fingerprint algorithm are preserved. A custom template opts in by referencing a topic or a skill that uses one.

Dependencies come first. IDs are included once, across all inclusion methods. Only Server and YoT topics are available. Topic bodies are literal Markdown. Missing IDs, cycles, unsupported targets and integrity failures return an error. The existing 64-inclusion and 512 KiB composition limits apply.

### Interactive artifact authoring

The chat model selects an enabled `kind` when calling `author_artifact`. Use `widget` for a widget or dashboard, `program` for an automation and `composite` for a widget with a companion program. The optional `topics` array accepts up to four IDs from the tool declaration. The server checks the kind, current permissions and topic allowlist before composing the prompt.

For example, a visual countdown can start with `{"kind":"widget","topics":["widgets.graphics"]}`. A simple widget can omit topics. Program authors can request `server.scripting`. Composite authors can combine `widgets.bindings` and `api.modules`. The catalog expands dependencies automatically.

During generation the model can request additional references in a context response, separate from other resource requests. For example, when a countdown becomes an interactive game it can return the following JSON object.

```json
{"version":1,"kind":"context","explanation":"Check the game lifecycle.","resources":{"topics":["widgets.games"]}}
```

The coordinator appends only the missing references to the conversation and keeps the initial system message stable. Requests count toward the existing context lookup limit. The list of loaded topics belongs to this authoring operation. The final response must be one JSON object without surrounding Markdown.

Deploy the updated `data/ai/skills` references together with the `homegenie-base` and `homegenie-ml-ai` packages. For a live check, start a fresh chat and create a visual countdown with widget and automation permissions enabled. Verify the preview and cleanup. Then request a companion program and check that both parts are available. Repeat with a local and a hosted provider.

## Development and rollback

Set `HG_AI_GENIE_DIR` in the Server process environment to an absolute, trusted local directory containing `manifest.json` and the topic tree. Restart when changing the environment variable. The next composition reads edits from that directory without checking a release digest. An invalid override produces an error. Unset the variable and restart to restore the pinned ZIP.

To compare with 0.1.0, verify the [previous release](https://github.com/genielabs/ai-genie/releases/tag/0.1.0) against SHA-256 `afd048f32cb6fb6feea2c2e0b38974a49062985c177fe35bb97f643031760080` and point the override at its extracted root. For a full pre-integration rollback restore the prior skills and program versions together.

To update the pin, run `python3 tools/kb.py --pack --tag VERSION` in ai-genie, verify the digest against the release, copy the versioned ZIP and change `Knowledge.Release` and `Knowledge.Digest` in 578. Update package metadata and run `AiGenieKnowledgeTest`.

## Live checks

Start separate conversations on a cloud model and Lailama. Record the model and context size. Use a test device or virtual binding.

1. Ask how to turn off a light without doing it. Verify no action is sent.
2. Ask for the temperature of a room without a reading. Expect an explicit unknown or a clarification.
3. Request only a label color change on an existing widget. Compare role IDs, module bindings, settings and size with the original. Previewing it must leave the device unchanged.

## Scheduler topics

Search for `automation.enhanced-crontab`, `automation.scheduler-actions` and `server.scheduling` with the development override unset. Ask how to turn on a porch light every day half an hour after sunset. Expect `@SolarTimes.Sunset+30` and a bound Turn on action. Without a recurring scheduling tool this is a proposal only. The existing one-time command suffixes remain available. No change to device permissions is required to read the documentation.

### Recurring schedules in interactive chat

Share automation programs to expose `list_schedules`, `get_schedule` and `list_schedule_occurrences`. The latter previews a saved name or an arbitrary expression via `Scheduling.ListOccurrences`. Supply a server-local `start` (yyyy-MM-dd HH:mm) and `hours` for sparse rules. The default window is a week. Results include the count, first 16 occurrences and last occurrence.

Allow automation to expose `save_schedule`, `set_schedule_enabled` and `delete_schedule`. Saving or enabling bound actions also requires sharing devices and allowing device control. Scripts are automation code. Only grant automation to trusted providers. Create and update use distinct modes. New events start enabled. Read the event before editing, omit unchanged fields, and use full domain/address IDs for bindings. Simple five-field rules use the visual selectors. Solar events, references, exclusions and other composite expressions use the advanced cron editor. Use actions to replace a preset sequence or script for custom JavaScript. One-time definitions keep their existing editing flow.

### YoT Wizard

For `list_schedule_occurrences` and `save_schedule`, combine a standard calendar expression such as `* * * * 1-5` with `times` (an array of HH:mm or HH:mm-HH:mm strings). Optional `date_from` and `date_to` delimit an annual range, e.g. 2026-12-01 through 2027-01-06. Supply the entire timing rule when changing it. The preview window is independent of these dates.

Pass an ordered `actions` array instead of `script` for the Wizard. The tool schema lists the installed presets and their config keys. Omitting `when` selects `each` (isolated times and interior minutes). Example for a night slot:

~~~json
{"name":"Night","mode":"create","cron":"* * * * *","times":["23:50-00:09"],"modules":["Hue/1"],"actions":[{"when":"start","id":"command_turn_on"},{"when":"end","id":"command_turn_off"}]}
~~~

`get_schedule` returns the Wizard state alongside the effective cron and script. Keep the existing action by omitting both action fields. A new sequence replaces all three branches. The host generates the JavaScript from the installed YoT catalog rather than accepting separate code for the same preset. If the catalog is unavailable, the script editor remains available.

For a smoke test, preview `@SolarTimes.Sunset+30` and compare the server-local times with the Scheduler. Use a test device, verify the script and bindings in YoT, disable the event, change the offset and check that it stays disabled. Delete the test event and verify its absence. Test read-only access separately.
