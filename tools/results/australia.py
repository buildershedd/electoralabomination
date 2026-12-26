"""Australia, 3 May 2025: tools/results/au.json and au-seats.json (abroad.py takes them in) and src/data/abroad.ts, from
the Australian Electoral Commission's distribution of preferences by division (CC BY 4.0): each division's first
preferences and its final two candidates. tools/gen-au/seats.py calls read() and build(). Needs pdftotext.
    https://www.aec.gov.au/election/fe25/files/downloads/2025-federal-election-house-dop.zip (unzipped)"""
import collections, glob, json, os, re, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
# (the Liberals, the Nationals and their joint parties in Queensland and the Northern Territory stand as one Coalition)
BLOC = {"ALP": "au-alp", "LP": "au-coa", "LNP": "au-coa", "NP": "au-coa", "CLP": "au-coa", "GRN": "au-grn", "ON": "au-on"}
IDS = ["au-alp", "au-coa", "au-grn", "au-on", "au-oth"]


def reports(folder):
    """division → each candidate's (party, first preferences), and the final two's (party, votes), from the AEC's PDFs"""
    res={}
    for f in sorted(glob.glob(os.path.join(folder, '*.pdf'))):
        for block in re.split(r'\n(?=State\s+:)',subprocess.check_output(['pdftotext', '-layout', f, '-'], text=True))[1:]:
            lines=block.split('\n')
            div=re.search(r'Division\s+:\s+(.+?)\s*$',lines[1]).group(1).strip()
            groups=res.setdefault(div,{})
            g=None; head=[]
            for l in lines:
                s=l.strip()
                if re.match(r'^_+$',s): head=[]; continue
                if re.match(r'^\(\S*\)(\s+\(\S*\))*$',s):
                    parties=re.findall(r'\((\S*)\)',s); key=' '.join(' '.join(head).split())
                    g=groups.setdefault(key,{'parties':parties,'active':list(range(len(parties))),'first':None,'last':None}); continue
                m=re.match(r'^(FIRST|TOTAL|SECOND|THIRD|[A-Z-]+(?:TH|ST|ND|RD))\b(.*)',s)
                if g is None or not m: 
                    head.append(s); continue
                tok=re.findall(r'Excluded|\d+(?=\s+\d+\.\d+)',m[2])
                if m[1]=='FIRST':
                    assert len(tok)==len(g['parties']),(div,tok,g['parties']); g['first']=[int(x) for x in tok]; g['last']=dict(enumerate(g['first']))
                elif m[1]=='TOTAL':
                    assert len(tok)==len(g['active']),(div,s,g['active']); g['last']={i:int(x) for i,x in zip(g['active'],tok)}
                elif 'Excluded' in tok:
                    assert len(tok)==len(g['active']),(div,s,g['active']); g['active'].pop(tok.index('Excluded'))
    out={}
    for d,groups in res.items():
        first=[(p,v) for g in groups.values() for p,v in zip(g['parties'],g['first'])]
        two=[(g['parties'][i],g['last'][i]) for g in groups.values() for i in g['active']]
        assert len(two)==2,(d,two)
        total=sum(v for _,v in first); assert abs(sum(v for _,v in two)-total)<=total*0.01+5,(d,two,total)
        out[d]={'first':first,'two':two}
    return out


def read(folder):
    """division → first preferences by party, and the final two candidates' votes by party"""
    votes, two = {}, {}
    for d, x in reports(folder).items():
        d = d.replace("’", "'")
        v = votes[d.strip()] = collections.Counter()
        for p, n in x["first"]:
            v[BLOC.get(p, "au-oth")] += n
        two[d.strip()] = [(BLOC.get(p, "au-oth"), n) for p, n in x["two"]]
    assert len(votes) == 150
    return votes, two


def row(v, cast, won=None):
    """‰ by party, then the formal votes; in the final count the real winner is kept ahead in a close race"""
    got = [round(1000 * v[p] / sum(v.values())) for p in IDS]
    if won:
        first = IDS.index(won)
        second = max(x for i, x in enumerate(got) if i != first)
        if got[first] < second + 4:
            got[first] = second + 4
    return got + [cast]


def build(votes, two, order, places):
    """order: the divisions as numbered; places: division → the map's place"""
    nat, by = collections.Counter(), collections.defaultdict(collections.Counter)
    for d, v in votes.items():
        nat.update(v)
        by[places[d]].update(v)
    pct = lambda v: {k: round(100 * x / sum(v.values()), 2) for k, x in v.most_common() if round(100 * x / sum(v.values()), 2) > 0}
    out = {"home": "fptp", "threshold": 0, "votes": sum(nat.values()), "national": pct(nat),
           "places": {k: {**pct(v), "v": sum(v.values())} for k, v in sorted(by.items())}}
    final, won = [], collections.Counter()
    for d in order:
        (a, x), (b, y) = two[d]
        w = a if x > y else b
        won[w] += 1
        v = collections.Counter()
        v[a] += x
        v[b] += y
        final.append(row(v, x + y, w))
    seats = {"ids": IDS, "votes": {"AU": [row(votes[d], sum(votes[d].values())) for d in order]}, "second": {"AU": final}}
    for name, x in (("au", out), ("au-seats", seats)):
        json.dump(x, open(f"{HERE}/{name}.json", "w"), separators=(",", ":"), ensure_ascii=False)
    ts = f"{HERE}/../../src/data/abroad.ts"
    s = open(ts).read()
    for mark, value in (("export const ABROAD", out), ("export const SEATS", seats)):
        j = s.index('= {"', s.index(mark)) + 2
        all_, end = json.JSONDecoder().raw_decode(s, j)
        all_["au"] = value
        s = s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:]
    open(ts, "w").write(s)
    print(out["national"], dict(won))
