// district shapes as triangles, with each district's number and centre; winners and margins per scenario
import fs from 'node:fs';import {ShapeUtils,Vector2} from 'three';
const R=f=>JSON.parse(fs.readFileSync(`data/${f}.json`));
function simp(f){const p=[];for(let i=0;i<f.length;i+=2)p.push([f[i],f[i+1]]);const o=[];for(const q of p){const l=o.at(-1);if(l&&Math.abs(l[0]-q[0])+Math.abs(l[1]-q[1])<.12)continue;o.push(q)}if(o.length>1&&o[0][0]===o.at(-1)[0]&&o[0][1]===o.at(-1)[1])o.pop();return o}
function pack(name,groups){const pos=[],id=[],idx=[],edge=[];const cen=[];let n=0;const acc=[];
 for(const g of groups){for(const pc of g.pieces){const d=g.base+pc.d;acc[d]??=[0,0,0];for(const poly of pc.polys){const rings=poly.map(simp).filter(r=>r.length>2);if(!rings.length)continue;const v=rings.map(r=>r.map(([x,y])=>new Vector2(x,y)));let a=ShapeUtils.area(v[0]);if(a<0){v[0].reverse();a=-a}for(const h of v.slice(1))if(ShapeUtils.area(h)>0)h.reverse();const tri=ShapeUtils.triangulateShape(v[0],v.slice(1));const all=v.flat();const b=pos.length/2;for(const q of all){pos.push(q.x,q.y);id.push(d)}for(const t of tri)idx.push(b+t[0],b+t[1],b+t[2]);
   let cx=0,cy=0;for(const t of tri){const A=all[t[0]],B=all[t[1]],C=all[t[2]];const ar=Math.abs((B.x-A.x)*(C.y-A.y)-(C.x-A.x)*(B.y-A.y))/2;cx+=ar*(A.x+B.x+C.x)/3;cy+=ar*(A.y+B.y+C.y)/3;acc[d][2]+=ar}acc[d][0]+=cx;acc[d][1]+=cy}}}
 const out={n:acc.length,cen:Array.from({length:acc.length},(_,i)=>acc[i]??[0,0,1]).map(([x,y,a])=>[+(x/a).toFixed(2),+(y/a).toFixed(2),+a.toFixed(1)])};
 fs.writeFileSync(`out/${name}.pos`,Buffer.from(new Float32Array(pos).buffer));fs.writeFileSync(`out/${name}.id`,Buffer.from(new Float32Array(id).buffer));fs.writeFileSync(`out/${name}.idx`,Buffer.from(new Uint32Array(idx).buffer));console.log(name,out.n,pos.length/2,idx.length/3);return out}
fs.mkdirSync('out',{recursive:true});const M={geo:{},runs:{}};
const us=(f,gname)=>{const r=R(f);let b=0;const gs=[],res=[],st=[];for(const p of r.d){gs.push({base:b,pieces:p.pieces});p.results.forEach(x=>{res.push(x);st.push(p.place)});b+=p.results.length}if(gname)M.geo[gname]={...pack(gname,gs),st};M.runs[f]={head:r.head,total:r.total,maj:r.maj,parties:r.parties,res,states:r.states}};
us('real','g435');us('turnR');us('turnD');us('rank');us('ukfptp');us('linesA','gline');us('s1000','g1000');
for(const f of ['pr','s100k','ukpr','six','pri']){const r=R(f);M.runs[f]={head:r.head,sub:r.sub,total:r.total,maj:r.maj,parties:r.parties,coalition:r.coalition,order:r.order,states:f==='pri'||f==='pr'?r.states:undefined}}
for(const c of ['uk','ca','de','fr','jp','kr','au']){const r=R('c-'+c);if(!r.land){console.log('no land',c);continue}let b=0;const gs=[],res=[];for(const l of r.land){gs.push({base:b,pieces:l.seats.map((rs,i)=>({d:i,polys:rs.map(x=>Array.isArray(x[0])?x:[x]).filter(x=>c!=='fr'||(x[0][0]>-6&&x[0][0]<10&&x[0][1]>41)).map(x=>x.map(q=>q.map((v,k)=>k%2?-v:v)))}))});for(let i=0;i<l.seats.length;i++)res.push([l.res[2*i],l.res[2*i+1]]);b+=l.seats.length}M.geo['c_'+c]=pack('c_'+c,gs);M.runs['c_'+c]={head:r.head,total:r.total,maj:r.maj,parties:r.parties,res}}
const g=R('geo');M.stateLines=g.stateLines;M.nation=g.nation;M.night=R('night');M.turn=R('turnsteps').steps;
// states as shapes too, for the primary and the night
const byS={};for(const c of g.counties)(byS[g.ids[c.s]]??=[]).push(...c.polys);const ids=Object.keys(byS);M.geo.states={...pack('states',ids.map((s,i)=>({base:i,pieces:[{d:0,polys:byS[s]}]}))),st:ids};
for(const s of ['PA','NC']){const p=R('prec-'+s);M.geo['p'+s]=pack('p'+s,[{base:0,pieces:p.polys.map((q,i)=>({d:i,polys:q}))}]);M.runs['p'+s]={res:p.col}}
fs.writeFileSync('out/meta.json',JSON.stringify(M));console.log((fs.statSync('out/meta.json').size/1e6).toFixed(1),'MB meta');
