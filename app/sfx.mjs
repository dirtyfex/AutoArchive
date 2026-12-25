// Sounds over the music: shots, a soft rush of air on the changes of scene, a low blow on the drops, the game itself in the quiet places.
// Everything is laid out here sample by sample and handed to ffmpeg as two tracks: key (the shots, the music steps back a little under them) and bed (all the rest; a drop must never make the song quieter).
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {run,pool} from './engine.mjs';
const DIR=path.join(path.dirname(fileURLToPath(import.meta.url)),'sounds'),SR=48000,PUNCH=.012,AIR=.30;
export const GUNS=['cinema','magnum','soft','revolver','game'];
export const soundFile=n=>/^(shot-(cinema|magnum|soft|revolver|game)|air-1|boom)$/.test(n||'')?path.join(DIR,n+'.wav'):null;
const read=async(args)=>{const b=await run('ffmpeg',['-v','error','-nostdin',...args,'-ac','2','-ar',''+SR,'-f','f32le','-']);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~7)))};
// rate a little off 1 keeps equal sounds from being exact copies
const put=(out,x,at,g,rate=1)=>{const p=Math.round(at*SR),n=Math.floor((x.length/2-1)/rate);for(let i=Math.max(0,-p);i<n&&p+i<out.length/2;i++){const q=i*rate,k=q|0,f=q-k;for(const c of[0,1])out[(p+i)*2+c]+=g*(x[k*2+c]*(1-f)+x[k*2+2+c]*f)}};

// where the picture changes place: at most one rush every 2.2 s, the big turns first
export function airTimes(clips,FPS){const l=clips.map((c,i)=>({t:(c.f0+(clips[i-1]?.xt||0)/2)/FPS,w:!i||!c.file?0:c.turn?3:c.vid!==clips[i-1].vid?2:!!c.br!==!!clips[i-1].br?1:0})).filter(x=>x.w),got=[];for(const x of l.sort((a,b)=>b.w-a.w||a.t-b.t))if(got.every(y=>Math.abs(y.t-x.t)>=2.2))got.push(x);return got.sort((a,b)=>a.t-b.t).map(x=>x.t)}
// parts at real speed without your shots
export function quietParts(clips,FPS,shots){const o=[];for(const c of clips){if(!c.file||c.slowmo||c.last)continue;const a=c.f0/FPS,b=a+c.L;if(c.br){o.push({file:c.file,at:a,ss:c.s0,len:c.L});continue}
    let from=a;for(const s of [...shots.filter(t=>t>a-1.1&&t<b+.4),Infinity]){const to=Math.min(b,s-.4);if(to-from>=1.2)o.push({file:c.file,at:from,ss:c.s0+from-a,len:to-from});from=Math.max(from,s+1.1)}}return o}

export async function mixSounds({D,guns=[],gun='cinema',shot=0,drops=[],boom=0,air=0,airs=[],game=0,quiet=[],loud=()=>-14,dir}){
  // soft sounds follow the loudness of the song at that place: always heard, never in front. b = own level of the sound, d = how far under the song
  const under=(t,l,b,d,lo,hi)=>10**((Math.max(lo,Math.min(hi,loud(t,l)-d))-b)/20);
  const n=Math.ceil(D*SR)*2,key=new Float32Array(n),bed=new Float32Array(n),load=f=>read(['-i',path.join(DIR,f+'.wav')]);
  if(shot>0&&guns.length){const x=await load('shot-'+gun);guns.forEach((g,i)=>put(drops.some(t=>Math.abs(t-g.t)<.05)?bed:key,x,g.t-PUNCH,g.k*shot*1.8,1+.025*Math.sin(i*2.4)))}
  if(boom>0&&drops.length){const x=await load('boom');for(const t of drops)put(bed,x,t-PUNCH,boom*.9)}
  if(air>0&&airs.length){const x=await Promise.all([1,2,3].map(k=>load('air-'+k)));airs.forEach((t,i)=>put(bed,x[i%3],t-AIR,air/.35*under(t-.1,.2,-18.5,10,-26,-14),1+.05*Math.sin(i*1.7)))}
  if(game>0)await pool(quiet,4,async q=>{const x=await read(['-ss',q.ss.toFixed(3),'-t',q.len.toFixed(3),'-i',q.file,'-vn','-af','highpass=f=90,lowpass=f=6500']);let s=0;for(const v of x)s+=v*v;const rms=Math.sqrt(s/(x.length||1));if(rms<1e-4)return;
    // every recording is brought to one quiet level, sudden loud sounds are held back
    const g=Math.min(6,.06/rms),m=x.length/2,f=Math.min(.35*SR,m/3);for(let i=0;i<m;i++){const e=Math.min(1,i/f,(m-i)/f);for(const c of[0,1])x[i*2+c]=.2*Math.tanh(x[i*2+c]*g/.2)*e}put(bed,x,q.at,game/.3*under(q.at,q.len,-24.4,9,-31,-18))});
  const save=async(x,f)=>{const o=path.join(dir,f);await run('ffmpeg',['-v','error','-y','-f','f32le','-ar',''+SR,'-ac','2','-i','-','-c:a','pcm_f32le',o],{input:Buffer.from(x.buffer)});return o};
  return Promise.all([save(key,'key.wav'),save(bed,'bed.wav')])}
