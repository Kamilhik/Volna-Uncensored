import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const profile=JSON.parse(await readFile('android/profile-24026582.json','utf8'));
let remote=null;
if(profile.catalogUrl){
 const response=await fetch(profile.catalogUrl,{signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('Catalogue HTTP '+response.status);
 const bytes=Buffer.from(await response.arrayBuffer());const manifest=await(await fetch(profile.catalogManifestUrl,{signal:AbortSignal.timeout(30000)})).json();
 if(createHash('sha256').update(bytes).digest('hex')!==manifest.catalogSha256)throw Error('Remote catalogue hash mismatch');remote=JSON.parse(bytes);
 const metadataResponse=await fetch(new URL('list_v2.json',profile.catalogUrl),{signal:AbortSignal.timeout(30000)});if(!metadataResponse.ok)throw Error('Metadata HTTP '+metadataResponse.status);
 const metadata=Buffer.from(await metadataResponse.arrayBuffer());
 if(createHash('sha256').update(metadata).digest('hex')!==manifest.fckcensorSha256)throw Error('Remote metadata hash mismatch');
 await mkdir('android/catalog',{recursive:true});await writeFile('android/catalog/native-metadata.json',metadata);
}
const tracks=remote?remote.tracks:JSON.parse(await readFile('.research/uncensored/catalog.json','utf8'));
const unique=new Map(tracks.map(track=>[track.id,track]));
let supplemental=[];
if(!remote)try{supplemental=JSON.parse(await readFile('android/catalog/supplemental.json','utf8'));}catch{}
for(const track of supplemental)unique.set(track.id,track);
if(!remote)try{for(const track of JSON.parse(await readFile('android/catalog/face-supplemental.json','utf8')))unique.set(track.id,track);}catch(error){if(error.code!=='ENOENT')throw error;}
if(!remote)try{for(const track of JSON.parse(await readFile('android/catalog/face-remote.json','utf8')))unique.set(track.id,track);}catch(error){if(error.code!=='ENOENT')throw error;}
for(const track of unique.values())if(/^FACE(?:,|$)/i.test(track.artists||'')&&!track.reason)track.reason='artist-withdrawn';
for(const [id,codec]of [['34972337','aac'],['151855578','flac'],['151855581','flac']])if(unique.has(id))unique.get(id).codec=codec;
const snapshot={schemaVersion:1,updatedAt:new Date().toISOString(),sources:[
  'https://github.com/Hazzz895/FckCensorData',
  'https://github.com/fcensor-data/FkCensorData',
  'https://github.com/Iakovyt/Yandex-Music-UnCensored-Data',
],tracks:[...unique.values()]};
await mkdir('android/catalog',{recursive:true});
const bytes=JSON.stringify(snapshot);
await writeFile('android/catalog/records.json',bytes+'\n');
await writeFile('android/catalog/records.sha256',createHash('sha256').update(bytes+'\n').digest('hex')+'\n');
try{
  const index=JSON.parse(await readFile('android/catalog/rkn-index.json','utf8'));
  for(const record of index.tracks)record.audio=unique.get(record.id)?.url||null;
  index.withAudio=index.tracks.filter(record=>record.audio).length;
  await writeFile('android/catalog/rkn-index.json',JSON.stringify(index,null,2)+'\n');
}catch(error){if(error.code!=='ENOENT')throw error;}
console.log(`Built-in catalog: ${unique.size} exact ID mappings`);
