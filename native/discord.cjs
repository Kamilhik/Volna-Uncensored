'use strict';
const net=require('node:net');
const crypto=require('node:crypto');
function frame(op,value){const data=Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value));const header=Buffer.alloc(8);header.writeUInt32LE(op);header.writeUInt32LE(data.length,4);return Buffer.concat([header,data]);}
function activityFor(value,now=Date.now()){
 if(!value||value.playing!==true||typeof value.title!=='string'||!value.title.trim())return null;
 const text=v=>String(v??'').replace(/[\x00-\x1f]/g,' ').slice(0,128);
 const activity={name:'Яндекс Музыку',type:2,details:text(value.title),state:text(value.artist)||'Яндекс Музыка'};
 if(value.cover)try{const url=new URL(value.cover);if(url.protocol==='https:'&&!url.username&&!url.password&&['avatars.yandex.net','avatars.mds.yandex.net','raw.githubusercontent.com'].includes(url.hostname))activity.assets={large_image:url.href,large_text:text(value.album)||text(value.title)};}catch{}
 if(Number.isFinite(value.duration)&&value.duration>0&&Number.isFinite(value.position)&&value.position>=0&&value.position<=value.duration){activity.timestamps={start:Math.round(now-value.position*1000),end:Math.round(now+(value.duration-value.position)*1000)};}
 return activity;
}
class DiscordPresence{
 constructor({connect=path=>net.createConnection(path),onStatus=()=>{}}={}){this.connect=connect;this.onStatus=onStatus;this.config={enabled:false,clientId:''};this.activity=null;this.generation=0;this.status='disabled';}
 setStatus(value){this.status=value;this.onStatus(value);}
 configure(config){this.stop();this.config={enabled:config.enabled===true,clientId:String(config.clientId??'')};if(!this.config.enabled)return;if(!/^\d{17,22}$/.test(this.config.clientId)){this.setStatus('needs-id');return;}this.setStatus('connecting');void this.tick();this.timer=setInterval(()=>void this.tick(),10000);this.timer.unref?.();}
 update(value){this.activity=activityFor(value);this.flush();}
 send(op,value){if(this.socket&&!this.socket.destroyed)this.socket.write(frame(op,value));}
 flush(force=false){if(!this.ready)return;const value=this.activity,key=JSON.stringify(value&&{...value,timestamps:undefined});if(!force&&key===this.lastKey&&Date.now()-this.lastSent<15000)return;this.lastKey=key;this.lastSent=Date.now();this.send(1,{cmd:'SET_ACTIVITY',args:{pid:process.pid,activity:value},nonce:crypto.randomUUID()});}
 async tick(){if(!this.config.enabled||this.connecting||this.ready)return;this.connecting=true;const generation=this.generation;
  try{for(let index=0;index<10;index++){
   if(generation!==this.generation)return;
   const socket=await new Promise(resolve=>{let settled=false,socket;const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value);};const timer=setTimeout(()=>{socket?.destroy();finish(null);},1000);timer.unref?.();try{socket=this.connect('\\\\?\\pipe\\discord-ipc-'+index);socket.once('error',()=>finish(null));socket.once('connect',()=>finish(socket));}catch{finish(null);}});
   if(!socket)continue;if(generation!==this.generation){socket.destroy();return;}
   this.socket=socket;this.buffer=Buffer.alloc(0);this.ready=false;
   socket.on('error',()=>{this.ready=false;this.setStatus('unavailable');});socket.on('close',()=>{if(this.socket===socket){this.socket=null;this.ready=false;if(this.config.enabled)this.setStatus('unavailable');}});
   socket.on('data',data=>this.receive(data));socket.setTimeout?.(5000,()=>socket.destroy());
   this.send(0,{v:1,client_id:this.config.clientId});return;
  }this.setStatus('unavailable');}finally{this.connecting=false;}
 }
 receive(data){this.buffer=Buffer.concat([this.buffer,data]);while(this.buffer.length>=8){const op=this.buffer.readUInt32LE(),length=this.buffer.readUInt32LE(4);if(length>1024*1024){this.socket?.destroy();return;}if(this.buffer.length<length+8)return;const bytes=this.buffer.subarray(8,8+length);this.buffer=this.buffer.subarray(8+length);if(op===3){this.send(4,bytes);continue;}if(op===2){this.setStatus('rejected');this.socket?.destroy();return;}if(op!==1)continue;let value;try{value=JSON.parse(bytes.toString());}catch{continue;}if(value.evt==='READY'){this.ready=true;this.socket?.setTimeout?.(0);this.setStatus('connected');this.flush(true);}else if(value.evt==='ERROR')this.setStatus('rejected');}}
 stop(){this.generation++;clearInterval(this.timer);this.timer=null;if(this.ready)this.send(1,{cmd:'SET_ACTIVITY',args:{pid:process.pid,activity:null},nonce:crypto.randomUUID()});this.ready=false;this.socket?.end();this.socket=null;this.lastKey=null;this.setStatus('disabled');}
}
module.exports={DiscordPresence,activityFor,frame};
