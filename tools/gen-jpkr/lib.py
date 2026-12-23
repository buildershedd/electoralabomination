"""Shared by the scripts here: the old map files (old/p_JP.json …) and boundaries in map units."""
import json,math,os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, shape
from shapely import make_valid, STRtree
from shapely.ops import unary_union
R=ROOT+'/public/'
FIT=json.load(open('proj/fits.json'))
S=961/(2*math.pi)
def proj(pid,lon,lat):
    T=FIT[pid]['T']; x=480+S*math.radians(lon); y=250-S*math.log(math.tan(math.pi/4+math.radians(lat)/2))
    return T[0][0]*x+T[0][1]*y+T[0][2], T[1][0]*x+T[1][1]*y+T[1][2]
def topo(pid):
    t=json.load(open(f'old/g_{pid}.json')); sx,sy=t['transform']['scale']; tx,ty=t['transform']['translate']
    arcs=[]
    for a in t['arcs']:
        x=y=0; o=[]
        for dx,dy in a: x+=dx; y+=dy; o.append((x*sx+tx,y*sy+ty))
        arcs.append(o)
    def ring(r):
        o=[]
        for i in r:
            a=arcs[i] if i>=0 else arcs[~i][::-1]; o+=a[1:] if o else a
        return o
    out=[]
    for g in t['objects']['p']['geometries']:
        if g['type'] is None: out.append(None); continue
        ps=g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]
        qs=[]
        for p in ps:
            rs=[ring(r) for r in p]; rs=[r for r in rs if len(r)>=4]
            if rs: qs.append(make_valid(Polygon(rs[0],rs[1:])))
        out.append(make_valid(unary_union(qs)) if qs else None)
    return out
def rings(rs):
    g=None
    for r in rs:
        p=[(r[i]/10,r[i+1]/10) for i in range(0,len(r)-1,2)]
        if len(p)<3: continue
        q=make_valid(Polygon(p)); g=q if g is None else g.symmetric_difference(q)
    return make_valid(g) if g is not None else None
def cons(pid,geo):
    ps=[geo['coordinates']] if geo['type']=='Polygon' else geo['coordinates']
    return make_valid(unary_union([make_valid(Polygon([proj(pid,*c[:2]) for c in p[0]],[[proj(pid,*c[:2]) for c in h] for h in p[1:] if len(h)>=4])) for p in ps if len(p[0])>=4]))
