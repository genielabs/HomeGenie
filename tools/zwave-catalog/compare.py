"""Summarize changes to the device records actually shipped by HomeGenie."""
import json
import sys
from pathlib import Path

old, new = [json.loads(Path(p).read_text(encoding="utf-8")) for p in sys.argv[1:]]
before, after = old["devices"], new["devices"]
print(f"Z-Wave JS {old['version']} -> {new['version']}\n")
print(f"Existing IDs retained: {new['legacyIds']}. Upstream overlaps skipped: {new['overlap']}.")
print(f"Profiles with omitted parameters or groups: {len(new['omissions'])}.\n")
for title, ids in (
    ("Added", after.keys() - before.keys()),
    ("Changed", {k for k in before.keys() & after.keys() if before[k] != after[k]}),
    ("Removed", before.keys() - after.keys()),
):
    print(f"- {title}: {len(ids)}")
    if ids:
        print("  " + ", ".join(sorted(ids)[:20]) + (" …" if len(ids) > 20 else ""))
