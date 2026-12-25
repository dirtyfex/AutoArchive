// Logo: takes a PNG/JPEG, clears the background, trims it to the picture itself.
import {run} from './engine.mjs';
const MAX=1000;
export async function cleanLogo(file,out,{holes=false}={}){
  const j=JSON.parse(await run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',file])).streams?.[0];if(!j?.width||j.width*j.height>8e7)throw new Error('Не удалось прочитать фото');
  const raw=await run('ffmpeg',['-v','error','-nostdin','-i',file,'-frames:v','1','-vf',`scale='min(${MAX},iw)':'min(${MAX},ih)':force_original_aspect_ratio=decrease:flags=lanczos,format=rgba`,'-f','image2pipe','-c:v','pam','-']);
  const hd=raw.subarray(0,200).toString('latin1'),W=+/WIDTH (\d+)/.exec(hd)[1],H=+/HEIGHT (\d+)/.exec(hd)[1],N=W*H,px=Uint8Array.from(raw.subarray(hd.indexOf('ENDHDR')+7));
  const edge=[];for(let x=0;x<W;x++)edge.push(x,(H-1)*W+x);for(let y=1;y<H-1;y++)edge.push(y*W,y*W+W-1);
  let clear=0;for(const i of edge)if(px[i*4+3]<20)clear++;
  let state='ok';
  if(clear>edge.length*.3)state='already'; // a PNG that is already cut out
  else{
    const med=c=>edge.map(i=>px[i*4+c]).sort((a,b)=>a-b)[edge.length>>1],bg=[med(0),med(1),med(2)];
    const d=(i,c)=>Math.hypot(px[i*4]-c[0],px[i*4+1]-c[1],px[i*4+2]-c[2]),flat=edge.filter(i=>d(i,bg)<34).length/edge.length>.75;
    // the cleaner the background, the stricter the match, so light parts of the picture survive on white
    const noise=edge.map(i=>d(i,bg)).filter(v=>v<34).sort((a,b)=>a-b),TOL=Math.max(11,Math.min(34,(noise[noise.length*.95|0]||0)*2+7));
    const mask=new Uint8Array(N),near=i=>{const x=i%W,o=[];if(x)o.push(i-1);if(x<W-1)o.push(i+1);if(i>=W)o.push(i-W);if(i<N-W)o.push(i+W);return o};
    const step=(a,b)=>Math.hypot(px[a*4]-px[b*4],px[a*4+1]-px[b*4+1],px[a*4+2]-px[b*4+2]);
    const flood=seeds=>{const st=[];for(const i of seeds)if(!mask[i]){mask[i]=1;st.push(i)}while(st.length){const i=st.pop();for(const n of near(i))if(!mask[n]&&(flat?d(n,bg)<TOL:step(i,n)<7)){mask[n]=1;st.push(n)}}};
    flood(flat?edge.filter(i=>d(i,bg)<TOL):edge);
    // JPEG leaves a dirty rim round the picture: peel at most 3 pixels of almost-background
    const peel=()=>{if(flat)for(let k=0;k<3;k++){const nx=[];for(let i=0;i<N;i++)if(!mask[i]&&d(i,bg)<40&&near(i).some(n=>mask[n]))nx.push(i);for(const i of nx)mask[i]=1}};
    if(holes&&flat)for(let i=0;i<N;i++)if(!mask[i]&&d(i,bg)<TOL*.6)mask[i]=1;
    peel();
    // drop dust: islands much smaller than the picture
    const id=new Int32Array(N),sz=[0];for(let i=0;i<N;i++)if(!mask[i]&&!id[i]){const k=sz.length;let n=0;const st=[i];id[i]=k;while(st.length){const q=st.pop();n++;for(const z of near(q))if(!mask[z]&&!id[z]){id[z]=k;st.push(z)}}sz.push(n)}
    const big=sz.reduce((a,b)=>Math.max(a,b),0);for(let i=0;i<N;i++)if(!mask[i]&&sz[id[i]]<big*.004)mask[i]=1;
    const kept=mask.reduce((a,m)=>a+(m?0:1),0)/N;if(kept<.01)throw new Error('На фото не осталось ничего, кроме фона. Выбери другое фото');
    if(!flat||kept>.93)state='hard';
    // soft edge: how much of each border pixel is still background, and its colour without it
    const dist=new Uint8Array(N).fill(9);let ring=[];for(let i=0;i<N;i++)if(mask[i]){dist[i]=0;ring.push(i)}
    for(let k=1;k<=4;k++){const nx=[];for(const i of ring)for(const n of near(i))if(dist[n]===9){dist[n]=k;nx.push(n)}ring=nx}
    const src=px.slice(),mean=(i,ok)=>{const x=i%W,y=i/W|0,s=[0,0,0];let n=0;for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){const X=x+u,Y=y+v;if(X<0||Y<0||X>=W||Y>=H)continue;const q=Y*W+X;if(!ok(dist[q]))continue;n++;for(let c=0;c<3;c++)s[c]+=src[q*4+c]}return n?s.map(v=>v/n):null};
    for(let i=0;i<N;i++){if(mask[i]){px[i*4+3]=0;continue}if(dist[i]>2)continue;const f=mean(i,v=>v>=3),b=mean(i,v=>v===0);if(!f||!b)continue;let a=0,l=0;for(let c=0;c<3;c++){a+=(src[i*4+c]-b[c])*(f[c]-b[c]);l+=(f[c]-b[c])**2}a=l<300?1:Math.max(0,Math.min(1,a/l));if(a<.97){for(let c=0;c<3;c++)px[i*4+c]=f[c];px[i*4+3]=Math.round(px[i*4+3]*a)}}
  }
  let x0=W,y0=H,x1=-1,y1=-1;for(let i=0;i<N;i++)if(px[i*4+3]>24){const x=i%W,y=i/W|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}if(x1<0)throw new Error('Фото полностью прозрачное');
  const w=x1-x0+1,h=y1-y0+1,head=`P7\nWIDTH ${W}\nHEIGHT ${H}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`;
  await run('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','pam','-i','-','-vf',`crop=${w}:${h}:${x0}:${y0}`,'-frames:v','1','-update','1','-pix_fmt','rgba','-c:v','png','-f','image2',out],{input:Buffer.concat([Buffer.from(head),Buffer.from(px)])});
  return{w,h,state}}

// ---------- animated logo on a green screen ----------
// Every pixel is a mix of the picture and pure green, so the green excess says exactly how transparent it is:
// glow and sparks stay half transparent instead of getting a green rim.
export const ANIM=640;
export async function cleanAnim(src,out,web){const S=ANIM,pr=JSON.parse(await run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height:format=duration','-of','json',src])),st=pr.streams?.[0],dur=+pr.format?.duration;
  if(!st?.width||!(dur>0))throw new Error('Не удалось прочитать анимацию');if(dur>15)throw new Error('Анимация слишком длинная, максимум 15 секунд');
  const k=S/Math.max(st.width,st.height),w=Math.max(2,Math.round(st.width*k/2)*2),h=Math.max(2,Math.round(st.height*k/2)*2),fb=w*h*4,raw=await run('ffmpeg',['-v','error','-nostdin','-i',src,'-an','-vf',`fps=60,scale=${w}:${h}:flags=area:in_range=auto,format=rgba`,'-f','rawvideo','-']),n=raw.length/fb|0;if(!n)throw new Error('Не удалось прочитать анимацию');
  const ex=(p)=>raw[p+1]-Math.max(raw[p],raw[p+2]);let full=0;const c=[];for(let f=0;f<n;f+=Math.max(1,n>>3))for(const p of[0,(w-1)*4,(h-1)*w*4,(h*w-1)*4])c.push(ex(f*fb+p));c.sort((a,b)=>a-b);full=c[c.length>>1];if(full<90)throw new Error('У анимации должен быть зелёный фон');
  for(let p=0;p<raw.length;p+=4){const m=Math.max(raw[p],raw[p+2]);let a=1-Math.max(0,raw[p+1]-m)/full;a=a<=.03?0:Math.min(1,(a-.03)/.97);if(!a){raw[p]=raw[p+1]=raw[p+2]=235;raw[p+3]=0;continue}
    const g=a<.6?m:Math.min(raw[p+1],m);if(a<.6)raw[p]=raw[p+2]=m; // faint sparks: the video's coarse colour would tint them
    raw[p]=Math.min(255,raw[p]/a);raw[p+1]=Math.min(255,g/a);raw[p+2]=Math.min(255,raw[p+2]/a);raw[p+3]=Math.round(a*255)}
  const inp=['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${w}x${h}`,'-r','60','-i','-'];
  await Promise.all([run('ffmpeg',[...inp,'-c:v','png','-pred','mixed',out],{input:raw}),run('ffmpeg',[...inp,'-c:v','libvpx-vp9','-pix_fmt','yuva420p','-b:v','0','-crf','32','-deadline','realtime','-cpu-used','6','-auto-alt-ref','0',web],{input:raw})]);
  return{state:'anim',dur:n/60}}
