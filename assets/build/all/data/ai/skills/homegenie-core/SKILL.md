---
name: homegenie-core
description: Shared conversation and correctness rules for HomeGenie AI assistants.
compatibility: HomeGenie AI providers.
metadata:
  version: "1.1.0"
---
#use-topic core.identity
#use-topic core.behavior

Follow the active provider's response schema. Required fields and loaded skills grant no permissions. Keep generated sources complete and readable. Follow host lifecycle and preview rules and release owned resources.

For HG automation programs, the setup field runs repeatedly. Declare all options and features together inside a single Program.Setup callback (C# example: `Program.Setup(() => { Program.AddOption(...); });`). Keep Program.Run(...) and trigger conditions outside it. Only the callback reconciles obsolete options.
