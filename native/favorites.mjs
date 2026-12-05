import {identifier} from './catalogue.mjs';
export function createLocalFavorites(storage,catalogue,{now=Date.now}={}){
 const key=uid=>'volna-local-likes-v1:'+String(uid);
 const timesKey=uid=>'volna-like-times-v1:'+String(uid);
 function times(uid){try{return JSON.parse(storage.getItem(timesKey(uid))??'{}');}catch{return {};}}
 function timestamp(value){const time=typeof value==='number'?value:Date.parse(value);return Number.isFinite(time)&&time>0?time:0;}
 function ordered(uid,ordinary,local,idOf){
  const dates=times(uid),observed=now()-1;
  ordinary.forEach((value,index)=>{const id=idOf(value),date=timestamp(value.timestamp??value.likedAt??value.volnaLikedAt);if(date)dates[id]=date;else if(!dates[id])dates[id]=observed-index;});
  storage.setItem(timesKey(uid),JSON.stringify(dates));
  return [...ordinary,...local].sort((a,b)=>(dates[idOf(b)]??0)-(dates[idOf(a)]??0));
 }
 function read(uid){try{return [...new Set(JSON.parse(storage.getItem(key(uid))??'[]').map(identifier).filter(catalogue.local))];}catch{return [];}}
 function recordNative(uid,id,liked){const dates=times(uid);id=identifier(id);if(liked)dates[id]=now();else delete dates[id];storage.setItem(timesKey(uid),JSON.stringify(dates));}
 function set(uid,id,liked){id=identifier(id);if(!catalogue.local(id))throw Error('Not a local recording');const ids=new Set(read(uid)),dates=times(uid);if(liked){if(!ids.has(id))dates[id]=now();ids.add(id);}else{ids.delete(id);delete dates[id];}storage.setItem(timesKey(uid),JSON.stringify(dates));storage.setItem(key(uid),JSON.stringify([...ids]));return [...ids];}
 function syncMap(uid,map,likedValue){
  if(uid===undefined||uid===null||!map)return;
  // Run inside the native store's action, after a server sync has replaced it.
  // The server revision and all ordinary entries retain their original values.
  for(const id of [...map.keys()])if(catalogue.local(id))map.delete(id);
  for(const id of read(uid))map.set(id,likedValue);
 }
 function playlist(uid,response,rich,request={}){
  if(!response||!Array.isArray(response.tracks))return response;
  const ids=read(uid),original=response.tracks,base=original.filter(ref=>!catalogue.local(ref.track?.id??ref.id));
  const dates=times(uid),additions=Number(request.page||0)===0?[...ids].reverse().map(id=>({id,albumId:String(catalogue.track(id).albums?.[0]?.id??''),timestamp:new Date(dates[id]??0).toISOString(),...(rich?{track:catalogue.track(id)}:{})})):[];
  return {...response,tracks:ordered(uid,base,additions,ref=>identifier(ref.track??ref)),trackCount:Math.max(base.length,Number(response.trackCount??original.length)-(original.length-base.length))+ids.length};
 }
 function collection(response,depth=0){
  if(!response||typeof response!=='object'||depth>14)return response;
  if(Array.isArray(response))return response.map(value=>collection(value,depth+1));
  let result=response;
  if(String(response.playlist?.kind)==='3'&&Array.isArray(response.tracks)&&response.summary){
   const uid=response.playlist.uid??response.playlist.owner?.uid;
   if(uid!==undefined&&uid!==null){
    const ids=read(uid),base=response.tracks.filter(track=>!catalogue.local(identifier(track)));
    const count=Math.max(0,Number(response.__volnaLocalLikesBaseCount??response.summary.count??response.playlist.trackCount??base.length)||0);
    result={...response,__volnaLocalLikesBaseCount:count,tracks:ordered(uid,base,ids.slice().reverse().map(id=>catalogue.track(id)),identifier).slice(0,8),summary:{...response.summary,count:count+ids.length},playlist:{...response.playlist,trackCount:count+ids.length}};
   }
  }
  // Skeletons can include this same payload inline, including inside cached tabs.
  return Object.fromEntries(Object.entries(result).map(([key,value])=>[key,value&&typeof value==='object'?collection(value,depth+1):value]));
 }
 return{read,set,playlist,collection,syncMap,recordNative};
}
