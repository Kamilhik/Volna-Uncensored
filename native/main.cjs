'use strict';
const {app,ipcMain,BrowserWindow,nativeTheme}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const{lockDarkTheme}=require('./theme.cjs');
let catalogue;
let rpc,rpcSettings,rpcWindow;
const DISCORD_APPLICATION_ID='1578668062725382175';
const trusted=event=>{const url=new URL(event.senderFrame.url);if(event.senderFrame!==event.sender.mainFrame||url.protocol!=='music-application:'||url.hostname!=='desktop')throw Error('Unknown Volna renderer');};
function showRpcSettings(contents){if(rpcWindow&&!rpcWindow.isDestroyed()){rpcWindow.show();return;}rpcWindow=new BrowserWindow({width:540,height:430,resizable:false,title:'Discord RPC · Volna',parent:BrowserWindow.fromWebContents(contents),modal:true,autoHideMenuBar:true,webPreferences:{preload:path.join(app.getAppPath(),'volna/rpc-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});rpcWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));void rpcWindow.loadFile(path.join(app.getAppPath(),'volna/rpc-settings.html'));rpcWindow.on('closed',()=>{rpcWindow=null;});}
function audioHeaders(headers,details){
 let url;try{url=new URL(details.url);}catch{return null;}
 if(url.protocol!=='https:'||url.hostname!=='raw.githubusercontent.com')return null;
 const trusted=['/Kamilhik/Volna-Uncensored-Data/','/fcensor-data/','/Hazzz895/FckCensorData/'];
 if(!trusted.some(prefix=>url.pathname.startsWith(prefix)))return null;
 const result={...headers};for(const key of Object.keys(result))if(/^access-control-allow-(?:origin|credentials)$/i.test(key))delete result[key];
 result['access-control-allow-origin']=['music-application://desktop'];result['access-control-allow-credentials']=['true'];
 return result;
}
function install(){
 lockDarkTheme(nativeTheme);
 const root=path.join(app.getAppPath(),'volna');
 const settingsPath=path.join(app.getPath('userData'),'volna-discord.json');
 rpcSettings={enabled:true};try{const saved=JSON.parse(fs.readFileSync(settingsPath,'utf8'));if(typeof saved.enabled==='boolean')rpcSettings={enabled:saved.enabled};}catch{}
 const {DiscordPresence}=require('./discord.cjs');rpc=new DiscordPresence();rpc.configure({...rpcSettings,clientId:DISCORD_APPLICATION_ID});app.on('before-quit',()=>rpc.stop());
 ipcMain.handle('volna:rpc-update',(event,value)=>{trusted(event);rpc.update(value);});
 ipcMain.handle('volna:rpc-open',event=>{trusted(event);showRpcSettings(event.sender);});
 const settingsEvent=event=>{if(!rpcWindow||event.sender!==rpcWindow.webContents||event.senderFrame!==event.sender.mainFrame)throw Error('Unknown settings renderer');};
 ipcMain.handle('volna:rpc-settings-get',event=>{settingsEvent(event);return{...rpcSettings,status:rpc.status};});
 ipcMain.handle('volna:rpc-settings-set',(event,value)=>{settingsEvent(event);if(typeof value?.enabled!=='boolean')throw Error('Invalid RPC settings');rpcSettings={enabled:value.enabled};fs.mkdirSync(path.dirname(settingsPath),{recursive:true});fs.writeFileSync(settingsPath,JSON.stringify(rpcSettings,null,2));rpc.configure({...rpcSettings,clientId:DISCORD_APPLICATION_ID});return{...rpcSettings,status:rpc.status};});
 app.on('web-contents-created',(_event,contents)=>contents.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.control&&input.shift&&input.key.toLowerCase()==='d'){try{trusted({sender:contents,senderFrame:contents.mainFrame});event.preventDefault();showRpcSettings(contents);}catch{}}}));
 catalogue=JSON.parse(fs.readFileSync(path.join(root,'catalogue.json'),'utf8'));
 ipcMain.handle('volna:catalogue',event=>{
  trusted(event);
  return catalogue;
 });
 // Refresh metadata from the fork without overwriting the bundled fallback.
 void fetch('https://raw.githubusercontent.com/Kamilhik/Volna-Uncensored-Data/main/list_v2.json',{signal:AbortSignal.timeout(10000)}).then(async response=>{
  if(!response.ok)return;const next=await response.json();if(next.volna&&Array.isArray(next.sources)&&next.sources.every(source=>source.tracks&&source.tracksStorages))catalogue=next;
 }).catch(()=>{});
}
async function prepare(){
 const marker=path.join(app.getPath('userData'),'volna-native-revision'),revision=require('../package.json').volna.revision;
 let previous;try{previous=fs.readFileSync(marker,'utf8');}catch{}
 if(previous!==revision){await require('electron').session.defaultSession.clearCache();fs.mkdirSync(path.dirname(marker),{recursive:true});fs.writeFileSync(marker,revision);}
}
module.exports={audioHeaders,install,prepare};
