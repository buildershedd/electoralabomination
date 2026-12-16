#!/usr/bin/env python3
"""German precincts' leans from the 23 February 2025 Bundestag election (Die Bundeswahlleiterin,
kerg2.csv and the 2025 constituency boundaries, dl-de/by-2-0), by second vote.

Left: SPD, Greens, Die Linke, SSW, and half of BSW. Right: CDU, CSU, AfD, FDP, Free Voters, and
the other half of BSW. Each precinct (public/w/deu.json) takes its constituency's left share,
nudged by how crowded it is. Writes the precinct-to-constituency table public/w/dewk.json too.
Run: python3 leans.py kerg2.csv wk.json (wk.json: the boundaries converted from the shapefile)."""
import csv, json, math, os, sys
from collections import defaultdict
import numpy as np
from shapely.geometry import shape, Point
from shapely import STRtree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'gen-world'))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KERG, WK = sys.argv[1], sys.argv[2]
A1, A2, A3, A4 = 1.340264, -0.081106, 0.000893, 0.003796
M = math.sqrt(3) / 2
def inv(X, Y):
    x, y = (X - 12000) / 2000, (4000 - Y) / 2000
    th = y
    for _ in range(12):
        t2 = th * th; t6 = t2 ** 3
        th -= (th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)) - y) / (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))
    t2 = th * th; t6 = t2 ** 3
    lam = M * x * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)) / math.cos(th)
    return math.degrees(lam), math.degrees(math.asin(math.sin(th) / M))
LEFT = {'SPD': 1, 'GRÜNE': 1, 'Die Linke': 1, 'SSW': 1, 'BSW': 0.5}
RIGHT = {'CDU': 1, 'CSU': 1, 'AfD': 1, 'FDP': 1, 'FREIE WÄHLER': 1, 'BSW': 0.5}
v = defaultdict(lambda: [0.0, 0.0])
lines = open(KERG, encoding='utf-8-sig').read().splitlines()
start = next(i for i, l in enumerate(lines) if l.startswith('Wahlart;'))
for r in csv.DictReader(lines[start:], delimiter=';'):
    if r['Gebietsart'] != 'Wahlkreis' or r['Gruppenart'] != 'Partei' or r['Stimme'] != '2' or not r['Anzahl']:
        continue
    n = float(r['Anzahl']); g = r['Gruppenname']; k = int(r['Gebietsnummer'])
    v[k][0] += n * LEFT.get(g, 0)
    v[k][1] += n * RIGHT.get(g, 0)
wk = json.load(open(WK))
nums = [int(r['WKR_NR']) for r in wk['recs']]
G = [shape(g) for g in wk['g']]
T = STRtree(G)
fn = os.path.join(ROOT, 'public/w/deu.json')
b = json.load(open(fn))
table = {'names': [r['WKR_NAME'] for r in wk['recs']], 'nums': nums, 'assign': {}}
for pid, part in b.items():
    u = part['p']['u']
    a = []
    for row in u:
        pt = Point(*inv(row[0] / 10, row[1] / 10))
        hit = [i for i in T.query(pt) if G[i].contains(pt)]
        a.append(int(hit[0]) if hit else int(T.nearest(pt)))
    table['assign'][pid] = a
    groups = defaultdict(list)
    for i, c in enumerate(a):
        groups[c].append(i)
    for c, idx in groups.items():
        l, rr = v[nums[c]]
        L = l / max(l + rr, 1)
        dens = [math.log(max(u[i][3], 1) / max(u[i][2] / 100, 1e-6)) for i in idx]
        w = [max(u[i][3], 1) for i in idx]
        mu = sum(d * x for d, x in zip(dens, w)) / sum(w)
        le = [L + 0.03 * (d - mu) for d in dens]
        shift = L - sum(x * y for x, y in zip(le, w)) / sum(w)
        for i, q in zip(idx, le):
            q = max(0.03, min(0.97, q + shift))
            d = round(u[i][6] * q, 1)
            u[i][4], u[i][5] = d, round(u[i][6] - d, 1)
    tl = sum(r[4] for r in u) / sum(r[6] for r in u)
    print(pid, round(tl, 3), len(set(a)), 'constituencies')
json.dump(b, open(fn, 'w'), separators=(',', ':'))
json.dump(table, open(os.path.join(ROOT, 'public/w/dewk.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
