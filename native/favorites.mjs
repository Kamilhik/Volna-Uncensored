import {identifier} from './catalogue.mjs';
export function createLocalFavorites(storage,catalogue){
 const key=uid=>'volna-local-likes-v1:'+String(uid);
 function read(uid){try{return [...new Set(JSON.parse(storage.getItem(key(uid))??'[]').map(identifier).filter(catalogue.local))];}catch{return [];}}
 function set(uid,id,liked){id=identifier(id);if(!catalogue.local(id))throw Error('Not a local recording');const ids=new Set(read(uid));if(liked)ids.add(id);else ids.delete(id);storage.setItem(key(uid),JSON.stringify([...ids]));return [...ids];}
 function playlist(uid,response,rich,request={}){
  if(!response||!Array.isArray(response.tracks))return response;
  const ids=read(uid),original=response.tracks,base=original.filter(ref=>!catalogue.local(ref.track?.id??ref.id));
  const additions=Number(request.page||0)===0?[...ids].reverse().map(id=>({id,albumId:String(catalogue.track(id).albums?.[0]?.id??''),timestamp:new Date().toISOString(),...(rich?{track:catalogue.track(id)}:{})})):[];
  return {...response,tracks:[...additions,...base],trackCount:Math.max(base.length,Number(response.trackCount??original.length)-(original.length-base.length))+ids.length};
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
    result={...response,__volnaLocalLikesBaseCount:count,tracks:[...ids.slice().reverse().map(id=>catalogue.track(id)),...base].slice(0,8),summary:{...response.summary,count:count+ids.length},playlist:{...response.playlist,trackCount:count+ids.length}};
   }
  }
  // Skeletons can include this same payload inline, including inside cached tabs.
  return Object.fromEntries(Object.entries(result).map(([key,value])=>[key,value&&typeof value==='object'?collection(value,depth+1):value]));
 }
 return{read,set,playlist,collection};
}
