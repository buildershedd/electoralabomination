"""5. The map files: public/{p,xd}/{JP,KR}.json, g/JP.json, w/{jpwk,krwk}.json, settle.json (its Japan) and
src/data/jpkrLegacy.ts' numbers, into <folder>/out: python3 build.py <folder>
People go to a cut city's pieces so each constituency comes near its electorate; each precinct's two-party lean
follows its constituency's list vote, with the country's own split as it was. Then 6: copy out/ to public/, run
tools/results/abroad.py, and publish the data (tools/publish-data.mjs)."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(ROOT, "tools/results")]
os.chdir(sys.argv[1]); os.makedirs("work", exist_ok=True)

# ── the files ──
import json,re,collections,math; from lib import *
from shapely.geometry import MultiPolygon,LineString,Polygon
def simp(pts,tol):
    """Douglas–Peucker, ends kept"""
    n=len(pts); keep=[False]*n; keep[0]=keep[-1]=True; st=[(0,n-1)]
    if pts[0]==pts[-1] and n>3:
        k=max(range(n),key=lambda i:(pts[i][0]-pts[0][0])**2+(pts[i][1]-pts[0][1])**2); keep[k]=True; st=[(0,k),(k,n-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        (x0,y0),(x1,y1)=pts[a],pts[b]; dx,dy=x1-x0,y1-y0; L=math.hypot(dx,dy); m=-1;mi=-1
        for i in range(a+1,b):
            d=abs((pts[i][0]-x0)*dy-(pts[i][1]-y0)*dx)/L if L else math.hypot(pts[i][0]-x0,pts[i][1]-y0)
            if d>m: m=d;mi=i
        if m>tol: keep[mi]=True; st+=[(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keep) if k]
def shoelace(r): return sum(r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1] for i in range(len(r)-1))/2
def shapes(arcs,geoms,group,area,fine):
    """arcs in map units; geoms: units' arc indexes; group: each unit's county. Unit rings and county rings (×10, as xd/ holds them)."""
    # every outer ring one way round, every hole the other, so a county's outline can be walked
    def turn(q):
        o=[]
        for k,r in enumerate(q):
            pts=[]
            for i in r: a=arcs[i] if i>=0 else arcs[~i][::-1]; pts+=a[1:] if pts else a
            o.append(r if (shoelace(pts)>0)==(k==0) else [~i for i in reversed(r)])
        return o
    geoms=[[turn(q) for q in g] for g in geoms]
    users=collections.defaultdict(set)
    for i,g in enumerate(geoms):
        for q in g:
            for r in q:
                for a in r: users[a if a>=0 else ~a].add(i)
    S={}; PU=[]
    for g in geoms:
        z=[]
        for q in g:
            pts=[]
            for i in q[0]: a=arcs[i] if i>=0 else arcs[~i][::-1]; pts+=a[1:] if pts else a
            z.append(make_valid(Polygon(pts)))
        PU.append(make_valid(unary_union(z)))
    TU=STRtree(PU); near=0
    for k,a in enumerate(arcs):
        A=min((area[i] for i in users[k]),default=1); tol=max(.004,min(.07,fine*math.sqrt(A)))
        if len(users[k])==1:
            # a border its neighbour draws a little differently: kept as it is, or a gap would open
            m=LineString(a).interpolate(.5,normalized=True)
            if any(int(j) not in users[k] for j in TU.query(m,predicate='dwithin',distance=.004)): tol=.002; near+=1
        S[k]=simp(a,tol)
        if a[0]==a[-1] and len(S[k])<4: S[k]=a if len(a)<=5 else simp(a,.002)
    print('  arcs',len(arcs),'kept fine',near)
    dec=lambda v,d: (lambda z:int(z) if z==int(z) else z)(round(v*10,d))
    def ring(r):
        o=[]
        for i in r: a=S[i] if i>=0 else S[~i][::-1]; o+=a[1:] if o else a
        return o
    def flat(o,d):
        f=[];last=None
        for x,y in o[:-1]:
            z=(dec(x,d),dec(y,d))
            if z!=last: f+=z; last=z
        return f
    out=[]
    for i,g in enumerate(geoms):
        d=2 if area[i]<0.12 else 1; rs=[]
        for q in g:
            for k,r in enumerate(q):
                o=ring(r); f=flat(o,d)
                if len(f)>=6: rs.append((abs(shoelace(o)),f))
        big=max((a for a,_ in rs),default=0); out.append([f for a,f in rs if a>=max(big*.0008,2e-5)])
    cs=[]
    for c in range(max(group)+1):
        ps=[]
        for i,g in enumerate(geoms):
            if group[i]!=c: continue
            for q in g:
                rs=[ring(r) for r in q]; rs=[r for r in rs if len(r)>=4]
                if rs: ps.append(make_valid(Polygon(rs[0],rs[1:])).buffer(.002,join_style=2))
        u_=unary_union(ps).buffer(-.002,join_style=2).simplify(.0015); rs=[]
        for q in ([u_] if u_.geom_type=='Polygon' else u_.geoms):
            if q.is_empty: continue
            for k,r in enumerate([q.exterior,*q.interiors]):
                o=list(r.coords); A=abs(shoelace(o))
                if k and A<.01: continue  # specks between units whose borders don't quite meet
                rs.append((A,flat(o,1 if fine<.05 else 2 if u_.area<.3 else 1)))
        big=max((a for a,_ in rs),default=0); cs.append([f for a,f in sorted(rs,key=lambda z:-z[0]) if len(f)>=6 and a>=max(big*.00002,2e-3)])
    return out,cs
def links(geoms,n):
    who=collections.defaultdict(set)
    for i,g in enumerate(geoms):
        for q in g:
            for r in q:
                for a in r: who[a if a>=0 else ~a].add(i)
    nb=[set() for _ in range(n)]
    for s in who.values():
        for a in s:
            for b in s:
                if a!=b: nb[a].add(b)
    return nb
def oldlinks(a):
    nb=[set() for _ in a]
    for i,row in enumerate(a):
        j=i
        for d in row:
            j+=d
            if j<len(a): nb[i].add(j); nb[j].add(i)
    return nb
def deltas(nb):
    out=[]
    for i,s in enumerate(nb):
        d,last=[],i
        for j in sorted(j for j in s if j>i): d.append(j-last); last=j
        out.append(d)
    return out
def leans(u,assign,left,want):
    """each unit's two-party split: its constituency's left share, moved so the place's own split stays as it was, a little by how crowded it is"""
    
    ks=collections.defaultdict(list)
    for i,c in enumerate(assign): ks[c].append(i)
    vw={c:sum(u[i][6] for i in k) for c,k in ks.items()}
    lo=lambda x: math.log(x/(1-x)); sg=lambda z:1/(1+math.exp(-z)); a,b=-3,3
    for _ in range(50):
        m=(a+b)/2; s=sum(sg(lo(left[c])+m)*v for c,v in vw.items())/sum(vw.values()); a,b=(m,b) if s<want else (a,m)
    for c,k in ks.items():
        L=sg(lo(left[c])+m); dn=[math.log(max(u[i][3],1)/max(u[i][2],1e-3)) for i in k]; w=[max(u[i][6],1e-6) for i in k]; mu=sum(x*y for x,y in zip(dn,w))/sum(w)
        le=[L+.02*max(-2,min(2,d-mu)) for d in dn]; sh=L-sum(x*y for x,y in zip(le,w))/sum(w)
        for i,q in zip(k,le):
            q=max(.03,min(.97,q+sh)); t=(u[i][4]+u[i][5]) if u[i][4]+u[i][5]>0 else u[i][6]; u[i][4]=round(t*q,1); u[i][5]=round(t-t*q,1)
    print('  two-party left',round(want,4),'→',round(sum(r[4] for r in u)/sum(r[4]+r[5] for r in u),4))
def kr_names(cname,county):
    """South Korea's constituencies in English: their cities, counties or districts, and A, B, C where one is divided"""
    A=json.load(open('work/kr_assign.json'))['names']; S=json.load(open('work/kr_seat.json'))
    D=json.load(open('work/kr_dong.json')); p={'c':cname,'u':[[0]*7+[x] for x in county]}
    city=lambda s:(re.match(r'^(.+?시)(.+구)$',s) or [0,s])[1]
    SH={'서울특별시':'Seoul','부산광역시':'Busan','대구광역시':'Daegu','인천광역시':'Incheon','광주광역시':'Gwangju','대전광역시':'Daejeon','울산광역시':'Ulsan','세종특별자치시':'Sejong'}
    R={}
    for i,d in enumerate(D): R[(d['sidonm'][:2],city(d['sggnm']))]=re.sub(r'-(si|gu|gun)$','',re.sub(r' \(.*\)','',p['c'][p['u'][i][7]]))
    G={'의창구':'Uichang','성산구':'Seongsan','마산합포구':'Masanhappo','마산회원구':'Masanhoewon','진해구':'Jinhae','상당구':'Sangdang','서원구':'Seowon','흥덕구':'Heungdeok','청원구':'Cheongwon','북구':'Buk','남구':'Nam','수정구':'Sujeong','중원구':'Jungwon','분당구':'Bundang','만안구':'Manan','동안구':'Dongan','상록구':'Sangnok','단원구':'Danwon','덕양구':'Deogyang','일산동구':'Ilsandong','일산서구':'Ilsanseo','처인구':'Cheoin','기흥구':'Giheung','수지구':'Suji'}
    AB=dict(zip('갑을병정무','ABCDE')); fix={'강원특별자치도':'강원','전북특별자치도':'전라','제주특별자치도':'제주'}
    out=[]
    for c in range(254):
        s=S[str(c)]; sido=s['sido']; n=s['name'].replace(sido,'').strip(); m=re.match(r'^(.*?)\s*([갑을병정무])?$',n); base,suf=m.group(1),m.group(2)
        k2=fix.get(sido,sido[:2]); parts=[]
        for t in base.split('·'):
            w=t.split()
            if sido.startswith('세종'): parts.append('Sejong'); continue
            r=R.get((k2,w[0]))
            if r is None and w[0]=='군위군': r='Gunwi'
            if r is None: print('??',s['name'],w); r=w[0]
            if len(w)>1: r+=' '+(G[w[1]] if w[1] in G else print('??g',s['name']) or w[1])
            parts.append(r)
        e='–'.join(parts)+(f' {AB[suf]}' if suf else '')
        if sido in SH and sido!='세종특별자치시': e=f'{SH[sido]} {e}'
        out.append(e)
    return out
OUT='out/'; import os; [os.makedirs(OUT+d,exist_ok=True) for d in ('p','xd','g','w')]
leg={}
settle=json.load(open(R+'settle.json'))
# ── South Korea ──
p=json.load(open('old/p_KR.json')); x=json.load(open('old/xd_KR.json')); t=json.load(open(R+'g/KR.json')); D=json.load(open('work/kr_dong.json')); A=json.load(open('work/kr_assign.json')); K=json.load(open('work/kr_out.json')); S=json.load(open('work/kr_seat.json'))
city=lambda s: (re.match(r'^(.+?시)(.+구)$',s) or [0,s])[1]
key=[(d['sidonm'],city(d['sggnm'])) for d in D]; order=list(dict.fromkeys(key))
m={u:k for k,r in enumerate(x['p']) for u in r[4]}; vote=collections.defaultdict(collections.Counter)
for u,k in enumerate(key): vote[k][re.sub(r'\s*\[.*?\]','',x['p'][m[u]][0])]+=1
FIX={'중구':'Jung-gu','용산구':'Yongsan-gu','광명시':'Gwangmyeong-si','영광군':'Yeonggwang-gun','여주시':'Yeoju-si'}
base=[FIX.get(k[1]) or vote[k].most_common(1)[0][0] for k in order]
SD={'서울특별시':'Seoul','부산광역시':'Busan','대구광역시':'Daegu','인천광역시':'Incheon','광주광역시':'Gwangju','대전광역시':'Daejeon','울산광역시':'Ulsan','세종특별자치시':'Sejong','경기도':'Gyeonggi','강원도':'Gangwon','충청북도':'North Chungcheong','충청남도':'South Chungcheong','전라북도':'North Jeolla','전라남도':'South Jeolla','경상북도':'North Gyeongsang','경상남도':'South Gyeongsang','제주특별자치도':'Jeju'}
dup=collections.Counter(base); cname=[f"{b} ({SD[k[0]]})" if dup[b]>1 else b for b,k in zip(base,order)]; assert len(set(cname))==len(cname)
ci={k:i for i,k in enumerate(order)}; county=[ci[k] for k in key]
SUF=r'(?:il|i|sam|sa|o|yuk|chil|pal|gu|sip\w*)'
clean=lambda n: re.sub(r'\s+',' ',re.sub(r'\s*(\d+)\s*\('+SUF+r'\)',r' \1',n)).strip()
names=[clean(n) for n in p['n']]; print('KR names',[(a,b) for a,b in zip(p['n'],names) if a!=b][:4],[n for n in names if '(' in n][:10])
u=[r[:] for r in p['u']]; a=A['assign']; reg={}
for l in open('kr_reg.txt'): c,n=l.split('\t'); reg[int(c)]=int(n)
ks=collections.defaultdict(list)
for i,c in enumerate(a): ks[c].append(i)
P0=sum(r[3] for r in u); E=sum(reg.values())
for c,k in ks.items():
    pos=sorted(u[i][3] for i in k if u[i][3]>0); med=pos[len(pos)//2] if pos else 1000
    for i in k:
        if u[i][3]<200: u[i][3]=.35*med; u[i][6]=u[i][6] or .35*med*.5
    s=sum(u[i][3] for i in k); v=sum(u[i][6] for i in k); W=K['local'][c][-1]
    f=reg[c]/E*P0/s
    for i in k: u[i][3]*=f; z=u[i][6]*W/v; q=z/u[i][6]; u[i][6]=z; u[i][4]*=q; u[i][5]*=q
    for i in k:
        if u[i][4]+u[i][5]<=0: u[i][4]=u[i][5]=u[i][6]/2
drift=round(P0-sum(round(r[3]) for r in u))
for i,r in enumerate(u): r[3]=round(r[3])+(1 if i<drift else -1 if i<-drift else 0); r[4]=round(r[4],1); r[5]=round(r[5],1); r[6]=round(r[6],1); r[7]=county[i]
left=[]
for c in range(254):
    v=K['votes'][c]; left.append(min(.95,max(.05,(v[0]+v[2]+v[4]+v[5])/(v[0]+v[1]+v[2]+v[3]+v[4]+v[5]))))
leans(u,a,left,sum(r[4] for r in p['u'])/sum(r[4]+r[5] for r in p['u']))
print('KR constituency people',sorted(round(sum(u[i][3] for i in k)) for k in ks.values())[::50],'total',sum(r[3] for r in u),P0)
sx=t['transform']['scale'][0]; tx,ty=t['transform']['translate']; t=json.load(open('work/kr_topo.json')); arcs=[[(X*sx+tx,Y*sx+ty) for X,Y in q] for q in t['arcs']]
geoms=[(g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]) for g in t['objects']['p']['geometries']]
area=[abs(sum(shoelace(o) for o in [sum(([*(arcs[i] if i>=0 else arcs[~i][::-1])] for i in r),[]) for r in [q[0] for q in g]])) for g in geoms]
R1,C1=shapes(arcs,geoms,county,area,.06)
kinds=settle['KR']; xd={'c':[[n,r] for n,r in zip(cname,C1)],'p':[[names[i],county[i],kinds[i],R1[i],[i]] for i in range(len(u))]}
pj={**p,'c':cname,'n':names,'u':u}
j=lambda o,f: open(OUT+f,'w').write(json.dumps(o,separators=(',',':'),ensure_ascii=False))
print('KR p',j(pj,'p/KR.json'),'xd',j(xd,'xd/KR.json'),'w',j({'names':kr_names(cname,county),'own':A['names'],'assign':{'KR':a}},'w/krwk.json'),'pts',sum(len(q)//2 for r in R1 for q in r),'empty',[names[i] for i,r in enumerate(R1) if not r],[cname[i] for i,r in enumerate(C1) if not r])
prov={c[0]:i for i,c in enumerate(x['c'])}
leg['KR']={'c0':len(x['c']),'county':[prov[SD[k[0]]] for k in order],'p0':len(x['p']),'prec':[m[i] for i in range(len(u))]}
# ── Japan ──
p=json.load(open('old/p_JP.json')); x=json.load(open('old/xd_JP.json')); t=json.load(open('work/jp_topo.json')); O=json.load(open('work/jp_own.json')); J=json.load(open('work/jp_out.json')); seat=json.load(open('work/jp_seat.json')); told=json.load(open('old/g_JP.json')); L=json.load(open('work/jp_list.json'))
NAME={132:'Fudai',136:'Ichinohe',144:'Kunohe',158:'Kuzumaki',193:'Ogano',196:'Yokoze',202:'Moroyama',204:'Ogose',215:'Matsubushi',220:'Miyashiro',222:'Sugito',230:'Ina',233:'Kawajima',239:'Tokigawa',240:'Ranzan',241:'Namegawa',243:'Hatoyama',245:'Yorii',246:'Ogawa',248:'Higashichichibu',249:'Minano',251:'Misato (Kodama)',252:'Nagatoro',288:'Unincorporated land (Chiba)',476:'Unincorporated land (Saitama)',1630:'Fujiyoshida'}
AL={'Tanohara':'Tanohata','Ooita':'Oita','Kita Kyushu':'Kitakyushu'}
names=[NAME.get(i) or AL.get(n,n) for i,n in enumerate(p['n'])]
xc=[c[0] for c in x['c']]; bad={'Tajiri':'Osaka Prefecture','Suttu':'Hokkaido','Nishinoshima':'Shimane'}
county=[xc.index(bad.get(p['c'][r[7]],p['c'][r[7]])) for r in p['u']]
sx=told['transform']['scale'][0]; tx,ty=told['transform']['translate']
geoms=[(g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]) for g in t['objects']['p']['geometries']]; n0=O['n0']; par=O['parent']; own=O['own']; N=len(geoms)
g={'type':'Topology','transform':told['transform'],'objects':{'p':{'type':'GeometryCollection','geometries':[{'type':'MultiPolygon','arcs':q} for q in geoms]}},'arcs':[]}
arcs=[]
for q in t['arcs']:
    o=[];lx=ly=0
    for a_,b_ in q: o.append([a_-lx,b_-ly]); lx,ly=a_,b_
    g['arcs'].append(o); arcs.append([(a_*sx+tx,b_*sx+ty) for a_,b_ in q])
def poly(gm):
    z=[]
    for q in gm:
        rs=[]
        for r in q:
            o=[]
            for i in r: a_=arcs[i] if i>=0 else arcs[~i][::-1]; o+=a_[1:] if o else a_
            rs.append(o)
        z.append(make_valid(Polygon(rs[0],rs[1:])))
    return make_valid(unary_union(z))
kids=collections.defaultdict(list)
for i in range(n0): kids[i].append(i)
for k,q in enumerate(par): kids[q].append(n0+k)
u=[r[:] for r in p['u']]+[None]*len(par); county+= [county[q] for q in par]; names+=[None]*len(par)
area=[None]*N; SG=json.load(open('work/jp_seat.json')); cn=O['names']; pref=[re.match(r'\D+',n).group() for n in cn]
EN=L['EN']; lab=lambda c: f"{EN[pref[c]]} {re.search(r'\d+',cn[c]).group()}"
PG={}
for i,k in kids.items():
    if len(k)>1:
        P=[poly(geoms[q]) for q in k]; tot=sum(q.area for q in P); r0=p['u'][i]; nm=names[i]
        for q,G_ in zip(k,P):
            f=G_.area/tot; c=G_.centroid if G_.centroid.within(G_) else G_.representative_point()
            u[q]=[round(c.x*10,1),round(c.y*10,1),round(r0[2]*f,2),r0[3]*f,r0[4]*f,r0[5]*f,r0[6]*f,county[i],q]; names[q]=f"{nm} ({lab(own[q])})"; area[q]=G_.area
for i in range(N):
    u[i][7]=county[i]
    if area[i] is None: area[i]=poly(geoms[i]).area
# nobody lives on reclaimed land no city has yet: its people belong next door
for i,to in ((288,None),):
    f=names.index('Funabashi (Chiba 14)') if 'Funabashi (Chiba 14)' in names else None
    if f is None: raise SystemExit('Funabashi?')
    for z in (3,4,5,6): u[f][z]+=u[i][z]; u[i][z]=0
# a cut city's people go to its pieces so each constituency comes near its electorate
T=[]
for n in cn:
    w=seat[n]; T.append(w['reg'] or sum(r[1] for r in w['rows'])/.53)
byp=collections.defaultdict(list)
for i in range(N): byp[pref[own[i]]].append(i)
for pr,us in byp.items():
    cs={own[i] for i in us}; tot=sum(u[i][3] for i in us); s=sum(T[c] for c in cs); fam=[k for k in kids.values() if len(k)>1 and k[0] in set(us)]
    if not fam: continue
    fix={q for k in fam for q in k}; sumk=[sum(u[q][3] for q in k) for k in fam]
    # start from equal people a constituency, not area: pieces are cut to hold similar numbers
    for k,sk in zip(fam,sumk):
        w=[math.sqrt(area[q])*1.0 for q in k]; z=sum(w)
        for q,y in zip(k,w): u[q][3]=sk*y/z
    for it in range(300):
        for c in cs:
            mine=[i for i in us if own[i]==c and i in fix]
            if not mine: continue
            rest=sum(u[i][3] for i in us if own[i]==c and i not in fix); want=max(T[c]/s*tot-rest,sum(u[i][3] for i in mine)*.02,500*len(mine)); f=want/sum(u[i][3] for i in mine)
            for i in mine: u[i][3]*=f
        for k,sk in zip(fam,sumk):
            f=sk/sum(u[q][3] for q in k)
            for q in k: u[q][3]*=f
    for k,sk in zip(fam,sumk):
        d=[sum(u[q][z] for q in k) for z in (4,5,6)]
        for q in k:
            for z,y in zip((4,5,6),d): u[q][z]=y*u[q][3]/sk
        r=[round(u[q][3]) for q in k]; r[0]+=round(sk)-sum(r)
        for q,y in zip(k,r): u[q][3]=y
for r in u: r[3]=round(r[3]); r[4]=round(r[4],1); r[5]=round(r[5],1); r[6]=round(r[6],1)
pc=collections.Counter()
for i in range(N): pc[own[i]]+=u[i][3]
nat=sum(pc.values())/sum(T); rt=sorted(((pc[c]/(T[c]*nat)),cn[c]) for c in range(289)); print('JP people/electorate',rt[:5],rt[-5:],'total',sum(pc.values()),sum(r[3] for r in p['u']))
print('  biggest and smallest',sorted(pc.values())[:3],sorted(pc.values())[-3:])
left=[]
for v in J['votes']: l=v[1]+v[5]+v[6]+.5*v[3]; r=v[0]+v[2]+v[4]+v[7]+.5*v[3]+v[8]; left.append(l/(l+r))
leans(u,own,left,sum(r[4] for r in p['u'])/sum(r[4]+r[5] for r in p['u']))
nb=links(geoms,N); old=oldlinks(p['a']); cut={i for i,k in kids.items() if len(k)>1}
for i in range(n0):
    for q in old[i]:
        if q<=i: continue
        if any(b in nb[a_] for a_ in kids[i] for b in kids[q]): continue
        a_,b=min(((a_,b) for a_ in kids[i] for b in kids[q]),key=lambda z:(u[z[0]][0]-u[z[1]][0])**2+(u[z[0]][1]-u[z[1]][1])**2); nb[a_].add(b); nb[b].add(a_)
R1,C1=shapes(arcs,geoms,county,area,.04)
kinds=settle['JP'][:n0]+''.join(settle['JP'][q] for q in par); settle['JP']=kinds
xd={'c':[[n,r] for n,r in zip(xc,C1)],'p':[[names[i],county[i],kinds[i],R1[i],[i]] for i in range(N)]}
print('JP p',j({**p,'c':xc,'n':names,'u':u,'a':deltas(nb)},'p/JP.json'),'xd',j(xd,'xd/JP.json'),'g',j(g,'g/JP.json'),'w',j({'names':[lab(c) for c in range(289)],'own':cn,'assign':{'JP':own}},'w/jpwk.json'),'settle',j(settle,'settle.json'),'pts',sum(len(q)//2 for r in R1 for q in r),'empty',[names[i] for i,r in enumerate(R1) if not r],[xc[i] for i,r in enumerate(C1) if not r])
# old map rows (xd's own order) → the units that sit there now
P=[poly(geoms[i]) for i in range(N)]; T_=STRtree(P); best=[]
for i,r in enumerate(x['p']):
    q=rings(r[3]); h=[] if q is None or q.is_empty else sorted(((P[k].intersection(q).area,int(k)) for k in T_.query(q)),reverse=True)
    k=h[0][1] if h and h[0][0]>0 else r[4][0]; best.append(k if k<n0 else par[k-n0])
print('old rows',len(set(best)),'distinct of',len(best))
own_old={}
for i,k in enumerate(best): own_old.setdefault(k,i)
miss=[k for k in range(n0) if k not in own_old]; print('units with no old row',len(miss),[names[k] for k in miss[:10]])
for k in miss:
    own_old[k]=min(range(len(best)),key=lambda i:(u[best[i]][0]-u[k][0])**2+(u[best[i]][1]-u[k][1])**2)
leg['JP']={'u0':n0,'parent':par,'p0':len(x['p']),'prec':[own_old[k] for k in range(n0)]+[own_old[q] for q in par]}
json.dump(leg,open('work/legacy.json','w'))
# the old numbers' tables, for src/engine/legacyMap.ts
D36="0123456789abcdefghijklmnopqrstuvwxyz"
def enc(v,w):
    o=''
    for x in v:
        s_=''
        for _ in range(w): s_=D36[x%36]+s_; x//=36
        o+=s_
    return o
cty=lambda k:[r[7] for r in json.load(open(f'out/p/{k}.json'))['u']]
print('for src/data/jpkrLegacy.ts:',j({'jp':{'units':leg['JP']['u0'],'parent':enc(leg['JP']['parent'],3),'prec':enc(leg['JP']['prec'],3),'county':enc(cty('JP'),2)},'kr':{'province':enc(leg['KR']['county'],1),'prec':enc(leg['KR']['prec'],2),'county':enc(cty('KR'),2)}},'jpkrLegacy.json'))
