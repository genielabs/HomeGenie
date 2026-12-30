"""Check the exact native libraries Lailama will load in the Linux x64 Vulkan ZIP."""
import argparse
import hashlib
from pathlib import Path
import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile

PACKAGE = "homegenie/data/packages/homegenie/homegenie-ml-ai/programs.xml"
NATIVE = "homegenie/runtimes/linux-x64/native/vulkan/"


def verify(bundle):
    with ZipFile(bundle) as archive:
        def entry(name):
            if archive.namelist().count(name) != 1:
                raise ValueError(f"Expected exactly one {name} in {bundle}")
            return archive.open(name)

        with entry(PACKAGE) as stream:
            program = ET.parse(stream).find(".//ProgramBlock[Address='940']")
        if program is None:
            raise ValueError("Missing Lailama program 940")
        context = program.findtext("ScriptContext") or ""
        for name, constant in (("libllama.so", "Fingerprint"), ("libmtmd.so", "ImageHash")):
            matches = re.findall(r'const\s+string\s+' + constant + r'\s*=\s*"([0-9a-fA-F]{64})"', context)
            if len(matches) != 1:
                raise ValueError(f"Cannot identify Lailama {constant}")
            with entry(NATIVE + name) as stream:
                actual = hashlib.file_digest(stream, "sha256").hexdigest()
            if actual != matches[0].lower():
                raise ValueError(f"{name} differs from Lailama {constant}. Qualify the backend before release.")
            print(f"{name} OK {actual}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    verify(parser.parse_args().bundle)
