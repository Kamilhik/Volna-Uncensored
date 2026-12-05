import{readFile,writeFile,mkdir}from'node:fs/promises';
import{spawn}from'node:child_process';
const report=JSON.parse(await readFile(process.argv[2]||'android/catalog/rkn-index.json','utf8'));
const records=JSON.parse(await readFile('android/catalog/records.json','utf8')).tracks;
const ids=new Set(records.map(t=>t.id));
const missing=(Array.isArray(report)?report:report.tracks).filter(t=>!ids.has(t.id));
const normalize=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,'');
await mkdir('.research/uncensored/audio-candidates',{recursive:true});
const queue=[...missing],result=[];
await Promise.all(Array.from({length:2},async()=>{for(;;){const track=queue.shift();if(!track)break;
  const file=`.research/uncensored/audio-candidates/${track.id}.json`;
  let search;
  try{search=JSON.parse(await readFile(file,'utf8'));}catch{
    const query=`ytsearch8:${track.artists} ${track.title} audio`;
    const json=await new Promise((resolve,reject)=>{let out='',error='';const p=spawn('python',['.research/android-tools/yt-dlp','--flat-playlist','--dump-single-json',query],{windowsHide:true});p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>error+=d);p.on('close',code=>code===0?resolve(out):reject(Error(error)));p.on('error',reject);});
    await writeFile(file,json);search=JSON.parse(json);
  }
  const artists=track.artists.split(',').map(normalize);
  const candidates=(search.entries||[]).filter(entry=>Math.abs((entry.duration||0)*1000-track.durationMs)<1500).map(entry=>({id:entry.id,title:entry.title,duration:entry.duration,channel:entry.channel,channelId:entry.channel_id,verified:entry.channel_is_verified,artistChannel:artists.includes(normalize(entry.channel||''))}));
  result.push({track,candidates});console.log(JSON.stringify({id:track.id,title:track.title,candidates}));
}}));
await writeFile('.research/uncensored/audio-candidates/report.json',JSON.stringify(result,null,2));
