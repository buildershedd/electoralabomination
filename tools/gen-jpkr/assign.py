"""2. Which constituency each precinct is in, and which municipalities the constituencies divide.
python3 assign.py <folder>, with in the folder:
  old/                 public/{p,xd,g}/{JP,KR}.json from before 3.7.1, as p_JP.json, xd_JP.json … (git show feebd50:…)
  proj/fits.json       the inset maps' projections (tools/xd-project.mjs writes it)
  senkyoku2022/        github.com/n1n9-jp/senkyoku2022: Japan's 2022 constituencies, after Akira Nishizawa's data
  2024_22_elec_map/    github.com/OhmyNews/2024_22_elec_map (MIT): South Korea's 2024 constituencies
  dong/                github.com/vuski/admdongkor (CC BY 4.0, from Statistics Korea's SGIS, KOGL type 1):
                       HangJeongDong_ver20220101.geojson as h_20220101.geojson"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(ROOT, "tools/results")]
os.chdir(sys.argv[1]); os.makedirs("work", exist_ok=True)

# ── Japan: overlaps ──
import json,collections; from lib import *
import pickle
d=json.load(open('senkyoku2022/assets/senkyoku2022_0.8.geojson')); fs=sorted(d['features'],key=lambda f:int(f['properties']['kucode']))
G=[cons('JP',f['geometry']) for f in fs]; T=STRtree(G); U=topo('JP'); p=json.load(open('old/p_JP.json')); x=json.load(open('old/xd_JP.json'))
names=[f['properties']['kuname'] for f in fs]
print('bounds',unary_union([u for u in U if u]).bounds,unary_union(G).bounds, 'none',sum(u is None or u.area<=0 for u in U))
pickle.dump((G,U,names),open('work/jp_geo.pkl','wb'))
rows=[]
for i,u in enumerate(U):
    if u is None or u.area<=0: rows.append([]); continue
    h=[(G[j].intersection(u).area,int(j)) for j in T.query(u)]; h=sorted([(a/u.area,a/G[j].area,j) for a,j in h if a>0],reverse=True); rows.append(h)
json.dump(rows,open('work/jp_over.json','w'))
print('no overlap',[(p['n'][i],p['c'][p['u'][i][7]]) for i,h in enumerate(rows) if not h])
split={i:[z for z in h if z[0]>=0.10 or (z[1]>=0.25 and z[0]>0.01)] for i,h in enumerate(rows)}
split={i:h for i,h in split.items() if len(h)>1}; print(len(split))
pref=lambda i:p['c'][p['u'][i][7]]
for i,h in split.items(): print(p['n'][i],pref(i),p['u'][i][3],[(names[j],round(a,3),round(b,2)) for a,b,j in h])
best={h[0][2] for h in rows if h}; print('held by most area',len(best),'missing',[names[j] for j in range(289) if j not in best])
low=[(p['n'][i],pref(i),round(h[0][0],2),names[h[0][2]]) for i,h in enumerate(rows) if h and h[0][0]<0.8 and i not in split]; print(len(low),low[:40])

# ── Japan: what to cut ──
import json,pickle; from lib import *
G,U,names=pickle.load(open('work/jp_geo.pkl','rb')); rows=json.load(open('work/jp_over.json')); p=json.load(open('old/p_JP.json'))
new=0; out={}
for i,h in enumerate(rows):
    if len(h)<2: continue
    ks=[]
    for a,b,j in h:
        if a>=0.10 or (b>=0.25 and a>0.01): ks.append(j); continue
        q=G[j].intersection(U[i]).buffer(-0.04)
        if q.area>0.002: ks.append(j); print(p['n'][i],names[j],round(a,3),round(b,3),round(q.area*85,1),'km2 core',p['u'][i][3])
    if len(ks)>1: out[i]=ks
print(len(out)); json.dump(out,open('work/jp_split.json','w'))

# ── South Korea: constituencies ──
import json,collections; from lib import *
d=json.load(open('2024_22_elec_map/2024_22_Elec.json')); fs=sorted(d['features'],key=lambda f:int(f['properties']['SGG_Code']))
G=[cons('KR',f['geometry']) for f in fs]; T=STRtree(G); U=topo('KR'); p=json.load(open('old/p_KR.json'))
print('bounds',unary_union(U).bounds,unary_union(G).bounds)
share=[]; a=[]
for i,u in enumerate(U):
    if u is None or u.area<=0: share.append(-1); a.append(-1); continue
    h=sorted(((G[j].intersection(u).area/u.area,int(j)) for j in T.query(u)),reverse=True)
    share.append(h[0][0] if h else 0); a.append(h[0][1] if h else -1)
import numpy as np
s=np.array(share); print('none',sum(s<0),'zero',sum(s==0),np.percentile(s[s>=0],[1,2,5,10,25,50])); print('held',len(set(a)-{-1}))
inall=[sum(x[1] for x in []) ]
bad=[i for i in range(len(U)) if s[i]<0.6]; print(len(bad),[(p['n'][i],p['c'][p['u'][i][7]],round(share[i],2),fs[a[i]]['properties']['SIDO_SGG'] if a[i]>=0 else None) for i in bad[:40]])
json.dump({'assign':a,'names':[f['properties']['SIDO_SGG'] for f in fs]},open('work/kr_assign.json','w'),ensure_ascii=False)

# ── South Korea: each neighbourhood's city, county or district ──
import json,collections; from lib import *
p=json.load(open('old/p_KR.json')); U=topo('KR')
best=None
for v in ('20220101',):
    d=json.load(open(f'dong/h_{v}.geojson'))['features']
    n=len(d); print(v,n,d[0]['properties'])
    if v!='20220101': continue
d=json.load(open('dong/h_20220101.geojson'))['features']
G=[cons('KR',f['geometry']) for f in d]; T=STRtree(G); out=[]; iou=[]
for i,u in enumerate(U):
    h=max(((G[j].intersection(u).area/u.area,G[j].intersection(u).area/G[j].area,int(j)) for j in T.query(u)),default=(0,0,-1)); out.append(h[2]); iou.append((h[0],h[1]))
import numpy as np
a=np.array(iou); print('overlap',np.percentile(a[:,0],[1,2,5,10,50]),np.percentile(a[:,1],[1,2,5,10,50]),'used once',sum(v==1 for v in collections.Counter(out).values()),len(d))
json.dump([d[j]['properties'] for j in out],open('work/kr_dong.json','w'),ensure_ascii=False)
bad=[(p['n'][i],d[out[i]]['properties']['adm_nm'],round(a[i,0],2),round(a[i,1],2)) for i in range(len(U)) if a[i,0]<.8 or a[i,1]<.8]; print(len(bad),bad[:30])
print([(p['n'][i],d[out[i]]['properties']['adm_nm'],p['u'][i][3]) for i in range(0,3504,150)])
