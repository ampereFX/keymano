#!/usr/bin/env python3
"""Generate the browser index from UnicodeData.txt (Unicode 17.0.0).

Download https://www.unicode.org/Public/17.0.0/ucd/UnicodeData.txt first.
Optionally pass DerivedCoreProperties.txt and Scripts.txt as second and third arguments.
Unicode data is distributed under https://www.unicode.org/license.txt.
"""
import json
import sys
import unicodedata

variants = {"superscript": [], "subscript": []}
items = []
start = None
for line in open(sys.argv[1], encoding="utf-8"):
    fields = line.rstrip("\n").split(";")
    code, name, category = int(fields[0], 16), fields[1], fields[2]
    decomposition = fields[5].split()
    if not name.startswith("<"):
        for group, tag in (("superscript", "super"), ("subscript", "sub")):
            if decomposition[:1] == [f"<{tag}>"] or group.upper() in name:
                base = int(decomposition[1], 16) if len(decomposition) == 2 and decomposition[0] == f"<{tag}>" else None
                variants[group].append([code, base])
    if name.endswith(", First>"):
        start = (code, name[1:-8], category)
    elif name.endswith(", Last>"):
        if start and category not in ("Cs", "Co"):
            for cp in range(start[0], code + 1):
                label = unicodedata.name(chr(cp), None) or f"{start[1].upper()} {cp:04X}"
                items.append([cp, label, category])
        start = None
    elif not name.startswith("<"):
        items.append([code, name, category])
with open("src/features/unicode/characters.json", "w", encoding="utf-8") as out:
    json.dump(items, out, ensure_ascii=False, separators=(",", ":"))

with open("src/features/unicode/script-variants.json", "w", encoding="utf-8") as out:
    json.dump(variants, out, separators=(",", ":"))

if len(sys.argv) > 2:
    ranges = []
    with open(sys.argv[2], encoding="utf-8") as source:
        for line in source:
            record = line.split("#", 1)[0].strip()
            if not record:
                continue
            code, prop = map(str.strip, record.split(";")[:2])
            if prop == "Math":
                bounds = code.split("..")
                ranges.append([int(bounds[0], 16), int(bounds[-1], 16)])
    with open("src/features/unicode/math-ranges.json", "w", encoding="utf-8") as out:
        json.dump(ranges, out, separators=(",", ":"))

if len(sys.argv) > 3:
    ranges = []
    with open(sys.argv[3], encoding="utf-8") as source:
        for line in source:
            record = line.split("#", 1)[0].strip()
            if not record:
                continue
            code, script = map(str.strip, record.split(";")[:2])
            if script == "Greek":
                bounds = code.split("..")
                ranges.append([int(bounds[0], 16), int(bounds[-1], 16)])
    # Mathematical alphabet variants have Script=Common; inherit their Greek
    # classification from the Unicode compatibility decomposition.
    derived = []
    with open(sys.argv[1], encoding="utf-8") as source:
        for line in source:
            fields = line.rstrip("\n").split(";")
            decomposition = fields[5].split()
            if len(decomposition) == 2 and decomposition[0] == "<font>":
                base = int(decomposition[1], 16)
                if any(start <= base <= end for start, end in ranges):
                    derived.append(int(fields[0], 16))
    ranges.extend([[code, code] for code in derived])
    ranges.sort()
    with open("src/features/unicode/greek-ranges.json", "w", encoding="utf-8") as out:
        json.dump(ranges, out, separators=(",", ":"))
