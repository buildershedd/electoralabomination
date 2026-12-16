#!/bin/sh
# The British Isles' parishes and the people in them, into /tmp/bi. Run from anywhere.
# Sources (all open data):
#  - England & Wales: ONS "Parishes and Non Civil Parished Areas (December 2022) EW BSC", the
#    Output Area 2021 → parish lookup, and Census 2021 TS001 (usual residents) by Output Area (Nomis)
#  - Scotland: NRS Civil Parishes (1930 boundaries), people from the 2011 data zones (maps.gov.scot)
#  - Northern Ireland: no open civil-parish boundaries were reachable, so its electoral wards
#    (ONS Wards Dec 2022 UK BGC), sharing out each council's 2021 census population
#  - Ireland: Tailte Éireann civil parishes (National Statutory Boundaries 2026), people from the
#    CSO 2022 census by electoral division (SAP2022T1T1AED) over the CSO ED boundaries
set -e
mkdir -p /tmp/bi/oa && cd /tmp/bi
ONS=https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services
B="$ONS/Parishes_and_Non_Civil_Parished_Areas_December_2022_EW_BSC_V3/FeatureServer/0"
for o in 0 2000 4000 6000 8000 10000; do curl -s "$B/query?where=1%3D1&outFields=PARNCP22CD,PARNCP22NM&outSR=4326&f=geojson&resultOffset=$o&resultRecordCount=2000&orderByFields=FID" -o ew_$o.json; done
python3 -c "import json,glob;fs=[];[fs.extend(json.load(open(f))['features']) for f in sorted(glob.glob('/tmp/bi/ew_*.json'))];json.dump({'type':'FeatureCollection','features':fs},open('/tmp/bi/ew.geojson','w'))"
B="$ONS/OAs_2021_to_Civil_Parish_and_Non_Civil_Parished_Areas_to_LTLA_to_UTLA_to_Re_2022/FeatureServer/0"
seq 0 2000 188000 | xargs -P 12 -I{} curl -s "$B/query?where=1%3D1&outFields=OA21CD,PAR22CD,LTLA22NM,UTLA22NM&f=json&resultOffset={}&resultRecordCount=2000&orderByFields=ObjectId" -o oa/{}.json
python3 -c "import json,glob;rows={};[rows.__setitem__(x['attributes']['OA21CD'],(x['attributes']['PAR22CD'],x['attributes']['LTLA22NM'],x['attributes']['UTLA22NM'])) for f in glob.glob('/tmp/bi/oa/*.json') for x in json.load(open(f)).get('features',[])];json.dump(rows,open('/tmp/bi/oa_par.json','w'))"
seq 0 25000 175000 | xargs -P 8 -I{} curl -s "https://www.nomisweb.co.uk/api/v01/dataset/NM_2021_1.data.csv?date=latest&geography=TYPE150&c2021_restype_3=0&measures=20100&select=geography_code,obs_value&recordlimit=25000&recordoffset={}" -o pop_{}.csv
python3 -c "
import csv,glob,json
pop={r['GEOGRAPHY_CODE']:int(r['OBS_VALUE']) for f in glob.glob('/tmp/bi/pop_*.csv') for r in csv.DictReader(open(f))}
par={}
for oa,(p,l,u) in json.load(open('/tmp/bi/oa_par.json')).items(): par[p]=par.get(p,0)+pop.get(oa,0)
json.dump(par,open('/tmp/bi/par_pop.json','w'))"
curl -s "https://maps.gov.scot/server/rest/services/NRS/NRS/MapServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&maxAllowableOffset=0.002&resultRecordCount=1000" -o sc.geojson
B=https://maps.gov.scot/server/rest/services/ScotGov/StatisticalUnits/MapServer
for o in 0 1000 2000 3000 4000 5000 6000; do
  curl -s "$B/4/query?where=1%3D1&outFields=datazone,respop2011&outSR=4326&f=geojson&resultOffset=$o&resultRecordCount=1000&orderByFields=objectid" -o dz_$o.json
  curl -s "$B/2/query?where=1%3D1&outFields=datazone&outSR=4326&maxAllowableOffset=0.0005&geometryPrecision=5&f=geojson&resultOffset=$o&resultRecordCount=1000&orderByFields=objectid" -o dzg_$o.json
done
python3 -c "import json,glob;fs=[x for f in glob.glob('/tmp/bi/dz_*.json') for x in json.load(open(f))['features']];json.dump([[x['geometry']['coordinates'][0],x['geometry']['coordinates'][1],x['properties']['respop2011']] for x in fs],open('/tmp/bi/dz.json','w'))"
curl -s "$ONS/Wards_December_2022_Boundaries_UK_BGC/FeatureServer/0/query?where=WD22CD+LIKE+%27N%25%27&outFields=*&outSR=4326&f=geojson&resultRecordCount=2000" -o ni_wards.geojson
OSI=https://services-eu1.arcgis.com/FH5XCsx8rYXqnjF5/arcgis/rest/services
for o in 0 2000; do
  curl -s "$OSI/National_Statutory_Boundaries_-_Civil_Parishes_Ungeneralised_2026/FeatureServer/6/query?where=1%3D1&outFields=ENG_NAME_VALUE,BDY_ID&outSR=4326&maxAllowableOffset=0.0005&geometryPrecision=5&f=geojson&resultOffset=$o&resultRecordCount=2000&orderByFields=OBJECTID" -o iep_$o.json
  curl -s "$OSI/CSO_Electoral_Divisions_Generalised_100m/FeatureServer/0/query?where=1%3D1&outFields=GUID_&outSR=4326&geometryPrecision=5&f=geojson&resultOffset=$o&resultRecordCount=2000" -o iedg_$o.json
done
python3 -c "import json;fs=json.load(open('/tmp/bi/iep_0.json'))['features']+json.load(open('/tmp/bi/iep_2000.json'))['features'];json.dump({'type':'FeatureCollection','features':fs},open('/tmp/bi/iep.geojson','w'))"
curl -s "https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/SAP2022T1T1AED/JSON-stat/2.0/en" -o cso.json
# (ie_edpts.json, the ED centroid points, only seeded gather.py's first guess; people.py replaces it)
echo '[]' > ie_edpts.json
