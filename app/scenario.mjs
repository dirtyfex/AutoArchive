// A scenario of its own for every archive: which moments, in what order, how dense, how it starts, joins, colours and ends.
// The song decides what suits it; the memory of earlier archives keeps them from repeating each other.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import crypto from 'node:crypto';
const FILE=path.join(process.env.AA_CACHE||path.join(path.dirname(fileURLToPath(import.meta.url)),'cache'),'scenarios.json');
export const history=()=>{try{const a=JSON.parse(fs.readFileSync(FILE,'utf8'));return Array.isArray(a)?a:[]}catch{return[]}};
export const remember=e=>{const a=[...history(),e].slice(-60),t=FILE+'.tmp';fs.writeFileSync(t,JSON.stringify(a));fs.renameSync(t,FILE)};
export const random=seed=>{let s=crypto.createHash('md5').update(seed).digest().readUInt32LE(0);return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};

// colour looks: all stay natural, they only lean the picture. lo and hi tint the shadows and the lights
export const LOOKS={
  clean:{name:'чистые цвета',sat:1,con:1,lift:0,lo:[0,0,0],hi:[0,0,0],vig:1,mood:0},
  sunset:{name:'тёплый закат',sat:1.06,con:1,lift:0,lo:[.008,0,.002],hi:[.034,.008,-.032],vig:1.1,mood:-.3},
  cold:{name:'холодный тон',sat:.88,con:1.08,lift:0,lo:[-.008,.002,.020],hi:[-.020,.002,.022],vig:1.2,mood:-.2},
  film:{name:'плёнка',sat:.82,con:1.3,lift:-3,lo:[.006,.006,.004],hi:[.016,.010,-.012],vig:1.7,mood:.1},
  pastel:{name:'мягкая пастель',sat:.86,con:.55,lift:8,lo:[.016,.010,.020],hi:[.014,.002,.004],vig:.6,mood:-.8},
  night:{name:'фиолетовая ночь',sat:1.12,con:1.18,lift:-2,lo:[.008,-.008,.030],hi:[.010,-.004,.012],vig:1.5,mood:.5},
  teal:{name:'кино, бирюза и оранжевый',sat:1.1,con:1.12,lift:0,lo:[-.016,.006,.018],hi:[.028,.006,-.026],vig:1.3,mood:.4}};

// dens: hits in every two-bar phrase of a fast archive (3 = a burst, 1 = a short rest), k = phrase, x = 0..1 through the part
// gaps: how the distance between shots of a slow archive changes, x = 0..1 through the song
export const TALES={
  chase:{name:'Погоня',text:'бег, короткая серия выстрелов и снова бег',dens:k=>[3,3,2,1][k%4],gaps:()=>1.12,order:'time',v1:1,intro:2,fit:m=>m.fast?.5:.2},
  duel:{name:'Один бой',text:'главный бой из первого видео, по порядку',dens:k=>[3,2][k%2],gaps:()=>1,order:'time',v1:9,intro:4,fit:m=>m.parts===1?.5:.1},
  rise:{name:'По нарастающей',text:'от слабых сцен к самым сильным, темп растёт',dens:(k,x)=>x<.4?2:3,gaps:x=>1.25-.45*x,order:'rise',v1:.4,intro:3.4,fit:m=>m.grow>0?.7:.1},
  places:{name:'Смена мест',text:'короткие сцены, места сменяют друг друга',dens:k=>[2,3,3][k%3],gaps:()=>.95,order:'mix',v1:0,intro:2.4,fit:m=>m.fast?.4:.3},
  best:{name:'Сначала лучшее',text:'сильнейшая сцена сразу на дропе, потом спокойнее',dens:(k,x)=>x<.6?3:2,gaps:x=>.82+.4*x,order:'fall',v1:.4,intro:3,fit:m=>m.grow<0?.7:.2},
  back:{name:'Назад во времени',text:'от последнего видео обратно к первому',dens:k=>[2,3][k%2],gaps:()=>1.05,order:'back',v1:0,intro:4.2,fit:m=>m.fast?.1:.4},
  series:{name:'Главы',text:'длинные сцены, каждая в своём месте',dens:k=>[3,3,3,1][k%4],gaps:x=>x*3%1<.6?.88:1.3,order:'fights',v1:.3,intro:2.8,fit:m=>m.parts>1?.7:.1}};

const recent=(h,f)=>h.slice(-8).reverse().reduce((n,e,i)=>n+(f(e)?1/(1+i*.45):0),0);
export function makeStory({song='',music={},kind='fast',videos=5,history:h=[]}={}){
  const again=h.filter(e=>e.song===song).length,r=random([song,kind,again,Math.round((music.T||0)*1e5),Math.round(music.dur||0)].join('|'));
  const hot=music.hot||[],bars=music.bars||[],on=bars.filter((_,i)=>hot[i]),half=on.length>>1,avg=a=>a.reduce((p,q)=>p+q,0)/(a.length||1);
  let parts=0;hot.forEach((v,i)=>{if(v&&!hot[i-1]&&!hot[i-2])parts++});const m={fast:kind==='fast',parts,grow:avg(on.slice(half))-avg(on.slice(0,half))};
  const top=(list,score)=>list.map(k=>[k,score(k)]).sort((a,b)=>b[1]-a[1])[0][0];
  const id=top(Object.keys(TALES).filter(k=>videos>1||!['places','back','duel'].includes(k)),k=>TALES[k].fit(m)+r()*.9-1.6*recent(h,e=>e.tale===k)),t=TALES[id];
  const mood=kind==='calm'?-.4:kind==='scene'?0:.35,look=top(Object.keys(LOOKS),k=>-.5*Math.abs(LOOKS[k].mood-mood)+r()*.8-1.4*recent(h,e=>e.look===k));
  const pickOf=a=>a[r()*a.length|0],join=top(kind==='fast'?[4,7,11]:kind==='scene'?[6,12,18]:[8,16,24],v=>r()-1.1*recent(h,e=>e.join===v&&e.kind===kind)),turn=top([18,26,34],v=>r()-.8*recent(h,e=>e.turn===v)),
    slow=top(['drops','finale','breaks'],v=>r()-.8*recent(h,e=>e.slow===v));
  // how much each moment was already shown: the newest archives count most
  const seen=new Map();h.slice(-12).reverse().forEach((e,i)=>(e.shots||[]).forEach(s=>seen.set(s,(seen.get(s)||0)+1/(1+i*.6))));
  return{id,name:t.name,text:t.text,dens:t.dens,gaps:t.gaps,order:t.order,v1:t.v1,intro:t.intro*(.9+.25*r()),shift:r()*4|0,look:LOOKS[look],lookId:look,join,turn,slow,
    fadeIn:pickOf([.9,1.4,2]),fadeOut:pickOf([.9,1.5,2]),flash:pickOf([.08,.12,.16]),seen:(file,at)=>seen.get(key(file,at))||0,r,again}}
export const key=(file,t)=>path.basename(file)+'@'+Math.round(t*10)/10;

// which hits play, and in what order. A scene = neighbouring moments of one recording, always in the order they happened;
// the scenario decides how long the scenes are and how they follow each other. strong[i] = this place wants a -43
// power[i] = how hard the song strikes there, 0..1: the better a moment, the harder the blow it gets
export const worth=h=>(h.beauty??(h.crit?.45:h.dmg>=22?.2:0))+(h.crit?.25:0)+(h.best?1.2:0);
export function cast(story,vids,strong,gap,power=strong.map(w=>w?1:.5)){const {r}=story,need=strong.length,all=[];vids.forEach((v,i)=>v.hits.forEach(h=>all.push({...h,file:v.file,vid:i})));
  for(const h of all)h.score=(h.crit?2.4:h.dmg>=22?1:0)+2.4*(h.beauty??0)+(h.best?20:0)+(h.vid===0?story.v1:0)-1.6*Math.min(1,story.seen(h.file,h.t))+r()*1.2;
  const time=(a,b)=>a.vid-b.vid||a.t-b.t,by=[...all].sort((a,b)=>b.score-a.score),got=[],ok=(h,g)=>!got.some(x=>x.file===h.file&&Math.abs(x.t-h.t)<g);
  const fill=skip=>{for(const g of [9,6.5,5,gap,gap/2,0])for(const h of by)if(got.length<need&&!got.includes(h)&&!skip.has(h.vid)&&ok(h,g))got.push(h)};
  const first=by.find(h=>h.vid===0&&h.best)||by.find(h=>h.vid===0&&h.crit)||by.find(h=>h.vid===0)||by[0];got.push(first);for(const h of by)if(h.best&&got.length<need&&!got.includes(h))got.push(h);fill(new Set());
  // one lonely moment of a recording is a jump, not a scene
  const skip=new Set(),spare=[];for(let k=0;k<vids.length;k++){const lone=vids.map((_,i)=>i).filter(i=>i!==first.vid&&got.filter(h=>h.vid===i).length===1&&!got.some(h=>h.vid===i&&h.best));if(!lone.length)break;
    for(const v of lone){const mate=by.find(h=>h.vid===v&&!got.includes(h)&&ok(h,5.5));let w=-1;if(mate)for(let i=got.length-1;i>0;i--)if(!got[i].best&&!lone.includes(got[i].vid)&&got.filter(h=>h.vid===got[i].vid).length>2&&(w<0||got[i].score<got[w].score))w=i;
      if(w>0&&!skip.has(v))got[w]=mate;else{const i=got.findIndex(h=>h.vid===v);spare.push(got.splice(i,1)[0]);skip.add(v)}}
    fill(skip)}
  for(const h of spare)if(got.length<need)got.push(h);
  const size={places:3,series:6,chase:5,rise:4,best:4,back:99,duel:99}[story.id]||5,scenes=[];
  vids.forEach((_,i)=>{const l=got.filter(h=>h.vid===i).sort(time);if(!l.length)return;const n=Math.max(1,Math.min(Math.round(l.length/size),Math.floor(l.length/2)));
    // cut where the longest pauses are, no scene shorter than two moments
    const cuts=[];l.slice(1).map((h,k)=>[h.t-l[k].t,k+1]).sort((a,b)=>b[0]-a[0]).forEach(([,k])=>{if(cuts.length<n-1&&[0,l.length,...cuts].every(c=>Math.abs(c-k)>=2))cuts.push(k)});cuts.sort((a,b)=>a-b);[0,...cuts].forEach((c,k)=>scenes.push(l.slice(c,cuts[k]??l.length)))});
  const pow=s=>s.reduce((n,h)=>n+h.dmg,0)/s.length,v1=scenes.filter(s=>s[0].vid===first.vid);const top=s=>Math.max(...s.map(worth)),old=s=>-1.3*top(s)+s.reduce((n,h)=>n+Math.min(1,story.seen(h.file,h.t)),0)/s.length+(story.seen('open:'+s[0].file,s[0].t)?1:0)+.4*r(),fresh=v1.map(s=>[s,old(s)]).sort((a,b)=>a[1]-b[1])[0][0];
  let open=story.order==='fall'?[...v1].sort((a,b)=>pow(b)-pow(a))[0]:story.order==='rise'?[...v1].sort((a,b)=>pow(a)-pow(b))[0]:fresh,rest=scenes.filter(s=>s!==open);
  if(story.order==='time')rest.sort((a,b)=>(a[0].vid===open[0].vid&&a[0].t<open[0].t)-(b[0].vid===open[0].vid&&b[0].t<open[0].t)||time(a[0],b[0]));else if(story.order==='back')rest.sort((a,b)=>b[0].vid-a[0].vid||a[0].t-b[0].t);
  else if(story.order==='rise'||story.order==='fall'){const w=story.order==='rise'?1:-1;rest=rest.map(s=>[s,w*pow(s)+r()*3]).sort((a,b)=>a[1]-b[1]).map(x=>x[0])}
  else{rest=rest.map(s=>[s,r()]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);const o=[];let last=open[0].vid;while(rest.length){const n=v=>rest.filter(s=>s[0].vid===v).length;let k=0;rest.forEach((s,i)=>{const q=(s[0].vid!==last?100:0)+n(s[0].vid);const p=(rest[k][0].vid!==last?100:0)+n(rest[k][0].vid);if(q>p)k=i});last=rest[k][0].vid;o.push(rest.splice(k,1)[0])}rest=o}
  // the strongest moments go under the drops and the hardest blows. A moment moves only inside its own scene, and every step
  // back in time costs; scenes trade places freely only where the scenario does not fix their order
  let S=[open,...rest];const W=strong.map((w,i)=>w?(i?2.6:3.2):power[i]),free=story.order==='mix'||story.order==='fights',back=gap<3?.1:.24;
  // a moment that opened or carried earlier archives gives way to a fresh one
  const val=new Map(got.map(h=>[h,worth(h)-(h.best?0:.3*Math.min(1,story.seen(h.file,h.t)))]));
  const cost=S=>{let i=0,v=0;for(const s of S){for(let k=0;k<s.length;k++,i++){v+=(W[i]??0)*val.get(s[k]);if(k&&s[k].t<s[k-1].t)v-=strong[i]||strong[i-1]?back*.7:back}}for(let k=1;k<S.length;k++)if(S[k][0].vid===S[k-1][0].vid&&free)v-=.4;return v};
  for(let best=cost(S),go=true,n=0;go&&n<200;n++){go=false;let to=null;const tr=(T,fee=0)=>{const v=cost(T)-fee;if(v>best+1e-6){best=v;to=T}};
    let i0=0;S.forEach((s,k)=>{for(let i=0;i<s.length;i++)for(let j=i+1;j<s.length;j++){if(j-i>2&&!strong[i0+i]&&!strong[i0+j])continue;const c=[...s];[c[i],c[j]]=[c[j],c[i]];tr(S.map((x,q)=>q===k?c:x))}i0+=s.length});
    for(let i=1;i<S.length;i++)for(let j=i+1;j<S.length;j++){const T=[...S];[T[i],T[j]]=[T[j],T[i]];tr(T,free?0:.8)}
    if(to){S=to;go=true}}
  return S.flat()}
