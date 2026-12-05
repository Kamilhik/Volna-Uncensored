import {parse} from '@babel/parser';
const walk=(node,visit)=>{if(!node||typeof node!=='object')return;visit(node);for(const[key,value]of Object.entries(node))if(!['loc','extra','comments'].includes(key)){if(Array.isArray(value))value.forEach(item=>walk(item,visit));else if(value&&typeof value==='object')walk(value,visit);}};
export function patchMain(source){
 const ast=parse(source,{sourceType:'script'}),edits=[];
 walk(ast,node=>{
  if(node.type==='CallExpression'&&node.callee?.type==='MemberExpression'&&node.callee.property?.name==='whenReady')edits.push({start:node.start,end:node.end,text:source.slice(node.start,node.end)+'.then(()=>require("./volna/main.cjs").prepare())'});
  if(node.type==='ClassDeclaration'&&node.id?.name==='Updater')edits.push({start:node.start,end:node.end,text:'class Updater extends require("./volna/updater.cjs").Updater {}'});
  if(node.type==='FunctionDeclaration'&&node.id?.name==='corsHandler')edits.push({start:node.body.start+1,end:node.body.start+1,text:'\nconst volnaHeaders=require("./volna/main.cjs").audioHeaders(responseHeaders,details);if(volnaHeaders)return volnaHeaders;\n'});
 });
 if(edits.length!==3)throw Error('Unsupported official main process layout');
 for(const edit of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);
 parse(source,{sourceType:'script'});return source;
}
const methods={
 tracks:new Set(['getTracksMeta','getTrack','getTracksBatch','getFullInfoTrack','getFullInfoTrackWithEtag']),
 albums:new Set(['getAlbums','getAlbumWithRichTracks','getAlbumWithTracksIds','getAlbumWithTracksIdsWithEtag']),
 artists:new Set(['getInfo','getBriefInfo','getArtistTracks','getArtistTrackIds','getDirectAlbums','getSafeDirectAlbums','getDiscographyAlbums','getAlsoAlbums','getSkeleton','getFamiliarYou']),
 search:new Set(['getInstantMixedSearch']),landing:new Set(['getBlock','getSkeleton']),users:new Set(['getPlaylistWithRichTracks','getPlaylistWithTracksIds','likeTrack','unlikeTrack']),playlist:new Set(['getPlaylist'])
};
export function patchRenderer(source){
 const ast=parse(source,{sourceType:'unambiguous'}),edits=[];
 walk(ast,node=>{
  if(node.type!=='ClassBody')return;
  const entries=node.body.filter(item=>item.type==='ClassMethod'),names=entries.map(item=>item.key.name||item.key.value);
  const kind=names.includes('getTracksMeta')?'tracks':names.includes('getAlbumWithRichTracks')?'albums':names.includes('getArtistTracks')?'artists':names.includes('getInstantMixedSearch')?'search':names.includes('getLikedAlbums')?'users':names.includes('getPlaylist')&&names.includes('getSimilarEntities')?'playlist':names.includes('getBlock')&&(names.includes('getSpecialHeader')||names.includes('getCollectionDownloadedTracks'))?'landing':null;
  const player=names.includes('createMediaSource')&&names.includes('getMediaSourceBatch')&&names.includes('getFileInfoFromResource');
  for(const entry of entries){
   const name=entry.key.name||entry.key.value;
   if(!(kind&&methods[kind].has(name))&&!(player&&['getFileInfo','getMediaSourceBatch'].includes(name)))continue;
   const parameters=entry.params.map(param=>source.slice(param.start,param.end)).join(',');
   const original=source.slice(entry.body.start+1,entry.body.end-1);
   const call=player?(name==='getFileInfo'?'fileInfo':'batch'):'resource';
   const favorite=kind==='users'&&['likeTrack','unlikeTrack'].includes(name);
   const nativeOk=favorite?original.match(/[A-Za-z_$][\w$]*\.[A-Za-z_$][\w$]*\.OK/)?.[0]:'undefined';
   if(favorite&&!nativeOk)throw Error('Native like acknowledgement changed');
   const args=player?'this,Array.from(arguments),__volnaOriginal':JSON.stringify(kind)+','+JSON.stringify(name)+',Array.from(arguments),__volnaOriginal,this,'+nativeOk;
   const body=`{const __volnaOriginal=async(${parameters})=>{${original}};return window.__VOLNA__?window.__VOLNA__.${call}(${args}):__volnaOriginal(...arguments);}`;
   edits.push({start:entry.body.start,end:entry.body.end,text:body,kind:kind||'player',method:name});
  }
 });
 for(const edit of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);
 if(edits.length)parse(source,{sourceType:'unambiguous'});
 return{code:source,hooks:edits.map(({kind,method})=>({kind,method}))};
}
