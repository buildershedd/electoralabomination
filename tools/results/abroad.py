"""Real results of the elections behind the country templates, for src/data/abroad.ts.

python3 abroad.py <folder> <cand.csv> <kerg2.csv> <out.ts>
  cand.csv    House of Commons Library, 4 July 2024, every candidate (Open Parliament Licence)
  kerg2.csv   Die Bundeswahlleiterin, 23 February 2025 (dl-de/by-2-0)
  folder      es_br.txt: wikitext of Wikipedia's "Results of the 2026 Spanish Congress election"
              jpkr.json: Japan's and South Korea's constituency results (tools/gen-jpkr/results.py)
The other elections are national results typed in below, from Wikipedia's article on each. Italy 1924 and
Germany 1932 by region: only some parties' regional results are to hand (the Nazi Party's, by
constituency), so the rest are estimates from where each party was strong, fitted to the national totals."""
import collections, csv, json, os, re, sys, unicodedata
from wt import rows, tables, num
H, CAND, KERG, OUT = sys.argv[1:5]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out = {}
bare = lambda n: "".join(c for c in unicodedata.normalize("NFD", n) if not unicodedata.combining(c))
def pct(v, tot=None):
    t = tot or sum(v.values())
    return {k: round(100 * x / t, 2) for k, x in sorted(v.items(), key=lambda y: -y[1]) if x > 0 and round(100 * x / t, 2) > 0}

# ── United Kingdom, 4 July 2024 ──
UK = {"Lab": "uk-lab", "Con": "uk-con", "RUK": "uk-ref", "LD": "uk-ld", "Green": "uk-grn", "SNP": "uk-snp", "PC": "uk-pc", "DUP": "uk-dup", "SF": "uk-sf", "APNI": "uk-all", "UUP": "uk-uup", "SDLP": "uk-sdlp"}
ukc = json.load(open(f"{ROOT}/public/ukc.json"))
NAT = {bare(n): (k, i) for k, l in ukc["names"].items() for i, n in enumerate(l)}
con = collections.defaultdict(collections.Counter)
top = collections.Counter()  # the strongest of the minor candidates in each constituency
for r in csv.DictReader(open(CAND, encoding="utf-8-sig")):
    p = UK.get(r["Main party abbreviation"].strip(), "uk-oth")
    if r["Candidate is standing as Commons Speaker"] == "true": p = "uk-lab"
    n = int(r["Candidate vote count"] or 0)
    con[r["Constituency name"]][p] += n
    if p == "uk-oth": top[r["Constituency name"]] = max(top[r["Constituency name"]], n)
nat, uk, seats = collections.Counter(), collections.defaultdict(collections.Counter), {k: [None] * len(l) for k, l in ukc["names"].items()}
CW = {c for c in ("Camborne and Redruth", "North Cornwall", "South East Cornwall", "St Austell and Newquay", "St Ives", "Truro and Falmouth")}
for n, v in con.items():
    k, i = NAT[bare(n)]
    nat.update(v)
    # the minor candidates together aren't one candidate: they win a seat only where one of them did
    best = max(x for p, x in v.items() if p != "uk-oth")
    seats[k][i] = collections.Counter({**v, "uk-oth": min(v["uk-oth"], int(best * 0.97))}) if top[n] < best else v; uk["CW" if n in CW else k].update(v)
out["uk"] = {"home": "fptp", "threshold": 0, "votes": sum(nat.values()), "national": pct(nat), "places": {k: {**pct(v), "v": sum(v.values())} for k, v in uk.items()}}
won = collections.Counter(max(v, key=v.get) for l in seats.values() for v in l); print("UK", out["uk"]["national"], dict(won))
UKIDS = [*dict.fromkeys(UK.values()), "uk-oth"]
def permille(v, ids):
    """a constituency's shares in thousandths, with the real winner kept ahead in a close race"""
    out = [round(1000 * v[p] / sum(v.values())) for p in ids]
    first = max(range(len(ids)), key=lambda i: v[ids[i]])
    top = max(x for i, x in enumerate(out) if i != first)
    if out[first] <= top:
        out[first] = top + 1
    return out + [sum(v.values())]
ukseats = {k: [permille(v, UKIDS) for v in l] for k, l in seats.items()}

# ── Germany, 23 February 2025: second votes, and first votes for a plurality House ──
DE = {"CDU": "de-cdu", "CSU": "de-cdu", "SPD": "de-spd", "AfD": "de-afd", "GRÜNE": "de-gru", "Die Linke": "de-lin", "BSW": "de-bsw", "FDP": "de-fdp", "FREIE WÄHLER": "de-fw"}
LAND = {"Schleswig-Holstein": "DESH", "Hamburg": "DEHH", "Niedersachsen": "DENI", "Bremen": "DEHB", "Nordrhein-Westfalen": "DENW", "Hessen": "DEHE", "Rheinland-Pfalz": "DERP", "Baden-Württemberg": "DEBW", "Bayern": "DEBY", "Saarland": "DESL", "Berlin": "DEBE", "Brandenburg": "DEBB", "Mecklenburg-Vorpommern": "DEMV", "Sachsen": "DESN", "Sachsen-Anhalt": "DEST", "Thüringen": "DETH"}
L = open(KERG, encoding="utf-8-sig").read().split("\n")
h = next(i for i, l in enumerate(L) if l.startswith("Wahlart;"))
land = {1: collections.defaultdict(collections.Counter), 2: collections.defaultdict(collections.Counter)}
wk = {1: collections.defaultdict(collections.Counter), 2: collections.defaultdict(collections.Counter)}
for r in csv.DictReader(L[h:], delimiter=";"):
    if r["Gruppenart"] not in ("Partei", "Einzelbewerber/Wählergruppe") or r["Stimme"] not in "12" or not r["Anzahl"]: continue
    p = DE.get(r["Gruppenname"], "de-oth"); s = int(r["Stimme"]); n = int(r["Anzahl"])
    if r["Gebietsart"] == "Land": land[s][LAND[r["Gebietsname"]]][p] += n
    elif r["Gebietsart"] == "Wahlkreis": wk[s][int(r["Gebietsnummer"])][p] += n
def de(s):
    n = collections.Counter()
    for v in land[s].values(): n.update(v)
    return {"votes": sum(n.values()), "national": pct(n), "places": {k: {**pct(v), "v": sum(v.values())} for k, v in land[s].items()}}
out["de"] = {"home": "mmp", "threshold": 5, **de(2), "local": de(1)}
print("DE", out["de"]["national"], "first votes", out["de"]["local"]["national"])
print("   constituencies won on first votes", dict(collections.Counter(max(v, key=v.get) for v in wk[1].values())))
DEIDS = [*dict.fromkeys(DE.values()), "de-oth"]
deseats = {s: [permille(wk[s][n], DEIDS) for n in range(1, 300)] for s in (1, 2)}

# ── Spain, 29 November 2026 ──
ES = {"Andalusia": "ESAN", "Aragon": "ESAR", "Asturias": "ESAS", "Balearic Islands": "ESIB", "Basque Country": "ESPV", "Canary Islands": "ESCN", "Cantabria": "ESCB", "Castile and León": "ESCL", "Castilla–La Mancha": "ESCM", "Catalonia": "ESCT", "Extremadura": "ESEX", "Galicia": "ESGA", "La Rioja": "ESRI", "Madrid": "ESMD", "Murcia": "ESMC", "Navarre": "ESNC", "Valencian Community": "ESVC", "Ceuta": "ESCE", "Melilla": "ESML"}
def es_id(n):
    for w, i in (("People's Party", "es-pp"), ("People's Union", "es-pp"), ("Socialist", "es-psoe"), ("Vox", "es-vox"), ("Party is Over", "es-salf"), ("Broad F", "es-fa"), ("People's Unity", "es-fa"), ("Republican Left", "es-erc"), ("Bildu", "es-bildu"), ("Together for Cat", "es-junts"), ("Basque Nationalist", "es-pnv")):
        if w in n and "Workers' Front" not in n: return i
    return "es-oth"
t = open(f"{H}/es_br.txt").read()
es, en = {}, collections.Counter()
for name, id in ES.items():
    a = re.search(r"===\s*" + re.escape(name) + r"\s*===", t).start()
    v = collections.Counter()
    for r in rows(tables(t[a:a + 16000])[0]):
        if r[0] == "Total": break
        if r[0] == "" and len(r) > 3 and num(r[2]): v[es_id(r[1])] += int(num(r[2]))
    es[id] = {**pct(v), "v": sum(v.values())}; en.update(v)
out["es26"] = {"home": "pr", "threshold": 3, "votes": sum(en.values()), "national": pct(en), "places": es}
print("ES", out["es26"]["national"], sum(en.values()))

# ── single-place countries, and Russia: the national result ──
out["jp"] = {"home": "pr", "threshold": 2, "votes": 54551093, "national": {"jp-ldp": 26.73, "jp-cdp": 21.20, "jp-dpfp": 11.32, "jp-kom": 10.93, "jp-ishin": 9.36, "jp-reiwa": 6.98, "jp-jcp": 6.16, "jp-sansei": 3.43, "jp-oth": 3.89},
             "local": {"votes": 54263160, "national": {"jp-ldp": 38.46, "jp-cdp": 29.01, "jp-ishin": 11.15, "jp-jcp": 6.81, "jp-dpfp": 4.33, "jp-sansei": 2.49, "jp-kom": 1.35, "jp-reiwa": 0.78, "jp-oth": 5.62}}}
out["kr"] = {"home": "pr", "threshold": 3, "votes": 28344519, "national": {"kr-ppp": 36.67, "kr-dpk": 26.69, "kr-rkp": 24.25, "kr-ref": 3.61, "kr-jus": 2.14, "kr-oth": 6.64},
             "local": {"votes": 29234129, "national": {"kr-dpk": 50.48, "kr-ppp": 45.08, "kr-ref": 0.7, "kr-prog": 1.06, "kr-jus": 0.35, "kr-oth": 2.33}}}
JK = json.load(open(f"{H}/jpkr.json"))
out["jp"]["blocks"] = JK["jp"]["blocks"]  # Japan's list seats go by eleven blocks; South Korea's by the whole country
single = {k: {"ids": JK[k]["ids"], "votes": {k.upper(): JK[k]["votes"]}, "local": {k.upper(): JK[k]["local"]}} for k in ("jp", "kr")}
for k, v in single.items():
    n = len(v["ids"]); L = v["local"][k.upper()]
    tot = [sum(r[i] * r[n] / sum(r[:n]) for r in L) for i in range(n)]
    out[k]["local"] = {"votes": sum(r[n] for r in L), "national": pct(dict(zip(v["ids"], tot)))}
    print(k, "constituencies won", dict(collections.Counter(v["ids"][max(range(len(v["ids"])), key=lambda i: r[i])] for r in v["local"][k.upper()])))
out["il"] = {"home": "pr", "threshold": 3.25, "votes": 4764742, "national": {"il-likud": 23.41, "il-ya": 17.78, "il-rz": 10.84, "il-nu": 9.08, "il-shas": 8.25, "il-dem": 6.85, "il-utj": 5.88, "il-yb": 4.48, "il-raam": 4.07, "il-hadash": 3.75, "il-oth": 5.61}}
out["ru"] = {"home": "pr", "threshold": 5, "votes": 55158109, "national": {"ru-ur": 50.88, "ru-kprf": 19.33, "ru-ldpr": 7.70, "ru-sr": 7.62, "ru-np": 5.43, "ru-yab": 1.37, "ru-oth": 7.67}}

def fitted(seed, weight, national):
    """regional shares (rows add to 100) with these national totals, as near the estimates as can be"""
    m = {k: dict(v) for k, v in seed.items()}; W = sum(weight.values())
    for _ in range(300):
        for p, want in national.items():
            have = sum(m[k].get(p, 0) * weight[k] for k in m) / W
            if have > 0:
                for k in m: m[k][p] = m[k].get(p, 0) * want / have
        for k in m:
            s = sum(m[k].values())
            for p in m[k]: m[k][p] *= 100 / s
    return {k: {**{p: round(x, 2) for p, x in sorted(v.items(), key=lambda y: -y[1]) if x > 0.004}, "v": int(weight[k])} for k, v in m.items()}

# ── Germany, 31 July 1932: today's states from the constituencies that covered them ──
P = ["wm-nsdap", "wm-spd", "wm-kpd", "wm-z", "wm-dnvp", "wm-bvp", "wm-dvp", "wm-ddp", "wm-oth"]
S = lambda *v: dict(zip(P, v))
WN = {"wm-nsdap": 37.27, "wm-spd": 21.58, "wm-kpd": 14.32, "wm-z": 12.44, "wm-dnvp": 5.91, "wm-bvp": 3.23, "wm-dvp": 1.18, "wm-ddp": 1.01, "wm-oth": 3.06}
WS = {"DESH": S(51, 26, 11, 1, 6.5, 0, 1.4, 1.4, 1), "DEHH": S(33.7, 32, 18, 2, 5, 0, 2, 6, 1), "DENI": S(44.8, 26, 7.5, 9.5, 6.5, 0, 1.5, 1, 3), "DEHB": S(30.5, 33, 13, 4, 11, 0, 4, 2.5, 1), "DENW": S(26.6, 17.5, 20.5, 26, 5, 0, 1.4, .5, 2.5),
      "DEHE": S(43.3, 25, 13, 11, 3.8, 0, 1.6, 1, 1.5), "DERP": S(34, 16, 10, 31, 3.3, 2, 1, .4, 2.3), "DEBW": S(33.2, 16.5, 11, 24.5, 3.5, 0, 1.2, 2.5, 7.5), "DEBY": S(31, 17, 8.3, .1, 3.2, 32.4, .9, .7, 6.4), "DESL": S(27, 15, 20, 33, 2, 0, 1, 0, 2),
      "DEBE": S(28.6, 28, 25.5, 5, 8.3, 0, .9, 1.7, 2), "DEBB": S(43, 26, 13.5, 3, 11, 0, .9, .8, 1.8), "DEMV": S(46, 27, 9.5, 1, 13, 0, .8, .7, 2), "DESN": S(41.2, 28.4, 17.4, 1, 4.8, 0, 1.9, 1.4, 3.9), "DEST": S(43.2, 25, 16, 1.7, 9, 0, 1.6, 1, 2.5), "DETH": S(43.4, 24, 16, 4.5, 4, 0, 1.5, 1, 5.6)}
WV = {"DESH": 970e3, "DEHH": 780e3, "DENI": 2.75e6, "DEHB": 235e3, "DENW": 6.6e6, "DEHE": 2.05e6, "DERP": 1.6e6, "DEBW": 3.0e6, "DEBY": 4.45e6, "DESL": 430e3, "DEBE": 2.85e6, "DEBB": 1.75e6, "DEMV": 1.0e6, "DESN": 3.6e6, "DEST": 2.0e6, "DETH": 1.35e6}
out["weimar"] = {"home": "pr", "threshold": 0, "votes": 36882354, "national": WN, "places": fitted(WS, WV, WN)}

# ── Italy, 6 April 1924 ──
P = ["it-ln", "it-ppi", "it-psu", "it-psi", "it-pcdi", "it-lib", "it-pri", "it-pdsi", "it-oth"]
IN = {"it-ln": 64.94, "it-ppi": 9.01, "it-psu": 5.90, "it-psi": 5.03, "it-pcdi": 3.74, "it-lib": 3.26, "it-pri": 1.87, "it-pdsi": 1.55, "it-oth": 4.70}
IS = {"ITPM": S(52, 8.5, 9, 7, 4.8, 11, .8, .2, 6.7), "ITVD": S(52, 12, 6, 5, 3, 14, .5, .1, 7), "ITLG": S(60, 9, 12, 6, 5, 3, 2, .2, 2.8), "ITLM": S(54, 15, 12, 9, 5, 1.5, 1.8, .2, 1.5), "ITTN": S(40, 25, 5, 3, 1.5, 1, .5, .1, 24), "ITVN": S(56, 18, 7.5, 8, 3.5, 1, 1.8, .4, 3.8), "ITFV": S(58, 12, 3, 5, 9, .5, 3, .1, 9.4),
      "ITER": S(71, 8, 7, 5, 4, .5, 3, .1, 1.4), "ITTC": S(75, 6.5, 6.8, 3.8, 4.5, .5, 2, .1, .8), "ITUM": S(82, 5.5, 3, 4, 2.5, .3, 2.2, .1, .4), "ITMR": S(74, 9.5, 5, 3, 2.5, .3, 4.5, .1, 1.1), "ITLZ": S(78, 6.5, 2.5, 3.8, 2.8, .5, 4, .4, 1.5), "ITAB": S(80, 3.5, 3, 2, 1.5, 1, 1, 2, 6), "ITML": S(80, 3, 2, 1.5, 1, 1, .5, 3, 8), "ITCP": S(74, 4, 3.8, 1.5, 1.2, 2, .4, 1.5, 11.6),
      "ITPU": S(80, 2.5, 2.5, 2.5, 4, 4.5, .8, .5, 2.7), "ITBA": S(74, 3, 3, 1.5, 1, 1, .3, 6, 10.2), "ITCL": S(76, 5, 3, 2.5, 3, .8, .4, 3.6, 5.7), "ITSC": S(68, 5.5, 3, 2.5, 2.5, 3, .8, 9.5, 5.2), "ITSD": S(60, 9, 3, 2.5, 2, 2, .8, .5, 20.2)}
IV = {"ITPM": 780e3, "ITVD": 17e3, "ITLG": 260e3, "ITLM": 1.05e6, "ITTN": 105e3, "ITVN": 700e3, "ITFV": 165e3, "ITER": 610e3, "ITTC": 560e3, "ITUM": 130e3, "ITMR": 210e3, "ITLZ": 290e3, "ITAB": 220e3, "ITML": 65e3, "ITCP": 560e3, "ITPU": 390e3, "ITBA": 80e3, "ITCL": 230e3, "ITSC": 590e3, "ITSD": 155e3}
out["it24"] = {"home": "pr", "threshold": 0, "votes": 7165502, "national": IN, "places": fitted(IS, IV, IN)}
# Canada has its own script (canada.py): taken in as it left it
canada = json.load(open(f"{ROOT}/tools/results/ca.json"))
out["ca"] = canada["election"]
# and France (france.py) and Australia (australia.py)
out["fr"] = json.load(open(f"{ROOT}/tools/results/fr.json"))
out["au"] = json.load(open(f"{ROOT}/tools/results/au.json"))
for k, v in out.items():
    s = sum(v["national"].values()); assert abs(s - 100) < 0.12, (k, s)
j = lambda x: json.dumps(x, separators=(",", ":"), ensure_ascii=False)
open(OUT, "w").write("// GENERATED by tools/results/abroad.py: the real result of the election each country template starts from (sources there).\n"
  "/** % of the vote by party; `v` is the valid votes cast there */\nexport type Shares = Record<string, number>;\n"
  "export interface RealElection {\n  /** the voting system it was held under */\n  home: \"fptp\" | \"mmp\" | \"pr\";\n  /** the share a party needed for list seats, % */\n  threshold: number;\n  votes: number;\n  national: Shares;\n  places?: Record<string, Shares>;\n  /** the vote for local candidates, where voters cast a second one (used by plurality systems) */\n  local?: { votes: number; national: Shares; places?: Record<string, Shares> };\n"
  "  /** where the list seats go block by block: each block's seats and its constituencies (their numbers in SEATS) */\n  blocks?: { name: string; seats: number; of: number[] }[];\n}\n"
  f"export const ABROAD: Record<string, RealElection> = {j(out)};\n"
  "/** each constituency's result: ‰ by party (`ids`), then its valid votes, in the constituency tables' order (public/w/ukwk.json, dewk.json, jpwk.json, krwk.json) */\n"
  f"export const SEATS: Record<string, {{ ids: string[]; second?: Record<string, (number[] | null)[]>; votes: Record<string, number[][]>; local?: Record<string, number[][]> }}> = {j({'ca': canada['seats'], 'fr': json.load(open(f"{ROOT}/tools/results/fr-seats.json")), 'au': json.load(open(f"{ROOT}/tools/results/au-seats.json")), 'uk': {'ids': UKIDS, 'votes': ukseats}, 'de': {'ids': DEIDS, 'votes': {'DE': deseats[2]}, 'local': {'DE': deseats[1]}}, **single})};\n")
print(os.path.getsize(OUT))
