# Chat history and request metrics

## Reading activity times

In YoT, expand the activity summary to see individual tool calls. The total is the sum of the recorded durations before display rounding. It can include generation performed inside a tool such as `author_artifact`. Time spent waiting for the model outside these calls is excluded. If an older entry lacks a duration, YoT shows the count without a partial total.

Panel records a separate generation entry on new AI replies. It includes provider and network time across the request, excluding the tool times already listed. A syntax correction, when needed, is timed separately. The two clients can therefore report different totals for similar requests.

## Stored request metadata

New messages receive `createdAt` in UTC when the centralized Chat History Service saves them. Existing and imported messages without a timestamp retain that absence. History Get, Export and Import preserve these optional fields.

The Gemini Intent Handler, Widget Genie, Automan and Local AI attach an optional `metadata` object to user and model messages. A shared `requestId` links the two messages; Gemini Intent Handler logs use the same identifier. Metadata contains:

| Field | Meaning |
| --- | --- |
| `startedAt` | UTC request start |
| `outcome` | `submitted`, `completed`, `error` or `cancelled` |
| `durationMs` | Elapsed backend time at message persistence |
| `firstTokenMs` | First nonempty token from Local AI; null for nonstreaming cloud calls |
| `generationMs` | Elapsed request time when model generation completes, including preparation and tool rounds |
| `actionsMs` | Accumulated execution time of measured actions |
| `actionCount` | Measured tool/API/deployment calls |
| `failedActions` | Calls reported as failed |

Durations use `Stopwatch`, independently of wall-clock changes. Preparation, model generation and action time can overlap across tool rounds; these values should not be added to calculate total duration. Automan generation time is recorded at the last model response before deployment, while action time includes deployment attempts and recovery. Speech synthesis and browser network/playback time are not included.

User messages are persisted before provider generation. Failed, cancelled and pending request pairs remain in history but are omitted from `System.Utility/ChatHistory/GetContext`. This endpoint returns only `role` and `parts`, preventing diagnostic metadata from reaching providers. When a profile is supplied, it keeps user messages from completed turns and includes a previous reply only if all context options and capabilities enabled for that reply remain enabled. Unprofiled imported user messages are also kept. These rules apply to the provider view of history and do not modify saved messages. Nonchat Local AI requests using `noHistory` do not persist telemetry.

The frontend retains metadata when loading history. Update the Chat History service alongside the Genie programs using the [matching program packages](../ai-genie-knowledge.md).

Gemini Intent Handler and Local AI attach `metadata.actions` with recorded executor results. These include stable action IDs and outcomes; the context endpoint never includes this metadata. `failedActions` counts API actions without a confirmed successful outcome, including unknown results.
