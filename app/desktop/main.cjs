// AutoArchive as a program of its own: loading screen, window, tray. The work itself is done by ../server.mjs in a separate process.
const {app,BrowserWindow,Tray,Menu,Notification,dialog,shell,ipcMain,nativeTheme,nativeImage,utilityProcess,screen}=require('electron');
const fs=require('fs'),path=require('path'),net=require('net'),{execFileSync}=require('child_process');
// next to its source (a folder above holds app/server.mjs) the program works in that folder;
// installed on any other computer it brings its own code and FFmpeg and keeps the user's files in Videos/AutoArchive
let ROOT=null;for(let d=app.isPackaged?path.dirname(process.execPath):__dirname;;d=path.dirname(d)){if(fs.existsSync(path.join(d,'app','server.mjs'))){ROOT=d;break}if(path.dirname(d)===d)break}
const CORE=path.join(__dirname,'core'),FF=path.join(__dirname,'ffmpeg'),env={};let CODE;
if(ROOT){CODE=path.join(ROOT,'app');app.setPath('userData',path.join(CODE,'window'))}
else if(fs.existsSync(path.join(CORE,'server.mjs'))){CODE=CORE;const H=process.env.AA_HOME;if(H)app.setPath('userData',path.join(H,'window'));ROOT=path.join(H||app.getPath('videos'),'AutoArchive');Object.assign(env,{AA_ROOT:ROOT,AA_CACHE:path.join(H||process.env.LOCALAPPDATA||app.getPath('userData'),'AutoArchive'+(H?'-data':''),'cache'),AA_NODE:process.execPath})}
env.AA_SOFTVK=path.join(path.dirname(process.execPath),'vk_swiftshader_icd.json');if(fs.existsSync(path.join(FF,'ffmpeg.exe')))process.env.PATH=FF+';'+(process.env.PATH||'');
const prepare=()=>{if(CODE!==CORE)return;fs.mkdirSync(env.AA_CACHE,{recursive:true});for(const d of['music','logo'])fs.mkdirSync(path.join(ROOT,d),{recursive:true});};
app.setAppUserModelId(process.execPath);nativeTheme.themeSource='dark';
const icon=path.join(__dirname,'icon.ico'),wait=ms=>new Promise(r=>setTimeout(r,ms));
let splash,win,tray,srv,port,url,job={},quitting=false,shown=false,told=false;
const say=(p,text,error)=>splash&&!splash.isDestroyed()&&splash.webContents.send('state',{p,text,error});
// only looked up, not started: starting a file this big holds the window still for a second and more
const found=c=>(process.env.PATH||'').split(';').some(d=>{try{return !!d&&fs.existsSync(path.join(d.replace(/"/g,''),c+'.exe'))}catch{return false}});
const free=p=>new Promise(r=>{const s=net.createServer();s.once('error',()=>r(false));s.listen(p,'127.0.0.1',()=>s.close(()=>r(true)))});
const get=async(q,ms=20000)=>{const r=await fetch(url+q,{signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error(q+' '+r.status);return r};
function serve(){let err='';const s=utilityProcess.fork(path.join(CODE,'server.mjs'),[],{env:{...process.env,...env,PORT:String(port),NO_OPEN:'1'},cwd:ROOT,stdio:'pipe',serviceName:'AutoArchive'});srv=s;s.stderr.on('data',d=>err=(err+d).slice(-600));s.stdout.on('data',()=>{});
  s.on('exit',()=>{if(quitting||srv!==s)return;srv=null;job={};if(!shown)return say(null,'Не удалось запустить программу. '+err.trim().split('\n').at(-1),true);dialog.showMessageBoxSync({type:'error',title:'AutoArchive',message:'Программа неожиданно остановилась',detail:'Сейчас она запустится снова. Если делался архив, его нужно начать заново.',buttons:['Хорошо']});serve()});return s}
const stopServer=()=>{const pid=srv?.pid;srv=null;if(pid)try{execFileSync('taskkill',['/PID',String(pid),'/T','/F'],{windowsHide:true,stdio:'ignore'})}catch{}};
function show(){if(!shown)return splash?.focus();if(win.isMinimized())win.restore();win.show();win.focus()}
function quit(){if(quitting)return;if(job.state==='run'&&shown){const k=dialog.showMessageBoxSync({type:'question',title:'AutoArchive',message:'Архив ещё делается',detail:'Если выйти сейчас, он не сохранится.',buttons:['Продолжить делать','Выйти'],defaultId:0,cancelId:0,noLink:true});if(k!==1)return}quitting=true;app.quit()}
const folder=async()=>{try{const d=(await (await get('/api/files',5000)).json()).out.dir,e=await shell.openPath(d);if(e)dialog.showMessageBox(win,{type:'warning',title:'AutoArchive',message:'Папка с архивами не открылась',detail:d+'\n\nВозможно, диск отключён или папку удалили.',buttons:['Хорошо']})}catch(e){console.error(e)}};
function makeTray(){tray=new Tray(nativeImage.createFromPath(icon));tray.setToolTip('AutoArchive');tray.on('click',show);tray.setContextMenu(Menu.buildFromTemplate([{label:'Открыть AutoArchive',click:show},{label:'Папка с архивами',click:folder},{type:'separator'},{label:'Выход',click:quit}]))}
async function watch(){for(;!quitting;await wait(1000)){let j;try{j=await (await get('/api/status',5000)).json()}catch{continue}if(quitting)return;
  const was=job.state;job=j;if(j.state==='run'){const p=Math.round((j.p||0)*100);win.setProgressBar(Math.max(.01,j.p||0));tray.setToolTip(`AutoArchive: ${p}%`)}
  else if(was==='run'){win.setProgressBar(-1);tray.setToolTip('AutoArchive');if(!win.isFocused()){const n=new Notification({title:j.state==='done'?'Архив готов':'Архив не получился',body:j.state==='done'?(j.song||'Можно смотреть'):'Открой программу, там написана причина',icon:path.join(__dirname,'icon.png')});n.on('click',show);n.show();win.flashFrame(true)}}}}
function makeWindow(){const f=path.join(app.getPath('userData'),'place.json');let b={};try{b=JSON.parse(fs.readFileSync(f))}catch{}const a=screen.getPrimaryDisplay().workArea,seen=b.x!=null&&screen.getAllDisplays().some(({workArea:w})=>b.x+100>w.x&&b.x+100<w.x+w.width&&b.y+20>w.y&&b.y+20<w.y+w.height);
  win=new BrowserWindow({width:Math.min(b.width||1440,a.width),height:Math.min(b.height||920,a.height),...(seen?{x:b.x,y:b.y}:{}),minWidth:420,minHeight:560,show:false,icon,title:'AutoArchive',webPreferences:{preload:path.join(__dirname,'preload.cjs')},backgroundColor:'#0a0c0f',autoHideMenuBar:true});win.setMenu(null);if(b.max)win.once('show',()=>win.maximize());
  win.webContents.setWindowOpenHandler(({url:u})=>{if(/^https?:/.test(u))shell.openExternal(u);return{action:'deny'}});win.webContents.on('will-navigate',(e,u)=>{if(!u.startsWith(url))e.preventDefault()});
  win.on('focus',()=>win.flashFrame(false));
  win.on('close',e=>{try{fs.writeFileSync(f,JSON.stringify({...win.getNormalBounds(),max:win.isMaximized()}))}catch{}if(quitting)return;e.preventDefault();
    // an archive in the making goes on in the tray
    if(job.state==='run'){win.hide();if(!told){told=true;new Notification({title:'Архив делается дальше',body:'Программа осталась в трее, возле часов',icon:path.join(__dirname,'icon.png')}).show()}}else setImmediate(quit)})}
async function start(){
  if(!ROOT)return say(null,'Не хватает файлов программы. Установи её заново.',true);prepare();
  say(8,'Проверяю видеодвижок');if(!found('ffmpeg')||!found('ffprobe'))return say(null,'Не найден FFmpeg. Без него программа не сможет собирать видео.',true);
  say(30,'Запускаю движок');for(port=47810;!await free(port);port++)if(port>47840)return say(null,'Не удалось занять порт для работы.',true);url='http://127.0.0.1:'+port;serve();
  for(let i=0;;i++){try{await get('/api/status',2000);break}catch{if(!srv)return;if(i>80)return say(null,'Движок не отвечает. Закрой программу и открой снова.',true);await wait(150)}}
  say(50,'Ищу твои видео');const l=await (await get('/api/files')).json(),v=l.videos||[];let n=0;await Promise.all(v.slice(0,12).map(async x=>{try{await (await get('/api/thumb?id='+encodeURIComponent(x.id))).arrayBuffer()}catch{}say(50+30*++n/Math.min(12,v.length),`Готовлю видео: ${n} из ${Math.min(12,v.length)}`)}));
  say(84,'Открываю окно');makeWindow();await win.loadURL(url);say(100,'Готово')}
if(!app.requestSingleInstanceLock())app.quit();else{app.on('second-instance',show);
app.on('window-all-closed',()=>{});app.on('before-quit',()=>{quitting=true});app.on('will-quit',()=>{stopServer();tray?.destroy()});
ipcMain.on('folder',folder);ipcMain.handle('pickDir',async(_,at)=>(await dialog.showOpenDialog(win,{title:'Куда сохранять готовые архивы',buttonLabel:'Сохранять сюда',defaultPath:typeof at==='string'?at:undefined,properties:['openDirectory','createDirectory']})).filePaths[0]||null);ipcMain.handle('pick',async()=>(await dialog.showOpenDialog(win,{title:'Выбери записи игры',buttonLabel:'Добавить',properties:['openFile','multiSelections'],filters:[{name:'Видео',extensions:['mp4','mkv','mov','avi']}]})).filePaths);
ipcMain.on('quit',()=>{quitting=true;app.quit()});ipcMain.on('splash-ready',()=>{splash.show();start().catch(e=>{console.error(e);say(null,'Не удалось запустить программу. '+e.message,true)})});
ipcMain.on('splash-finished',()=>{if(shown)return;shown=true;makeTray();win.show();win.focus();splash.destroy();watch()});
app.whenReady().then(()=>{splash=new BrowserWindow({width:428,height:326,frame:false,transparent:true,resizable:false,maximizable:false,show:false,icon,title:'AutoArchive',webPreferences:{preload:path.join(__dirname,'preload.cjs'),backgroundThrottling:false}});splash.on('closed',()=>{splash=null;if(!shown){quitting=true;app.quit()}});splash.loadFile(path.join(__dirname,'splash.html'))})}
