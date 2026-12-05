const RKN=['65256e7f0ec8594f3459e3fa','66aa55afdc3a4f20f02c2f0c'];
export const identifier=value=>String(value?.id??value??'').split(':')[0];
export function normalize(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).map(term=>['фейс','фэйс','facr'].includes(term)?'face':term).join(' ');}
const copy=value=>structuredClone(value);
function notices(values){if(!Array.isArray(values))return values;const result=values.filter(value=>!RKN.some(code=>String(value).includes(code)));return result.some(value=>String(value).startsWith('modal:'))?result:result.filter(value=>value!=='modal');}
export function createCatalogue(list){
 const tracks=new Map(),albums=new Map(),artists=new Map(),urls=new Map(),albumTracks=new Map();
 const popularity=list.volna?.popularity??{};
 for(const source of list.sources??[]){
  for(const[id,value]of Object.entries(source.tracks??{}))if(!tracks.has(id))tracks.set(id,value);
  for(const[id,value]of Object.entries(source.albums??{}))if(!albums.has(id))albums.set(id,value);
  for(const[id,value]of Object.entries(source.artists??{}))if(!artists.has(id))artists.set(id,value);
  for(const storage of source.tracksStorages??[]){
   const resolve=value=>typeof value==='number'||!String(value).includes('://')?storage.urlTemplate?.replace('%%',String(value)):value;
   for(const[id,value]of Object.entries(storage.tracks??{})){const url=resolve(value&&typeof value==='object'?value.url:value);if(url&&!urls.has(id))urls.set(id,url);}
   for(const item of storage.trackIds??[]){const id=identifier(item);if(!urls.has(id)&&storage.urlTemplate)urls.set(id,storage.urlTemplate.replace('%%',id));}
  }
 }
 for(const track of tracks.values())for(const album of track.albums??[]){const id=identifier(album);const ids=albumTracks.get(id)??new Set();ids.add(identifier(track));albumTracks.set(id,ids);}
 for(const[id,values]of Object.entries(list.volna?.restoredAlbums??{}))albumTracks.set(id,new Set(values));
 const local=id=>{const value=tracks.get(identifier(id));return /^[56]\d{14}$/.test(identifier(id))&&value&&Array.isArray(value.artists)&&value.artists.length>0;};
 const score=id=>Number(popularity[identifier(id)]?.playbackCount??popularity[identifier(id)]??0)||0;
 const compare=(a,b)=>score(b)-score(a)||normalize(a.title).localeCompare(normalize(b.title),'ru')||identifier(a).localeCompare(identifier(b));
 function artist(value){const id=identifier(value);return artists.has(id)?{...copy(value&&typeof value==='object'?value:{}),...copy(artists.get(id)),id:Number(id)}:value;}
 function track(id,base){id=identifier(id);const patch=tracks.get(id);const value={...(base?copy(base):{}),...(patch?copy(patch):{}),id:Number(id),realId:String(patch?.realId??id)};if(urls.has(id)){value.available=true;value.error=null;value.disclaimers=notices(value.disclaimers);}value.artists=(value.artists??[]).map(artist);value.albums=(value.albums??[]).map(a=>{const result={...a,id:Number(a.id)};if(albums.has(String(a.id))){const {volumes,...metadata}=copy(albums.get(String(a.id)));Object.assign(result,metadata,{id:Number(a.id)});}if(urls.has(id))result.disclaimers=notices(result.disclaimers);return result;});return value;}
 function album(id,rich=false){id=identifier(id);if(!albums.has(id))return null;const value={...copy(albums.get(id)),id:Number(id),available:true};value.artists=(value.artists??[]).map(artist);value.volumes=(value.volumes??[]).map(volume=>volume.map(item=>rich?track(identifier(item)):({id:Number(identifier(item)),...(item.trackPosition?{trackPosition:item.trackPosition}:{})})));value.disclaimers=notices(value.disclaimers);return value;}
 function restore(value,depth=0){
  if(!value||typeof value!=='object'||depth>10)return value;
  if(Array.isArray(value))return value.map(item=>restore(item,depth+1));
  let result={...value},id=identifier(value);
  if(id&&('durationMs'in value||Array.isArray(value.albums))&&urls.has(id))result=track(id,result);
  else if(id&&('trackCount'in value||'volumes'in value)){
   const refs=value.volumes?.flat().map(identifier)??[...(albumTracks.get(id)??[])];
   if(refs.some(id=>urls.has(id))){result.disclaimers=notices(value.disclaimers);if(refs.length&&refs.every(id=>urls.has(id))&&(!value.trackCount||refs.length>=value.trackCount))result.available=true;}
  }
  for(const[key,item]of Object.entries(result))if(item&&typeof item==='object'&&key!=='__fckCensor')result[key]=restore(item,depth+1);
  return result;
 }
 function artistTracks(id){return[...tracks.values()].filter(t=>local(t.id)&&t.artists?.some(a=>identifier(a)===identifier(id))).sort(compare).map(t=>track(t.id));}
 function artistAlbums(id){return[...albums.values()].filter(a=>a.artists?.some(v=>identifier(v)===identifier(id))).sort((a,b)=>Math.max(0,...(b.volumes??[]).flat().map(score))-Math.max(0,...(a.volumes??[]).flat().map(score))).map(a=>album(a.id));}
 const pager=(request,total)=>({page:Math.max(0,Number(request?.page)||0),per:Math.max(1,Number(request?.pageSize??request?.per)||total||1),total});
 function page(items,request){const p=pager(request,items.length);return{items:items.slice(p.page*p.per,(p.page+1)*p.per),pager:p};}
 function search(response,request){
  const query=normalize(request?.text??response?.text);if(query.length<2)return response;
  const filter=String(request?.filter??(Array.isArray(request?.type)?'all':request?.type)??'all');
  const result={...response},terms=query.split(' '),p=Math.max(0,Number(request.page)||0),size=Math.min(100,Math.max(1,Number(request.pageSize)||36));
  const matching=value=>terms.every(term=>normalize([value.title,value.name,...(value.artists??[]).map(a=>a.name)].join(' ')).includes(term));
  let own=[];
  if(['all','track','tracks'].includes(filter))own=[...tracks.values()].filter(t=>local(t.id)&&matching(t)).sort(compare).map(t=>({type:'track',track:track(t.id)}));
  else if(['album','albums'].includes(filter))own=[...albums.values()].filter(matching).map(a=>({type:'album',album:album(a.id)}));
  else if(['artist','artists'].includes(filter))own=[...artists.values()].filter(matching).map(a=>({type:'artist',artist:artist(a)}));
  const additions=own.slice(p*size,(p+1)*size),existing=Array.isArray(result.results)?result.results:[];
  const keys=new Set(additions.map(row=>row.type+':'+identifier(row[row.type])));
  result.results=[...additions,...existing.filter(row=>!keys.has(row.type+':'+identifier(row[row.type])))];
  if(own.length)result.lastPage=result.lastPage!==false&&(p+1)*size>=own.length;
  if(query==='face'&&filter==='all'&&!p&&artists.has('5330511')&&request.withBestResults!==false){const original=Array.isArray(result.bestResults)?result.bestResults:[];result.bestResults=[{type:'best_result_artist',best_result_artist:{artist:artist(artists.get('5330511'))}},...original.filter(row=>normalize(row.best_result_artist?.artist?.name)!=='face')];}
  return restore(result);
 }
 return{tracks,albums,artists,urls,local,score,compare,track,album,artist,restore,artistTracks,artistAlbums,page,search};
}

