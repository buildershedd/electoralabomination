"""Split The New York Times' 2020 precinct map into one file per state, a feature a line.

python3 -I tools/results/split-2020.py precincts-with-results.geojson.gz <folder>
Source: github.com/TheUpshot/presidential-precinct-map-2020 (MIT licence, attributed to The New York Times).
The file is one 900 MB line, so it is read a feature at a time."""
import gzip, json, os, sys

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
files = {}
dec = json.JSONDecoder()
with gzip.open(src, "rt", encoding="utf-8") as f:
    buf = f.read(1 << 22)
    buf = buf[buf.index('"features":[') + 12:]
    n = 0
    while True:
        buf = buf.lstrip(", \n")
        if buf.startswith("]"):
            break
        try:
            ft, end = dec.raw_decode(buf)
        except json.JSONDecodeError:
            more = f.read(1 << 22)
            if not more:
                raise
            buf += more
            continue
        buf = buf[end:]
        p, g = ft["properties"], ft["geometry"]
        d, r, t = p.get("votes_dem") or 0, p.get("votes_rep") or 0, p.get("votes_total") or 0
        if not g or t <= 0:
            continue
        st = p["GEOID"][:2]
        if st not in files:
            files[st] = open(os.path.join(out, st + ".jsonl"), "w")
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        polys = [[[[round(x, 5), round(y, 5)] for x, y, *_ in ring] for ring in poly] for poly in polys]
        files[st].write(json.dumps([d, r, t, polys], separators=(",", ":")) + "\n")
        n += 1
print(n, "precincts in", len(files), "states")
