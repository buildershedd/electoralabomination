"""4. Each constituency's result in 2024, from the pages fetch.py saved: python3 results.py <folder>
Writes jpkr.json (for tools/results/abroad.py). The vote for local candidates is as cast. The list vote by
constituency isn't published on those pages, so it's an estimate: each prefecture's (or province's) list vote,
moved by how the constituency voted for the same parties' candidates, and fitted to the totals of Japan's
eleven blocks and of South Korea."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(ROOT, "tools/results")]
os.chdir(sys.argv[1]); os.makedirs("work", exist_ok=True)

# ── Japan: the constituency pages ──
import json,re,collections
P=json.load(open('jp_pages.json')); ku=[l.strip() for l in open('senkyoku2022/assets/kunames.txt') if l.strip()]
def title(k):
    a,n=re.match(r'^(.*?)(\d+)区$',k).groups(); a+={'北海道':'','東京':'都','大阪':'府','京都':'府'}.get(a,'県'); return f'{a}第{n}区'
PT=[('自由民主','jp-ldp'),('立憲民主','jp-cdp'),('日本維新','jp-ishin'),('国民民主','jp-dpfp'),('公明','jp-kom'),('共産','jp-jcp'),('れいわ','jp-reiwa'),('参政','jp-sansei')]
out={}; oth=collections.Counter(); win=collections.Counter(); bad=[]; tot=collections.Counter()
for k in ku:
    t=P[title(k)]; m=re.search(r'選挙回\s*=\s*50\b(.*?)(?:\n\}\}|\}\}\s*\n(?!\|)|選挙回)',t,re.S)
    b=m.group(1); g=re.search(r'有権者\s*=\s*([\d,]+)',b); reg=int(g.group(1).replace(',','')) if g else 0
    b=re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->','',b,flags=re.S); b=re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]',r'\1',b); b=re.sub(r'\[\[([^\]]*)\]\]',r'\1',b); b=re.sub(r'\{\{[^{}]*\}\}','',b)
    rows=[]
    for l in b.split('\n'):
        c=[x.strip() for x in l.split('|')]
        if len(c)<7: continue
        # |mark|name|age|party|new|votes|
        nums=[(i,int(re.sub(r'\.\d+','',x).replace(',',''))) for i,x in enumerate(c) if i>=5 and re.fullmatch(r'[\d,]+(\.\d+)?',x)]
        if any('}}' in x for x in c) and not nums: break
        if not nums: bad.append((k,l)); continue
        rows.append((c[4],nums[0][1],c[2]))
    v=[]
    for pn,n,nm in rows:
        q='jp-oth' if pn.startswith('無所属') else next((y for x,y in PT if x in pn),'jp-oth')
        if q=='jp-oth': oth[pn]+=1
        v.append((q,n,nm,pn))
    w=max(v,key=lambda r:r[1]); win[w[0] if w[0]!='jp-oth' else 'oth:'+w[3]]+=1
    for q,n,_,_ in v: tot[q]+=n
    out[k]=dict(reg=reg,rows=v)
print(len(out),win,bad[:10]); print(oth.most_common(20)); s=sum(tot.values()); print(s,{k:round(100*v/s,2) for k,v in tot.most_common()})
print('noreg',[(k,sum(r[1] for r in o['rows'])) for k,o in out.items() if not o['reg']]); print('reg',sum(o['reg'] for o in out.values())); print([k for k,o in out.items() if len(o['rows'])<2 or sum(r[1] for r in o['rows'])>o['reg']*0.75 or sum(r[1] for r in o['rows'])<o['reg']*0.35])
json.dump(out,open('work/jp_seat.json','w'),ensure_ascii=False)

# ── Japan: seats checked by prefecture; lists by prefecture and block ──
import json,re,collections; from wt import rows,tables,num
t=re.sub(r'\{\{[Pp]arty shading/[^{}]*\}\}\s*\|','',open('jp2024.txt').read()); o=json.load(open('work/jp_seat.json'))
EN=dict(zip('北海道 青森 岩手 宮城 秋田 山形 福島 茨城 栃木 群馬 埼玉 千葉 東京 神奈川 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知 三重 滋賀 京都 大阪 兵庫 奈良 和歌山 鳥取 島根 岡山 広島 山口 徳島 香川 愛媛 高知 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄'.split(),'Hokkaido Aomori Iwate Miyagi Akita Yamagata Fukushima Ibaraki Tochigi Gunma Saitama Chiba Tokyo Kanagawa Niigata Toyama Ishikawa Fukui Yamanashi Nagano Gifu Shizuoka Aichi Mie Shiga Kyoto Osaka Hyogo Nara Wakayama Tottori Shimane Okayama Hiroshima Yamaguchi Tokushima Kagawa Ehime Kochi Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima Okinawa'.split()))
n=lambda s: re.sub(r'[ōŌ]','o',s).replace('ū','u').replace('Ō','O').strip()
a=t.index('===By prefecture==='); W={}
for r in rows(tables(t[a:t.index('===By PR block===')])[0]):
    if n(r[0]) in EN.values(): W[n(r[0])]=[int(num(x) or 0) for x in r[1:]]
won=collections.defaultdict(lambda:[0]*9); C=['jp-ldp','jp-cdp','jp-ishin','jp-dpfp','jp-kom','jp-jcp','日本保守党','社会民主党','無所属']
for k,v in o.items():
    p=EN[re.match(r'\D+',k).group()]; w=max(v['rows'],key=lambda r:r[1]); won[p][C.index(w[0] if w[0]!='jp-oth' else (w[3] if '無所属' not in w[3] else '無所属'))]+=1
print(len(W),[ (p,W[p],won[p]) for p in W if W[p][1:10]!=won[p]])
a=t.index('=== Party-list vote by prefecture ==='); L={}
for r in rows(tables(t[a:])[0]):
    if n(r[0]) in EN.values(): L[n(r[0])]=[num(x) or 0 for x in r[1:]]
print(len(L),[ (p,len(v),round(sum(v),1)) for p,v in L.items() if abs(sum(v)-100)>1.5 or len(v)!=10])
json.dump({'EN':EN,'list':L},open('work/jp_list.json','w'),ensure_ascii=False)
J=json.load(open('jp_blocks.json')); B={}
PT=[('自由民主','jp-ldp'),('立憲民主','jp-cdp'),('日本維新','jp-ishin'),('国民民主','jp-dpfp'),('公明','jp-kom'),('共産','jp-jcp'),('れいわ','jp-reiwa'),('参政','jp-sansei')]
for k,b in J.items():
    if 'ブロック' not in k: continue
    i=b.find('=== 第50回以降'); s=b[i:]; s=s[:s.index('\n|}')]
    s=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',s,flags=re.S)
    head=[x for x in s.split('\n') if x.startswith('!')][0].split('||')[2:]
    row=next(x for x in s.split('\n') if '第50回衆議院' in x).split('||')[2:]
    v=collections.Counter()
    for h,c in zip(head,row):
        g=re.findall(r'[\d,]{3,}',c.split('|')[-1]); q=next((y for x,y in PT if x in h),'jp-oth')
        if g: v[q]+=int(g[0].replace(',',''))
    B[k]=v; print(k,sum(v.values()),dict(v))
T=collections.Counter(); [T.update(v) for v in B.values()]; s=sum(T.values()); print(s,{k:round(100*v/s,2) for k,v in T.items()})
json.dump(B,open('work/jp_block.json','w'),ensure_ascii=False)

# ── South Korea: the results pages ──
import json,re,collections
K=json.load(open('kr_pages.json')); P={'더불어민주당':'kr-dpk','국민의힘':'kr-ppp','개혁신당':'kr-ref','진보당':'kr-prog','녹색정의당':'kr-jus','조국혁신당':'kr-rkp'}
out=[]; other=collections.Counter()
def num(s): return int(re.sub(r'[^\d]','',s) or 0)
for page,t in K.items():
    sido=page.split()[-1]
    body=t[t.index('개표 결과'):] if '개표 결과' in t else t
    for blk in re.split(r'\n(?=\{\{선거결과 시작)',body)[1:]:
        head=blk.split('\n')[0]
        if '보궐' in head or '재보' in head: continue
        name=re.search(r'선거구=(.*?)\s*\|\s*유권자',head); name=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',name.group(1)) if name else head
        name=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',name)
        rows=[]; win=None
        for m in re.finditer(r'\{\{(당선 )?선거결과 \|(.*)\}\}',blk):
            f=m.group(2); f=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',f)
            d=dict(x.split('=',1) for x in f.split('|') if '=' in x); d={k.strip():v.strip() for k,v in d.items()}
            if '득표수' not in d: continue
            p=d.get('정당','무소속'); rows.append((p,num(d['득표수']),d.get('후보')))
            if p not in P: other[p]+=1
            if m.group(1): win=p
        tot=re.search(r'합계=([\d,]+)',blk)
        out.append(dict(sido=sido,name=name,rows=rows,win=win,total=num(tot.group(1)) if tot else 0))
json.dump(out,open('kr_res.json','w'),ensure_ascii=False,indent=0)
print(len(out)); print(collections.Counter(o['win'] for o in out)); print(other)
print(collections.Counter(o['sido'] for o in out))
for o in out:
    s=sum(r[1] for r in o['rows'])
    if s!=o['total'] or not o['rows'] or (o['rows'] and max(o['rows'],key=lambda r:r[1])[0]!=o['win']): print(o['sido'],o['name'],s,o['total'],o['win'],o['rows'])

# ── South Korea: matched to the boundaries ──
import json,collections,numpy as np,re
A=json.load(open('work/kr_assign.json')); p=json.load(open(ROOT+'/public/p/KR.json')); res=json.load(open('kr_res.json'))
SH={'서울특별시':'서울','부산광역시':'부산','대구광역시':'대구','인천광역시':'인천','광주광역시':'광주','대전광역시':'대전','울산광역시':'울산','세종특별자치시':'세종','경기도':'경기','강원특별자치도':'강원','충청북도':'충북','충청남도':'충남','전북특별자치도':'전북','전라남도':'전남','경상북도':'경북','경상남도':'경남','제주특별자치도':'제주'}
key=lambda n: tuple(sorted(re.findall(r'.',re.sub(r'[·\s\.ㆍ]','',n))))
names={}
for i,n in enumerate(A['names']): names[n]=i
def norm(sido,name):
    name=re.sub(r'\[\[|\]\]|\(.*?\)','',name).strip()
    name=name.replace(sido,'').strip().replace('포항시 남구','포항시 남')
    m=re.match(r'^(.*?)\s*([갑을병정무])?$',name); base,suf=m.group(1),m.group(2) or ''
    parts=[x for x in re.split(r'[·ㆍ,\s]+',base) if x]
    out=[]
    for x in parts:
        out.append(x[:-1] if len(x)>2 and x[-1] in '시군구' else x)
    return SH[sido]+' '+''.join(out)+suf
miss=[]; hit={}
for o in res:
    k=norm(o['sido'],o['name'])
    k=k.replace('세종 갑','세종 세종갑').replace('세종 을','세종 세종을')
    if k in names: hit[names[k]]=o
    else: miss.append((k,o['sido'],o['name']))
print(len(hit),miss); print([n for i,n in enumerate(A['names']) if i not in hit])
json.dump({str(i):hit[i] for i in hit},open('work/kr_seat.json','w'),ensure_ascii=False)

# ── South Korea: electors ──
import re
K=json.load(open('kr_pages.json')); S=json.load(open('work/kr_seat.json')); d={}
for page,t in K.items():
    for m in re.finditer(r'선거구=(.*?)\s*\|\s*유권자\s*=\s*([\d,]*)',t):
        n=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',m.group(1)); d[(page.split()[-1],n)]=int(m.group(2).replace(',','') or 0)
open('kr_reg.txt','w').write(''.join(f"{c}\t{d.get((s['sido'],s['name']),0) or round(s['total']/.66)}\n" for c,s in S.items()))

# ── both: list votes estimated, and everything written out ──
"""Constituency results for both countries: the local vote as cast, and the list vote estimated for
each constituency from its prefecture's or city/province's list result and its local vote."""
import json,re,collections,sys; from wt import rows,tables,num
JPI=['jp-ldp','jp-cdp','jp-ishin','jp-dpfp','jp-kom','jp-jcp','jp-reiwa','jp-sansei','jp-oth']
KRI=['kr-dpk','kr-ppp','kr-rkp','kr-ref','kr-prog','kr-jus','kr-oth']
def ipf(M,W,groups,gt,nat):
    """M[c][p] shares by constituency, W[c] valid votes; fitted to each group's party votes gt[g][p], then the nation's nat[p]"""
    P=len(nat)
    for it in range(400):
        for g,cs in groups.items():
            for p in range(P):
                have=sum(M[c][p]*W[c] for c in cs); want=gt[g][p]
                f=want/have if have>0 else 0
                for c in cs: M[c][p]*=f
        if nat[0] is not None and it%4==3:
            for p in range(P):
                have=sum(M[c][p]*W[c] for c in range(len(M))); f=nat[p]/have if have>0 else 0
                for c in range(len(M)): M[c][p]*=f
        for c in range(len(M)):
            s=sum(M[c]); M[c]=[x/s for x in M[c]]
    return M
def permille(v):
    s=sum(v); out=[round(1000*x/s) for x in v]; f=max(range(len(v)),key=lambda i:v[i]); top=max(x for i,x in enumerate(out) if i!=f)
    if out[f]<=top: out[f]=top+1
    return out
def cap(v,best_minor):
    """the minor candidates together aren't one candidate: they win only where one of them did"""
    b=max(v[:-1]); return v if best_minor>b else [*v[:-1],min(v[-1],int(b*.97))]
# ── Japan ──
o=json.load(open('work/jp_seat.json')); own=json.load(open('work/jp_own.json')); L=json.load(open('work/jp_list.json')); B=json.load(open('work/jp_block.json'))
BL={'北海道':'北海道','東北':'青森 岩手 宮城 秋田 山形 福島','北関東':'茨城 栃木 群馬 埼玉','南関東':'千葉 神奈川 山梨','東京':'東京','北陸信越':'新潟 富山 石川 福井 長野','東海':'岐阜 静岡 愛知 三重','近畿':'滋賀 京都 大阪 兵庫 奈良 和歌山','中国':'鳥取 島根 岡山 広島 山口','四国':'徳島 香川 愛媛 高知','九州':'福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄'}
BS=[('Hokkaido','北海道',8),('Tohoku','東北',12),('North Kanto','北関東',19),('South Kanto','南関東',23),('Tokyo','東京',19),('Hokuriku-Shin\'etsu','北陸信越',10),('Tokai','東海',21),('Kinki','近畿',28),('Chugoku','中国',10),('Shikoku','四国',6),('Kyushu','九州',20)]
names=own['names']; pref=[re.match(r'\D+',n).group() for n in names]; blk={p:b for b,l in BL.items() for p in l.split()}
loc=[]; loc0=[]
for n in names:
    v=[0]*9; top=0
    for q,k,_,_ in o[n]['rows']:
        v[JPI.index(q)]+=k
        if q=='jp-oth': top=max(top,k)
    loc0.append(v); loc.append(cap(v,top))
W0=[sum(v) for v in loc0]
seats=collections.Counter(JPI[max(range(9),key=lambda i:v[i])] for v in loc); print('JP',seats)
cols=['jp-ldp','jp-cdp','jp-dpfp','jp-kom','jp-ishin','jp-reiwa','jp-jcp','jp-sansei','x','y']
blockv={b:[B[f'比例{b}ブロック'][q] for q in JPI] for b in BL}
bw=collections.defaultdict(float)
for c,p in enumerate(pref): bw[blk[p]]+=W0[c]
W=[W0[c]*sum(blockv[blk[p]])/bw[blk[p]] for c,p in enumerate(pref)]
PL={p:[0.0]*9 for p in set(pref)}
for p in PL:
    for q,x in zip(cols,L['list'][L['EN'][p]]): PL[p][JPI.index(q) if q in JPI else 8]+=x/100
gp=collections.defaultdict(list); gb=collections.defaultdict(list)
for c,p in enumerate(pref): gp[p].append(c); gb[blk[p]].append(c)
M=[]
for c,p in enumerate(pref):
    v=loc0[c]; s=W0[c]; sh=[x/s for x in v]
    mean=lambda i: (lambda cs: sum(loc0[k][i] for k in cs)/sum(W0[k] for k in cs))([k for k in gp[p] if loc0[k][i]>0] or [c])
    row=[]
    for i in range(9):
        f=1.0
        if v[i]>0 and i!=8: f=min(1.7,max(.6,(sh[i]/mean(i))))**(.6 if i==0 else .45)
        elif i in (2,3): f=.9
        row.append(PL[p][i]*f)
    t=sum(row); M.append([x/t for x in row])
# prefectures first (their published shares), then the blocks' exact votes
for _ in range(30):
    M=ipf(M,W,gp,{p:[PL[p][i]/sum(PL[p])*sum(W[c] for c in cs) for i in range(9)] for p,cs in gp.items()},[None]*9) if _<1 else M
    M=ipf(M,W,gb,blockv,[None]*9); break
jl=[permille(r)+[round(W[c])] for c,r in enumerate(M)]; jd=[permille(v)+[W0[c]] for c,v in enumerate(loc)]
T=[sum(r[i]*r[9]/1000 for r in jl) for i in range(9)]; print('JP list',{q:round(100*T[i]/sum(T),2) for i,q in enumerate(JPI)})
json.dump({'ids':JPI,'names':names,'votes':jl,'local':jd,'blocks':[{'name':n,'seats':s,'of':[c for c,p in enumerate(pref) if blk[p]==b]} for n,b,s in BS]},open('work/jp_out.json','w'),ensure_ascii=False)
# ── South Korea ──
A=json.load(open('work/kr_assign.json')); S=json.load(open('work/kr_seat.json')); PM={'더불어민주당':0,'국민의힘':1,'개혁신당':3,'진보당2017':4,'녹색정의당':5,'조국혁신당':2}
loc=[]; loc0=[]
for c in range(254):
    v=[0]*7; top=0; r=S[str(c)]['rows']
    if A['names'][c]=='경기 수원정': r=[['더불어민주당',69881,''],['국민의힘',67504,'']]
    for q,k,_ in r:
        i=PM.get(q,6); v[i]+=k
        if i==6: top=max(top,k)
    loc0.append(v); loc.append(cap(v,top))
W0=[sum(v) for v in loc0]; print('KR',collections.Counter(KRI[max(range(7),key=lambda i:v[i])] for v in loc),sum(W0))
t=re.sub(r'\{\{[Pp]arty shading/[^{}]*\}\}\s*\|','',open('kr2024.txt').read()); a=t.index('Party list vote results by city/province')
EN={'서울':'Seoul','부산':'Busan','대구':'Daegu','인천':'Incheon','광주':'Gwangju','대전':'Daejeon','울산':'Ulsan','세종':'Sejong','경기':'Gyeonggi','강원':'Gangwon','충북':'North Chungcheong','충남':'South Chungcheong','전북':'North Jeolla','전남':'South Jeolla','경북':'North Gyeongsang','경남':'South Gyeongsang','제주':'Jeju'}
R={r[0]:[num(x) or 0 for x in r[1:]] for r in rows(tables(t[a-120:])[0]) if len(r)>=9}
reg=[n.split()[0] for n in A['names']]; print({k:next((x for x in R if x.startswith(EN[k]) or EN[k] in x),None) for k in EN})
PLK={}
for k in EN:
    r=next(R[x] for x in R if EN[k] in x); PLK[k]=[r[1],r[0],r[2],r[3],0,r[5],r[4]+r[6]+r[7]]
NAT=[7567459,10395264,6874278,1025775,0,609313]; NAT.append(28344519-sum(NAT)); W=[w*28344519/sum(W0) for w in W0]
g=collections.defaultdict(list)
for c,k in enumerate(reg): g[k].append(c)
def two(c):
    v=loc0[c]; l=v[0]+v[2]+v[4]+v[5]; r=v[1]+v[3]
    return l/(l+r) if l and r else None
M=[]
for c,k in enumerate(reg):
    m=[two(x) for x in g[k] if two(x) is not None]; mu=sum(m)/len(m) if m else .5; x=two(c); x=mu if x is None else x; x=min(.97,max(.03,x)); mu=min(.97,max(.03,mu))
    f=x/mu; h=(1-x)/(1-mu); row=[PLK[k][i]*(f if i in(0,2) else h if i==1 else f**.5 if i==5 else 1) for i in range(7)]; s=sum(row); M.append([y/s for y in row])
M=ipf(M,W,g,{k:[PLK[k][i]/sum(PLK[k])*sum(W[c] for c in cs) for i in range(7)] for k,cs in g.items()},NAT)
kl=[permille(r)+[round(W[c])] for c,r in enumerate(M)]; kd=[permille(v)+[W0[c]] for c,v in enumerate(loc)]
T=[sum(r[i]*r[7]/1000 for r in kl) for i in range(7)]; print('KR list',{q:round(100*T[i]/sum(T),2) for i,q in enumerate(KRI)})
RO={'서울':'Seoul','부산':'Busan'}
json.dump({'ids':KRI,'names':A['names'],'votes':kl,'local':kd},open('work/kr_out.json','w'),ensure_ascii=False)
for n in ('서울 강남갑','광주 북구갑','대구 수성갑','전남 목포','경기 화성을','울산 북구','세종 세종갑'): c=A['names'].index(n); print(n,kd[c],kl[c])
for n in ('東京1区','大阪1区','和歌山2区','東京17区','沖縄2区','愛知1区'): c=names.index(n); print(n,jd[c],jl[c])

json.dump({k:json.load(open(f'work/{k}_out.json')) for k in ('jp','kr')},open('jpkr.json','w'),ensure_ascii=False)
