#!/usr/bin/env python3
"""The district-map bundles for the web artifact, which can hold 512 files and can't reach the data repository.

    python3 tools/artifact-bundles.py <out dir>

It carries every House size for today and for the 1990s, 2000s, 2010s and 2030s, and the real House of the
1930s to 1960s. Bundles point at plans other bundles hold (tools/dedupe-bundles.ts); a plan kept in a bundle
the artifact doesn't have is written out here instead of pointed at."""
import json, os, sys
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "mb")
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
sizes = [f"s{i}{k}" for i in range(1, 8) for k in "fh"]
keep = {*sizes, *(f"d{d}-{s}" for d in (1990, 2000, 2010, 2030) for s in sizes), *(f"d{d}-s2f" for d in (1930, 1940, 1950, 1960))}
read = {}
def bundle(g):
    if g not in read: read[g] = json.load(open(os.path.join(SRC, g + ".json")))
    return read[g]
for g in sorted(keep):
    d = {k: bundle(v[1:])[k] if v.startswith("@") and v[1:] not in keep else v for k, v in bundle(g).items()}
    json.dump(d, open(os.path.join(out, g + ".json"), "w"), separators=(",", ":"))
print(len(keep), "bundles")
