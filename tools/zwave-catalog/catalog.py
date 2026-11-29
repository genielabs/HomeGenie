"""Build the release copy of p1db_custom.xml from the pinned Z-Wave JS package."""
import argparse
import base64
import hashlib
import io
import json
import posixpath
import re
import tarfile
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from functools import cache
from pathlib import Path

import pyjson5

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
BASE = ROOT / "assets/build/all/data/mig/zwave/p1db_custom.xml"
ARCHIVE = ROOT / "docs/data/zwave/pepper1_device_archive.zip"
LOCK = HERE / "source.json"
REGISTRY = "https://registry.npmjs.org/@zwave-js/config"
LANG = "{http://www.w3.org/XML/1998/namespace}lang"
IDS = ("manufacturerId", "productType", "productId")


def key(values):
    if not all(isinstance(v, str) and re.fullmatch(r"(?:0x)?[0-9A-Fa-f]{1,4}", v) for v in values):
        raise ValueError(f"Invalid device identifier: {values}")
    return ":".join(f"{int(v, 16):04x}" for v in values)


def legacy_ids(base, archive):
    known = set()
    skipped = []
    def add(node, source):
        values = [node.find(f"{{*}}deviceData/{{*}}{name}") for name in IDS]
        if any(v is None or not v.get("value") for v in values):
            skipped.append(source)
        else:
            known.add(key([v.get("value") for v in values]))

    for node in ET.fromstring(base).findall("ZWaveDevice"):
        add(node, "custom")
    with zipfile.ZipFile(archive) as z:
        for filename in sorted(z.namelist()):
            if "/" in filename or not filename.endswith(".xml"):
                continue
            try:
                node = ET.fromstring(z.read(filename))
            except ET.ParseError:
                # MIG also skips this malformed file in the original Pepper1 archive.
                if filename != "880-024d-4761-0001-03-03-63-01-50.xml":
                    raise
                skipped.append(filename)
                continue
            add(node, filename)
    if not known:
        raise ValueError("Empty legacy database")
    return known, skipped


def profiles(blob, lock):
    digest = "sha512-" + base64.b64encode(hashlib.sha512(blob).digest()).decode()
    if digest != lock["integrity"]:
        raise ValueError("Z-Wave JS package integrity mismatch")
    prefix = "package/config/devices/"
    docs = {}
    with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as tar:
        package = json.load(tar.extractfile("package/package.json"))
        if (package["name"], package["version"], package["license"]) != ("@zwave-js/config", lock["version"], "MIT"):
            raise ValueError("Unexpected package name, version or license")
        for member in tar:
            if member.isfile() and member.name.startswith(prefix) and member.name.endswith(".json"):
                docs[member.name[len(prefix):]] = pyjson5.decode(tar.extractfile(member).read().decode("utf-8-sig"))

    @cache
    def imported(source, ref):
        filename, _, selector = ref.partition("#")
        target = (filename[2:] if filename.startswith("~/") else
                  posixpath.normpath(posixpath.join(posixpath.dirname(source), filename)) if filename else source)
        item = docs[target]
        for part in selector.split("/") if selector else ():
            item = next(x for x in item if x["#"] == part) if isinstance(item, list) else item[part]
        return resolve(item, target)

    def resolve(item, source):
        if isinstance(item, list):
            return [resolve(x, source) for x in item]
        if isinstance(item, dict):
            result = dict(imported(source, item["$import"])) if "$import" in item else {}
            result.update({k: resolve(v, source) for k, v in item.items() if k != "$import"})
            return result
        return item

    by_id = defaultdict(list)
    for filename in sorted(docs):
        if "templates" in filename.split("/"):
            continue
        p = resolve(docs[filename], filename)
        for identity in sorted({key([p["manufacturerId"], d["productType"], d["productId"]]) for d in p["devices"]}):
            by_id[identity].append(p)
    if not by_id:
        raise ValueError("Empty upstream database")
    return by_id


def label(value, identity):
    if isinstance(value, str):
        return value
    # Some models share a file and have a label selected by product ID.
    if isinstance(value, list):
        for item in value:
            if isinstance(item, dict):
                cond = re.fullmatch(r"productId === (0x[0-9a-fA-F]+)", item.get("$if", ""))
                if cond and int(cond[1], 16) == int(identity.split(":")[2], 16):
                    return item.get("value", "")
        return ""  # The remaining conditions require data unavailable to Pepper1.
    return ""


def groups(profile):
    root = profile.get("endpoints", {}).get("0", {})
    source = root.get("associations", profile.get("associations", {})) if isinstance(root, dict) else {}
    if not isinstance(source, dict) or "$if" in root:
        return {}
    return {number: (g["maxNodes"], g["label"]) for number, g in source.items()
            if number.isdecimal() and 0 < int(number) < 256 and isinstance(g, dict)
            and "$if" not in g and type(g.get("maxNodes")) is int and g["maxNodes"] > 0
            and isinstance(g.get("label"), str)}


def allowed_ranges(p, maximum):
    """Preserve the exact domain and named presets of manually editable parameters."""
    options = p.get("options", [])
    labels = {}
    for option in options:
        if (not isinstance(option, dict) or "$if" in option or type(option.get("value")) is not int
                or not isinstance(option.get("label"), str) or option["value"] in labels):
            return []
        labels[option["value"]] = option["label"]
    bounds = p.get("allowed")
    if bounds is None:
        bounds = [{"range": [p.get("minValue"), p.get("maxValue")]}]
    if not isinstance(bounds, list):
        return []
    ranges = []
    for item in bounds:
        if not isinstance(item, dict):
            return []
        if set(item) == {"value"}:
            low = high = item["value"]
        elif set(item) == {"range"} and isinstance(item["range"], list) and len(item["range"]) == 2:
            low, high = item["range"]
        else:
            return []
        if type(low) is not int or type(high) is not int or not 0 <= low <= high <= maximum:
            return []
        ranges.append((low, high))
    if any(not any(lo <= value <= hi for lo, hi in ranges) for value in labels):
        return []
    result = []
    for low, high in sorted(ranges):
        if result and low <= result[-1][1]:
            return []
        for value in sorted(v for v in labels if low <= v <= high):
            if low < value:
                result.append((low, value - 1, ""))
            result.append((value, value, labels[value]))
            low = value + 1
        if low <= high:
            result.append((low, high, ""))
    return result


def parameters(profile):
    # Reserve the whole number if split or conditional definitions also exist for it.
    # The allowedranges editor reads multi-byte parameters before writing.
    by_number = defaultdict(list)
    for p in profile.get("paramInformation", []):
        by_number[str(p["#"]).split("[")[0]].append(p)
    result = {}
    for number, variants in by_number.items():
        p = variants[0]
        if (len(variants) != 1 or not number.isdecimal() or not 0 < int(number) < 256
                or p["#"] != number or p.get("valueSize") not in (1, 2) or "$if" in p or p.get("readOnly")
                or p.get("writeOnly") or not isinstance(p.get("label"), str)):
            continue
        size = p["valueSize"]
        hi = (1 << (8 * size - (0 if p.get("unsigned") else 1))) - 1
        lo, top = p.get("minValue"), p.get("maxValue")
        options = p.get("options", [])
        if p.get("allowManualEntry") is not False and (options or "allowed" in p):
            values = allowed_ranges(p, hi)
            if not values:
                continue
            kind = "allowedranges"
        elif size != 1 or "allowed" in p:
            continue
        elif options:
            if p.get("allowManualEntry") is not False or any(
                not isinstance(o, dict) or "$if" in o or type(o.get("value")) is not int
                or not 0 <= o["value"] <= hi or not isinstance(o.get("label"), str) for o in options
            ):
                continue
            values = [(o["value"], o["value"], o["label"]) for o in options]
            kind = "rangemapped"
        elif (p.get("allowManualEntry") is not False and type(lo) is int and type(top) is int
              and 0 <= lo <= top <= hi):
            kind, values = "range", [(lo, top, "")]
        else:
            continue
        result[number] = (p["label"], p.get("description", ""), size, kind, values, p.get("unit", ""))
    return result


def localized(node, tag, text):
    if isinstance(text, str) and text:
        ET.SubElement(ET.SubElement(node, tag), "lang", {LANG: "en"}).text = text


def record(identity, variants):
    node = ET.Element("ZWaveDevice", schemaVersion="2")
    data = ET.SubElement(node, "deviceData")
    for field, value in zip(IDS, identity.split(":")):
        ET.SubElement(data, field, value=value)
    desc = ET.SubElement(node, "deviceDescription")
    for field, tag in (("manufacturer", "brandName"), ("label", "productName"), ("description", "description")):
        texts = sorted({t for p in variants if (t := label(p.get(field), identity))})
        text = " / ".join(texts)
        if tag == "description":
            localized(desc, tag, text)
        elif text:
            ET.SubElement(desc, tag).text = text

    # MIG's fallback matches every firmware. A bounded-only profile can identify a
    # model but cannot safely advertise its controls for an arbitrary firmware.
    if any(p["firmwareVersion"] == {"min": "0.0", "max": "255.255"} for p in variants):
        for extract, tag in ((groups, "assocGroups"), (parameters, "configParams")):
            maps = [extract(p) for p in variants]
            common = {n: v for n, v in maps[0].items() if all(m.get(n) == v for m in maps[1:])}
            if not common:
                continue
            parent = ET.SubElement(node, tag)
            for number in sorted(common, key=int):
                if extract is groups:
                    maximum, title = common[number]
                    g = ET.SubElement(parent, "assocGroup", number=number, maxNodes=str(maximum))
                    localized(g, "description", title)
                else:
                    title, description, size, kind, values, unit = common[number]
                    p = ET.SubElement(parent, "configParam", number=number, size=str(size), type=kind)
                    localized(p, "name", title)
                    localized(p, "description", description)
                    for low, high, name in values:
                        v = ET.SubElement(p, "value", {"from": f"{low:x}", "to": f"{high:x}"})
                        if isinstance(unit, str) and unit:
                            v.set("unit", unit)
                        localized(v, "description", name)
    return ET.tostring(node, encoding="utf-8")


def generate(lock, blob, out, report):
    base = BASE.read_bytes()
    if out.resolve() == BASE.resolve():
        raise ValueError("Use a separate output file to preserve the curated database")
    known, skipped = legacy_ids(base, ARCHIVE)
    upstream = profiles(blob, lock)
    records = {}
    coverage = defaultdict(int)
    omissions = {}
    for identity in sorted(upstream.keys() - known):
        variants = upstream[identity]
        xml = record(identity, variants)
        records[identity] = xml
        node = ET.fromstring(xml)
        parameter_ids = {p.get("number") for p in node.findall("configParams/configParam")}
        group_ids = {g.get("number") for g in node.findall("assocGroups/assocGroup")}
        kind = ("parameters-and-groups" if parameter_ids and group_ids else
                "parameters-only" if parameter_ids else "groups-only" if group_ids else "identification-only")
        coverage[kind] += 1
        source_params = defaultdict(set)
        root_groups = set()
        for p in variants:
            for param in p.get("paramInformation", []):
                source_params[str(param["#"])].add(param.get("valueSize"))
            root_groups.update(p.get("associations", {}))
            endpoint = p.get("endpoints", {}).get("0", {})
            if isinstance(endpoint, dict):
                root_groups.update(endpoint.get("associations", {}))
        omitted = sorted(source_params.keys() - parameter_ids)
        missing_groups = sorted(root_groups - group_ids)
        if omitted or missing_groups:
            omissions[identity] = {
                "parameters": omitted, "groups": missing_groups,
                "bitFields": [n for n in omitted if "[" in n],
                "conflictingWidths": [n for n in omitted if len(source_params[n]) > 1],
            }
    head, closing, tail = base.rpartition(b"</Devices>")
    if not closing or tail.strip() or not records:
        raise ValueError("Unexpected base catalog or no imported records")
    generated = head + b"\n".join(records.values()) + b"\n" + closing + tail
    ET.fromstring(generated)
    out.write_bytes(generated)
    report.write_text(json.dumps({
        "version": lock["version"], "legacyIds": len(known), "skippedLegacy": skipped,
        "overlap": len(known & upstream.keys()), "coverage": dict(coverage), "omissions": omissions,
        "devices": {k: hashlib.sha256(v).hexdigest() for k, v in records.items()},
    }, indent=2) + "\n", encoding="utf-8")
    print(f"Z-Wave JS {lock['version']}: {len(records)} added, {len(known)} existing IDs retained")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path, required=True)
    cli.add_argument("--report", type=Path, required=True)
    cli.add_argument("--package", type=Path, help="Use an already downloaded, integrity-checked tarball")
    cli.add_argument("--update", action="store_true", help="Check latest and update the pin after successful conversion")
    cli.add_argument("--lock", type=Path, default=LOCK)
    args = cli.parse_args()
    lock = json.loads(args.lock.read_text())
    if args.update:
        with urllib.request.urlopen(REGISTRY + "/latest", timeout=60) as res:
            package = json.load(res)
        lock = {"version": package["version"], "integrity": package["dist"]["integrity"]}
    if not re.fullmatch(r"\d+\.\d+\.\d+", lock["version"]):
        raise ValueError("Expected a stable package version")
    if args.package:
        blob = args.package.read_bytes()
    else:
        with urllib.request.urlopen(REGISTRY + "/-/config-" + lock["version"] + ".tgz", timeout=90) as res:
            blob = res.read()
    generate(lock, blob, args.output, args.report)
    if args.update:
        args.lock.write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
