import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{unzipSync}from'fflate';
const apk='dist/android/Volna-Uncensored-24026582.apk';
const bytes=await readFile(apk),hash=data=>createHash('sha256').update(data).digest('hex');
const files=unzipSync(bytes,{filter:entry=>entry.name==='assets/volna-metadata.json'||/^assets\/fckcensor-(?:catalog\.json|rkn\.json|face\.json|extra\/[^/]+\.mp3)$/.test(entry.name)});
const catalogBytes=files['assets/fckcensor-catalog.json'],rknBytes=files['assets/fckcensor-rkn.json'];
if(hash(catalogBytes)!==(await readFile('android/catalog/records.sha256','utf8')).trim())throw Error('APK contains a different catalog');
if(!Buffer.from(rknBytes).equals(await readFile('android/catalog/rkn-index.json')))throw Error('APK contains a different RKN index');
const catalog=JSON.parse(new TextDecoder().decode(catalogBytes));
const rkn=JSON.parse(new TextDecoder().decode(rknBytes));let audio=0;
if(!Buffer.from(files['assets/fckcensor-face.json']).equals(await readFile('android/catalog/face-index.json')))throw Error('APK contains a different FACE index');
for(const track of catalog.tracks)if(track.url.startsWith('asset:tracks/')){
 const name='assets/fckcensor-extra/'+track.url.slice('asset:tracks/'.length);
 if(!files[name]||hash(files[name])!==track.source.audioSha256)throw Error('APK audio missing or changed: '+track.id);
 audio++;
}
const face=catalog.tracks.filter(t=>/^FACE(?:,|$)/i.test(t.artists||''));
if(!Buffer.from(files['assets/volna-metadata.json']).equals(await readFile('android/catalog/native-metadata.json')))throw Error('APK contains different metadata');
const metadata=JSON.parse(new TextDecoder().decode(files['assets/volna-metadata.json']));
const fullTracks=Object.assign({},...metadata.sources.map(s=>s.tracks||{}));
for(const track of face){const full=fullTracks[track.id];if(!full?.coverUri||!full.artists?.[0]?.coverUri||!full.albums?.[0]?.coverUri)throw Error('FACE artwork missing: '+track.id);}
const ranked=face.filter(t=>metadata.volna.popularity[t.id]?.playbackCount>0).length;
if(face.length!==152||ranked!==138)throw Error('Incomplete FACE metadata');
const report={checkedAt:new Date().toISOString(),apkSha256:hash(bytes),catalogRecords:catalog.tracks.length,rknRecords:rkn.count,rknAudioMappings:rkn.withAudio,faceRecords:face.length,faceArtwork:face.length,faceRanked:ranked,faceBundled:face.filter(t=>t.url.startsWith('asset:')).length,bundledAudioChecked:audio,ok:true};
await writeFile('.research/android-apk-check.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
