import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{spawnSync}from'node:child_process';
const snapshot=JSON.parse(await readFile('android/catalog/records.json','utf8'));
const rkn=JSON.parse(await readFile('android/catalog/rkn-index.json','utf8'));
const supplemental=JSON.parse(await readFile('android/catalog/supplemental.json','utf8'));
try{supplemental.push(...JSON.parse(await readFile('android/catalog/face-supplemental.json','utf8')));}catch(error){if(error.code!=='ENOENT')throw error;}
const ids=new Set();
for(const track of snapshot.tracks){if(!/^\d{1,20}$/.test(track.id)||ids.has(track.id))throw Error('Invalid/duplicate ID '+track.id);ids.add(track.id);}
const local=[];
for(const track of supplemental.filter(t=>t.url.startsWith('asset:'))){
  const file='.research/android-extra-audio/'+track.url.replace('asset:tracks/','');
  if(createHash('sha256').update(await readFile(file)).digest('hex')!==track.source.audioSha256)throw Error('Audio checksum failed '+track.id);
  const p=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',file],{encoding:'utf8',windowsHide:true});
  if(p.status!==0)throw Error('Audio decoding failed '+track.id);
  const durationMs=Math.round(Number(JSON.parse(p.stdout).format.duration)*1000);
  if(Math.abs(durationMs-track.durationMs)>1100)throw Error('Audio duration mismatch '+track.id);
  local.push({id:track.id,title:track.title,durationMs,ok:true});
}
const queue=[...new Map([...rkn.tracks.filter(t=>t.audio?.startsWith('https://raw.githubusercontent.com/')),...snapshot.tracks.filter(t=>/^FACE(?:,|$)/i.test(t.artists||'')&&t.url.startsWith('https://raw.githubusercontent.com/')).map(t=>({...t,audio:t.url}))].map(t=>[t.id,t])).values()];
const remote=[];
await Promise.all(Array.from({length:3},async()=>{for(;;){const track=queue.shift();if(!track)break;try{
  const res=await fetch(track.audio,{headers:{Range:'bytes=0-4095'},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!res.ok||!res.body)throw Error('HTTP '+res.status);
  const reader=res.body.getReader();let b=Buffer.alloc(0);while(b.length<32){const part=await reader.read();if(part.done)break;b=Buffer.concat([b,Buffer.from(part.value)]);}await reader.cancel();
  const mp3=b[0]===73&&b[1]===68&&b[2]===51||b[0]===255&&(b[1]&224)===224;
  const flac=b.subarray(0,4).toString()==='fLaC',aac=b.subarray(4,8).toString()==='ftyp';
  if(!mp3&&!flac&&!aac)throw Error('Unsupported audio header');remote.push({id:track.id,title:track.title,codec:flac?'flac':aac?'aac':'mp3',ok:true});
}catch(error){remote.push({id:track.id,title:track.title,ok:false,error:String(error.message)});}}}));
const report={checkedAt:new Date().toISOString(),catalogRecords:snapshot.tracks.length,rknRecords:rkn.count,rknWithMappings:rkn.withAudio,local,remote};
await writeFile('.research/android-catalog-check.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({catalog:report.catalogRecords,blocked:report.rknRecords,mapped:report.rknWithMappings,localChecked:local.length,remoteChecked:remote.length,remoteErrors:remote.filter(t=>!t.ok)},null,2));
if(remote.some(t=>!t.ok))process.exitCode=1;
