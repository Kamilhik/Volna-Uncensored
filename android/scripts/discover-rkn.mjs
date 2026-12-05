import { readFile,writeFile,mkdir,readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
const directory='.research/uncensored/rkn';await mkdir(directory,{recursive:true});
const stamp=new Date().toISOString();
const cachedOnly=process.argv.includes('--cached-only');
const blocked=new Map(),artists=[],failures=[];
let previous=null;try{previous=JSON.parse(await readFile('android/catalog/rkn-index.json','utf8'));for(const t of previous.tracks)blocked.set(t.id,t);artists.push(...previous.coverage.artists);}catch{}
// Name-only search used to select a foreign namesake. The Russian FACE catalogue
// is withdrawn by the artist and must not be reported as an RKN deletion.
for(let i=artists.length-1;i>=0;i--)if(artists[i].name.toUpperCase()==='FACE'&&artists[i].id!=='5330511')artists.splice(i,1);
const playable=new Map(JSON.parse(await readFile('android/catalog/records.json','utf8')).tracks.map(t=>[t.id,t]));
async function json(url,options){
  const cached=directory+'/'+createHash('sha256').update(url).digest('hex')+'.json';
  try{return JSON.parse(await readFile(cached,'utf8'));}catch{}
  for(let attempt=0;attempt<3;attempt++){
    await new Promise(resolve=>setTimeout(resolve,1500));
    const response=await fetch(url,{...options,signal:AbortSignal.timeout(25000),credentials:'omit',redirect:'error'});
    if(response.status===429&&attempt<2){const seconds=Math.min(60,Math.max(20,Number(response.headers.get('retry-after'))||30));console.log(`API rate limit; waiting ${seconds}s`);await new Promise(resolve=>setTimeout(resolve,seconds*1000));continue;}
    if(!response.ok)throw Error(`HTTP ${response.status}: ${url}`);
    const result=(await response.json()).result;await writeFile(cached,JSON.stringify(result??null));return result;
  }
}
function add(track,source){
  if(!track||!/^\d{1,20}$/.test(String(track.id)))return;
  const disclaimers=track.disclaimers||[];
  const notices=disclaimers.filter(d=>typeof d==='string').map(d=>d.replace(/^modal:/,''));
  const rkn=['65256e7f0ec8594f3459e3fa','66aa55afdc3a4f20f02c2f0c'].filter(id=>notices.includes(id));
  if(!rkn.length)return;
  const id=String(track.id),previous=blocked.get(id);
  blocked.set(id,{id,title:track.title||'',version:track.version||'',artists:(track.artists||[]).map(a=>a.name).join(', '),durationMs:track.durationMs||0,albums:(track.albums||[]).map(a=>({id:String(a.id),title:a.title})),available:track.available===true,disclaimers,confirmedBy:'Yandex RKN disclaimer '+rkn.join(', '),checkedAt:previous?.checkedAt||stamp,audio:playable.get(id)?.url||null,sources:[...new Set([...(previous?.sources||[]),source])]});
}
function cachedTracks(value){if(Array.isArray(value)){for(const item of value)cachedTracks(item);}else if(value&&typeof value==='object'){if(value.id&&value.title&&value.durationMs&&Array.isArray(value.artists))add(value,'https://api.music.yandex.net/tracks/'+value.id);for(const item of Object.values(value))if(item&&typeof item==='object')cachedTracks(item);}}
for(const name of await readdir(directory))if(name.endsWith('.json'))try{cachedTracks(JSON.parse(await readFile(directory+'/'+name,'utf8')));}catch(error){failures.push('Cached response '+name+': '+error.message);}
// Every real Yandex ID already present in all connected external catalogs, not just named songs.
const ids=[...playable.values()].filter(track=>!track.synthetic).map(track=>track.id);
if(!cachedOnly&&previous?.coverage?.catalogIds!==ids.length)for(let offset=0;offset<ids.length;offset+=150){try{const result=await json('https://api.music.yandex.net/tracks?track-ids='+ids.slice(offset,offset+150).join(','));for(const t of result||[])add(t,'connected-catalogs');}catch(error){failures.push(String(error.message));}}
try{const album=JSON.parse(await readFile('.research/uncensored/noize-nevsedoma.json','utf8'));for(const t of album.result.volumes.flat())add(t,'https://api.music.yandex.net/albums/35858220/with-tracks');}catch{}
console.log(`Checked ${ids.length} catalog IDs; RKN flagged: ${blocked.size}`);
const names=[...new Set(['Noize MC','Монеточка','Oxxxymiron','Порнофильмы','FACE','MORGENSHTERN','IC3PEAK','Агата Кристи','GUF','Ноггано','АК-47','Слава КПСС','Замай','PHARAOH','Паша Техник','ДДТ','Каста','Кровосток','Ногу свело!','Ляпис Трубецкой','Би-2','Anacondaz','Психея','Сектор Газа','Кино','Markscheider Kunst','Boulevard Depo','Baby Melo',
  'Земфира','DJ Narodnii','Сплин','Дайте танк (!)','Тараканы!','Йорш','Пошлая Молли','Хаски','Джизус','2rbina 2rista','ЛСП','Платина','Scally Milano','YUNG TRAPPA','Найк Борзов','Макс Корж','Аквариум','Борис Гребенщиков','Андрей Макаревич','Машина времени','Бумбокс','Бумбокс','Океан Ельзи','БЕЗ ОБМЕЖЕНЬ','Христина Соловій','Андрій Хливнюк',
  ...[...blocked.values()].flatMap(track=>track.artists.split(', '))])];
const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const queue=cachedOnly?[]:names.filter(name=>!artists.some(artist=>norm(artist.name)===norm(name)));
await Promise.all(Array.from({length:1},async()=>{for(;;){const name=queue.shift();if(!name)break;try{
  const search=await json('https://api.music.yandex.net/search?type=artist&page=0&text='+encodeURIComponent(name));
  const artist=name.toUpperCase()==='FACE'?{id:'5330511',name:'FACE'}:search?.artists?.results?.find(a=>norm(a.name)===norm(name));if(!artist){failures.push('Artist not matched exactly: '+name);continue;}
  let scanned=0,total=0;
  for(let page=0;page<20;page++){
    const url=`https://api.music.yandex.net/artists/${artist.id}/tracks?page=${page}&page-size=500`;
    const result=await json(url);const tracks=result?.tracks||[];
    for(const track of tracks)add(track,url);scanned+=tracks.length;total=result?.pager?.total??scanned;
    if(!tracks.length||scanned>=total)break;
  }
  artists.push({id:String(artist.id),name:artist.name,scanned,total,complete:scanned>=total});
  if(scanned<total)failures.push(`${artist.name}: partial catalog scan ${scanned}/${total}`);
  console.log(`${artist.name}: scanned ${scanned}; RKN total ${blocked.size}`);
}catch(error){failures.push(name+': '+error.message);}}}));
// Public registry mirror is additional coverage, not an assertion that all removed songs are listed.
const registryIds=new Set();
if(!cachedOnly)try{
  const info=JSON.parse(await readFile('.research/uncensored/rkn-dump-info.json','utf8'));
  if(info.size>150*1024*1024)throw Error('Registry dump exceeds 150 MiB safety budget');
  const response=await fetch(info.download_url,{signal:AbortSignal.timeout(120000)});if(!response.ok)throw Error('Registry HTTP '+response.status);
  const lines=createInterface({input:Readable.fromWeb(response.body).pipe(createGunzip()),crlfDelay:Infinity});
  const rows=[];let expanded=0;
  for await(const line of lines){expanded+=line.length;if(expanded>1200*1024*1024)throw Error('Expanded registry too large');if(!line.includes('music.yandex.'))continue;for(const match of line.matchAll(/music\.yandex\.(?:ru|com|kz|by|uz)\/(?:album\/\d+\/)?track\/(\d{1,20})/g)){registryIds.add(match[1]);rows.push(line.slice(0,12000));}}
  await writeFile(directory+'/registry-music-rows.txt',[...new Set(rows)].join('\n'));
  const candidates=[...registryIds];for(let offset=0;offset<candidates.length;offset+=150){const tracks=await json('https://api.music.yandex.net/tracks?track-ids='+candidates.slice(offset,offset+150).join(','));for(const track of tracks||[])add(track,'https://github.com/zapret-info/z-i');}
}catch(error){failures.push('Registry: '+error.message);}
const report={schemaVersion:1,checkedAt:stamp,coverage:{catalogIds:ids.length,artists,registryTrackIds:cachedOnly?previous?.coverage?.registryTrackIds||0:registryIds.size,exhaustive:false,reclassifiedCachedResponses:cachedOnly},count:blocked.size,withAudio:[...blocked.values()].filter(t=>t.audio).length,tracks:[...blocked.values()].sort((a,b)=>a.artists.localeCompare(b.artists,'ru')||a.title.localeCompare(b.title,'ru')),failures:[...new Set([...(previous?.failures||[]),...failures])]};
await mkdir('android/catalog',{recursive:true});await writeFile('android/catalog/rkn-index.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({count:report.count,withAudio:report.withAudio,artists:artists.length,registryIds:registryIds.size,failures},null,2));
