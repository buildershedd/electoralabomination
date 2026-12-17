#!/usr/bin/env python3
"""British precincts' leans from the 4 July 2024 general election (House of Commons Library,
electionresults.parliament.uk/general-elections/6/candidacies.csv, Open Parliament Licence).

Each parish takes its 2024 constituency's left share (Labour, Lib Dem, Green, SNP, Plaid Cymru,
Sinn Féin, SDLP, Alliance) against the right (Conservative, Reform UK, DUP, UUP, TUV), nudged by
how crowded it is next to the rest of its constituency. Each precinct's constituency is in
public/ukc.json (split.py: parishes that straddle one are cut along its line). Rewrites the votes
in public/p/{EN,CW,SL,WL,NI}.json."""
import csv, json, math, os, sys
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CSV = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ukc/cand.csv'
LEFT = {'Lab', 'LD', 'Green', 'SNP', 'PC', 'SF', 'SDLP', 'APNI', 'Alliance', 'Lab Co-op'}
RIGHT = {'Con', 'RUK', 'Reform UK', 'DUP', 'UUP', 'TUV'}
votes = defaultdict(lambda: [0, 0])
names = {}
for r in csv.DictReader(open(CSV, encoding='utf-8-sig')):
    ab = r['Main party abbreviation'].strip()
    n = int(r['Candidate vote count'] or 0)
    key = r['Constituency name']
    if ab in LEFT or r['Main party name'].startswith(('Labour', 'Liberal Democrat', 'Green', 'Scottish National', 'Plaid', 'Sinn', 'Social Democratic', 'Alliance')):
        votes[key][0] += n
    elif ab in RIGHT or r['Main party name'].startswith(('Conservative', 'Reform', 'Democratic Unionist', 'Ulster Unionist', 'Traditional Unionist')):
        votes[key][1] += n
ukc = json.load(open(os.path.join(ROOT, 'public/ukc.json')))
NAT = {'EN': 'EN', 'CW': 'EN', 'SL': 'SL', 'WL': 'WL', 'NI': 'NI'}
for pid in ['EN', 'CW', 'SL', 'WL', 'NI']:
    fn = os.path.join(ROOT, f'public/p/{pid}.json')
    p = json.load(open(fn))
    cn = ukc['names'][NAT[pid]]
    assign = ukc['assign'][pid]
    groups = defaultdict(list)
    for i, c in enumerate(assign):
        groups[c].append(i)
    tot_d = tot_t = 0
    for c, idx in groups.items():
        l, rr = votes.get(cn[c], (1, 1))
        L = l / max(l + rr, 1)
        dens = [math.log(max(p['u'][i][3], 1) / max(p['u'][i][2] / 100, 1e-6)) for i in idx]
        w = [max(p['u'][i][3], 1) for i in idx]
        mu = sum(d * x for d, x in zip(dens, w)) / sum(w)
        le = [max(0.03, min(0.97, L + 0.04 * (d - mu))) for d in dens]
        shift = L - sum(a * x for a, x in zip(le, w)) / sum(w)
        for i, a in zip(idx, le):
            row = p['u'][i]
            a = max(0.03, min(0.97, a + shift))
            d = round(row[6] * a, 1)
            row[4], row[5] = d, round(row[6] - d, 1)
            tot_d += d
            tot_t += row[6]
    json.dump(p, open(fn, 'w'), separators=(',', ':'))
    print(pid, 'left share', round(tot_d / tot_t, 3))
