#!/usr/bin/env python3
"""EU countries' leans from their latest national elections (run after build.py, before emit.py).

Each country's lean is its left bloc's share of the left+right vote at its most recent national
parliamentary election (centrist liberal parties counted half to each side). A split country's
regions keep their spread around it. Precinct votes in the bundles move by the same amount.
Germany is done separately, from its constituencies (tools/gen-de-leans)."""
import json, os
RAW = os.environ.get('RAW', '/tmp/world')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# country: (left share, election)
REAL = {
    'AUT': (.37, 'Nationalrat 2024'), 'BEL': (.42, 'Chamber 2024'), 'BGR': (.35, 'National Assembly 2024'), 'HRV': (.39, 'Sabor 2024'),
    'CYP': (.40, 'House 2021'), 'CZE': (.30, 'Chamber 2025'), 'DNK': (.50, 'Folketing 2022'), 'EST': (.45, 'Riigikogu 2023'),
    'FIN': (.40, 'Eduskunta 2023'), 'FRA': (.43, 'Assemblée 2024, first round'), 'GRC': (.44, 'Parliament 2023 (June)'),
    'HUN': (.40, 'Országgyűlés 2022'), 'ITA': (.46, 'Camera 2022'), 'LVA': (.40, 'Saeima 2022'), 'LTU': (.50, 'Seimas 2024'),
    'LUX': (.42, 'Chamber 2023'), 'MLT': (.55, 'Parliament 2022'), 'NLD': (.45, 'Tweede Kamer 2025'), 'POL': (.48, 'Sejm 2023'),
    'PRT': (.35, 'Assembleia 2025'), 'ROU': (.40, 'Parliament 2024'), 'SVK': (.45, 'National Council 2023'),
    'SVN': (.55, 'National Assembly 2022'), 'ESP': (.50, 'Cortes 2023'), 'SWE': (.50, 'Riksdag 2022'),
}
places = json.load(open(os.path.join(RAW, 'places.json')))
by_iso = {}
for p in places:
    by_iso.setdefault(p['iso'], []).append(p)
moved = {}
for iso, (L, _) in REAL.items():
    ps = by_iso.get(iso, [])
    if not ps:
        continue
    tot = sum(p['pop'] for p in ps)
    old = sum(p['lean'] * p['pop'] for p in ps) / tot
    for p in ps:
        new = round(max(0.05, min(0.95, p['lean'] + L - old)), 3)
        moved[p['id']] = new - p['lean']
        p['lean'] = new
json.dump(places, open(os.path.join(RAW, 'places.json'), 'w'))
bund = {p['id']: p['bundle'] for p in places}
for b in sorted({bund[i] for i in moved}):
    fn = os.path.join(ROOT, 'public/w', f'{b}.json')
    d = json.load(open(fn))
    for pid, part in d.items():
        k = moved.get(pid)
        if not k:
            continue
        for r in part['p']['u']:
            q = max(0.03, min(0.97, r[4] / max(r[6], 1e-9) + k))
            r[4] = round(r[6] * q, 1)
            r[5] = round(r[6] - r[4], 1)
    json.dump(d, open(fn, 'w'), separators=(',', ':'))
    print('updated', b)
