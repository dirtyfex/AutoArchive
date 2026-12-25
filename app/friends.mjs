// Shots at your own people do not belong in an archive. In the game an enemy is signed «Гражданин», one of yours by name;
// without a name the blue clothes of your side under the crosshair tell it.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';import {run,pool} from './engine.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),CACHE=process.env.AA_CACHE||path.join(HERE,'cache'),id=(f,t)=>path.basename(f)+'@'+t.toFixed(2);
const lcs=(a,b)=>{const d=Array(b.length+1).fill(0);for(const x of a){let p=0;for(let j=1;j<=b.length;j++){const q=d[j];d[j]=x===b[j-1]?p+1:Math.max(d[j],d[j-1]);p=q}}return d[b.length]};
const enemy=s=>lcs(s.toLowerCase(),'гражданин')>=5,named=s=>/\p{L}{3}/u.test(s)&&/[(<{].{0,3}\d|\d{3}/.test(s);
export async function markFriends(vids){
  const cf=path.join(CACHE,'friends.json');let mem={};try{mem=JSON.parse(fs.readFileSync(cf,'utf8'))}catch{}
  const todo=vids.flatMap(v=>v.hits.filter(h=>!(id(v.file,h.t) in mem)).map(h=>({file:v.file,h})));
  if(todo.length){const dir=fs.mkdtempSync(path.join(CACHE,'n-'));try{
    const blue=[];await pool(todo,6,async({file,h},k)=>{const ss=['-v','error','-nostdin','-ss',String(Math.max(0,h.t-.2)),'-i',file];
      await run('ffmpeg',[...ss,'-vf','fps=10,crop=iw*.4:ih*.3:iw*.3:ih*.24,scale=1600:900:flags=lanczos,format=gray','-frames:v','3',path.join(dir,k+'_%d.png')]);
      const b=await run('ffmpeg',[...ss,'-vf','fps=20,crop=iw*.05:ih*.12:iw*.475:ih*.46,scale=40:54:flags=area,format=rgb24','-frames:v','5','-f','rawvideo','-']),n=40*54;let c=0;
      for(let f=0;(f+1)*n*3<=b.length;f++){let bl=0,pu=0;for(let q=0;q<n;q++){const p=(f*n+q)*3,R=b[p],G=b[p+1],B=b[p+2];if(B>70&&B-R>45&&G-R>5)bl++;if(R-G>18&&B-G>10)pu++}if(bl>n*.05&&pu<n*.04)c++}blue[k]=c>=2});
    let txt=null;try{txt=(await run('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(HERE,'ocr.ps1'),'-dir',dir])).toString('utf8')}catch(e){console.error('names were not read:',e.message.slice(0,200))}
    const lab=todo.map(()=>[]);for(const l of(txt||'').split(/\r?\n/)){const[n,x0,,x1,y1,s]=l.split('\t');if(!s||!named(s))continue;const dx=Math.abs((+x0+ +x1)/2-800),dy=+y1-770;if(dy>40||dy<-340)continue;lab[+n.split('_')[0]].push({dx,foe:enemy(s)})}
    todo.forEach(({file,h},k)=>{const foe=lab[k].some(l=>l.foe&&l.dx<230),own=lab[k].some(l=>!l.foe&&l.dx<135);if(txt!=null)mem[id(file,h.t)]=!foe&&(own||blue[k]);else h.own=blue[k]});
    if(txt!=null)fs.writeFileSync(cf,JSON.stringify(mem))}finally{fs.rmSync(dir,{recursive:true,force:true})}}
  // every hit stays known as an event, so that a shot at one of yours is not shown inside another clip either
  return vids.map(v=>({...v,events:v.hits.map(h=>h.t),hits:v.hits.filter(h=>!(h.own??mem[id(v.file,h.t)])),own:v.hits.filter(h=>h.own??mem[id(v.file,h.t)]).map(h=>h.t)}))}
