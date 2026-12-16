#!/usr/bin/env python3
"""China's leans from wealth and people (run after build.py and before emit.py): each province leans
by its GDP per head (2023, yuan, thousands), and within it each precinct by how crowded it is,
richer and more crowded places leaning further left. Rewrites public/w/chn.json's votes and the
provinces' leans in RAW/places.json."""
import json, math, os
RAW = os.environ.get('RAW', '/tmp/world')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GDP = {'CNBJ': 200, 'CNSH': 190, 'CNJS': 150, 'CNFJ': 129, 'CNTJ': 123, 'CNZJ': 125, 'CNGD': 107, 'CNHB': 96, 'CNCQ': 94,
       'CNNM': 102, 'CNSD': 90, 'CNSN': 85, 'CNAH': 77, 'CNHN': 76, 'CNSC': 71, 'CNJX': 72, 'CNNX': 73, 'CNHA': 61, 'CNXJ': 77,
       'CNYN': 64, 'CNHI': 73, 'CNSX': 82, 'CNLN': 72, 'CNXZ': 66, 'CNQH': 64, 'CNHE': 59, 'CNJL': 56, 'CNGZ': 54, 'CNHL': 51,
       'CNGX': 54, 'CNGS': 48, 'CNHK': 380, 'CNMO': 500}
BASE = 0.45
places = json.load(open(os.path.join(RAW, 'places.json')))
nat = 89.0
for p in places:
    if p['id'] in GDP:
        p['lean'] = round(max(0.3, min(0.65, BASE + 0.06 * math.log(GDP[p['id']] / nat))), 3)
lean_of = {p['id']: p['lean'] for p in places}
json.dump(places, open(os.path.join(RAW, 'places.json'), 'w'))
fn = os.path.join(ROOT, 'public/w/chn.json')
b = json.load(open(fn))
for pid, part in b.items():
    L = lean_of[pid]
    u = part['p']['u']
    dens = [math.log(max(r[3], 1) / max(r[2] / 100, 1e-6)) for r in u]
    w = [max(r[3], 1) for r in u]
    mu = sum(d * x for d, x in zip(dens, w)) / sum(w)
    sd = math.sqrt(sum((d - mu) ** 2 * x for d, x in zip(dens, w)) / sum(w)) or 1
    le = [max(L - 0.15, min(L + 0.15, L + 0.07 * (d - mu) / max(sd, 0.5))) for d in dens]
    shift = L - sum(l * x for l, x in zip(le, w)) / sum(w)
    for r, l in zip(u, le):
        l = max(0.03, min(0.97, l + shift))
        d = round(r[6] * l, 1)
        r[4], r[5] = d, round(r[6] - d, 1)
json.dump(b, open(fn, 'w'), separators=(',', ':'))
print('China leans:', {k: lean_of[k] for k in ['CNSH', 'CNGS', 'CNHK']})
