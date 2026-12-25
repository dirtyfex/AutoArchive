// How good a moment looks. Measured on the picture itself: did the shot kill (your name in the kill list on the right),
// how far the aim was thrown just before it, is it part of a burst, how well the hit enemy is seen, is the same view repeated.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {run,pool} from './engine.mjs';
const CACHE=process.env.AA_CACHE||path.join(path.dirname(fileURLToPath(import.meta.url)),'cache'),FILE=path.join(CACHE,'beauty.json'),id=(f,t)=>path.basename(f)+'@'+t.toFixed(2),VER=2;
const corr=(a,b)=>{const n=a.length;let x=0,y=0;for(let i=0;i<n;i++){x+=a[i];y+=b[i]}x/=n;y/=n;let s=0,p=0,q=0;for(let i=0;i<n;i++){const u=a[i]-x,v=b[i]-y;s+=u*v;p+=u*u;q+=v*v}return s/(Math.sqrt(p*q)||1)};
const raw=(file,t,len,vf,n)=>run('ffmpeg',['-v','error','-nostdin','-threads','2','-ss',String(Math.max(0,t)),...(len?['-t',String(len)]:[]),'-i',file,'-an','-vf',vf,'-frames:v',String(n),'-pix_fmt','rgb24','-f','rawvideo','-']);

// the killers in the kill list: their names are written in clear blue. Every line becomes a small picture of the name
const KW=467,KH=368,SW=48,SH=8;
export function names(b){const m=new Uint8Array(KW*KH);for(let i=0;i<m.length;i++)m[i]=b[i*3+2]-b[i*3]>95&&b[i*3+2]-b[i*3+1]>22?1:0;
  const rows=[];for(let y=0;y<KH;y++){let n=0;for(let x=0;x<KW;x++)n+=m[y*KW+x];rows.push(n)}
  const out=[];for(let y=0;y<KH;y++){if(rows[y]<4)continue;let e=y;while(e+1<KH&&rows[e+1]>=4)e++;const h=e-y+1;if(h>=5&&h<=20){let x0=KW,x1=0,on=0;for(let j=y;j<=e;j++)for(let x=0;x<KW;x++)if(m[j*KW+x]){x0=Math.min(x0,x);x1=Math.max(x1,x);on++}const w=x1-x0+1,full=on/(w*h);
      if(w>=28&&w<=190&&full>.12&&full<.75){const g=new Array(SW*SH).fill(0);for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(m[(y+j)*KW+x0+i])g[Math.min(SH-1,j*SH/h|0)*SW+Math.min(SW-1,i*SW/w|0)]++;out.push({w,g})}}y=e}
  return out}
// over a bright background the letters are partly lost, so the width has to agree closely and the shape roughly
const same=(a,b)=>Math.abs(a.w-b.w)<=3&&corr(a.g,b.g)>.32;

// camera movement: the shift of the background between two frames, in parts of the screen width
const GW=96,GH=88,RX=18,RY=9;
function shift(a,b){let best=1e9,bx=0,by=0;const cost=(dx,dy,st)=>{let s=0,n=0;for(let y=RY;y<GH-RY;y+=st)for(let x=RX;x<GW-RX;x+=st){s+=Math.abs(a[y*GW+x]-b[(y+dy)*GW+x+dx]);n++}return s/n};
  for(let dy=-RY;dy<=RY;dy+=2)for(let dx=-RX;dx<=RX;dx+=2){const c=cost(dx,dy,4)+.02*(Math.abs(dx)+Math.abs(dy));if(c<best){best=c;bx=dx;by=dy}}
  best=1e9;const cx=bx,cy=by;for(let dy=Math.max(-RY,cy-1);dy<=Math.min(RY,cy+1);dy++)for(let dx=Math.max(-RX,cx-1);dx<=Math.min(RX,cx+1);dx++){const c=cost(dx,dy,2);if(c<best){best=c;bx=dx;by=dy}}return[bx,by]}

async function measure(file,h){
  const kv='fps=20,crop=iw*.28:ih*.34:iw*.705:ih*.2,scale='+KW+':'+KH+':flags=area',ks=KW*KH*3;
  const [pre,post,mv,hit,view]=await Promise.all([raw(file,h.t-.3,0,kv,1),raw(file,h.t+.3,1.6,'fps=4,'+kv.slice(7),6),
    raw(file,h.t-1.1,1.3,'fps=60,crop=iw*.34:ih*.55:iw*.43:ih*.06,scale='+GW+':'+GH+':flags=area',64),
    raw(file,h.t-.1,.5,'fps=30,crop=iw*.2:ih*.3:iw*.4:ih*.38,scale=80:67:flags=area',10),
    raw(file,h.t-.1,0,'crop=iw*.34:ih*.55:iw*.43:ih*.06,scale=24:22:flags=area',1)]);
  const kills=[];for(let k=0;(k+1)*ks<=post.length;k++)kills.push(names(post.subarray(k*ks,(k+1)*ks)));
  const g=[],gs=GW*GH*3;for(let k=0;(k+1)*gs<=mv.length;k++){const f=new Float32Array(GW*GH);for(let i=0;i<f.length;i++){const p=k*gs+i*3;f[i]=.3*mv[p]+.59*mv[p+1]+.11*mv[p+2]}g.push(f)}
  const mo=g.slice(1).map((f,i)=>shift(g[i],f)),K=.34/GW,last=mo.slice(-33); // the last half second before the shot
  const flick=Math.hypot(last.reduce((s,v)=>s+v[0],0),last.reduce((s,v)=>s+v[1],0)*.56)*K;
  // a hit body bursts into pink and purple pieces: how much of the middle of the picture they take
  const S=80*67,pink=k=>{let n=0;for(let i=0;i<S;i++){const p=(k*S+i)*3,R=hit[p],G=hit[p+1],B=hit[p+2];if(R-G>22&&B-G>14)n++}return n/S},nf=hit.length/(S*3)|0;let base=1,top=0;for(let k=0;k<nf;k++)k<3?base=Math.min(base,pink(k)):top=Math.max(top,pink(k));
  return{v:VER,pre:names(pre),post:kills,flick:+flick.toFixed(3),pink:+Math.max(0,top-base).toFixed(4),own:+top.toFixed(4),view:Array.from(view.subarray(0,24*22*3))}}

export async function rate(vids,progress=()=>{}){let mem={};try{mem=JSON.parse(fs.readFileSync(FILE,'utf8'))}catch{}
  const all=vids.flatMap(v=>v.hits.map(h=>({file:v.file,h}))),todo=all.filter(x=>mem[id(x.file,x.h.t)]?.v!==VER);let n=0;
  if(todo.length){await pool(todo,4,async x=>{try{mem[id(x.file,x.h.t)]=await measure(x.file,x.h)}catch(e){console.error('moment not measured:',id(x.file,x.h.t),e.message.slice(0,200))}progress(++n/todo.length)});const t=FILE+'.tmp';fs.writeFileSync(t,JSON.stringify(mem));fs.renameSync(t,FILE)}
  const M=all.map(x=>({...x,m:mem[id(x.file,x.h.t)]}));
  // whose name is yours: the one that keeps appearing in the list right after your hits
  const fresh=M.map(({m})=>{if(!m)return[];const o=[];for(const l of m.post)for(const a of l)if(l.filter(b=>same(a,b)).length>m.pre.filter(b=>same(a,b)).length&&!o.some(b=>same(a,b)))o.push(a);return o});
  let me=null,most=1;for(const l of fresh)for(const a of l){const k=fresh.filter(q=>q.some(b=>same(a,b))).length;if(k>most){most=k;me=a}}
  const out=new Map();M.forEach(({file,h,m},i)=>{const tags=[];let s=h.crit?2:h.dmg>=22?1:0;const near=M.filter(x=>x.file===file&&x.h!==h&&Math.abs(x.h.t-h.t)<4.6).length;
    const kill=!!(me&&fresh[i].some(a=>same(a,me)));if(kill){s+=1.6;tags.push('убийство')}if(near){s+=near>1?.9:.6;tags.push('серия')}
    if(m){const f=Math.min(1,Math.max(0,(m.flick-.1)/.35));s+=1.1*f;if(f>.45)tags.push('доворот');const p=Math.min(1,m.pink/.05);s+=.9*p;if(p>.6)tags.push('крупно')}
    out.set(h,{s,tags,view:m?.view,file,kill,flick:m?.flick,pink:m?.pink})});
  // the same view again and again is dull: only the best of such moments keeps its full worth
  const soft=a=>a.soft??=Array.from({length:132},(_,i)=>{const x=(i%12)*2,y=(i/12|0)*2;let n=0;for(const[u,v]of[[0,0],[1,0],[0,1],[1,1]])for(let c=0;c<3;c++)n+=a.view[((y+v)*24+x+u)*3+c];return n});
  const by=[...out.values()].sort((a,b)=>b.s-a.s);by.forEach((a,i)=>{if(!a.view)return;const k=by.slice(0,i).filter(b=>b.view&&b.file===a.file&&corr(soft(a),soft(b))>.8).length;if(k){a.s-=Math.min(1.2,.4*k);a.tags.push('похожий кадр')}});
  return vids.map(v=>({...v,hits:v.hits.map(h=>{const o=out.get(h);return{...h,beauty:+Math.max(0,Math.min(1,o.s/5.2)).toFixed(3),tags:o.tags}})}))}
