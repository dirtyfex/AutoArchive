const {contextBridge:c,ipcRenderer:i,webUtils:w}=require('electron');
c.exposeInMainWorld('shell',{onState:f=>i.on('state',(_,s)=>f(s)),ready:()=>i.send('splash-ready'),finished:()=>i.send('splash-finished'),quit:()=>i.send('quit'),pick:()=>i.invoke('pick'),pickDir:at=>i.invoke('pickDir',at),pathOf:f=>w.getPathForFile(f),folder:()=>i.send('folder')});
