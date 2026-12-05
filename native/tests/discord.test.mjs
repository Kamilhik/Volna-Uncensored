import{test}from'node:test';import assert from'node:assert/strict';import{EventEmitter}from'node:events';import{createRequire}from'node:module';
const{DiscordPresence,activityFor,frame}=createRequire(import.meta.url)('../discord.cjs');
test('Discord activity reports music and progress, clears on pause and excludes untrusted artwork',()=>{
 const value=activityFor({title:'24 на 7',artist:'FACE',playing:true,duration:190,position:30,cover:'https://avatars.yandex.net/image'},100000);
 assert.equal(value.type,2);assert.equal(value.details,'24 на 7');assert.deepEqual(value.timestamps,{start:70000,end:260000});assert.ok(value.assets);
 assert.equal(activityFor({title:'Pause',playing:false}),null);assert.equal(activityFor({title:'Track',playing:true,cover:'https://example.com/image'}).assets,undefined);
});
test('IPC handles fragmented READY, ping, pause and disconnect without reading Discord account data',async()=>{
 class Socket extends EventEmitter{writes=[];destroyed=false;write(bytes){this.writes.push(bytes);}setTimeout(){}end(){this.destroyed=true;this.emit('close');}destroy(){this.end();}}
 const socket=new Socket();const rpc=new DiscordPresence({connect:()=>{setImmediate(()=>socket.emit('connect'));return socket;}});
 rpc.configure({enabled:true,clientId:'1578668062725382175'});await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
 assert.equal(socket.writes[0].readUInt32LE(),0);assert.equal(JSON.parse(socket.writes[0].subarray(8)).client_id,'1578668062725382175');
 rpc.update({title:'Track',artist:'FACE',playing:true});const ready=frame(1,{evt:'READY'});socket.emit('data',ready.subarray(0,5));socket.emit('data',ready.subarray(5));assert.equal(rpc.status,'connected');assert.equal(JSON.parse(socket.writes.at(-1).subarray(8)).args.activity.details,'Track');
 socket.emit('data',frame(3,Buffer.from('ping')));assert.equal(socket.writes.at(-1).readUInt32LE(),4);
 rpc.update({title:'Track',playing:false});assert.equal(JSON.parse(socket.writes.at(-1).subarray(8)).args.activity,null);rpc.stop();assert.equal(rpc.status,'disabled');
});
