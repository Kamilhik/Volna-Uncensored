import {pickArtwork,trackCover} from './cover.cjs';

let position=null;
const media=navigator.mediaSession;
const covers=new WeakMap();
export function rememberRpcCover(metadata,entity){
 const cover=trackCover(entity);
 if(metadata&&cover)covers.set(metadata,cover);
}
if(media?.setPositionState){const original=media.setPositionState.bind(media);media.setPositionState=function(value){const result=original(value);position=value?{...value,at:Date.now()}:null;return result;};}
function update(){
 const metadata=media?.metadata,playing=media?.playbackState==='playing';
 const elapsed=position&&playing?(Date.now()-position.at)/1000:0;
 void window.volnaNative.rpcUpdate(metadata?{title:metadata.title,artist:metadata.artist,album:metadata.album,cover:pickArtwork(metadata.artwork,covers.get(metadata)),playing,duration:position?.duration,position:position?Math.min(position.duration,position.position+elapsed*(position.playbackRate??1)):undefined}:null).catch(()=>{});
 const existing=document.getElementById('volna-discord-settings');
 if(!location.pathname.includes('settings')){existing?.remove();return;}
 if(existing)return;const target=document.querySelector('main,[role="main"]');if(!target)return;
 const button=document.createElement('button');button.id='volna-discord-settings';button.textContent='Discord RPC · Volna';button.style.cssText='display:block;margin:20px;padding:12px 20px;border:1px solid #555;border-radius:12px;background:#222;color:#fff;font:inherit;cursor:pointer';button.addEventListener('click',()=>void window.volnaNative.rpcOpen());target.append(button);
}
setInterval(update,2000);window.addEventListener('pagehide',()=>void window.volnaNative.rpcUpdate(null));
