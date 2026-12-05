import{readFile,writeFile,mkdir,access}from'node:fs/promises';
import{execFile}from'node:child_process';
import{promisify}from'node:util';
import{createHash}from'node:crypto';
const run=promisify(execFile),plan=JSON.parse(await readFile('android/catalog/face-source-plan.json','utf8'));
await mkdir('.research/face-sources',{recursive:true});await mkdir('.research/android-extra-audio',{recursive:true});
const groups=new Map;for(const item of plan)if(item.video){const id=item.video.videoId;if(!/^[A-Za-z0-9_-]{11}$/.test(id))throw Error('Invalid video ID');if(!groups.has(id))groups.set(id,[]);groups.get(id).push(item);}
const queue=[...groups],results=[],failures=[];let cursor=0;
await Promise.all(Array.from({length:3},async()=>{while(cursor<queue.length){const[videoId,items]=queue[cursor++];
 try{
  const source='.research/face-sources/video-'+videoId+'.audio';
  try{await access(source);}catch{await run('python',['.research/android-tools/yt-dlp','--js-runtimes','node','--no-playlist','--no-warnings','--no-progress','--http-chunk-size','5M','-f','bestaudio','--cache-dir','.research/yt-dlp-cache','-o',source,'https://www.youtube.com/watch?v='+videoId],{windowsHide:true,maxBuffer:2e6,timeout:600000});}
  for(const item of items){
   const name='face-'+item.id+'.mp3',file='.research/android-extra-audio/'+name;
   try{await access(file);}catch{await run('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',String(item.video.start),'-i',source,'-t',String(item.video.end-item.video.start),'-vn','-map_metadata','-1','-c:a','libmp3lame','-b:a','128k',file],{windowsHide:true,maxBuffer:2e6,timeout:90000});}
   const{stdout}=await run('ffprobe',['-v','error','-show_entries','format=duration','-of','json',file],{windowsHide:true});
   const durationMs=Math.round(Number(JSON.parse(stdout).format.duration)*1000),expected=item.video.duration;
   if(Math.abs(durationMs-expected)>1800)throw Error('Duration mismatch '+item.title+': '+durationMs+'/'+expected);
   const bytes=await readFile(file);if(bytes.length<10000)throw Error('Audio too small');
   const{existing,duplicateSourceIds,video,...record}=item;
   record.url='asset:tracks/'+name;record.codec='mp3';record.durationMs=durationMs;
   record.source={url:'https://www.youtube.com/watch?v='+videoId,channel:item.video.channel||'',channelId:item.video.channelId||'',officialArtistUpload:item.video.channelId==='UCQpkqJ4bgocF5bwQsh-qHgg',kind:item.video.start>0||items.length>1?'public-album-upload-segment':'public-video-upload',startSeconds:item.video.start,endSeconds:item.video.end,sourceDurationMs:expected,audioSha256:createHash('sha256').update(bytes).digest('hex'),metadataSource:item.source.url||item.source.musicbrainz};
   results.push(record);
  }
  console.log('FACE audio '+results.length+'/'+plan.length+' video='+videoId);
 }catch(error){for(const item of items)failures.push({id:item.id,title:item.title,error:String(error.stderr||error.message).replace(/https?:\/\/\S+/g,'[URL]').slice(-1500)});console.log('FACE audio FAILED '+videoId);}
}}));
results.sort((a,b)=>a.id.localeCompare(b.id));
await writeFile('android/catalog/face-supplemental.json',JSON.stringify(results,null,2)+'\n');
const report={checkedAt:new Date().toISOString(),planned:plan.length,completed:results.length,unmapped:plan.filter(x=>!x.video).map(x=>({id:x.id,title:x.title,existing:x.existing})),failures};
await writeFile('.research/uncensored/face-video-audio-report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(failures.length)process.exitCode=1;
