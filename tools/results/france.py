"""France, 30 June 2024, the first round: tools/results/fr.json (abroad.py takes it in) and src/data/abroad.ts, from
the Interior Ministry's definitive results by region (Licence Ouverte 2.0):

    python3 france.py resultats-definitifs-par-regions.csv
    (tools/gen-fr/seats.py calls constituencies() for each constituency's two rounds)
    https://www.data.gouv.fr/datasets/elections-legislatives-des-30-juin-et-7-juillet-2024-resultats-definitifs-du-1er-tour

The Ministry labels each candidate with a "nuance"; the parties here are the blocs they stood in. The deputies for
the French abroad and the overseas collectivities aren't in the regions, so they aren't counted."""
import collections, csv, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BLOC = {"UG": "fr-nfp", "ENS": "fr-ens", "HOR": "fr-ens", "RN": "fr-rn", "UXD": "fr-rn", "LR": "fr-lr", "DVD": "fr-lr", "UDI": "fr-lr", "REC": "fr-rec"}
PLACES = {1: "FRGP", 2: "FRMQ", 3: "FRGF", 4: "FRRE", 6: "FRYT", 11: "FRIF", 24: "FRCV", 27: "FRBF", 28: "FRNO", 32: "FRHF",
          44: "FRGE", 52: "FRPL", 53: "FRBR", 75: "FRNA", 76: "FROC", 84: "FRAR", 93: "FRPA", 94: "FRCO"}
IDS = ["fr-nfp", "fr-ens", "fr-rn", "fr-lr", "fr-rec", "fr-oth"]


def table(path):
    return list(csv.reader(open(path, encoding="utf-8-sig"), delimiter=";"))


def read_round(path):
    """(department, number) → registered voters, valid votes, votes by party, and the winner's party if one was elected.
    The French abroad and the collectivities have no place on the map and are left out."""
    rows = table(path)
    head, out = rows[0], {}
    at = [k for k, h in enumerate(head) if h.startswith("Nuance candidat")]
    for r in rows[1:]:
        dept = r[0].lstrip("0")
        if dept in ("975", "986", "987", "988") or dept in ("ZX", "ZZ", "ZS", "ZW"):
            continue
        number = int(r[2][-2:])
        votes, won = collections.Counter(), None
        for k in at:
            if k < len(r) and r[k]:
                party = BLOC.get(r[k], "fr-oth")
                votes[party] += int(r[k + 4])
                if r[k + 7] == "élu":
                    won = party
        out[(dept, number)] = {"reg": int(r[head.index("Inscrits")]), "cast": int(r[head.index("Exprimés")]), "votes": votes, "won": won}
    return out


def row(v, cast, won=None):
    """‰ by party, then the valid votes; the real winner kept ahead in a close race"""
    got = [round(1000 * v[p] / sum(v.values())) for p in IDS]
    if won:
        first = IDS.index(won)
        second = max(x for i, x in enumerate(got) if i != first)
        if got[first] < second + 4:
            got[first] = second + 4
    return got + [cast]


def constituencies(one, two, order):
    """into src/data/abroad.ts: each constituency's first round, and its second round (null where the first settled it)"""
    a, b = read_round(one), read_round(two)
    seats = {"ids": IDS, "votes": {"FR": [row(a[k]["votes"], a[k]["cast"], a[k]["won"]) for k in order]},
             "second": {"FR": [None if a[k]["won"] else row(b[k]["votes"], b[k]["cast"], b[k]["won"]) for k in order]}}
    # (kept beside it for abroad.py, which writes the whole file)
    json.dump(seats, open(f"{HERE}/fr-seats.json", "w"), separators=(",", ":"))
    ts = f"{HERE}/../../src/data/abroad.ts"
    s = open(ts).read()
    j = s.index('= {"', s.index("export const SEATS")) + 2
    all_, end = json.JSONDecoder().raw_decode(s, j)
    all_["fr"] = seats
    open(ts, "w").write(s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:])
    won = collections.Counter(a[k]["won"] or b[k]["won"] for k in order)
    print(len(order), "constituencies", dict(won))


def main():
    rows = list(csv.reader(open(sys.argv[1], encoding="utf-8-sig"), delimiter=";"))
    head = rows[0]
    at = [k for k, h in enumerate(head) if h.startswith("Nuance candidat")]
    nat, places = collections.Counter(), collections.defaultdict(collections.Counter)
    for r in rows[1:]:
        place = PLACES[int(r[0])]
        cast = int(r[head.index("Exprimés")])
        for k in at:
            if r[k]:
                party = BLOC.get(r[k], "fr-oth")
                places[place][party] += int(r[k + 1])
                nat[party] += int(r[k + 1])
        # (the Ministry's own file is a couple of votes out in one region)
        assert abs(sum(places[place].values()) - cast) < 10, (place, sum(places[place].values()), cast)
    assert len(places) == 18
    pct = lambda v: {k: round(100 * x / sum(v.values()), 2) for k, x in v.most_common() if round(100 * x / sum(v.values()), 2) > 0}
    out = {"home": "fptp", "threshold": 0, "votes": sum(nat.values()), "national": pct(nat),
           "places": {k: {**pct(v), "v": sum(v.values())} for k, v in sorted(places.items())}}
    print(sum(nat.values()), out["national"])
    json.dump(out, open(f"{HERE}/fr.json", "w"), separators=(",", ":"), ensure_ascii=False)
    ts = f"{HERE}/../../src/data/abroad.ts"
    s = open(ts).read()
    j = s.index("= ", s.index("export const ABROAD")) + 2
    all_, end = json.JSONDecoder().raw_decode(s, j)
    all_["fr"] = out
    open(ts, "w").write(s[:j] + json.dumps(all_, separators=(",", ":"), ensure_ascii=False) + s[end:])


if __name__ == "__main__":
    main()
