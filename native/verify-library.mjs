import vm from 'node:vm';
import assert from 'node:assert/strict';
import {parseExpression} from '@babel/parser';
import {createLocalFavorites} from './favorites.mjs';

/** Execute the built app's real Library and Track models, including MST actions. */
export function verifyLibrary({context,modules,cache,requireModule,catalogue,adapter,trackModel}){
 const match=Object.entries(modules).find(([,factory])=>factory.toString().includes('syncLikesMap'));
 assert.ok(match,'Native membership action was not patched');
 const [id,factory]=match,text=factory.toString(),ast=parseExpression(text);let modelName;
 const walk=node=>{if(!node||typeof node!=='object')return;if(node.type==='VariableDeclarator'&&node.init&&text.slice(node.init.start,node.init.end).includes('model("Library",'))modelName=node.id.name;for(const[k,v]of Object.entries(node))if(!['loc','extra','comments'].includes(k)){if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);}};walk(ast);
 assert.ok(modelName,'Native Library model changed');assert.equal(ast.body.type,'BlockStatement');
 const root={user:{account:{data:{uid:'fixture'}}}},previousRoot=cache[50633].exports.M,previousRuntime=context.__VOLNA__;
 cache[50633].exports.M=()=>root;
 try{
  const at=ast.body.end-1;
  modules[id]=vm.runInContext('('+text.slice(0,at)+`;globalThis.__volnaLibrary=${modelName};`+text.slice(at)+')',context);
  requireModule(id);
  const record={revision:0};root.library=context.__volnaLibrary.create({loadingState:requireModule(74773).G.IDLE,tracks:record,albums:record,artists:record,playlists:record,clips:record});
  const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},likes=createLocalFavorites(storage,catalogue),localId='600000001000165';likes.set('fixture',localId,true);
  context.__VOLNA__={syncLikesMap:(map,uid,value)=>likes.syncMap(uid,map,value)};
  const track=trackModel.create(adapter(catalogue.track(localId)),{});
  const sync=(revision,ids)=>root.library.setTracks({info:{revision},values:{liked:ids.map(trackId=>({trackId})),disliked:[]}});
  sync(1,['42']);assert.equal(track.isLiked,true);assert.equal(root.library.isTrackLiked('42'),true);
  sync(2,['42','43']);assert.equal(track.isLiked,true);assert.equal(root.library.isTrackLiked('43'),true);assert.equal(root.library.tracks.revision,2);
  likes.set('fixture',localId,false);sync(2,['42','43']);assert.equal(track.isLiked,false);assert.equal(root.library.isTrackLiked('43'),true);
  likes.set('fixture',localId,true);root.library.setTracks(undefined);assert.equal(track.isLiked,true);
  console.log('Actual native Library and Track: reactive hearts, ordinary sync and explicit unlike PASS');
 }finally{cache[50633].exports.M=previousRoot;context.__VOLNA__=previousRuntime;}
}
