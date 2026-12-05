import { readFile,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const candidates=[
  ['137292084','cooperative','noize-cooperative','He1fA2oCuRs'],
  ['112870622','qU1XzMNnjvY','noize-cooperative-single','qU1XzMNnjvY'],
  ['137292089','TTJO--St8ok','noize-cooperative-remix','TTJO--St8ok'],
  ['137292077','PgYrf8C_C2U','noize-rain','PgYrf8C_C2U'],
  ['137292071','QTui6EHinCI','noize-nevsedoma','QTui6EHinCI'],
  ['137292073','-rLv1JOWD7U','noize-cryocameras','-rLv1JOWD7U'],
  ['129100862','JHC26mvSiQI','noize-childfree','JHC26mvSiQI'],
  ['117074345','Dz55QGBN6HM','rkn-117074345','Dz55QGBN6HM'],
  ['17198365','sO6QO-b0kYA','rkn-17198365','sO6QO-b0kYA'],
  ['133174887','c5EoZT4Xcbw','rkn-133174887','c5EoZT4Xcbw'],
  ['116424739','FW8SjkanqHA','rkn-116424739','FW8SjkanqHA'],
  ['126519794','dcBlmlgtCt8','rkn-126519794','dcBlmlgtCt8'],
  ['134575617','PtgzEsp4Sr4','rkn-134575617','PtgzEsp4Sr4'],
  ['141078570','Hmqvxh6CaMs','rkn-141078570','Hmqvxh6CaMs'],
  ['117066113','ypvUH2fQXHQ','rkn-117066113','ypvUH2fQXHQ'],
  ['42498645','eZZRt3Hrm3s','rkn-42498645','eZZRt3Hrm3s'],
  ['42498659','a1wFT9h9_IE','rkn-42498659','a1wFT9h9_IE'],
  ['42498657','GUiI4gIgeJI','rkn-42498657','GUiI4gIgeJI'],
  ['104895820','UblbHvjAjCs','rkn-104895820','UblbHvjAjCs'],
  ['127212434','AmVkgXC8L4o','rkn-127212434','AmVkgXC8L4o'],
  ['121991193','west-georgia','rkn-121991193','38jcm6_JDkI'],
  ['34552891','gun-archive','rkn-34552891','https://musify.club/track/pornofilmi-ruzhe-4601355'],
  ['18307364','e8DZAj6b8Z8','rkn-18307364','e8DZAj6b8Z8'],
  ['118841438','bOedSQkQ4a0','rkn-118841438','bOedSQkQ4a0'],
  ['155659048','COX6kiuRvFc','rkn-155659048','COX6kiuRvFc'],
  ['156444404','n1uDvyWNY58','rkn-156444404','n1uDvyWNY58'],
  ['156444410','zOKTb6XZSXo','rkn-156444410','zOKTb6XZSXo'],
  ['156444413','bpKXTqdfPFc','rkn-156444413','bpKXTqdfPFc'],
  ['156444416','S8ErWGVpCBg','rkn-156444416','S8ErWGVpCBg'],
  ['53590451','c478_bVOGko','rkn-53590451','c478_bVOGko'],
  ['50946664','oElX5Eds78g','rkn-50946664','oElX5Eds78g'],
];
const album=JSON.parse(await readFile('.research/uncensored/noize-nevsedoma.json','utf8')).result.volumes.flat();
const single=JSON.parse(await readFile('.research/uncensored/noize-yandex-album.json','utf8')).result.volumes.flat();
const rkn=JSON.parse(await readFile('android/catalog/rkn-index.json','utf8')).tracks;
const metadata=new Map([...rkn,...album,...single].map(track=>[String(track.id),track]));
const records=[],unmatched=[];
for(const [id,input,output,video] of candidates){
  const track=metadata.get(id);if(!track)throw Error('Missing metadata '+id);
  const source='.research/android-extra-audio/'+input+'.m4a';
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',source],{encoding:'utf8',windowsHide:true});
  if(probe.status!==0)throw Error('Cannot inspect '+source);
  const durationMs=Math.round(Number(JSON.parse(probe.stdout).format.duration)*1000);
  if(Math.abs(durationMs-track.durationMs)>1000){unmatched.push({id,title:track.title,sourceMs:durationMs,expectedMs:track.durationMs});continue;}
  const destination='.research/android-extra-audio/'+output+'.mp3';
  const converted=spawnSync('ffmpeg',['-y','-v','error','-i',source,'-vn','-codec:a','libmp3lame','-b:a','192k',destination],{encoding:'utf8',windowsHide:true});
  if(converted.status!==0)throw Error(converted.stderr);
  const artists=Array.isArray(track.artists)?track.artists.map(a=>a.name).join(', '):track.artists;
  const sourceUrl=video.startsWith('https://')?video:'https://www.youtube.com/watch?v='+video;
  const provenance={url:sourceUrl,performers:artists,sourceDurationMs:durationMs,audioSha256:createHash('sha256').update(await readFile(destination)).digest('hex')};
  if(sourceUrl.includes('musify.club')){provenance.publisher='Musify';provenance.publicationType='third-party-archive';}
  try{const info=JSON.parse(await readFile('.research/android-extra-audio/'+input+'.info.json','utf8'));provenance.publisher=info.channel;provenance.publicationType=info.artist?'platform-music-publication':'public-upload';}catch{}
  if(input==='west-georgia')provenance.segment={startSeconds:1533,endSeconds:1687.79};
  records.push({id,title:track.title,artists,durationMs:track.durationMs,version:track.version||'',synthetic:false,url:'asset:tracks/'+output+'.mp3',source:provenance,availabilityEvidence:'https://api.music.yandex.net/tracks/'+id});
}
await writeFile('android/catalog/supplemental.json',JSON.stringify(records,null,2)+'\n');
console.log(`Matched ${records.length} recordings to Yandex durations within 1 second`);
if(unmatched.length)console.log(JSON.stringify({unmatched},null,2));
