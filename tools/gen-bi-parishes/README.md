# British Isles parishes (3.6)

The precincts of England, Cornwall, Wales, Scotland, Northern Ireland and Ireland are parishes and
their equivalents. Counties are unchanged, so county indices still mean what they meant.

1. `sh fetch.sh` — download boundaries and people into /tmp/bi (sources are listed in it)
2. `python3 gather.py` then `python3 people.py` — one list per place, with people per parish
   (needs shapely, pyproj)
3. Keep copies of the old files first: `mkdir -p /tmp/bi/oldxd /tmp/bi/oldp` and copy
   `public/xd/{EN,CW,WL,SL,NI,IE}.json` and `public/p/...` there (build.mjs reads the counties from them)
4. `node fit.mjs` — fits the parishes' projection onto the old county outlines (one scale and shift)
5. `node build.mjs` — writes `public/xd/*.json`, `public/p/*.json`, and /tmp/bi/settle.json
   (merge into public/settle.json)
6. `src/data/biLegacy.ts` records which old precinct each parish sat in, so scenarios saved
   before 3.6 are migrated (`src/engine/legacyMap.ts`).

Votes are modelled, not real: each place's lean, shifted by density (towns left, countryside right).
