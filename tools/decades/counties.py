# Builds county-level presidential results for each baseline year, keyed by the app's
# county FIPS list (public/geo.json), into public/h/<year>.json = {fips: [dem, rep, total]}.
#   real: 1960, 1968, 1992 (jrnold/qss-data elections.csv), 2016, 2020 (tonmcg, GitHub)
#   estimated: 1932, 1940, 1952 = each state's real result (Wikipedia state tables)
#     laid over the 1960 county pattern (two-party logit shifted uniformly within the
#     state; turnout scaled to the state's real total)
# Alaska is only reported statewide: its boroughs get the 2024 pattern shifted to the
# state's result. Counties a source doesn't name get their nearest named neighbour's share.
# Usage: python3 tools/decades/counties.py <hist dir> <out public dir>
import csv, json, math, re, sys, os, unicodedata
H, OUT = sys.argv[1], sys.argv[2]
counties = json.load(open(f"{H}/res/counties.json"))  # fips, name, statefips, pop, d, r, t, cx, cy
FIPS = {"alabama":"01","alaska":"02","arizona":"04","arkansas":"05","california":"06","colorado":"08","connecticut":"09","delaware":"10","district of columbia":"11","florida":"12","georgia":"13","hawaii":"15","idaho":"16","illinois":"17","indiana":"18","iowa":"19","kansas":"20","kentucky":"21","louisiana":"22","maine":"23","maryland":"24","massachusetts":"25","michigan":"26","minnesota":"27","mississippi":"28","missouri":"29","montana":"30","nebraska":"31","nevada":"32","new hampshire":"33","new jersey":"34","new mexico":"35","new york":"36","north carolina":"37","north dakota":"38","ohio":"39","oklahoma":"40","oregon":"41","pennsylvania":"42","rhode island":"44","south carolina":"45","south dakota":"46","tennessee":"47","texas":"48","utah":"49","vermont":"50","virginia":"51","washington":"53","west virginia":"54","wisconsin":"55","wyoming":"56"}

def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = s.replace("saint ", "st ").replace("st. ", "st ").replace("ste. ", "ste ").replace("'", "")
    s = re.sub(r"\b(county|parish|borough|city and borough|census area|municipality)\b", "", s)
    s = re.sub(r"[^a-z0-9]+", "", s)
    return s

by_state = {}
for c in counties: by_state.setdefault(c[2], []).append(c)

def fill(res, state_tot=None):
    """res: fips -> [d,r,t] for named counties; fill the rest from the nearest named county."""
    out = {}
    for sf, cs in by_state.items():
        named = [c for c in cs if c[0] in res and res[c[0]][2] > 0]
        for c in cs:
            if c[0] in res and res[c[0]][2] > 0: out[c[0]] = res[c[0]]; continue
            if not named: continue
            nb = min(named, key=lambda o: (o[7]-c[7])**2 + (o[8]-c[8])**2)
            d, r, t = res[nb[0]]
            k = (c[3] / max(nb[3], 1))
            out[c[0]] = [d*k, r*k, t*k]
    return out

def shift_state(base, sf, D, R, T):
    """Shift the base pattern of state sf so it adds up to D/R/T (two-party logit shift, uniform other share)."""
    cs = [c for c in by_state.get(sf, []) if c[0] in base]
    if not cs: return {}
    bt = sum(base[c[0]][2] for c in cs)
    scale = T / bt if bt else 0
    target = D / max(D + R, 1)
    oth = 1 - (D + R) / T if T else 0
    def two(c):
        d, r, t = base[c[0]]; return min(max(d / max(d + r, 1e-9), 1e-4), 1 - 1e-4)
    lo, hi = -12, 12
    for _ in range(60):
        m = (lo + hi) / 2
        dv = sum(base[c[0]][2] * scale * (1 - oth) / (1 + math.exp(-(math.log(two(c) / (1 - two(c))) + m))) for c in cs)
        if dv / max(T * (1 - oth), 1) < target: lo = m
        else: hi = m
    out = {}
    for c in cs:
        t = base[c[0]][2] * scale
        p = 1 / (1 + math.exp(-(math.log(two(c) / (1 - two(c))) + m)))
        out[c[0]] = [round(t * (1 - oth) * p), round(t * (1 - oth) * (1 - p)), round(t)]
    return out

base2024 = {c[0]: [c[4], c[5], c[6]] for c in counties}
raw_tot = {}
years = {}

# 1960-1992 from qss
rows = list(csv.DictReader(open(f"{H}/qss-data/data-raw/csv/elections.csv")))
for y in ("1960", "1968", "1992"):
    res = {}
    miss = 0
    idx = {(c[2], norm(c[1])): c for c in counties}
    for r in rows:
        if r["year"] != y: continue
        sf = FIPS.get(r["state"])
        if not sf: continue
        c = idx.get((sf, norm(r["county"])))
        if not c:
            # Virginia/Maryland/Missouri independent cities are named "x city" in both lists
            c = idx.get((sf, norm(r["county"] + " city")))
        d, rp, o = (float(r["dem"] or 0), float(r["rep"] or 0), float(r["other"] or 0))
        tot = raw_tot.setdefault(y, {}).setdefault(sf, [0, 0, 0])
        tot[0] += d; tot[1] += rp; tot[2] += d + rp + o
        if not c: miss += 1; continue
        prev = res.get(c[0], [0, 0, 0])
        res[c[0]] = [prev[0] + d, prev[1] + rp, prev[2] + d + rp + o]
    years[y] = (res, miss)

# Baltimore City's row in the qss file is broken for these years (Nixon "carries" Maryland in 1960
# and 1968). The state's other counties match the official returns, so the city is set to the
# official state result (Maryland State Archives / Wikipedia) minus the other counties.
MD_OFFICIAL = {"1960": (565808, 489538, 1055349), "1968": (538310, 517995, 1235039), "1992": (988571, 707094, 1985046)}
for y, (D, R, T) in MD_OFFICIAL.items():
    res = years[y][0]
    rest = [sum(v[k] for f, v in res.items() if f.startswith("24") and f != "24510") for k in range(3)]
    res["24510"] = [D - rest[0], R - rest[1], T - rest[2]]
    raw_tot.setdefault(y, {})["24"] = [D, R, T]

# 2016, 2020 from tonmcg
for y in ("2016", "2020"):
    res = {}
    f = f"{H}/US_County_Level_Election_Results_08-20/{y}_US_County_Level_Presidential_Results.csv"
    for r in csv.DictReader(open(f)):
        fips = (r.get("combined_fips") or r.get("county_fips") or "").zfill(5)
        if fips.startswith("02"): continue
        v = [float(r["votes_dem"]), float(r["votes_gop"]), float(r["total_votes"])]
        tot = raw_tot.setdefault(y, {}).setdefault(fips[:2], [0, 0, 0])
        for k in range(3): tot[k] += v[k]
        res[fips] = v
    years[y] = (res, 0)

extra = {}
for line in open(f"{H}/res/extra.csv"):
    y, st, d, r, t = line.strip().split(",")
    extra.setdefault(y, {})[FIPS[st.lower()]] = (int(d), int(r), int(t))
# Alaska statewide results for the tonmcg years (sum of its rows is unreliable; known totals)
extra.setdefault("2016", {})["02"] = (116454, 163387, 318608)
extra.setdefault("2020", {})["02"] = (153778, 189951, 359530)

def finish(y, res):
    res = dict(res)
    # a state none of whose counties matched (Connecticut's new planning regions): its total over the 2024 pattern
    for sf, (D, R, T) in raw_tot.get(y, {}).items():
        if sf not in extra.get(y, {}) and not any(c[0] in res for c in by_state.get(sf, [])):
            res.update(shift_state(base2024, sf, D, R, T))
    for sf, (D, R, T) in extra.get(y, {}).items():
        res.update(shift_state(base2024, sf, D, R, T))
    return official(y, fill(res))

POSTAL = {"AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11", "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56"}

def official(y, res):
    """Where a state's counties don't add up to its official return (rows lost or misnamed in the
    source: Dade County 1960, St. Louis City, Virginia's independent cities), scale each column
    (D, R, other) across its counties to the official totals in res/s<year>-official.csv."""
    path = f"{H}/res/s{y}-official.csv"
    if not os.path.exists(path): return res
    res = dict(res)
    for line in open(path):
        st, D, R, T = line.strip().split(","); D, R, T = int(D), int(R), int(T)
        cs = [k for k in res if k.startswith(POSTAL[st]) and len(k) == 5]
        d = sum(res[k][0] for k in cs); r = sum(res[k][1] for k in cs); t = sum(res[k][2] for k in cs)
        if not t or (abs(d / t - D / T) <= 0.005 and abs(r / t - R / T) <= 0.005): continue
        o, O = t - d - r, T - D - R
        for k in cs:
            v = res[k]; nd, nr = v[0] * D / max(d, 1), v[1] * R / max(r, 1)
            no = (v[2] - v[0] - v[1]) * O / o if o > 0 else O * v[2] / t
            res[k] = [nd, nr, nd + nr + no]
    return res

os.makedirs(f"{OUT}/h", exist_ok=True)
state_res = {}
def save(y, res):
    json.dump({k: [round(v[0]), round(v[1]), round(v[2])] for k, v in sorted(res.items())}, open(f"{OUT}/h/{y}.json", "w"), separators=(",", ":"))
    st = {}
    for c in counties:
        if c[0] in res:
            a = st.setdefault(c[2], [0, 0, 0]); v = res[c[0]]
            a[0] += v[0]; a[1] += v[1]; a[2] += v[2]
    state_res[y] = st

for y, (res, miss) in years.items():
    full = finish(y, res)
    print(y, "named", len(res), "unmatched rows", miss, "filled", len(full))
    save(y, full)

# estimates over the 1960 pattern
pat = finish("1960", years["1960"][0])
for y in ("1932", "1940", "1952"):
    res = {}
    for line in open(f"{H}/res/s{y}.csv"):
        st, d, r, t = line.strip().split(",")
        res.update(shift_state(pat, FIPS[st.lower()], int(d), int(r), int(t)))
    print(y, "estimated", len(res))
    save(y, res)
st24 = {}
for c in counties:
    a = st24.setdefault(c[2], [0, 0, 0]); a[0] += c[4]; a[1] += c[5]; a[2] += c[6]
state_res["2024"] = st24
json.dump(state_res, open(f"{H}/res/state_results.json", "w"))
