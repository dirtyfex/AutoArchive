// Song by link: SoundCloud, YouTube or Spotify, audio only, through the bundled yt-dlp.
// Spotify gives no audio: its public page names the track, and the same recording is found on YouTube or SoundCloud.
import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),EXE=path.join(HERE,'bin','yt-dlp.exe'),INDEX=path.join(process.env.AA_CACHE||path.join(HERE,'cache'),'songs.json');
const SITES=['soundcloud.com','youtube.com','youtu.be','open.spotify.com','spotify.link'];
const spId=u=>/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([A-Za-z0-9]{22})(?:[/?#]|$)/.exec(u)?.[1];
export function checkLink(t){t=t.trim();const uri=/^spotify:track:([A-Za-z0-9]{22})$/.exec(t);if(uri)return'https://open.spotify.com/track/'+uri[1];
  let u;try{u=new URL(/^https?:\/\//i.test(t)?t:'https://'+t)}catch{throw new Error('Это не похоже на ссылку')}
  const h=u.hostname.toLowerCase();if(!/^https?:$/.test(u.protocol)||u.port||u.username||!SITES.some(s=>h===s||h.endsWith('.'+s)))throw new Error('Подходят только ссылки на Spotify, SoundCloud или YouTube');u.protocol='https:';u.hash='';
  if(h==='open.spotify.com'){const id=spId(u.href);if(!id)throw new Error('Нужна ссылка на один трек Spotify, а не на альбом или плейлист');return'https://open.spotify.com/track/'+id}
  if(/youtube\.com$/.test(h)){const v=u.searchParams.get('v');if(v)return'https://www.youtube.com/watch?v='+encodeURIComponent(v)}return u.href}
const why=e=>/Private|private video/.test(e)?'Это видео или трек закрыты настройками приватности':/Sign in|confirm your age|not a bot|cookies/i.test(e)?'Сайт просит войти в аккаунт, эту ссылку не скачать. Возьми другую':/does not pass filter/i.test(e)?'Трек слишком длинный (максимум 15 минут) или это прямой эфир':/404|not exist|unavailable|removed|Unable to resolve/i.test(e)?'По этой ссылке ничего нет':/getaddrinfo|timed out|resolve host|Connection|Failed to resolve/i.test(e)?'Нет связи с сайтом. Проверь интернет':/Unsupported URL/i.test(e)?'По этой ссылке нет песни':/DRM/i.test(e)?'Трек защищён от скачивания':'Не удалось скачать песню: '+(e.match(/ERROR:.*/)?.[0]||e).slice(0,200);
function dl(args,line,ms){return new Promise((ok,no)=>{const p=spawn(EXE,['--ignore-config','--no-colors','--encoding','utf-8','--socket-timeout','20','--js-runtimes',process.env.AA_NODE?'node:'+process.env.AA_NODE:'node',...args],{windowsHide:true,env:{...process.env,...(process.env.AA_NODE?{ELECTRON_RUN_AS_NODE:'1'}:{})}});let err='',b1='',b2='';const kill=setTimeout(()=>{err+='timed out';p.kill()},ms);
  p.stdout.setEncoding('utf8');p.stderr.setEncoding('utf8');p.stdout.on('data',d=>{b1+=d;const x=b1.split(/\r?\n/);b1=x.pop();x.forEach(line)});p.stderr.on('data',d=>{err=(err+d).slice(-4000);b2+=d;const x=b2.split(/\r?\n/);b2=x.pop();x.forEach(line)});
  p.on('error',()=>{clearTimeout(kill);no(new Error('Не найден файл app\\bin\\yt-dlp.exe'))});p.on('close',c=>{clearTimeout(kill);if(b1)line(b1);ok({code:c,err})})})}
const get=async u=>{let r;try{r=await fetch(u,{signal:AbortSignal.timeout(15000),headers:{'accept-language':'ru,en'}})}catch{throw new Error('Нет связи с сайтом. Проверь интернет')}return r};
async function spotify(url){let id=spId(url);if(!id){const r=await get(url);id=spId(r.url)||/open\.spotify\.com\/track\/([A-Za-z0-9]{22})/.exec(await r.text())?.[1];if(!id)throw new Error('Не удалось открыть короткую ссылку Spotify. Скопируй полную ссылку на трек')}
  const r=await get('https://open.spotify.com/embed/track/'+id),t=await r.text();let e;try{e=JSON.parse(/<script id="__NEXT_DATA__"[^>]*>([^<]*)/.exec(t)[1]).props.pageProps.state.data.entity}catch{}
  if(!e?.name||!e.artists?.length)throw new Error('Spotify не нашёл трек по этой ссылке');return{title:e.name,artist:e.artists.map(a=>a.name).join(', '),artists:e.artists.map(a=>a.name),dur:e.duration/1000,cover:e.visualIdentity?.image?.find(i=>i.maxHeight===300)?.url}}
// what the link points to, for the card in the window
const known=new Map();
export async function songInfo(link){const url=checkLink(link);if(known.has(url))return known.get(url);const h=new URL(url).hostname;let o;
  if(/spotify/.test(h)){const s=await spotify(url);o={site:'Spotify',title:s.title,artist:s.artist,dur:s.dur,cover:s.cover}}
  else{const sc=/soundcloud/.test(h);let full=url;if(h==='on.soundcloud.com'){const f=new URL((await get(url)).url);if(/(^|\.)soundcloud\.com$/.test(f.hostname))full=f.origin+f.pathname}const r=await get((sc?'https://soundcloud.com/oembed?format=json&url=':'https://www.youtube.com/oembed?format=json&url=')+encodeURIComponent(full));if(!r.ok)throw new Error('По этой ссылке ничего нет');const j=await r.json();o={site:sc?'SoundCloud':'YouTube',title:sc?String(j.title).replace(new RegExp(' by '+String(j.author_name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$'),''):j.title,artist:j.author_name,cover:j.thumbnail_url}}
  if(!/^https:\/\//.test(o.cover||''))o.cover=null;if(known.size>50)known.clear();known.set(url,o);return o}
const norm=s=>String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const OTHER=/\b(remix|sped|speed|slowed|reverb|nightcore|cover|karaoke|live|instrumental|reaction|8d|mashup|bass boosted|1 hour|phonk version)\b|ремикс|кавер|караоке|реакци|минус|ускорен|замедлен|speed ?up|концерт/i;
// pick the same recording: title and artist must match, the length within 4 s, no remixes
export function match(s,list){const bare=norm(s.title.replace(/[([](feat|ft|with)\b[^)\]]*[)\]]/gi,'').replace(/\s-\s.*(remaster|version|edit).*/i,''))||norm(s.title),own=OTHER.test(s.title);
  return list.map(x=>{const t=norm(x.title),all=t+' '+norm(x.by),d=Math.abs(x.dur-s.dur);if(!(d<=4)||!(' '+t+' ').includes(' '+bare+' ')||!s.artists.some(a=>all.includes(norm(a)))||(!own&&OTHER.test(x.title)))return null;
    return{...x,rank:d+(s.artists.some(a=>norm(x.by).includes(norm(a)))?0:1.5)+(/клип|video|clip/i.test(x.title)?1:0)}}).filter(Boolean).sort((a,b)=>a.rank-b.rank)}
async function findSame(s){const q=(s.artists[0]+' '+s.title).slice(0,150),list=[];let err='';
  await Promise.all(['ytsearch10:'+q,'scsearch6:'+q].map(async k=>{const r=await dl(['--flat-playlist','--print','%(.{title,duration,channel,uploader,url,webpage_url})j','--',k],l=>{try{const j=JSON.parse(l);if(j.duration)list.push({url:j.webpage_url||j.url,dur:j.duration,title:j.title||'',by:[j.channel,j.uploader].filter(Boolean).join(' ')})}catch{}},60000);if(r.code)err=r.err}));
  if(!list.length&&err)throw new Error(why(err));return match(s,list).filter(x=>{try{checkLink(x.url);return true}catch{return /^https:\/\/api\.soundcloud\.com\//.test(x.url)}})}
async function load(url,dir,name,log){let f='',out='';const r=await dl(['--no-playlist','--playlist-items','1','--windows-filenames','--no-mtime','--retries','3','--match-filters','!is_live & duration<=?900','--max-filesize','300M','-f','bestaudio/best','-x','--audio-format','wav','-o',path.join(dir,(name?name.replace(/%/g,'%%'):'%(title).100B')+'.%(ext)s'),'--newline','--progress','--progress-template','download:PCT %(progress._percent_str)s','--print','after_move:FILE %(filepath)s','--',url],
    l=>{const q=/PCT\s+([\d.]+)%/.exec(l);if(q)log(+q[1]/100);if(l.startsWith('FILE '))f=l.slice(5).trim();else out+=l+'\n'},240000);
  if(r.code===0&&f&&fs.existsSync(f))return f;throw new Error(why(r.err||out||'неизвестная ошибка'))}
export async function getSong(link,dir,log=()=>{}){const url=checkLink(link),read=()=>{try{return JSON.parse(fs.readFileSync(INDEX,'utf8'))}catch{return{}}};
  const o=read()[url],old=o&&path.join(dir,path.basename(o));if(old&&fs.existsSync(old))return old;fs.mkdirSync(dir,{recursive:true});let file;
  if(/spotify/.test(new URL(url).hostname)){const s=await spotify(url),c=await findSame(s);if(!c.length)throw new Error(`Не нашёл «${s.artist} — ${s.title}» на YouTube и SoundCloud. Вставь ссылку на эту песню оттуда`);
    const name=(s.artist+' - '+s.title).replace(/[<>:"/\\|?*\x00-\x1f]/g,'').slice(0,90).replace(/[. ]+$/,'')||'spotify';let last;for(const x of c.slice(0,3))try{file=await load(x.url,dir,name,log);break}catch(e){last=e}if(!file)throw last}
  else file=await load(url,dir,null,log);
  const idx=read();idx[url]=path.basename(file);fs.writeFileSync(INDEX,JSON.stringify(idx));return file}
