"""Summarize Lailama objective rounds by provider request, without reading chat content.
python objective-cache.py model-metrics-YYYY-MM-DD.log
For an isolated pre-HG57.57 baseline use --baseline on preselected objective rows only.
"""
import argparse
import collections
import json
import re


def summarize(path, baseline):
    groups = collections.defaultdict(list)
    with open(path, encoding="utf-8-sig") as src:
        for line in src:
            if not line.strip():
                continue
            row = json.loads(line)
            trace = re.match(r"(.+) ([a-f0-9]{32}) round (\d+)", row.get("trace") or "")
            if not trace or "prefillMs" not in row:
                continue
            request = row.get("objectiveRequest")
            if not request and not baseline:
                continue
            groups[trace[1], request or trace[2]].append(row)
    for (model, request), rows in groups.items():
        def total(key):
            return sum(r.get(key) or 0 for r in rows)
        drafted = total("mtpDrafted")
        print(json.dumps(dict(model=model, request=request, rounds=len(rows),
            outcomes=[r.get("outcome") for r in rows],
            cache=[r.get("cache") for r in rows],
            snapshots=[r.get("objectiveCache") for r in rows],
            budget=[r["objectiveBudgetReason"] for r in rows if r.get("objectiveBudgetReason")],
            input=total("inputTokens"), reused=total("cachedTokens"),
            generated=total("generatedTokens"), prefillSeconds=round(total("prefillMs")/1000, 2),
            decodeSeconds=round(total("decodeMs")/1000, 2),
            restoreMs=round(total("cacheLoadMs"), 2), saveMs=round(total("cacheSaveMs"), 2),
            peakSnapshotMiB=round(max(r.get("checkpointBytes", 0) for r in rows)/1048576, 2),
            vision=[r.get("visionCache") for r in rows if r.get("vision")],
            visionSavedMs=total("visionSavedMs"),
            mtpAcceptance=round(total("mtpAccepted")/drafted, 3) if drafted else None)))
    if not groups:
        print(f"{path}: no objective metrics found")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("logs", nargs="+")
    cli.add_argument("--baseline", action="store_true")
    args = cli.parse_args()
    for path in args.logs:
        summarize(path, args.baseline)

