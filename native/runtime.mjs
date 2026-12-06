import {createCatalogue,identifier} from './catalogue.mjs';
import {createLocalFavorites} from './favorites.mjs';
import {rememberRpcCover} from './rpc-renderer.mjs';
const ready=window.volnaNative.catalogue().then(createCatalogue);
let localFavorites;
const favorites=ready.then(c=>(localFavorites=createLocalFavorites(window.localStorage,c)));
const artistId=request=>identifier(request?.artistId??request?.source?.uri?.match(/\/artists\/(\d+)/)?.[1]);
function skeleton(id,tracks,albums){const block=(type,title,uri,count)=>({id:type.toLowerCase(),type,data:{title,showPolicy:'SHOW_AND_LOAD',source:{uri,count,countWeb:Math.min(count,8)},viewAllAction:{weblink:`/artist/${id}/${type==='ARTIST_ALBUMS'?'albums':'tracks'}`,deeplink:`yandexmusic://artist/${id}/all/${type==='ARTIST_ALBUMS'?'albums':'tracks'}`}}});return{id:'artist_web',title:'Артист',blocks:[{id:'tabs',type:'TABS',data:{selectedTabIndex:0,tabs:[{id:'artist_web',title:'Артист',blocks:[{id:'popular',type:'ARTIST_POPULAR_TRACKS_AND_RELEASES',data:{blocks:[block('ARTIST_POPULAR_TRACKS','Популярные треки',`/artists/${id}/tracks`,tracks)]}},block('ARTIST_ALBUMS','Популярные альбомы',`/artists/${id}/blocks/artist-albums`,albums)]}]}}]};}
async function resource(kind,method,args,original,receiver,ok){
 const c=await ready,request=args[0]??{},invoke=next=>original(next??request,...args.slice(1));
 if(kind==='collection')await favorites;
 if(kind==='users'&&['likeTrack','unlikeTrack'].includes(method)&&c.local(request.entityId)){
  (await favorites).set(request.userId,request.entityId,method==='likeTrack');return ok;
 }
 if(kind==='tracks'){
  if(['getTracksMeta','getTracksBatch'].includes(method)&&Array.isArray(request.trackIds)){
   const real=request.trackIds.filter(id=>!c.local(id)),native=real.length?await invoke({...request,trackIds:real}):[];
   const byId=new Map((Array.isArray(native)?native:[]).map(track=>[identifier(track),track]));
   return c.restore(request.trackIds.flatMap(id=>c.local(id)?[c.track(id)]:byId.has(identifier(id))?[byId.get(identifier(id))]:[]));
  }
  if(c.local(request.trackId)){
   const track=c.track(request.trackId);if(method==='getTrack')return track;
   const data={track,similarTracks:[]};return method.endsWith('WithEtag')?{notModified:false,etag:`"volna-${track.id}"`,data}:data;
  }
 }
 if(kind==='albums'){
  if(method==='getAlbums'&&Array.isArray(request.albumIds)){
   const real=request.albumIds.filter(id=>!c.albums.has(identifier(id))),native=real.length?await invoke({...request,albumIds:real}):[];
   const byId=new Map((Array.isArray(native)?native:[]).map(a=>[identifier(a),a]));return c.restore(request.albumIds.flatMap(id=>c.albums.has(identifier(id))?[c.album(id)]:byId.has(identifier(id))?[byId.get(identifier(id))]:[]));
  }
  const album=c.album(request.albumId,method==='getAlbumWithRichTracks');
  if(album)return method.endsWith('WithEtag')?{notModified:false,etag:`"volna-${album.id}"`,data:album}:album;
 }
 const id=artistId(request);
 if((kind==='artists'||kind==='landing')&&c.artists.has(id)){
  const artist=c.artist(c.artists.get(id)),tracks=c.artistTracks(id),albums=c.artistAlbums(id);
  if(kind==='landing'&&method==='getBlock'){
   if(request.type==='ARTIST_POPULAR_TRACKS'){const page=c.page(tracks,request);return{tracks:page.items,pager:page.pager};}
   if(request.type==='ARTIST_ALBUMS')return{items:albums.map(album=>({type:'album_item',data:{album,artists:album.artists??[],releaseDate:album.releaseDate}}))};
  }
  if(method==='getInfo')return{artist,covers:artist.cover?[artist.cover]:[],stats:{}};
  if(method==='getBriefInfo')return{artist,popularTracks:tracks.slice(0,10),albums};
  if(method==='getSkeleton')return skeleton(id,tracks.length,albums.length);
  if(method==='getArtistTrackIds')return tracks.map(track=>String(track.id));
  if(method==='getArtistTracks'){const page=c.page(tracks,request);return{tracks:page.items,pager:page.pager};}
  if(['getDirectAlbums','getSafeDirectAlbums','getDiscographyAlbums','getAlsoAlbums'].includes(method)){const page=c.page(method==='getAlsoAlbums'?[]:albums,request);return{albums:page.items,pager:page.pager};}
  if(method==='getFamiliarYou')return{wave:{tracks:[]},collection:{tracks:[],albums:[]}};
 }
 const response=await original(...args);
 if(kind==='users'&&['likeTrack','unlikeTrack'].includes(method))(await favorites).recordNative(request.userId,request.entityId,method==='likeTrack');
 if(kind==='landing'&&['getSkeleton','getBlock'].includes(method))return c.restore((await favorites).collection(response));
 if(kind==='playlist'&&method==='getPlaylist'&&String(response?.kind)==='3'){
  console.info(`[Volna Native] favorites playlist saved=${(await favorites).read(response.uid??response.owner?.uid).length} tracks=${response.tracks?.length??0}`);
  return c.restore((await favorites).playlist(response.uid??response.owner?.uid,response,request.richTracks===true,request));
 }
 if(kind==='users'&&method.startsWith('getPlaylist')&&String(request.playlistKind)==='3'){
  const refs=response?.tracks??[];
  const own=refs.filter(ref=>c.local(ref.track?.id??ref.id));
  console.info(`[Volna Native] likes method=${method} count=${refs.length} restored=${own.length}`);
  return c.restore((await favorites).playlist(request.userId,response,method==='getPlaylistWithRichTracks',request));
 }
 return kind==='search'?c.search(response,request):c.restore(response);
}
async function fileInfo(_player,args,original){const c=await ready,id=identifier(args[0]?.entity?.data?.meta?.id),url=c.urls.get(id);return url?{downloadInfo:{trackId:id,urls:[url],volnaReplacement:true}}:original(...args);}
async function batch(player,args,original){const c=await ready,request=args[0],items=request?.entities;if(!Array.isArray(items))return original(...args);const isLocal=entity=>c.urls.has(identifier(entity?.data?.meta?.id)),own=items.filter(isLocal);if(!own.length)return original(...args);const result=new Map();for(const entity of own){const source=await player.getMediaSource({entity});result.set(identifier(entity.data.meta.id),source.data);}const remaining=items.filter(entity=>!isLocal(entity));if(remaining.length)for(const value of await original({...request,entities:remaining},...args.slice(1)))result.set(identifier(value.trackId),value);return items.flatMap(entity=>{const value=result.get(identifier(entity.data.meta.id));return value?[value]:[];});}
Object.defineProperty(window,'__VOLNA__',{value:Object.freeze({resource,fileInfo,batch,rememberRpcCover,ready,syncLikesMap:(map,uid,likedValue)=>{localFavorites?.syncMap(uid,map,likedValue);console.info(`[Volna Native] favorites state saved=${localFavorites?.read(uid).length??0} tracks=${map?.size??0}`);}}),writable:false});
ready.then(c=>console.info(`[Volna Native] ready tracks=${c.urls.size} artists=${c.artists.size} albums=${c.albums.size}`)).catch(()=>console.error('[Volna Native] catalogue failed'));
