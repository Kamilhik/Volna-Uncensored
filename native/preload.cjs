
// Added to the official preload; the existing Yandex bridges remain untouched.
if(window===window.top&&window.location.protocol==='music-application:'&&window.location.hostname==='desktop'){
 require('electron').contextBridge.exposeInMainWorld('volnaNative',Object.freeze({
  catalogue:()=>require('electron').ipcRenderer.invoke('volna:catalogue'),
  rpcUpdate:value=>require('electron').ipcRenderer.invoke('volna:rpc-update',value),
  rpcOpen:()=>require('electron').ipcRenderer.invoke('volna:rpc-open'),
 }));
}
