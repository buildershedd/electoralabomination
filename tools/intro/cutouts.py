import numpy as np,json
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
import sys; A=sys.argv[1]; F='../../public/weekly/first/' # A: a work folder holding cut/ (each picture's mask, from a background remover)
def al(n,k): return np.asarray(Image.open(f'{A}/cut/{n}-{k}.png'))[...,3].astype('f4')/255
meta={}
for n,mode in {'d-pres':'hi','d-vp':'flag','r-pres':'i','r-vp':'h','l-pres':'table','l-vp':'i','keys-pres':'i','keys-vp':'h','wpk-pres':'h','wpk-vp':'h'}.items():
    im=Image.open(F+n+'.jpg').convert('RGB'); big=im.resize((960,960),Image.LANCZOS)
    big=big.filter(ImageFilter.UnsharpMask(5,70,2)); rgb=np.asarray(big).astype('f4')
    if mode=='hi': m=np.maximum(al(n,'h'),al(n,'i'))
    elif mode=='flag':
        m=al(n,'i'); g=rgb.max(2)>45; g=nd.binary_opening(g,iterations=3); lab,c=nd.label(g); sz=nd.sum(g,lab,range(1,c+1)); big1=np.isin(lab,[i+1 for i,s in enumerate(sz) if s>4000])
        big1=nd.binary_fill_holes(nd.binary_closing(big1,iterations=8)); m=np.maximum(m,nd.gaussian_filter(big1.astype('f4'),2))
    elif mode=='table':
        m=al(n,'i'); yy,xx=np.mgrid[0:960,0:960]; lum=rgb.max(2)
        tab=(((xx-490)/540)**2+((yy-1010)/300)**2<1); m=np.maximum(m,nd.gaussian_filter(tab.astype('f4'),2))
    else: m=al(n,mode)
    m=np.clip((m-.35)/.45,0,1); m=nd.gaussian_filter(nd.grey_erosion(m,5),1.2)
    lab,c=nd.label(m>.3); 
    if c>1:
        sz=nd.sum(m>.3,lab,range(1,c+1)); keep=nd.binary_dilation(lab==1+int(np.argmax(sz)),iterations=6); m=m*keep
    # colour carried out from inside the edge, so no background shows round the cut
    ins=m>.97; idx=nd.distance_transform_edt(~ins,return_indices=True)[1]; rgb=np.where((m<.97)[...,None],rgb[idx[0],idx[1]],rgb)
    o=np.dstack([rgb,m*255]).clip(0,255).astype('u1'); o=Image.fromarray(o,'RGBA'); ys,xs=np.where(m>.3); box=(int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1); meta[n]=box
    o.save(f'{A}/a/{n}.png')
json.dump(meta,open(A+'/a/people.json','w')); print(meta)
sh=Image.new('RGB',(5*330,660),(27,95,180))
for i,n in enumerate(['d-pres','r-pres','l-pres','keys-pres','wpk-pres','d-vp','r-vp','l-vp','keys-vp','wpk-vp']):
    x=Image.open(f'{A}/a/{n}.png').resize((320,320)); sh.paste(x,(i%5*330,i//5*330),x)
sh.save(A+'/cutfinal.png')
# the map
T=json.load(open('../../node_modules/us-atlas/states-albers-10m.json')); tr=T.get('transform',{'scale':[1,1],'translate':[0,0]})
arcs=[np.cumsum(np.array(a),0)*tr['scale']+tr['translate'] for a in T['arcs']]
def ring(r): return np.concatenate([arcs[i] if i>=0 else arcs[~i][::-1] for i in r])
K=4; im=Image.new('L',(975*K,610*K)); d=ImageDraw.Draw(im); paths=[]
for g in T['objects']['states']['geometries']:
    if int(g['id'])>56: continue
    for p in (g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]):
        r=ring(p[0])
        if len(r)<12: continue
        d.polygon([tuple(q*K) for q in r],fill=255); paths.append(np.round(r,1).tolist())
M=np.asarray(im)>0
def grid(s,ox,oy):
    out=[];j=0;y=oy
    while y<610:
        x=ox+(j%2)*s/2
        while x<975:
            if M[int(y*K),int(x*K)]: out.append((round(x,1),round(y,1)))
            x+=s
        y+=s*.866;j+=1
    return out
best=None
for s in np.arange(26,34,.1):
    for o in range(0,24,3):
        g=grid(s,o,o*.7+3)
        if len(g)==538: best=g;print('spacing',s);break
    if best: break
json.dump(best,open(A+'/a/dots.json','w')); 
v=Image.new('RGBA',(1950,1220)); dd=ImageDraw.Draw(v)
for r in paths: dd.polygon([(x*2,y*2) for x,y in r],fill=(255,255,255,255))
v.save(A+'/a/map.png')
