// AutoArchive engine: finds your hits, reads the music, builds and renders the edit.
import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import crypto from 'node:crypto';import {markFriends} from './friends.mjs';import {rate} from './beauty.mjs';import {mixSounds,airTimes,quietParts} from './sfx.mjs';import {makeStory,cast,worth,TALES,remember,history,key,LOOKS} from './scenario.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),CACHE=process.env.AA_CACHE||path.join(HERE,'cache');fs.mkdirSync(CACHE,{recursive:true});
const TPL=JSON.parse(fs.readFileSync(path.join(HERE,'templates.json')));
const FPS=60,OW=1920,OH=1080,LOGO_W=440,LOGO_H=250;
export function run(cmd,args,{onData,cwd,input}={}){return new Promise((ok,no)=>{const p=spawn(cmd,args,{windowsHide:true,cwd}),out=[];let err='';p.stdout.on('data',d=>onData?onData(d):out.push(d));p.stderr.on('data',d=>{err=(err+d).slice(-4000)});p.on('error',no);if(input){p.stdin.on('error',()=>{});p.stdin.end(input)}p.on('close',c=>c?no(new Error(`${cmd}: ${err}`)):ok(Buffer.concat(out)))})}
const ff=(a,o)=>run('ffmpeg',['-v','error','-nostdin',...a],o);
export async function pool(items,n,fn){const r=[];let i=0;await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(i<items.length){const k=i++;r[k]=await fn(items[k],k)}}));return r}
export async function probe(f){const j=JSON.parse(await run('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',f]));const v=j.streams.find(s=>s.codec_type==='video');return{dur:+j.format.duration,w:v?.width,h:v?.height}}

// ---------- 1. hits: the damage number shown right under the crosshair ----------
const W=80,H=26,N=W*H,SF=30;
const hitsFile=file=>{const st=fs.statSync(file);return path.join(CACHE,crypto.createHash('md5').update(`v6|${path.basename(file)}|${st.size}|${st.mtimeMs}`).digest('hex')+'.json')};
export async function findHits(file,progress=()=>{}){
  const cf=hitsFile(file);
  if(fs.existsSync(cf)){progress(1);return JSON.parse(fs.readFileSync(cf))}
  const info=await probe(file);const crop=`crop=iw*0.07246:ih*0.02407:iw*0.46377:ih*0.53704,scale=${W}:${H}:flags=bicubic`;
  const exp=Math.ceil(info.dur*SF)+60,R=Buffer.alloc(exp*N*3);let len=0;
  const go=hw=>ff([...hw,'-threads','2','-i',file,'-an','-vf',`fps=${SF},${crop}`,'-pix_fmt','rgb24','-f','rawvideo','-'],{onData:d=>{if(len+d.length<=R.length)d.copy(R,len);len+=d.length;progress(len/(info.dur*SF*N*3))}});
  try{await go(['-hwaccel','cuda'])}catch{len=0;await go([])}
  const n=Math.min(R.length,len)/(N*3)|0,hits=[...orange(R,n),...white(R,n)].sort((a,b)=>a.t-b.t);
  fs.writeFileSync(cf,JSON.stringify(hits));return hits}
// critical hits (-43) are drawn in orange: compare the shape of the orange pixels with known digits
const unit=a=>{const m=a.reduce((p,x)=>p+x,0)/a.length;let s=0;const o=a.map(v=>{s+=(v-m)**2;return v-m});s=Math.sqrt(s)||1;return o.map(v=>v/s)};
function orange(r,n){const {w,h,o}=TPL,TT=Object.values(o).map(unit),ok=new Uint8Array(n),v=new Float32Array(N);
  for(let i=0;i<n;i++){let any=0;for(let k=0;k<N;k++){const p=(i*N+k)*3,R=r[p],G=r[p+1];v[k]=R>G?Math.max(0,Math.min(R-r[p+2],2.2*(R-G))):0;if(v[k]>90)any++}if(any<8)continue;
    let best=0;for(const x0 of[33,53])for(const sx of[-1,0,1])for(const y0 of[8,9,10]){const a=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)a.push(v[(y0+y)*W+x0+sx+x]);if(Math.max(...a)<90)continue;const z=unit(a);for(const t of TT){let q=0;for(let k=0;k<z.length;k++)q+=z[k]*t[k];if(q>best)best=q}}ok[i]=best>.62?1:0}
  const seg=[];let c=null;for(let i=0;i<n;i++)if(ok[i]){if(c&&i-c.e<=10){c.e=i;c.k++}else{c&&seg.push(c);c={s:i,e:i,k:1}}}c&&seg.push(c);
  return seg.filter(s=>s.k>=12).map(s=>({t:s.s/SF,dmg:43,crit:true}))}
// normal hits are white; numbers add up while they stay on screen (16 -> 38 = another 22)
function white(r,n){const {w,h,x:tx,y:ty,t:T}=TPL,WIN=5;const names=Object.keys(T),norm=a=>{const m=a.reduce((p,x)=>p+x,0)/a.length;let s=0;const o=a.map(v=>{s+=(v-m)**2;return v-m});s=Math.sqrt(s)||1;return o.map(v=>v/s)},TT=names.map(k=>norm(T[k]));
  const lab=[];for(let i=0;i+WIN<n;i++){let best=[0,null];for(const dx of[0,20])for(const sx of[-1,0,1])for(const sy of[-1,0,1]){const a=[];let peak=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const q=(ty+sy+y)*W+tx+dx+sx+x;let m=255;for(let j=0;j<WIN;j++){const p=((i+j)*N+q)*3;m=Math.min(m,r[p],r[p+1],r[p+2])}a.push(m);peak=Math.max(peak,m)}if(peak<185)continue;const b=norm(a);TT.forEach((t,k)=>{let s=0;for(let z=0;z<b.length;z++)s+=b[z]*t[z];if(s>best[0])best=[s,names[k]]})}lab.push(best[0]>.72?+best[1]:0)}
  const seg=[];let c=null;lab.forEach((v,i)=>{if(!v)return;if(c&&c.v===v&&i-c.e<=15){c.e=i;c.k++}else{c&&seg.push(c);c={v,s:i,e:i,k:1}}});c&&seg.push(c);
  const g=seg.filter(s=>s.k>=6),out=[];g.forEach((s,i)=>{const p=g[i-1],linked=p&&s.s-p.e<20&&s.v>p.v;out.push({t:s.s/SF,dmg:linked?s.v-p.v:s.v,crit:false})});return out}

// spectral flux: how hard something new starts at every moment (all bands, and bass alone)
function onsets(x,sr,hop){const N=1024,n=Math.max(0,(x.length-N)/hop|0),win=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
  const fft=(re,im)=>{for(let i=1,j=0;i<N;i++){let k=N>>1;for(;j&k;k>>=1)j^=k;j^=k;if(i<j){[re[i],re[j]]=[re[j],re[i]]}}for(let l=2;l<=N;l<<=1){const a=-2*Math.PI/l,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<N;i+=l){let c=1,m=0;for(let k=0;k<l/2;k++){const p=i+k,q=p+l/2,tr=re[q]*c-im[q]*m,ti=re[q]*m+im[q]*c;re[q]=re[p]-tr;im[q]=im[p]-ti;re[p]+=tr;im[p]+=ti;const t=c*wr-m*wi;m=c*wi+m*wr;c=t}}}};
  const ed=[];for(let f=40;f<sr*.476;f*=1.19)ed.push(Math.max(1,Math.round(f*N/sr)));const E=[...new Set(ed)],nb=E.length-1,M=[],all=new Float32Array(n),low=new Float32Array(n),re=new Float32Array(N),im=new Float32Array(N);
  for(let i=0;i<n;i++){im.fill(0);for(let j=0;j<N;j++)re[j]=x[i*hop+j]*win[j];fft(re,im);const v=new Float32Array(nb);for(let k=0;k<nb;k++){let q=0;for(let u=E[k];u<E[k+1];u++)q+=re[u]**2+im[u]**2;v[k]=Math.log10(1+30*Math.sqrt(q/(E[k+1]-E[k])))}M.push(v);
    if(i>4){const p=M[i-5];for(let k=0;k<nb;k++){const d=Math.max(0,v[k]-Math.max(p[Math.max(0,k-1)],p[k],p[Math.min(nb-1,k+1)]));all[i]+=d;if(E[k]*sr/N<200)low[i]+=d}if(i>5)M[i-6]=null}}
  return{all,low,lat:N/2/sr}}

// ---------- 2. music: tempo, beat grid, drops, where to end ----------
export async function readMusic(file){const sr=22050,b=await ff(['-i',file,'-ac','1','-ar',''+sr,'-f','f32le','-']),x=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3)));
  const lp=(x,fc)=>{const a=1-Math.exp(-2*Math.PI*fc/sr);let y=0,z=0;return x.map(v=>{y+=a*(v-y);z+=a*(y-z);return z})},hop=110,dt=hop/sr,env=x=>{const e=[];for(let i=0;i+hop<x.length;i+=hop){let q=0;for(let j=0;j<hop;j++)q+=x[i+j]**2;e.push(Math.sqrt(q/hop))}return e};
  const l=lp(x,120),m=lp(x,2500),L=env(l),M=env(m.map((v,i)=>v-l[i])),Hh=env(x.map((v,i)=>v-m[i]));
  const flux=e=>{const mx=e.reduce((a,b)=>Math.max(a,b),1e-9);return e.map((v,i)=>i>3?Math.max(0,Math.sqrt(v/mx)-Math.sqrt(e[i-4]/mx)):0)},fl=flux(L),fm=flux(M),fh=flux(Hh),O=fl.map((v,i)=>v+fm[i]+fh[i]);
  const comb=(T,p,F=O)=>{let s=0,n=0;for(let t=p;t<F.length-1;t+=T){const i=Math.round(t);s+=Math.max(F[i]||0,F[i-1]||0,F[i+1]||0);n++}return s/n};
  let best=[0];const tryB=(bpm,P)=>{const T=60/bpm/dt;for(let p=0;p<P;p++){const s=comb(T,p/P*T);if(s>best[0])best=[s,bpm,p/P*T]}};for(let v=85;v<=175;v+=.1)tryB(v,16);const c=best[1];for(let v=c-.15;v<=c+.15;v+=.01)tryB(v,64);
  const T=60/best[1],phase=best[2]*dt,dur=x.length/sr;const nb=Math.floor((dur-phase)/T);
  const low=[];for(let k=0;k<nb;k++){const z=L.slice((phase+k*T)/dt|0,(phase+(k+1)*T)/dt|0);low.push(z.reduce((a,b)=>a+b,0)/z.length)}
  // downbeat: the offset (0-3) where bass level changes most between bars
  let db=0,bs=-1;for(let o=0;o<4;o++){let s=0;for(let k=o+4;k+4<=nb;k+=4){const a=low.slice(k-4,k),c=low.slice(k,k+4),av=z=>z.reduce((p,q)=>p+q,0)/4;s+=(av(c)-av(a))**2}if(s>bs){bs=s;db=o}}
  const bars=[];for(let k=db;k+4<=nb;k+=4)bars.push(low.slice(k,k+4).reduce((a,b)=>a+b,0)/4);const p90=[...bars].sort((a,b)=>a-b)[bars.length*.85|0],hot=bars.map(v=>v>p90*.5);
  const t0=phase+db*T,acc=[],on=onsets(x,sr,hop),top=(z,t)=>{let v=0;const c=Math.round((t-on.lat)/dt);for(let i=c-6;i<=c+6;i++)if(z[i]>v)v=z[i];return v};
  // strength of every half beat; its time is always the exact grid
  for(let q=0;t0+q*T/2<dur-.1;q++){const t=t0+q*T/2;acc.push({t,s:top(on.low,t)+.4*top(on.all,t),a:top(on.all,t)})}
  // calm or fast: the counted tempo says little (a slow song often counts as 160), so look at how strongly
  // a typical half beat is struck, at equal loudness. Calm songs measured .8-2.0, fast ones 2.8-6.0
  const rms=Math.sqrt(x.reduce((a,v)=>a+v*v,0)/x.length)||1,lev=onsets(x.map(v=>v*.2/rms),sr,hop),st=acc.map(a=>top(lev.all,a.t)).sort((a,b)=>a-b),feel=st[st.length>>1]||0;
  return{bpm:best[1],T,t0,dur,bars,hot,acc,feel,calm:feel<2.4,env:env(x),dt}}

// ---------- 3. calm shots without your own gunfire, for the intro and the breaks ----------
const corr=(a,b)=>{const n=a.length,ma=a.reduce((p,x)=>p+x,0)/n,mb=b.reduce((p,x)=>p+x,0)/n;let s=0,p=0,q=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;s+=x*y;p+=x*x;q+=y*y}return s/(Math.sqrt(p*q)||1)};
export async function findCalm(v,{runUp=false}={}){const len=4.2,all=[];for(let t=4;t+len<v.dur-2;t+=5)if(!v.hits.some(h=>h.t>t-4&&h.t<t+len+2.5))all.push(t);
  const step=Math.max(1,all.length/26),c=[];if(!runUp)for(let i=0;i<all.length;i+=step)c.push(all[i|0]);const h0=v.hits[0]?.t??0;for(const t of all)if(t<h0&&t>h0-70&&!c.includes(t))c.push(t); // the run-up to the first fight
  const look=t=>ff(['-ss',''+t,'-i',v.file,'-frames:v','1','-filter_complex','[0:v]format=yuv420p,split=3[a][b][c];[a]scale=64:32:flags=area,format=rgb24[a1];[b]crop=iw*0.05:ih*0.02:iw*0.467:ih*0.027,scale=64:16:flags=area,format=rgb24[b1];[c]crop=iw*0.022:ih*0.024:iw*0.382:ih*0.96,scale=64:16,format=rgb24[c1];[a1][b1][c1]vstack=3','-f','rawvideo','-']);
  const W3=64*3,part=(b,y,h)=>Array.from(b.subarray(y*W3,(y+h)*W3));
  const res=await pool(c,6,async t=>{try{const[x,y]=[await look(t),await look(t+len-.4)];const blue=b=>{const p=part(b,32,16);let n=0;for(let i=0;i<p.length;i+=3)if(p[i+2]>120&&p[i+2]>p[i]+50)n++;return n/(64*16)};
    if(blue(x)<.12||blue(y)<.12)return null;const am=corr(part(x,48,16),part(y,48,16));if(am<.6)return null; // ammo changed: you were shooting
    const A=part(x,0,32),B=part(y,0,32);let d=0,l=0;for(let i=0;i<A.length;i++){d+=Math.abs(A[i]-B[i]);l+=A[i]}d/=A.length;l/=A.length;if(d<9)return null;return{t,file:v.file,vdur:v.dur,score:Math.min(d,45)/45+Math.min(l,110)/110}}catch{return null}});
  return res.filter(Boolean).sort((a,b)=>b.score-a.score)}

// your own shots inside a piece of a recording: the number of loaded rounds goes down (a jump to a full 6 is a reload)
const AW=24,AH=22,SIX=[62,62,63,64,64,64,64,67,69,69,68,67,69,69,68,67,67,67,67,67,67,67,67,67,69,69,69,69,69,69,69,69,69,69,69,69,69,69,68,68,68,68,68,68,68,67,67,67,71,71,70,69,70,71,70,69,69,69,69,69,69,69,69,70,69,69,69,70,70,70,69,69,70,69,68,69,69,69,68,68,67,67,67,68,68,67,67,67,66,66,66,68,68,68,67,67,67,67,67,68,68,68,66,67,67,66,66,67,67,67,67,66,66,65,65,65,66,67,65,64,67,68,69,68,68,68,68,71,67,68,69,69,68,67,66,61,64,67,67,66,66,69,69,65,60,59,58,57,56,57,60,58,57,57,57,56,54,56,58,55,57,59,51,54,60,61,62,62,63,63,63,63,63,62,61,60,61,61,63,70,89,115,139,148,139,120,88,71,62,64,66,66,69,70,70,69,68,68,67,65,66,66,87,119,163,196,217,225,217,195,155,108,67,67,69,68,67,68,68,68,67,66,64,62,65,76,125,176,227,237,228,217,221,221,189,126,76,71,68,66,65,65,63,62,62,63,62,60,64,93,163,228,242,214,172,136,149,164,134,102,71,63,59,55,60,61,61,63,62,60,59,60,71,109,177,233,225,196,171,176,163,137,91,69,58,55,60,65,51,52,53,54,54,52,50,52,68,125,191,243,246,238,230,228,223,211,170,107,55,56,58,60,55,56,57,57,58,58,53,52,70,136,199,244,242,213,186,189,215,237,220,151,88,64,60,60,64,65,65,65,66,66,61,59,73,133,195,242,231,170,115,128,184,236,239,182,116,77,67,64,67,67,67,67,67,67,66,64,73,115,182,236,225,163,101,119,180,233,236,180,115,78,67,63,68,68,68,69,68,68,67,66,72,90,156,217,243,222,198,207,226,242,219,154,99,69,62,65,67,67,67,68,68,67,67,65,64,67,107,161,219,236,238,242,238,218,160,115,77,64,63,63,68,68,68,68,68,68,67,67,66,62,75,96,120,143,161,160,143,118,102,82,63,64,64,65,64,64,65,65,65,65,65,66,66,63,65,65,66,78,90,89,78,65,64,64,64,63,63,63,65,65,65,65,66,66,66,66,66,67,66,65,65,64,64,62,62,63,65,63,59,55,55,56,63,58,54,54,55,56,57,58,58,62,59,54,53,52,52,52,52,52,49,49,49,48,49,50];
const digit=b=>{const s=[...b].sort((x,y)=>x-y),mx=s[s.length*.97|0]||1;return Array.from(b,v=>Math.max(0,Math.min(1,v/mx)-.62))},like=(a,b)=>{let s=0,p=0,q=0;for(let i=0;i<a.length;i++){s+=a[i]*b[i];p+=a[i]*a[i];q+=b[i]*b[i]}return s/(Math.sqrt(p*q)||1)};
export async function findShots(file,from,len){const K=5,s=Math.max(0,from-K/SF),buf=await ff(['-ss',n4(s),'-t',n4(len+2*K/SF),'-i',file,'-vf','fps='+SF+':start_time=0,crop=iw*0.0145:ih*0.017:iw*0.3838:ih*0.9635,scale='+AW+':'+AH+':flags=area,format=gray','-f','rawvideo','-']),S=AW*AH,six=digit(SIX);
  const q=Array.from({length:buf.length/S|0},(_,i)=>digit(buf.subarray(i*S,(i+1)*S))),avg=g=>g[0].map((_,i)=>g.reduce((a,b)=>a+b[i],0)/g.length),ev=[];
  for(let i=K;i+K<=q.length;i++){const a=q.slice(i-K,i),b=q.slice(i,i+K),x=avg(a),y=avg(b),c=like(x,y);if(c>.95||c<.44)continue;const st=Math.min(...a.map(v=>like(v,x)),...b.map(v=>like(v,y)));if(st<.86||st-c<.03||like(y,six)>.94)continue;const l=ev.at(-1),e={t:s+i/SF,c};if(l&&e.t-l.t<.3){if(c<l.c)ev[ev.length-1]=e}else ev.push(e)}
  return ev.map(e=>e.t)}

// ---------- 4. edit plan ----------
// kinds: fast = a shot on every slam; scene = long whole takes at real speed; calm = long slowed takes
export function plan(music,vids,{min=60,max=90,kind='fast',story=makeStory({music,kind,videos:vids.length})}={}){const calmK=kind==='calm',slow=kind!=='fast';const {T,t0,hot,bars,dur,acc}=music;
  const Q=8,s=q=>acc[q]?.s??0,best=(a,b)=>{let k=a;for(let q=a;q<=b;q++)if(s(q)>s(k))k=q;return k};     // q = half beats, a bar = 8
  // the song starts about 8 s before the first drop
  let first=hot.indexOf(true);if(first<0)first=0;const lead=Math.min(first,Math.max(1,Math.round(8/T/4))),qs=(first-lead)*Q,tS=t0+qs*T/2,at=q=>t0+q*T/2-tS;
  if(!slow){const all=vids.reduce((n,v)=>n+v.hits.length,0);max=Math.min(max,Math.max(min-2,8+all*3.6*T))}
  let end=null,bs=0;for(let b=1;b<bars.length;b++){const t=at(b*Q);if(t<min-2||t>max-4||t+tS>dur-3.5)continue;if(hot[b-1]&&!hot[b]){const d=bars[b-1]-bars[b];if(d>bs){bs=d;end=b}}}
  end??=Math.max(first+4,Math.min(first-lead+Math.round((min+max)/2/T/4),Math.floor((dur-3.5-t0)/T/4)));
  const drops=[first];for(let b=first+2;b<end;b++)if(hot[b]&&!hot[b-1]&&!hot[b-2])drops.push(b);
  if(slow)vids=vids.map(v=>({...v,hits:v.hits.reduce((o,h)=>{const l=o.at(-1);if(!l||h.t-l.t>=(4.5))o.push(h);else if(worth(h)>worth(l))o[o.length-1]=h;return o},[])})); // slowed shots are long: do not show one moment twice
  const total=vids.reduce((n,v)=>n+v.hits.length,0);if(!total)throw new Error('В выбранных видео не найдено ни одного попадания');
  const parts=drops.map((d,i)=>{const nx=drops[i+1];let e=nx??end;if(nx!=null)while(!hot[e-1])e--;return{d:d*Q,e:e*Q,nx:nx!=null?nx*Q:null}});
  // the groove: which half beats of a two-bar phrase the bass really slams on, over the whole song
  const P=16,fold=new Array(P).fill(0);let nf=0;for(const p of parts)for(let q=p.d;q+P<=p.e;q+=P){nf++;for(let k=0;k<P;k++)fold[k]+=s(q+k)}
  const need=Math.max(2,Math.ceil(.5/(T/2)));let G=[0,3,6,10],gb=-1;for(let c1=0;c1<3;c1++)for(let h1=c1+need;h1<P;h1++)for(let c2=h1+need;c2<P;c2++)for(let h2=c2+need;h2<=P+c1-need;h2++){if(h2>=P)continue;const v=1.3*(fold[h1]+fold[h2])+fold[c1]+fold[c2];if(v>gb){gb=v;G=[c1,h1,c2,h2]}}
  const[c1,h1,c2,h2]=G;
  // every shot = {a: cut, hitQ: the shot on the slam, b: cut}
  // three of the four slams of a phrase, as evenly spread as the song allows
  const gapOf=g=>Math.min(...g.map((x,i)=>(g[i+1]??g[0]+P)-x))*T/2,trio=G.map((_,i)=>G.filter((_,j)=>j!==i)).sort((x,y)=>gapOf(y)-gapOf(x))[0],three=gapOf(trio)>=.7,phrase=P*T/2;
  const thin=(w,n,mode)=>{if(w>2&&(!three||mode>5||mode&&n%6<mode))w=2;if(w>1&&mode>6&&(mode>11||(n+story.shift)%7<mode-6))w=1;return w};
  const build=mode=>{const o=[];let n=0;for(const p of parts){let k=0;const K=Math.max(1,Math.ceil((p.e-p.d)/P)-1),qs=[];for(let q=p.d;q<p.e;q+=P,k++){
        const w=k<2?(three?3:2):thin(Math.max(1,story.dens(k+story.shift,k/K)),n++,mode),g=w>2?trio:w>1?[h1,h2]:[k%2?h2:h1];
        if(!k){qs.push(q);for(const x of w>2?trio.slice(1):w>1?[[...G].sort((x,y)=>Math.abs(x-P/2)-Math.abs(y-P/2))[0]]:[])if(x*T/2>=.7)qs.push(q+x)}else for(const x of g)qs.push(q+x)}
      const l=qs.filter((q,i)=>q<p.e-1&&(!i||(q-qs[i-1])*T/2>=.55));
      l.forEach((q,i)=>{const nx=l[i+1],gap=nx-q;o.push({hitQ:q,b:nx==null?p.e:best(Math.min(nx-1,q+Math.max(hq(.45),Math.ceil(gap*.4))),Math.max(q+1,nx-Math.max(1,hq(.4)))),drop:!i})});
      if(p.nx!=null){const B=p.e,D=p.nx,ca=best(D-6,D-need);let hb=B+4;for(let q=B+4;q<=ca-2;q++)if((acc[q]?.a??0)>(acc[hb]?.a??0))hb=q;
        if((ca-B)*T/2>9){let from=B,h=B;const w=q=>s(q)+.25*(acc[q]?.a??0);for(;;){const lo=h+hq(4.4*story.gaps(.5)),hi=Math.min(h+hq(6.8*story.gaps(.5)),ca-hq(1.8));if(lo>hi)break;let k=lo;for(let q=lo;q<=hi;q++)if(w(q)>w(k))k=q;const a=best(k-hq(2),k-hq(1.2));if(a-from>=6)o.push({calm:[from,a]});else o.at(-1).b=a;from=Math.min(ca,best(k+hq(1.3),k+hq(2)));o.push({hitQ:k,b:from});h=k}if(ca-from>=6)o.push({calm:[from,ca]});else o.at(-1).b=ca;continue}
        const strong=ca-2>=B+4&&(acc[hb]?.a??0)>1.5*Math.max(acc[p.d+h1]?.a??0,1);if(strong){const a=best(Math.max(B,hb-8),hb-need);if(a-B>=6)o.push({calm:[B,a]});else o.at(-1).b=a;o.push({hitQ:hb,b:best(Math.max(hb+2,D-6),D-need)})}else if(ca-B>=6)o.push({calm:[B,ca]});else o.at(-1).b=ca}}
    return o};
  // calm edit: one long slowed shot about every 3 s, always on a slam; quiet parts of the song breathe with shots without gunfire
  const buildSlow=mult=>{const ev=[],val=q=>Math.min(1.3,(s(q)+.25*(acc[q]?.a??0))/ref)+(q%2?0:.1),ref=[...acc].map(x=>x.s+.25*x.a).sort((x,y)=>x-y)[acc.length*.93|0]||1;
    // the chain of slams with the greatest total strength whose gaps stay between lo and hi seconds
    const chain=(from,first,to,lo,hi,g=()=>1)=>{const V=new Map(),go=q=>{if(V.has(q))return V.get(q);const A=hq(lo*g(q)),B=hq(hi*g(q));let r={v:0,n:null};for(let k=q+A;k<=Math.min(q+B,to);k++){const w=val(k)+go(k).v-.12*Math.abs((k-q)-(A+B)/2)/((B-A)/2);if(r.n==null||w>r.v)r={v:w,n:k}}V.set(q,r);return r};
      if(first)ev.push({hitQ:from,drop:true});for(let q=from;(q=go(q).n)!=null;)ev.push({hitQ:q,drop:false})};
    for(const p of parts){chain(p.d,true,p.e-1,(calmK?3.2:4)*mult,(calmK?4.8:6.2)*mult,q=>Math.max(.82,story.gaps(Math.min(.99,(q-parts[0].d)/Math.max(1,end*Q-parts[0].d)))));if(p.nx!=null){const l=ev.at(-1).hitQ;chain(l,false,p.nx-hq(calmK?2.3:3.6),(calmK?4.4:4.6)*mult,(calmK?6.8:7)*mult)}}
    const o=[];ev.forEach((e,i)=>{const nx=ev[i+1];if(!nx)return o.push({...e,b:e.hitQ+hq(3)});const cut=calmK?best(nx.hitQ-hq(2),nx.hitQ-hq(1.2)):best(nx.hitQ-hq(2.8),nx.hitQ-hq(1.8));if(cut-e.hitQ>hq(calmK?4.4:5.2)){const a=best(e.hitQ+hq(1.9),e.hitQ+hq(2.6));o.push({...e,b:a},{calm:[a,cut]})}else o.push({...e,b:cut})});return o};
  const hq=sec=>Math.max(1,Math.round(sec/(T/2))); // seconds -> half beats
  // leave part of the moments for other archives when there are plenty of them
  const cap=slow&&story.id==='duel'&&vids[0].hits.length>=(slow?12:14)?vids[0].hits.length:slow&&total>20?Math.ceil(total*.7):total;
  let seq;for(let mode=0;mode<13;mode++){seq=slow?buildSlow(1+mode*.25):build(mode);if(seq.filter(x=>x.hitQ!=null).length<=cap)break}
  while(seq.filter(x=>x.hitQ!=null).length>total)seq.pop();while(seq.at(-1).calm)seq.pop();const H=seq.filter(x=>x.hitQ!=null).map(x=>x.hitQ);
  const tailEnd=Math.min(Math.max((H.at(-1)>=end*Q-P?end*Q:H.at(-1))+(slow?hq(3.4):12),qs+Math.ceil(min/(T/2))),acc.length-1);
  // the scenario chooses the moments and their order; strong hits first, those already shown in earlier archives last
  const strong=H.map((q,i)=>i===H.length-1||drops.some(d=>d*Q===q)),hard=H.map(q=>s(q)+.25*(acc[q]?.a??0)),order=[...hard].sort((a,b)=>a-b),power=hard.map(v=>H.length>1?order.indexOf(v)/(H.length-1):1),sel=cast(story,vids,strong,slow?4.5:2.6,power),used=new Set(sel.map(h=>h.vid)).size;
  // two moments closer in the recording than on the beat would show the same seconds twice: another one takes the place
  const close=i=>{const a=sel[i-1],b=sel[i];return a&&b&&a.file===b.file&&b.t>a.t&&b.t-a.t<(H[i]-H[i-1])*T/2+.1};
  for(let i=1;i<sel.length;i++)if(close(i))for(const j of [i+1,i+2,i+3,i-2,i+4,i-3]){if(j<1||j>=sel.length)continue;const t=[i-1,i,i+1,j,j+1],was=t.filter(close).length,swap=()=>{[sel[i],sel[j]]=[sel[j],sel[i]]};if(sel[j].vid!==sel[i].vid||(strong[i]&&!sel[j].crit)||(strong[j]&&!sel[i].crit)||(strong[i]&&sel[i].best&&!sel[j].best)||(strong[j]&&sel[j].best&&!sel[i].best))continue;swap();if(t.filter(close).length<was&&!close(i))break;swap()}
  // calm shots
  const broll=[],takeCalm=(n,vid,t,intro)=>{const free=(vids[vid].calm||[]).filter(c=>(intro||Math.abs(c.t-t)<40)&&!sel.some(h=>h.file===c.file&&h.t>c.t-1&&h.t<c.t+5)),got=[],far=c=>Math.abs(c.t-t)/(intro?25:12)+(intro&&c.t>t?9:0)+.8*story.seen(c.file,c.t)-.4*c.score+.5*story.r(),kv=new Map(free.map(c=>[c,far(c)]));
    for(const c of free.sort((a,b)=>kv.get(a)-kv.get(b)))if(got.length<n&&!broll.concat(got).some(x=>x.file===c.file&&Math.abs(x.t-c.t)<5))got.push(c);const o=got.map(c=>({...c,vid})).sort((a,b)=>a.t-b.t);broll.push(...o);return o};
  const slots=[];const calm=(a,b,intro,vid,t)=>{const n=Math.max(1,Math.ceil((b-a)*T/2/4.6),Math.round((b-a)*T/2/(intro?story.intro:3))),cuts=[a];for(let i=1;i<n;i++){const m=Math.round(a+(b-a)*i/n);cuts.push(best(m-2,m+2))}cuts.push(b);const shots=takeCalm(n,vid,t,intro);for(let i=0;i<n;i++)slots.push(shots[i]?{a:cuts[i],b:cuts[i+1],br:shots[i],intro}:{a:cuts[i],b:cuts[i+1],black:true,intro})};
  const ev=h=>vids[h.vid].events||vids[h.vid].hits.map(x=>x.t),after=h=>Math.min(vids[h.vid].dur-1,...ev(h).filter(t=>t>h.t+.05))-h.t-.6,before=h=>h.t-Math.max(0,...ev(h).filter(t=>t<h.t-.05))-1.1,sec=T/2;
  const D0=H[0];let open=qs;if(D0-qs>=6){const run=Math.min(before(sel[0]),3.4);open=run>1.9?best(Math.max(qs+3,D0-hq(run)),Math.max(qs+4,D0-hq(run-.7))):slow?best(Math.max(qs+3,D0-hq(calmK?2:2.6)),D0-hq(calmK?1.2:1.7)):best(Math.max(qs+3,D0-6),D0-need);calm(qs,open,true,sel[0].vid,sel[0].t)}
  let hi=0;for(let si=0;si<seq.length;si++){const x=seq[si],p=slots.at(-1),a=p?.b??open;if(x.calm){
      // a part without shots: the scene that is on runs further, then comes the run-up to the next shot itself; no foreign piece in between when they are long enough
      const b=x.calm[1],n=sel[hi],nx=seq[si+1],most=slow?5:4.2,A=p?.h?Math.max(0,Math.min(most,after(p.h))-(a-p.hitQ)*sec):0,B=n&&nx?.hitQ!=null?Math.max(0,Math.min(most,before(n))-(nx.hitQ-b)*sec):0,qa=Math.floor(A/sec),qb=Math.floor(B/sec),len=b-a;
      if(qa+qb>=len){const lo=Math.max(a,b-qb),hi2=Math.min(b,a+qa),mid=Math.round((lo+hi2)/2);p.b=best(Math.max(lo,mid-2),Math.min(hi2,mid+2))}
      else{const near=n&&p?.h&&n.vid===p.h.vid&&n.t>p.h.t?(n.t+p.h.t)/2:p?.h?p.h.t+6:n.t,vid=(p?.h||n).vid;
        // nothing suitable close by: the scenes themselves fill the pause, a far piece is never put in
        if(p?.h&&n&&!(vids[vid].calm||[]).some(c=>Math.abs(c.t-near)<40&&!broll.some(x=>x.file===c.file&&Math.abs(x.t-c.t)<5)&&!sel.some(h=>h.file===c.file&&h.t>c.t-1&&h.t<c.t+5))){const over=len-qa-qb,own=vids[p.h.vid].own||[],safe=!own.some(t=>t>p.h.t&&t<p.h.t+(a+qa+over-p.hitQ)*sec+1);p.b=safe?a+qa+over:a+qa;continue}
        const least=hq(1.8);let ea=qa,eb=qb;while(len-ea-eb<least&&ea+eb>0)ea>eb?ea--:eb--;if(p)p.b=a+ea;calm(a+ea,b-eb,false,vid,near)}}else{const last=hi===H.length-1;slots.push({a,b:last?tailEnd:x.b,hitQ:x.hitQ,h:sel[hi],drop:!!x.drop,last});hi++}}
  // a moment that was taken out (or a shot at one of yours) must not slip in at the edge of its neighbour: move the cut between the two
  slots.forEach((x,i)=>{const y=slots[i+1];if(!x.h)return;const bad=vids[x.h.vid].own||[];if(!y){const q=Math.floor(x.hitQ+(Math.min(...bad.filter(t=>t>x.h.t+.05))-x.h.t-.2)/sec);if(q<x.b&&q-x.hitQ>=hq(1.5))x.b=q;return}if(!y.h)return;const bad2=vids[y.h.vid].own||[],up=Math.min(...bad.filter(t=>t>x.h.t+.05))-x.h.t-.65,dn=y.h.t-Math.max(-99,...bad2.filter(t=>t<y.h.t-.05))-.45,
      hi=Math.min(y.hitQ-1,Math.floor(x.hitQ+up/sec)),lo=Math.max(x.hitQ+1,Math.ceil(y.hitQ-dn/sec));if(lo<=hi&&(x.b>hi||x.b<lo)){x.b=y.a=Math.max(lo,Math.min(hi,x.b))}});
  const F=t=>Math.round(t*FPS);let wd=1,k=0;const clips=slots.map((s,i)=>{const f0=F(at(s.a)),f1=F(at(s.b)),L=(f1-f0)/FPS;
    const c={...s,f0,f1,L,n:Math.round(L*FPS)};if(s.h){c.ho=at(s.hitQ)-f0/FPS;c.crit=s.h.crit;c.dmg=s.h.dmg;c.file=s.h.file;c.vid=s.h.vid;c.src=s.h.t+.02}else if(s.br){c.file=s.br.file;c.vid=s.br.vid}return c});
  // joins on the slams; where the song goes into a break or drops again the scenario may dip to black or melt longer
  clips.forEach((c,i)=>{const p=clips[i-1],turn=i>0&&(c.drop||c.h&&p.h&&c.vid!==p.vid&&c.ho>1.2);c.tin='cut';c.turn=turn;c.look=story.look;c.fi=story.fadeIn;c.fo=story.fadeOut;c.flash=story.flash});
  // slow motion only where the song asks for it: the drops, the final hit and now and then a strong one in between
  if(calmK){const hs=clips.filter(c=>c.h);hs.forEach((c,i)=>{c.slowmo=c.last||(story.slow==='drops'?c.drop:story.slow==='finale'?i>=hs.length-3||i===0:i===0||clips[clips.indexOf(c)-1]?.br)});hs.forEach((c,i)=>{const near=hs.slice(Math.max(0,i-3),i+4).some(x=>x.slowmo);if(!near&&c.crit&&c.ho>=1.3&&c.L-c.ho>=1.3)c.slowmo=true})}
  // speed: real speed, as in the examples; the calm kind slows down before and after its chosen shots, never on the shot itself
  clips.forEach((c,i)=>{const nx=clips[i+1],out=nx&&nx.tin!=='cut'&&nx.tin!=='dip';c.xt=nx&&nx.tin!=='dip'?Math.min(nx.turn?Math.max(story.turn,story.join):story.join,nx.n-4,nx.h?Math.max(3,Math.round(nx.ho*FPS)-6):99):0;const sm=(a,b,x)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)};
    const v=t=>{if(calmK){if(!c.slowmo)return 1;const d=t-c.ho;if(d<0)return 1-.5*sm(-1.9,-1.1,d)*(1-sm(-.45,-.1,d));return 1-.5*sm(.3,.85,d)*(c.last?1:1-sm(1.3,2.1,d))}return c.last&&c.h?1-.5*sm(.1,.6,t-c.ho):1};
    const N=c.n+4+(c.xt||0),o=[0];for(let f=1;f<=N;f++)o.push(o[f-1]+v((f-.5)/FPS)/FPS);if(c.h){const hf=c.ho*FPS,j=hf|0,pre=o[j]+(o[j+1]-o[j])*(hf-j);c.s0=c.src-pre;if(c.s0<0){const g=c.src/pre;c.s0=0;const base=pre;for(let f=0;f<=N;f++)if(o[f]<base)o[f]*=g;else o[f]-=base-c.src}}else c.s0=c.br?c.br.t:0;
    const m=[];for(let f=0;f<=N;f+=4)m.push([o[f],f/FPS]);if(m.at(-1)[1]<N/FPS)m.push([o[N],N/FPS]);c.map=m;c.srcLen=o[N];if(calmK)c.time=o;else c.flat=!c.last;c.tout=out?nx.tin:nx?.tin==='dip'?'dip':'cut';c.odir=nx?.dir||1});
  return{power,story,clips,frames:clips.at(-1).f1,used,drops,start:tS,groove:G,H,slow,kind}}

// when few moments are left the chosen scenario may not hold: try the others, then a shorter archive
export function fitPlan(mu,vids,{min=60,max=90,kind,story,auto=false}){const good=p=>p.clips.every(c=>!c.black&&c.L<(p.slow?11.5:7)),ids=[story.id,...Object.keys(TALES).filter(k=>k!==story.id&&(vids.length>1||!['places','back','duel'].includes(k)))];
  for(const [a,b] of [[min,max],[45,62],[32,46],[22,34]])for(const k of auto&&kind==='fast'?['fast','scene']:[kind])for(const id of ids){const st=id===story.id?story:{...story,id,...TALES[id]};let p;try{p=plan(mu,vids,{min:Math.min(a,min),max:b,kind:k,story:st})}catch(e){if(/не найдено/.test(e.message))throw e;continue}if(good(p))return p}
  throw new Error('Для архива мало моментов: '+vids.reduce((n,v)=>n+v.hits.length,0)+'. Верни часть убранных в окне «Моменты» или добавь видео')}

// ---------- 5. render: a virtual camera with real motion blur, on the GPU ----------
const n4=x=>+x.toFixed(4),gl=x=>{const s=(+x).toFixed(5);return s};
async function luma(c){const b=await ff(['-ss',''+Math.max(0,c.h?c.src-.3:c.s0+1),'-i',c.file,'-frames:v','1','-vf','crop=iw*0.6:ih*0.6,scale=32:18:flags=area','-pix_fmt','gray','-f','rawvideo','-']);return b.reduce((a,x)=>a+x,0)/b.length}
// motion blur: the shader gets this frame on top of the previous one, finds where every patch moved
// (coarse to fine search on 1/16, 1/8 and 1/4 size) and smears each pixel along its own path
const FLOW=(()=>{const pass=(save,w,h,binds,body)=>['//!HOOK OUTPUT',...binds.map(b=>'//!BIND '+b),'//!SAVE '+save,'//!WIDTH '+w,'//!HEIGHT '+h,'//!COMPONENTS '+(save[0]==='D'?1:2),'//!DESC '+save,body].join('\n');
  const down=(n,k)=>pass('D'+n,OW/n,2*OH/n,['HOOKED'],'vec4 hook(){float s=0.0;for(int y=0;y<'+k+';y++)for(int x=0;x<'+k+';x++){vec2 o=(vec2(float(x),float(y))+0.5)/'+k+'.0-0.5;s+=dot(HOOKED_tex(HOOKED_pos+o*vec2('+n+'.0/'+OW+'.0,'+n+'.0/'+2*OH+'.0)).rgb,vec3(0.3,0.59,0.11));}return vec4(s/'+k*k+'.0);}');
  const cost=(n,w)=>'float A(vec2 p){return D'+n+'_tex(vec2(p.x,clamp(p.y,0.002,0.998)*0.5)).r;}float B(vec2 p){return D'+n+'_tex(vec2(p.x,clamp(p.y,0.002,0.998)*0.5+0.5)).r;}\nconst vec2 px=vec2('+n+'.0/'+OW+'.0,'+n+'.0/'+OH+'.0);\nfloat cost(vec2 p,vec2 v){float s=0.0;for(int y=-'+w+';y<='+w+';y++)for(int x=-'+w+';x<='+w+';x++){vec2 q=p+vec2(float(x),float(y))*px;s+=abs(A(q)-B(q-v));}return s/'+(2*w+1)**2+'.0+0.0005*length(v/px);}';
  const refine=(n,prev,w)=>pass('F'+n,OW/n,Math.round(OH/n),['HOOKED','D'+n,prev],cost(n,w)+'\nvec4 hook(){vec2 p=HOOKED_pos,b=vec2(0.0);float m=cost(p,b)*0.92;vec2 s='+prev+'_pt*1.0;for(int i=0;i<9;i++){vec2 v='+prev+'_tex(p+vec2(float(i%3)-1.0,float(i/3)-1.0)*s).rg;float k=cost(p,v);if(k<m){m=k;b=v;}}for(int t=0;t<'+(n===4?6:4)+';t++){float g='+(n===4?'8.0':'2.0')+'/exp2(float(t));vec2 o=b;for(int i=0;i<9;i++){if(i==4)continue;vec2 v=o+vec2(float(i%3)-1.0,float(i/3)-1.0)*px*g;float k=cost(p,v)+(g>1.0?0.004:0.0);if(k<m){m=k;b=v;}}}return vec4(b,0.0,1.0);}');
  return [down(16,8),down(8,4),down(4,2),
    pass('F16',OW/16,68,['HOOKED','D16'],cost(16,1)+'\nvec4 hook(){vec2 p=HOOKED_pos,b=vec2(0.0);float m=cost(p,b)*0.95;for(int y=-6;y<=6;y++)for(int x=-9;x<=9;x++){vec2 v=vec2(float(x),float(y))*px;float k=cost(p,v);if(k<m){m=k;b=v;}}return vec4(b,0.0,1.0);}'),
    refine(8,'F16',2),refine(4,'F8',2),
    pass('FV',OW/4,OH/4,['HOOKED','F4'],'vec4 hook(){vec2 v[9];for(int i=0;i<9;i++)v[i]=F4_tex(HOOKED_pos+vec2(float(i%3)-1.0,float(i/3)-1.0)*F4_pt).rg;float m=1e9;vec2 b=v[4];for(int i=0;i<9;i++){float s=0.0;for(int j=0;j<9;j++)s+=distance(v[i],v[j]);if(s<m){m=s;b=v[i];}}return vec4(b,0.0,1.0);}')].join('\n')+'\n'})();
function shader(c,lum,o){const mb=o.blur>0,len=gl(o.blur*2.0);const K=c.drop?.2:c.crit?.07:0,hit=!!c.h,L=c.L,lk=c.look||LOOKS.clean,v3=a=>'vec3('+a.map(gl).join(',')+')',gam=Math.min(1.5,Math.max(1,1+(112+lk.lift-lum)/120));
  const h=gl(c.ho||0),sat=1.3*lk.sat;
  const lines=['//!HOOK OUTPUT','//!BIND HOOKED',mb?'//!BIND FV':'','//!DESC autoarchive','#define FR (frame/'+(mb?FLOW.split('//!HOOK').length:1)+')','#define ASP 1.77778',mb?'vec4 T(vec2 p){return HOOKED_tex(vec2(p.x,clamp(p.y,0.0005,0.9995)*0.5));}vec4 U(vec2 p){return HOOKED_tex(vec2(p.x,clamp(p.y,0.0005,0.9995)*0.5+0.5));}':'#define T(p) HOOKED_tex(p)','float hitenv(float d,float k){return d<-0.07?0.0:(d<0.0?smoothstep(-0.07,0.0,d):exp(-d*k));}',
  'vec2 mir(vec2 p){return 1.0-abs(1.0-mod(p,2.0));}','float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
  'vec2 cam(vec2 p,float t){float z=1.015;float r=0.0;vec2 o=vec2(0.0);'+
    (hit?'float d=t-'+h+';if(d>-0.005){float e='+gl(K)+'*exp(-d*8.5);o+=e*vec2(0.010*sin(d*83.0),0.014*cos(d*67.0));}':'')+
    'vec2 q=(p-0.5)*vec2(ASP,1.0);float s=sin(r),k=cos(r);q=mat2(k,-s,s,k)*q/z;return q/vec2(ASP,1.0)+0.5+o;}',
  'vec4 hook(){float t=float(FR)/60.0;vec2 P0='+(mb?'vec2(HOOKED_pos.x,HOOKED_pos.y*2.0);if(P0.y>1.0)return vec4(0.0,0.0,0.0,1.0)':'HOOKED_pos')+';vec2 p=P0;vec2 dir=p-0.5;float d=t-'+h+';float on='+(hit?'step(-0.005,d)':'0.0')+';float ee=on*exp(-max(d,0.0)*9.0)*'+gl(K)+';',
  'float ca=0.006*ee;vec3 c=vec3(0.0);float j=rnd(p*vec2(1920.0,1080.0)+float(FR%61));'+(mb?
    // interface and crosshair stand still between frames: keep them sharp and do not let them smear into the picture
    'vec2 q0=mir(cam(p,t)),mv=FV_tex(q0).rg;float still=0.0,edge=0.0;vec3 m0=T(q0).rgb;for(int i=0;i<9;i++){vec2 o=vec2(float(i%3)-1.0,float(i/3)-1.0)*vec2(1.0/1920.0,1.0/1080.0);vec3 a=T(q0+o).rgb;still+=1.0-smoothstep(0.03,0.07,distance(a,U(q0+o).rgb));edge=max(edge,distance(a,m0));}float keep=(1.0-smoothstep(0.03,0.08,distance(m0,U(q0).rgb)))*smoothstep(1.5,3.0,still)*smoothstep(0.06,0.14,edge);mv*=(1.0-keep)*'+len+';float ml=length(mv*vec2(1920.0,1080.0));mv*=smoothstep(0.6,2.0,ml);float W=0.0;for(int i=0;i<32;i++){float a=(float(i)+j)/32.0;vec2 q=cam(p,t-a*0.0125)+mv*(a-0.5);vec2 f=dir*ca*(0.5+a);vec2 sv=FV_tex(mir(q)).rg*'+len+';float w=ml<0.6?1.0:mix(0.04,1.0,1.0-smoothstep(0.35,0.8,distance(sv,mv)/(length(mv)+1e-5)));W+=w;c+=w*vec3(T(mir(q+f)).r,T(mir(q)).g,T(mir(q-f)).b);}c/=W;'
    :'for(int i=0;i<20;i++){float a=(float(i)+j)/20.0;vec2 q=cam(p,t-a*0.0125);vec2 f=dir*ca*(0.5+a);c+=vec3(T(mir(q+f)).r,T(mir(q)).g,T(mir(q-f)).b);}c/=20.0;')+'',
  hit?'if(ee>0.02){vec3 b=vec3(0.0);for(int i=0;i<24;i++){float a=float(i)*2.39996,rr=sqrt(float(i)+0.5)*0.022;b+=max(T(mir(cam(p,t)+vec2(cos(a),sin(a)*ASP)*rr)).rgb-0.45,0.0);}c+=b/24.0*2.6*ee;}':'',
  'c=pow(max(c,0.0),vec3('+gl(1/gam)+'));c=clamp((c-0.045)/0.945,0.0,1.0);c=mix(c,c*c*(3.0-2.0*c),'+gl(.55*lk.con)+');float y=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(vec3(y),c,'+gl(sat)+');c+=mix('+v3(lk.lo)+','+v3(lk.hi)+',smoothstep(0.1,0.7,y));',
  hit?'c+=vec3(1.0,0.96,0.9)*'+gl(c.drop?c.flash??.16:c.crit?.03:0)+'*on*exp(-max(d,0.0)*'+(c.drop?'8.0':'16.0')+')*(1.0-0.55*length(dir));':'',
  'c*=1.0-'+gl(.16*lk.vig)+'*pow(length(dir),2.4);',
  c.tin==='dip'?'c*=smoothstep(0.0,0.16,t+0.02);':'',c.tout==='dip'?'c*=1.0-smoothstep('+gl(L-.14)+','+gl(L-.01)+',t);':'',o.first?'c*=smoothstep(0.0,'+gl(c.fi??1.7)+',t);':'',c.last?'c*=1.0-smoothstep('+gl(L-(c.fo??1.7))+','+gl(L-.1)+',t);':'',
  'return vec4(clamp(c,0.0,1.0),1.0);}',''].filter((l,i)=>l||i>5).join('\n');return(mb?FLOW:'')+lines}
// calm look: slow motion with new in-between frames. The shader gets the next source frame on top of the current one,
// moves both along the found motion to the exact moment, then smears along the same path
function slowShader(c,lum,o){const N=c.time.length-1,at=c.time.map(x=>x*FPS+1e-6),fr=at.map(x=>gl(x-Math.floor(x))),sp=at.map((x,i)=>gl(Math.min(1,(at[Math.min(N,i+1)]-at[Math.max(0,i-1)])/(Math.min(N,i+1)-Math.max(0,i-1))))),lk=c.look||LOOKS.clean,v3=a=>'vec3('+a.map(gl).join(',')+')',gam=Math.min(1.5,Math.max(1,1+(116+lk.lift-lum)/125)),L=c.L;
  return FLOW+['//!HOOK OUTPUT','//!BIND HOOKED','//!BIND FV','//!DESC autoarchive slow','#define FR (max(frame/'+FLOW.split('//!HOOK').length+'-1,0))','const float FT['+(N+1)+']=float[]('+fr.join(',')+');','const float SP['+(N+1)+']=float[]('+sp.join(',')+');',
  'vec3 A(vec2 p){return HOOKED_tex(vec2(p.x,clamp(p.y,0.0005,0.9995)*0.5)).rgb;}vec3 B(vec2 p){return HOOKED_tex(vec2(p.x,clamp(p.y,0.0005,0.9995)*0.5+0.5)).rgb;}','const vec2 PX=vec2(1.0/1920.0,1.0/1080.0);','float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}vec2 mir(vec2 p){return 1.0-abs(1.0-mod(p,2.0));}',
  'float cost(vec2 q,vec2 v,float f){float s=0.0;for(int i=0;i<25;i++){vec2 o=vec2(float(i%5)-2.0,float(i/5)-2.0)*2.5*PX;s+=distance(A(q+v*(1.0-f)+o),B(q-v*f+o));}return s/25.0+0.5*distance(A(q+v*(1.0-f)),B(q-v*f));}',
  'vec4 hook(){int n=min(int(FR),'+N+');float f=FT[n],t=float(FR)/60.0,len='+gl(o.blur*2)+'*(0.25+0.75*SP[n]);vec2 P0=vec2(HOOKED_pos.x,HOOKED_pos.y*2.0);if(P0.y>1.0)return vec4(0.0,0.0,0.0,1.0);vec2 q=(P0-0.5)/1.015+0.5,dir=P0-0.5;',
  'vec2 v0=FV_tex(q).rg,b=vec2(0.0);float m=cost(q,b,f)*0.95,cz=m,cv=cost(q,v0,f);vec2 cs[11]=vec2[](FV_tex(q+vec2(36.0,0.0)*PX).rg,FV_tex(q-vec2(36.0,0.0)*PX).rg,FV_tex(q+vec2(0.0,30.0)*PX).rg,FV_tex(q-vec2(0.0,30.0)*PX).rg,v0,FV_tex(q+v0*(1.0-f)).rg,FV_tex(q-v0*f).rg,FV_tex(q+vec2(14.0,0.0)*PX).rg,FV_tex(q-vec2(14.0,0.0)*PX).rg,FV_tex(q+vec2(0.0,14.0)*PX).rg,FV_tex(q-vec2(0.0,14.0)*PX).rg);for(int i=0;i<11;i++){float k=cost(q,cs[i],f)+0.002;if(k<m){m=k;b=cs[i];}}',
  // where no motion fits (something was covered or appeared) take the nearer real frame instead of a ghost
  'float bad=smoothstep(0.10,0.22,m),g=mix(f,smoothstep(0.4,0.6,f),bad);vec3 c=mix(mix(B(q-b*f),A(q+b*(1.0-f)),g),mix(B(q),A(q),step(0.5,f)),bad);',
  'float still=0.0,edge=0.0;vec3 m0=A(q);for(int i=0;i<9;i++){vec2 o=vec2(float(i%3)-1.0,float(i/3)-1.0)*PX;vec3 a=A(q+o);still+=1.0-smoothstep(0.03,0.07,distance(a,B(q+o)));edge=max(edge,distance(a,m0));}float keep=(1.0-smoothstep(0.03,0.08,distance(m0,B(q))))*smoothstep(1.5,3.0,still)*smoothstep(0.06,0.14,edge)*(1.0-smoothstep(1.0,1.5,cz/(cv+0.004)));',
  // slow drift stays crisp (names and small text are readable in slow motion), only real movement smears
  'vec2 mv=(SP[n]>0.9||distance(b,v0)<0.5*length(v0)?v0:b)*(1.0-keep)*len;float ml=length(mv/PX),am=smoothstep(4.0,16.0,ml);if(am>0.0){mv*=am;float j=rnd(P0/PX+float(FR%61)),W=0.0;vec3 z=vec3(0.0);for(int i=0;i<32;i++){float a=(float(i)+j)/32.0-0.5;vec2 p=mir(q+mv*a),sv=FV_tex(p).rg;float w=mix(0.04,1.0,1.0-smoothstep(0.35,0.8,distance(sv*len*am,mv)/(length(mv)+1e-5)));W+=w;z+=w*mix(B(p-sv*f),A(p+sv*(1.0-f)),f);}c=mix(c,z/W,smoothstep(0.0,0.25,am));}',
  // the interface at the edges melts into the blur, the middle of the picture stays sharp
  'vec2 h1=smoothstep(vec2(-0.05),vec2(0.03,0.02),P0-vec2(0.0,0.0))*(1.0-smoothstep(vec2(0.35,0.41),vec2(0.46,0.52),P0)),h2=smoothstep(vec2(0.74,-0.05),vec2(0.785,0.0),P0)*(1.0-smoothstep(vec2(1.05,0.40),vec2(1.1,0.45),P0)),h3=1.0-smoothstep(vec2(0.115,1.1),vec2(0.145,1.2),P0),h5=1.0-smoothstep(vec2(0.265,1.1),vec2(0.29,1.2),P0),h4=smoothstep(vec2(-0.1,0.86),vec2(-0.05,0.885),P0)*(1.0-smoothstep(vec2(0.42,1.1),vec2(0.45,1.2),P0));float hud=max(max(max(h1.x*h1.y*0.8,h2.x*h2.y),max(max(h3.x*h3.y,h5.x*smoothstep(0.75,0.785,P0.y)),h4.x*h4.y)),1.0-smoothstep(0.045,0.06,P0.y));if(hud>0.0){vec3 z=vec3(0.0);for(int i=0;i<160;i++){float a=float(i)*2.39996,r=sqrt((float(i)+0.5)/160.0);vec2 o=vec2(cos(a),sin(a))*r;z+=B(mir(q+vec2(o.x*22.0+o.y*8.0,o.y*13.0-o.x*7.0)*hud*PX));}c=mix(c,z/160.0,smoothstep(0.0,0.35,hud));}',
  // soft haze around the lights, calm warm colours
  'vec3 h=vec3(0.0);for(int i=0;i<24;i++){float a=float(i)*2.39996,rr=sqrt(float(i)+0.5)*0.011;h+=max(B(mir(q+vec2(cos(a),sin(a)*1.77778)*rr))-0.5,0.0);}c+=h/24.0*0.45;',
  'c=pow(max(c,0.0),vec3('+gl(1/gam)+'));c=clamp((c-0.035)/0.955,0.0,1.0);c=mix(c,c*c*(3.0-2.0*c),'+gl(.5*lk.con)+');float y=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(vec3(y),c,'+gl(1.33*lk.sat)+');c+=mix('+v3(lk.lo)+','+v3(lk.hi)+',smoothstep(0.1,0.7,y));',
  'c*=1.0-'+gl(.25*lk.vig)+'*pow(length(dir),2.4);',c.tin==='dip'?'c*=smoothstep(0.0,0.2,t+0.02);':'',c.tout==='dip'?'c*=1.0-smoothstep('+gl(L-.2)+','+gl(L-.01)+',t);':'',o.first?'c*=smoothstep(0.0,'+gl(c.fi??2)+',t);':'',c.last?'c*=1.0-smoothstep('+gl(L-(c.fo??1.9))+','+gl(L-.1)+',t);':'',
  'return vec4(clamp(c,0.0,1.0),1.0);}',''].filter(Boolean).join('\n')+'\n'}
// at which output frame every source frame starts to be shown, as an ffmpeg expression
const holdExpr=time=>{const at=time.map(x=>Math.floor(x*FPS+1e-6)),K=at.at(-1),p=[];for(let k=0,n=0;k<=K;k++){while(at[n]<k)n++;p.push(n)}const go=(i,j)=>i===j?''+p[i]:(m=>'if(lte(N,'+m+'),'+go(i,m)+','+go(m+1,j)+')')((i+j)>>1);return'if(gt(N,'+K+'),'+time.length+'+N,'+go(0,K)+')'};
const ptsExpr=m=>{const seg=i=>{const[a,b]=[m[i],m[i+1]];return n4(a[1])+'+(T-'+n4(a[0])+')*'+n4((b[1]-a[1])/Math.max(1e-5,b[0]-a[0]))},go=(i,j)=>i===j?seg(i):(k=>'if(lt(T,'+n4(m[k+1][0])+'),'+go(i,k)+','+go(k+1,j)+')')((i+j)>>1);return go(0,m.length-2)};
// a computer without an NVIDIA card encodes on the processor; found out once, then remembered
let noNv=false;const enc264=async(a,nv,x4,t,o)=>{if(!noNv)try{return await ff([...HW,...a,...nv,...t],o)}catch(e){if(!/nvenc|cuda/i.test(e.message))throw e;noNv=true}return ff([...HW,...a,...x4,...t],o)};
// the effects need Vulkan; without a driver for it a slow stand-in that comes with the program is used
let HW=[],soft=false,gpuOk;const gpu=()=>gpuOk??=(async()=>{const t=()=>ff([...HW,'-f','lavfi','-i','color=black:s=64x64:r=5:d=0.2','-vf','libplacebo=format=gbrp,format=yuv420p','-f','null','-']);try{return await t()}catch(e){if(!process.env.AA_SOFTVK)throw e}
  process.env.VK_DRIVER_FILES=process.env.VK_ICD_FILENAMES=process.env.AA_SOFTVK;HW=['-init_hw_device','vulkan=vk:0','-filter_hw_device','vk'];soft=true;try{await t()}catch(e){gpuOk=null;console.error(e);throw new Error('Видеокарта не поддерживает Vulkan. Обнови её драйвер и попробуй снова')}})();
export async function renderClip(c,i,all,T,dir,logo,blur=0){dir=path.resolve(dir);const id='c'+String(i).padStart(3,'0'),out=path.join(dir,id+'.mp4'),enc=['-an','-frames:v',''+(c.n+(c.xt||0)),'-r',''+FPS],nv=['-c:v','h264_nvenc','-preset','p6','-tune','hq','-rc','vbr','-cq',c.xt?'14':'19','-b:v','0','-maxrate','70M','-bufsize','140M','-bf','0','-g','60','-profile:v','high'],x4=['-c:v','libx264','-preset','medium','-crf',c.xt?'13':'17','-bf','0','-g','60'],tail=['-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-video_track_timescale','15360',out];
  await gpu();if(soft)blur=0;const go=a=>enc264(a,nv,x4,tail,{cwd:dir});
  if(!c.file){await go(['-y','-f','lavfi','-i','color=black:s='+OW+'x'+OH+':r='+FPS,...enc]);return out}
  fs.writeFileSync(path.join(dir,id+'.hook'),(c.time?slowShader:shader)(c,await luma(c),{blur,first:i===0}));
  const vf=c.time?"fps="+FPS+":start_time=0,scale="+OW+":"+OH+":flags=lanczos,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=4,split[ma][mb];[ma]trim=start_frame=1,settb=1/"+FPS+",setpts=N[mc];[mb]settb=1/"+FPS+",setpts=N[md];[mc][md]vstack=shortest=1,settb=1/"+FPS+",setpts='"+holdExpr(c.time)+"',fps="+FPS+":start_time=0:round=down,libplacebo=custom_shader_path="+id+".hook:format=gbrp,crop="+OW+":"+OH+":0:0,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p":(c.flat?"fps="+FPS+":start_time=0":"setpts='("+ptsExpr(c.map)+")/TB',minterpolate=fps="+FPS+":mi_mode=blend")+",scale="+OW+":"+OH+":flags=lanczos,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1"+(blur>0?",split[ma][mb];[mb]tpad=start=1:start_mode=clone[mc];[ma][mc]vstack=shortest=1":"")+",libplacebo=custom_shader_path="+id+".hook:format=gbrp"+(blur>0?",crop="+OW+":"+OH+":0:0":"")+",scale=out_color_matrix=bt709:out_range=tv,format=yuv420p";
  const src=['-y','-filter_threads','2','-ss',''+n4(c.s0),'-t',''+n4(c.srcLen+.3),'-i',c.file],off=c.f0/FPS;
  if(!logo||off>=logo.to){await go([...src,'-vf',vf,...enc]);return out}
  if(logo.anim){const end=off+(c.n+(c.xt||0))/FPS;if(end<=logo.from){await go([...src,'-vf',vf,...enc]);return out}const cut=Math.max(0,off-logo.from),wait=Math.max(0,logo.from-off); // the user's own animation, at the chosen speed
    await go([...src,'-i',logo.file,'-filter_complex','[0:v]'+vf+'[v];[1:v]trim=start='+n4(cut*(logo.v||1))+',setpts=(PTS-STARTPTS)/'+n4(logo.v||1)+'+'+n4(wait)+'/TB,'+(logo.k===1?'':'scale=w=round(iw*'+logo.k+'/2)*2:h=round(ih*'+logo.k+'/2)*2:flags=lanczos,')+'scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[l];[v][l]overlay=x=(W-w)/2:y=(H-h)/2:eof_action=pass:format=yuv420[o]','-map','[o]',...enc]);return out}
  // small logo in the middle: fades in while settling a few pixels, fades out; it appears and leaves on the beat
  const inn=.35,oute=.3,a=n4(logo.from),b=n4(logo.to),fc='[0:v]'+vf+'[v];[1:v]format=rgba,premultiply=inplace=1,scale=w='+Math.round(LOGO_W*logo.k)+':h='+Math.round(LOGO_H*logo.k)+':force_original_aspect_ratio=decrease:flags=lanczos,unpremultiply=inplace=1,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p,fade=t=in:st='+a+':d='+inn+':alpha=1,fade=t=out:st='+n4(logo.to-oute)+':d='+oute+':alpha=1,trim=start='+n4(off)+':end='+n4(logo.to+.1)+',setpts=PTS-STARTPTS[l];[v][l]overlay=x=(W-w)/2:y=(H-h)/2+12*pow(1-clip((t+'+n4(off)+'-'+a+')/'+inn+'\\,0\\,1)\\,2):eval=frame:eof_action=pass:format=yuv420[o]';
  await go([...src,'-loop','1','-framerate',''+FPS,'-t',''+n4(logo.to+.2),'-i',logo.file,'-filter_complex',fc,'-map','[o]',...enc]);return out}
// a few seconds of the run-up from one recording with the archive's own look: the background for trying out the logo
export async function previewClip(file,out){const dur=(await probe(file)).dur;let t=dur*.35;const cf=hitsFile(file);if(fs.existsSync(cf)){const hits=JSON.parse(fs.readFileSync(cf)),h0=hits[0]?.t??Infinity,v={file,hits,dur},near=await findCalm(v,{runUp:true}),c=near.length?near.sort((a,b)=>b.t-a.t)[0]:(await findCalm(v))[0];t=c?.t??t}
  const L=Math.min(6,dur-t-.5),c={file,br:true,s0:t,srcLen:L,L,n:Math.round(L*FPS),f0:0,flat:true,map:[[0,0],[L,L]]},dir=fs.mkdtempSync(path.join(CACHE,'r-'));
  try{const f=await renderClip(c,1,[c,c],.5,dir,null,.5),tmp=path.join(dir,'p.mp4');await ff(['-y','-i',f,'-vf','scale=1280:720','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',tmp]);fs.renameSync(tmp,out)}finally{fs.rmSync(dir,{recursive:true,force:true})}return out}
// soft cross-fade: the start of every shot is mixed with the extra tail of the one before it
async function joinSoft(files,clips,dir){return pool(files,4,async(f,i)=>{if(!i||!clips[i-1].xt){if(!clips[i].xt)return f;const o=path.join(dir,'j'+String(i).padStart(3,'0')+'.mp4');await ff(['-y','-i',f,'-c','copy','-frames:v',''+clips[i].n,'-video_track_timescale','15360',o]);return o} // the first shot has nothing to mix with: just drop its spare tail
  const p=clips[i-1],n=Math.min(p.xt,clips[i].n),out=path.join(dir,'j'+String(i).padStart(3,'0')+'.mp4'),d=n4(n/FPS);
  const a=['-y','-ss',n4((p.n-.25)/FPS)+'','-i',files[i-1],'-i',f,'-filter_complex','[0:v]trim=end_frame='+n+',settb=1/'+FPS+',setpts=N,format=yuva420p,fade=t=out:st=0:d='+d+':alpha=1[a];[1:v]settb=1/'+FPS+',setpts=N,format=yuv420p[b];[b][a]overlay=eof_action=pass:format=yuv420[o]','-map','[o]','-an','-frames:v',''+(clips[i].n),'-r',''+FPS],t=['-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-video_track_timescale','15360',out];
  await enc264(a,['-c:v','h264_nvenc','-preset','p6','-tune','hq','-rc','vbr','-cq','19','-b:v','0','-maxrate','70M','-bufsize','140M','-bf','0','-g','60','-profile:v','high'],['-c:v','libx264','-preset','medium','-crf','17','-bf','0','-g','60'],t);return out})}
// every hit of the chosen recordings with its marks: 1 = one of the best, -1 = do not show
export const momentId=(file,t)=>path.basename(file)+'@'+t.toFixed(2);
async function collect(videos,log,from,to){const pr=videos.map(()=>0);let vids=await pool(videos,5,async(f,i)=>{const hits=await findHits(f,p=>{pr[i]=Math.min(1,p);log({step:'Ищу попадания',p:from+(to-from)*.9*pr.reduce((a,b)=>a+b,0)/pr.length})});return{file:f,hits,dur:(await probe(f)).dur}});
  log({step:'Убираю попадания по своим',p:from+(to-from)*.9});vids=await markFriends(vids);log({step:'Оцениваю моменты',p:from+(to-from)*.93});return rate(vids,x=>log({p:from+(to-from)*(.93+.07*x)}))}
export async function scan({videos,log=()=>{}}){const vids=await collect(videos,log,0,1);return vids.flatMap((v,i)=>v.hits.map(h=>({id:momentId(v.file,h.t),video:i,file:path.basename(v.file),t:h.t,dmg:h.dmg,crit:h.crit,beauty:h.beauty,tags:h.tags})))}
// a short loop of one moment for the choosing window
export async function momentClip(file,t,out){const tmp=out+'.'+process.pid+'.tmp.mp4',a=Math.max(0,t-1.3);await ff(['-y','-ss',n4(a),'-t','2.3','-i',file,'-an','-vf','fps=30,crop=iw*.72:ih*.72,scale=640:360,setsar=1','-c:v','libx264','-preset','veryfast','-crf','25','-pix_fmt','yuv420p','-movflags','+faststart',tmp]);fs.renameSync(tmp,out);return out}
export async function make({marks={},videos,music,logo,logoAt,logoSize=1,logoSpeed=1,blur=0,shot=.6,gun='cinema',air=0,boom=0,game=0,style='auto',out,min,max,log=()=>{}}){
  log({step:'Слушаю музыку',p:0});if((await probe(music)).dur<min+6)throw new Error("Песня слишком короткая: нужно хотя бы "+(min+6)+" секунд");const mu=await readMusic(music),kind0=style==='auto'?(mu.calm?'calm':'fast'):style;log({style:kind0});log({step:'Ищу попадания',p:.03,info:`${mu.bpm.toFixed(1)} BPM`});
  let vids=await collect(videos,log,.03,.44);
  // a moment the user took out is not shown inside another clip either
  vids=vids.map(v=>{const m=h=>marks[momentId(v.file,h.t)];return{...v,own:[...v.own,...v.hits.filter(h=>m(h)===-1).map(h=>h.t)],hits:v.hits.filter(h=>m(h)!==-1).map(h=>m(h)===1?{...h,best:true}:h)}});
  if(!vids.some(v=>v.hits.length))throw new Error('Все моменты убраны. Верни хотя бы несколько в окне «Моменты»');
  log({step:'Ищу кадры для вступления',p:.44});for(const v of vids)v.calm=await findCalm({...v,hits:v.events.map(t=>({t}))});
  const song=path.parse(music).name,pl=fitPlan(mu,vids,{min,max,kind:kind0,story:makeStory({song,music:mu,kind:kind0,videos:vids.length,history:history()}),auto:style==='auto'}),{story,kind}=pl,dir=fs.mkdtempSync(path.join(CACHE,'r-'));let done=0;
  log({step:'Монтирую',p:.45,style:kind,hits:vids.map(v=>({file:path.basename(v.file),crit:v.hits.filter(h=>h.crit).length,other:v.hits.filter(h=>!h.crit).length}))});
  // the edit at a glance for the window: loudness of the song part and every shot on it
  const len=pl.frames/FPS,wave=Array.from({length:240},(_,i)=>{const a=(pl.start+i*len/240)/mu.dt|0,b=Math.max(a+1,(pl.start+(i+1)*len/240)/mu.dt|0);let m=0;for(let k=a;k<b;k++)m=Math.max(m,mu.env[k]||0);return m}),wm=Math.max(...wave,1e-6);
  const map={story:{name:story.name,text:story.text,look:story.look.name},len,wave:wave.map(v=>+(v/wm).toFixed(3)),drops:pl.clips.filter(c=>c.drop).map(c=>+(c.f0/FPS+c.ho).toFixed(2)),clips:pl.clips.map(c=>({a:+(c.f0/FPS).toFixed(2),l:+c.L.toFixed(2),h:c.h?+(c.f0/FPS+c.ho).toFixed(2):null,c:!!c.crit,d:c.dmg||0,v:c.vid??0,ok:0}))};log({map});
  try{const beats=Math.max(3,Math.round(1.8/mu.T)),lg=!logo?null:/\.mov$/.test(logo)?{file:logo,anim:true,from:logoAt??4,to:(logoAt??4)+(await probe(logo)).dur/logoSpeed,k:logoSize,v:logoSpeed}:{file:logo,k:logoSize,from:logoAt??mu.T,to:(logoAt??mu.T)+mu.T*beats}; // about 1.8 s
    let files=await pool(pl.clips,4,async(c,i)=>{const r=await renderClip(c,i,pl.clips,mu.T,dir,lg,blur);map.clips[i].ok=1;log({step:'Монтирую',p:.45+.5*(++done/pl.clips.length),map});return r});
    log({step:'Соединяю кадры',p:.95});files=await joinSoft(files,pl.clips,dir);
    const lst=path.join(dir,'l.txt');fs.writeFileSync(lst,files.map(f=>`file '${path.basename(f)}'`).join('\n'));const D=pl.frames/FPS;
    // calm kind: the revolver is heard on every shot you see; on a hit it lands exactly on the slam
    const guns=[];if(kind==='calm'&&shot>0){log({step:'Ставлю звук выстрелов',p:.955});const g=await pool(pl.clips,4,async c=>{if(!c.h)return[];const o=[{t:c.f0/FPS+c.ho,k:1}];for(const s of await findShots(c.file,c.s0,c.time[c.n])){if(Math.abs(s-c.h.t)<.2)continue;const f=c.time.findIndex(x=>x>=s-c.s0);if(f>=0&&f<c.n-6)o.push({t:(c.f0+f)/FPS,k:.7})}return o});guns.push(...g.flat().sort((a,b)=>a.t-b.t))}
    const dd=map.drops.filter(d=>d>1.5),wet=dd.map(d=>`min(clip((t-${n4(d-.5)})/0.14,0,1),clip((${n4(d-.006)}-t)/0.016,0,1))`).reduce((a,b)=>a?`max(${a},${b})`:b,''),dull=!wet?'':`,asetnsamples=n=64:p=0,asplit[dry][w0];[dry]volume='1-${wet}':eval=frame[w1];[w0]lowpass=f=260,lowpass=f=260,volume='0.75*${wet}':eval=frame[w2];[w1][w2]amix=inputs=2:normalize=0:duration=first`;
    const tune=`[1:a]atrim=${n4(pl.start)}:${n4(pl.start+D)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.35,afade=t=out:st=${n4(D-2)}:d=2`+dull,airs=airTimes(pl.clips,FPS),fx=(shot>0&&guns.length)||air>0||boom>0||game>0;
    log({step:'Свожу звук',p:.957});
    const [key,bed]=fx?await mixSounds({D,loud:(t,l)=>{const a=Math.max(0,(pl.start+t)/mu.dt|0),b=Math.max(a+1,(pl.start+t+l)/mu.dt|0);let q=0;for(let i=a;i<b;i++)q+=(mu.env[i]||0)**2;return 10*Math.log10(q/(b-a)+1e-7)},guns,gun,shot,drops:dd,boom,air,airs,game,quiet:quietParts(pl.clips,FPS,guns.length?guns.map(g=>g.t):pl.clips.filter(c=>c.h).map(c=>c.f0/FPS+c.ho)),dir}):[];
    // the song steps back a little under the shots
    const mix=!fx?tune+'[a]':tune+`[m];[2:a]asplit[g][k];[m][k]sidechaincompress=threshold=0.1:ratio=1.6:attack=3:release=200[q];[q][g][3:a]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.97:level=0:latency=1[a]`;
    map.shots=guns.map(g=>+g.t.toFixed(3));map.airs=air>0?airs.map(t=>+t.toFixed(2)):[];log({step:'Собираю видео',p:.96});await ff(['-y','-f','concat','-i',lst,'-i',music,...(fx?['-i',key,'-i',bed]:[]),'-filter_complex',mix,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','320k','-ar','48000','-t',''+D,'-movflags','+faststart',out]);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
  remember({song,kind,tale:story.id,look:story.lookId,join:story.join,turn:story.turn,slow:story.slow,at:new Date().toISOString(),shots:pl.clips.filter(c=>c.h||c.br).map(c=>key(c.file,c.h?c.h.t:c.br.t))});log({step:'Готово',p:1,out});return{map,kind,music:mu,plan:pl,vids}}
