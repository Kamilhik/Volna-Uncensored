import {test} from 'node:test';import assert from 'node:assert/strict';
import {createLocalFavorites} from '../favorites.mjs';
test('local likes persist per account, deduplicate repeated clicks, merge rich references and remove cleanly',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const c={local:id=>String(id)==='600000001000165',track:id=>({id:Number(id),title:'Антидепрессант',albums:[{id:600000004000001}]})};
 const likes=createLocalFavorites(storage,c),id='600000001000165';likes.set('one',id,true);likes.set('one',id,true);likes.set('one',id,true);
 assert.deepEqual(likes.read('one'),[id]);assert.deepEqual(likes.read('two'),[]);assert.deepEqual(createLocalFavorites(storage,c).read('one'),[id]);
 const server={trackCount:3,tracks:[{id:'42'},{id},{id}]},result=likes.playlist('one',server,true);
 assert.equal(result.tracks.length,2);assert.equal(result.trackCount,2);assert.equal(result.tracks.find(ref=>ref.id===id).track.title,'Антидепрессант');assert.deepEqual(server.tracks,[{id:'42'},{id},{id}]);
 likes.set('one',id,false);assert.deepEqual(likes.playlist('one',server,false).tracks,[{id:'42'}]);
 assert.throws(()=>likes.set('one','42',true));
});
test('collection preview uses the same likes as the playlist, including cached inline skeletons without double counts',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const c={local:id=>['600000001000165','600000827774199'].includes(String(id)),track:id=>({id:Number(id),title:String(id),albums:[]})};
 const likes=createLocalFavorites(storage,c,{now:()=>2000});likes.set('one','600000001000165',true);likes.set('one','600000827774199',true);
 const original={playlist:{kind:3,uid:'one',trackCount:1177},summary:{count:1177},tracks:Array.from({length:8},(_,n)=>({id:n+1}))};
 const skeleton={blocks:[{type:'TABS',data:{tabs:[{blocks:[{type:'COLLECTION_PLAYLIST_WITH_LIKES',data:{meta:original}}]}]}}]};
 const first=likes.collection(skeleton).blocks[0].data.tabs[0].blocks[0].data.meta;
 assert.deepEqual(first.tracks.slice(0,2).map(t=>String(t.id)),likes.read('one').reverse());assert.equal(first.tracks.length,8);assert.equal(first.summary.count,1179);assert.equal(first.playlist.trackCount,1179);assert.equal(original.summary.count,1177);
 assert.equal(likes.collection(first).summary.count,1179);
 likes.set('one','600000827774199',false);const updated=likes.collection(first);assert.equal(updated.summary.count,1178);assert.equal(updated.tracks.filter(t=>c.local(t.id)).length,1);
 assert.equal(likes.collection({...original,playlist:{...original.playlist,kind:4}}).summary.count,1177);
 assert.equal(likes.collection({...original,playlist:{...original.playlist,uid:'two'}}).tracks.filter(t=>c.local(t.id)).length,0);
});
test('FACE and ordinary tracks share chronological order, including restart, repeated clicks and old likes without dates',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},id='600000001000165';let clock=10000;
 const c={local:x=>String(x)===id,track:x=>({id:Number(x),albums:[]})},likes=createLocalFavorites(storage,c,{now:()=>clock});
 const server={tracks:[{id:'42',timestamp:new Date(1000).toISOString()}],trackCount:1};
 likes.playlist('one',server,false);clock=20000;likes.set('one',id,true);
 assert.deepEqual(likes.playlist('one',server,false).tracks.map(t=>t.id),[id,'42']);
 clock=30000;likes.recordNative('one','43',true);const updated={tracks:[{id:'43'},{id:'42',timestamp:new Date(1000).toISOString()}],trackCount:2};
 assert.deepEqual(likes.playlist('one',updated,false).tracks.map(t=>t.id),['43',id,'42']);
 clock=40000;likes.set('one',id,true);assert.deepEqual(likes.playlist('one',updated,false).tracks.map(t=>t.id),['43',id,'42']);
 assert.deepEqual(createLocalFavorites(storage,c).playlist('one',updated,false).tracks.map(t=>t.id),['43',id,'42']);
 memory.set('volna-local-likes-v1:old',JSON.stringify([id]));assert.deepEqual(likes.playlist('old',server,false).tracks.map(t=>t.id),['42',id]);
});
