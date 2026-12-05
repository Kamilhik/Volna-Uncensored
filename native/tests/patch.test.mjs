import{test}from'node:test';
import assert from'node:assert/strict';
import vm from'node:vm';
import{patchRenderer,patchMain}from'../patch.mjs';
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
