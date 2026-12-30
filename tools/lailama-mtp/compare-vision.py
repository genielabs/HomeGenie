"""Summarize Lailama Vision turns without reading prompts or loading a model."""
import argparse
import json
import re
from collections import deque
from pathlib import Path

DEFAULT = Path(__file__).resolve().parents[2] / "src/HomeGenie/bin/Vulkan/net10.0/data/programs/940"
TRACE = re.compile(r"^(.*) ([0-9a-f]{32}) round \d+(?: vision=\d+)?$", re.I)


def turns(records):
    steps = []
    device = {}
    placement = {}
    for row in records:
        phase = row.get("phase")
        if phase == "before-load":
            steps, device, placement = [], {}, {}
        elif phase == "model-capabilities":
            placement = row
        elif phase == "vision-backend":
            device = row
        elif phase == "after-turn":
            if steps and all(step.get("outcome") == "END" for step in steps):
                first = steps[0]
                match = TRACE.fullmatch(first["trace"])
                visual = [s for s in steps if s.get("vision")]
                if match and visual and first.get("visionPolicy") == "initial":
                    model, request = match.groups()
                    end = row["unixMs"]
                    start = first["memoryBefore"]["unixMs"]
                    backend = "/".join(dict.fromkeys(s.get("visionBackend") or "?" for s in visual))
                    requested = device.get("visionGpuRequested")
                    layers = f"{placement.get('offloadedLayers')}/{placement.get('totalLayers')}" if placement.get("offloadedLayers") is not None else "?"
                    last = next((s for s in reversed(visual) if s.get("visionPolicy") == "author"), {})
                    yield (request[:10], Path(model).name.split("-00001-")[0], first["contextSize"],
                           layers, {True:"GPU", False:"CPU"}.get(requested, "?"), backend,
                           "yes" if any(s.get("speculativeDecoding") for s in steps) else "no",
                           len(steps), first.get("visionTokens", "?"),
                           first.get("visionEncodeMs", "?") if first.get("visionCache") == "miss" else "?",
                           first.get("visionDecodeMs", "?") if first.get("visionCache") == "miss" else "?",
                           last.get("visionCache", "?"), last.get("decodeTokensPerSecond") or "?",
                           sum(s["generatedTokens"] for s in steps),
                           round(sum(s["prefillMs"] for s in steps)/1000, 2), round((end-start)/1000, 2))
            steps = []
        elif "trace" in row:
            match = TRACE.fullmatch(row["trace"])
            if not match:
                steps = []
                continue
            if steps and TRACE.fullmatch(steps[-1]["trace"]).groups() != match.groups():
                steps = []
            steps.append(row)


def metrics(folder):
    for file in sorted(folder.glob("model-metrics-*.log")):
        with file.open(encoding="utf-8-sig") as stream:
            for line in stream:
                try:
                    row = json.loads(line)
                except json.JSONDecodeError:
                    yield {"phase": "before-load"}
                    continue
                if isinstance(row, dict):
                    yield row


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", nargs="?", type=Path, default=DEFAULT)
    parser.add_argument("--last", type=int, default=12)
    args = parser.parse_args()
    if not args.folder.is_dir() or args.last < 1:
        parser.error("Provide the metrics directory and a positive --last value")
    print("request model ctx layers requested encoder MTP rounds visual_tokens encode_ms insert_ms author_cache author_tok/s tokens prefill_s elapsed_s")
    for result in deque(turns(metrics(args.folder)), maxlen=args.last):
        print(*result)

