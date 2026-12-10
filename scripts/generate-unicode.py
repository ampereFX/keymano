#!/usr/bin/env python3
"""Generate the browser index from UnicodeData.txt (Unicode 17.0.0).

Download https://www.unicode.org/Public/17.0.0/ucd/UnicodeData.txt first.
Unicode data is distributed under https://www.unicode.org/license.txt.
"""
import json
import sys
import unicodedata

items = []
start = None
for line in open(sys.argv[1], encoding="utf-8"):
    fields = line.rstrip("\n").split(";")
    code, name, category = int(fields[0], 16), fields[1], fields[2]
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
