import{test}from'node:test';
import assert from'node:assert/strict';
import vm from'node:vm';
import{patchRenderer,patchMain}from'../patch.mjs';
import{createLocalFavorites}from'../favorites.mjs';
test('native membership remains correct after ordinary likes sync, unchanged revisions and explicit local unlike',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},id='600000001000165';
 const likes=createLocalFavorites(storage,{local:x=>String(x)===id});likes.set('one',id,true);
 const source='(function(module,exports,require){const e={tracks:{revision:0,items:new Map()}},ct={O:{LIKED:7,DISLIKED:9}},a={clearTracks(){e.tracks.items.clear();}};globalThis.store=e;globalThis.actions={setTracks:t=>{t?.values&&e.tracks.revision!==t.info.revision&&(a.clearTracks(),e.tracks.revision=t.info.revision,t.values.liked.map(t=>{e.tracks.items.set(t.trackId,ct.O.LIKED)}),t.values.disliked.map(t=>{e.tracks.items.set(t.trackId,ct.O.DISLIKED)}))}};})(null,null,globalThis.nativeRequire);';
 const result=patchRenderer(source);assert.deepEqual(result.hooks,[{kind:'library',method:'setTracks'}]);
 let uid='one';const context=vm.createContext({window:{__VOLNA__:{syncLikesMap:(map,user,value)=>likes.syncMap(user,map,value)}},nativeRequire:n=>{assert.equal(n,50633);return{M:()=>({user:{account:{data:{uid}}}})};}});vm.runInContext(result.code,context);
 const sync=(revision,ids)=>context.actions.setTracks({info:{revision},values:{liked:ids.map(trackId=>({trackId})),disliked:[{trackId:'blocked'}]}});
 sync(1,['42']);assert.equal(context.store.tracks.items.get(id),7);
 sync(2,['42','43']);assert.equal(context.store.tracks.items.get(id),7);assert.equal(context.store.tracks.items.get('43'),7);assert.equal(context.store.tracks.items.get('blocked'),9);assert.equal(context.store.tracks.revision,2);
 context.actions.setTracks(undefined);assert.equal(context.store.tracks.items.get(id),7);
 likes.set('one',id,false);sync(2,['42','43']);assert.equal(context.store.tracks.items.has(id),false);
 likes.set('one',id,true);uid='two';sync(3,['44']);assert.equal(context.store.tracks.items.has(id),false);assert.equal(context.store.tracks.items.get('44'),7);
});
test('native wrappers preserve request and transport options, including real-track fallbacks',async()=>{
 const code='class Tracks {async getTracksMeta(request,options){return {request,options,owner:this.owner};}}globalThis.Tracks=Tracks;';
 const result=patchRenderer(code);assert.equal(result.hooks.length,1);
 const context=vm.createContext({window:{__VOLNA__:{resource:async(kind,method,args,original)=>original({...args[0],trackIds:['1']},args[1])}}});vm.runInContext(result.code,context);const tracks=new context.Tracks();tracks.owner='native';const answer=await tracks.getTracksMeta({trackIds:['1','600000001000046']},{signal:'preserved'});assert.equal(answer.options.signal,'preserved');assert.equal(answer.request.trackIds.length,1);assert.equal(answer.owner,'native');
});
test('unsupported official main layouts fail without silently producing a broken app',()=>{assert.throws(()=>patchMain('const app={};'),/Unsupported official/);});
test('UUID playlist resource is integrated, preserving request options',async()=>{
 const result=patchRenderer('class Playlist {async getPlaylist(request,options){return {request,options};} async getSimilarEntities() {return [];}}globalThis.Playlist=Playlist;');
 assert.deepEqual(result.hooks,[{kind:'playlist',method:'getPlaylist'}]);
 const context=vm.createContext({window:{__VOLNA__:{resource:async(kind,method,args,original)=>{assert.equal(kind,'playlist');return original(...args);}}}});vm.runInContext(result.code,context);
 const response=await new context.Playlist().getPlaylist({playlistUuid:'lk.fixture',richTracks:true},{signal:'preserved'});assert.equal(response.request.playlistUuid,'lk.fixture');assert.equal(response.options.signal,'preserved');
});
