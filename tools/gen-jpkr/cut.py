"""3. Cut the municipalities, then: node topo.mjs work/jp_units.geojson work/jp_topo.json, and the same for kr.
python3 cut.py <folder>"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(ROOT, "tools/results")]
os.chdir(sys.argv[1]); os.makedirs("work", exist_ok=True)

# ── Japan ──
"""Cut the municipalities Japan's constituencies divide; write integer polygons for topojson."""
import json,pickle,collections; from lib import *
from shapely import affinity
from shapely.geometry import LineString, Point
G,U,names=pickle.load(open('work/jp_geo.pkl','rb')); split={int(k):v for k,v in json.load(open('work/jp_split.json')).items()}
rows=json.load(open('work/jp_over.json')); p=json.load(open('old/p_JP.json'))
for i in list(split):
    if p['n'][i] in ('Kasumigaura','Miho','Namekata','Kosaka') or p['n'][i] is None: del split[i]
t=json.load(open('old/g_JP.json')); sx=t['transform']['scale'][0]; tx,ty=t['transform']['translate']
def grid(g): return affinity.affine_transform(g,[1/sx,0,0,1/sx,-tx/sx,-ty/sx])
def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type=='Polygon': return [g] if g.area>0 else []
    return [q for y in getattr(g,'geoms',[]) for q in polys(y)]
# the units as exact integer rings from the topology
arcs=[]
for a in t['arcs']:
    x=y=0; o=[]
    for dx,dy in a: x+=dx; y+=dy; o.append((x,y))
    arcs.append(o)
def ring(r):
    o=[]
    for i in r: a=arcs[i] if i>=0 else arcs[~i][::-1]; o+=a[1:] if o else a
    return o
geoms=[[[ring(r) for r in q] for q in (g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']])] for g in t['objects']['p']['geometries']]
def rnd(g):
    out=[]
    for q in polys(g):
        rs=[]
        for r in [q.exterior,*q.interiors]:
            c=[]
            for x,y in r.coords:
                z=(round(x),round(y))
                if not c or c[-1]!=z: c.append(z)
            if len(c)>=4 and c[0]==c[-1] and abs(Polygon(c).area)>0.5: rs.append(c)
            elif not rs: break
        if rs: out.append(rs)
    return out
new=[]; own=[None]*len(geoms); ins=collections.defaultdict(set)
for i,js in split.items():
    u=make_valid(unary_union([make_valid(Polygon(q[0],q[1:])) for q in geoms[i]])); base={v for q in geoms[i] for r in q for v in r}; ins[i]|=base
    pc={j:u.intersection(grid(G[j])) for j in js}
    # whatever none of them covers (coast that doesn't quite match) goes to the nearest piece
    # slivers of a piece beyond another one (the outer borders don't quite match either) count as uncovered
    small=[]
    for j in js:
        ps=polys(pc[j]); A=max(q.area for q in ps); keep=[q for q in ps if q.area>=0.04*A]; small+=[q for q in ps if q.area<0.04*A]; pc[j]=unary_union(keep)
    rest=u.difference(unary_union([*pc.values(),*small])); add=collections.defaultdict(list)
    for q in polys(rest)+small:
        b=q.buffer(1.5); j=max(js,key=lambda j:(pc[j].intersection(b).area,-pc[j].distance(q))); add[j].append(q)
    for j in add: pc[j]=unary_union([pc[j].buffer(0.01),*[q.buffer(0.01) for q in add[j]]]).buffer(-0.01) if False else unary_union([pc[j],*add[j]])
    js=sorted(js,key=lambda j:-pc[j].area)
    done=[]
    for n,j in enumerate(js):
        g=rnd(pc[j])
        for q in g:
            for r in q:
                for v in r:
                    if v not in base: ins[i].add(v)
        if n==0: geoms[i]=g; own[i]=j; done.append((i,j))
        else: new.append((i,j,g))
    print(p['n'][i],[(names[j],round(pc[j].area/u.area,3),len(polys(pc[j]))) for j in js])
for i in range(len(own)):
    if own[i] is None: own[i]=rows[i][0][2] if rows[i] else int(STRtree(G).nearest(U[i]))
n0=len(geoms); par=[a for a,_,_ in new]; own+= [j for _,j,_ in new]; geoms+=[g for _,_,g in new]
# a new corner on an old border goes into the neighbour's border too
pts=[v for s in ins.values() for v in s]; pts=sorted(set(pts)); T=STRtree([Point(v) for v in pts])
cut=set(split); cnt=0
for i in range(len(geoms)):
    box=None
    for q in geoms[i]:
        for k,r in enumerate(q):
            l=LineString(r); hit=[pts[h] for h in T.query(l,predicate='dwithin',distance=1.0)]
            have=set(r); hit=[h for h in hit if h not in have]
            if not hit: continue
            # each new corner once, on the side it's nearest to
            put=collections.defaultdict(list)
            for h in hit:
                b_=None
                for m,(a,b) in enumerate(zip(r,r[1:])):
                    L=math.hypot(b[0]-a[0],b[1]-a[1])
                    if not L: continue
                    f=((h[0]-a[0])*(b[0]-a[0])+(h[1]-a[1])*(b[1]-a[1]))/(L*L)
                    if not 0<f<1: continue
                    d=abs((h[0]-a[0])*(b[1]-a[1])-(h[1]-a[1])*(b[0]-a[0]))/L
                    if d<=0.75 and (b_ is None or d<b_[0]): b_=(d,m,f)
                if b_: put[b_[1]].append((b_[2],h)); cnt+=1
            out=[]
            for m,v in enumerate(r):
                if not out or out[-1]!=v: out.append(v)
                out+=[h for _,h in sorted(put.get(m,[]))]
            q[k]=out
print('units',n0,'→',len(geoms),'inserted',cnt,'constituencies held',len(set(own)))
json.dump({'type':'FeatureCollection','features':[{'type':'Feature','properties':{},'geometry':{'type':'MultiPolygon','coordinates':g}} for g in geoms]},open('work/jp_units.geojson','w'),separators=(',',':'))
json.dump({'parent':par,'own':own,'n0':n0,'names':names},open('work/jp_own.json','w'),ensure_ascii=False)

# ── South Korea: its neighbourhoods as they are ──
import json
t=json.load(open('old/g_KR.json')); arcs=[]
for a in t['arcs']:
    x=y=0;o=[]
    for dx,dy in a: x+=dx;y+=dy;o.append((x,y))
    arcs.append(o)
def ring(r):
    o=[]
    for i in r: a=arcs[i] if i>=0 else arcs[~i][::-1]; o+=a[1:] if o else a
    return o
f=[{'type':'Feature','properties':{},'geometry':{'type':'MultiPolygon','coordinates':[[ring(r) for r in q] for q in (g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']])]}} for g in t['objects']['p']['geometries']]
json.dump({'type':'FeatureCollection','features':f},open('work/kr_units.geojson','w'),separators=(',',':'))
