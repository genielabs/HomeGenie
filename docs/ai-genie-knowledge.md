# AI Genie knowledge in HomeGenie Server

Server ships `data/ai/ai-genie-0.2.3.zip`. The Context Engine verifies its SHA-256 before using it. It reads the ZIP in memory and reuses the parsed catalog for the verified digest. No separate checkout, network request or extraction is needed.

Deploy the ZIP and skills together with Context Engine 1.0.14 (578), AI Genie service 0.27.64 (583) and Gemini Genie 1.0.44 (933). Update existing installations through the usual program update flow. Check local overrides before replacing modified files. User prompt files are left in place.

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

Expect `knowledgeVersion` equal to `0.2.3` and `topics` equal to `["core.identity","core.behavior","widgets.fundamentals"]`. Without a topic, the old response shape and fingerprint algorithm are preserved. A custom template opts in by referencing a topic or a skill that uses one.

Dependencies come first. IDs are included once, across all inclusion methods. Only Server and YoT topics are available. Topic bodies are literal Markdown. Missing IDs, cycles, unsupported targets and integrity failures return an error. The existing 64-inclusion and 512 KiB composition limits apply.

## Development and rollback

Set `HG_AI_GENIE_DIR` in the Server process environment to an absolute, trusted local directory containing `manifest.json` and the topic tree. Restart when changing the environment variable. The next composition reads edits from that directory without checking a release digest. An invalid override produces an error. Unset the variable and restart to restore the pinned ZIP.

To compare with 0.1.0, verify the [previous release](https://github.com/genielabs/ai-genie/releases/tag/0.1.0) against SHA-256 `afd048f32cb6fb6feea2c2e0b38974a49062985c177fe35bb97f643031760080` and point the override at its extracted root. For a full pre-integration rollback restore the prior skills and program versions together.

To update the pin, run `python3 tools/kb.py --pack --tag VERSION` in ai-genie, verify the digest against the release, copy the versioned ZIP and change `Knowledge.Release` and `Knowledge.Digest` in 578. Update package metadata and run `AiGenieKnowledgeTest`.

## Live checks

Start separate conversations on a cloud model and Lailama. Record the model and context size. Use a test device or virtual binding.

1. Ask how to turn off a light without doing it. Verify no action is sent.
2. Ask for the temperature of a room without a reading. Expect an explicit unknown or a clarification.
3. Request only a label color change on an existing widget. Compare role IDs, module bindings, settings and size with the original. Previewing it must leave the device unchanged.
