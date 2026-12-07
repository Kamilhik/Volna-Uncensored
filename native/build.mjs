import{readFile,writeFile,mkdir,cp,readdir,unlink}from'node:fs/promises';
import{createHash}from'node:crypto';
import path from'node:path';
import * as asar from'@electron/asar';
import{build}from'esbuild';
import{patchMain,patchRenderer}from'./patch.mjs';
const root=path.resolve(import.meta.dirname,'..');
const {version}=JSON.parse(await readFile(path.join(root,'package.json')));
const source=path.resolve(process.argv[2]||path.join(root,'../../.research/volna-clean/app'));
const destination=path.join(root,`dist/Volna-Native-${version}-win-x64`);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
if(source===destination||destination.startsWith(source+path.sep))throw Error('Overlapping source and destination');
const archive=path.join(source,'resources/app.asar'),stock=await readFile(archive),headerLength=stock.readUInt32LE(12),dataStart=8+stock.readUInt32LE(4),headerBytes=stock.subarray(16,16+headerLength),header=JSON.parse(headerBytes),names=asar.listPackage(archive);
const pkg=JSON.parse(asar.extractFile(archive,'package.json'));
if(pkg.version!=='5.130.1'||names.some(name=>/pulsesync|wolfylibrary/i.test(name)))throw Error('A clean official Yandex Music 5.130.1 base is required');
if(sha(stock)!=='5d8d31ef89d05be0b3c05eb48c435c867db517a47988448b1632527882e3dade')throw Error('Official base checksum mismatch');
const replacements=new Map(),add=(name,bytes)=>replacements.set(name,Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes));
pkg.main='./volna-entry.cjs';pkg.name='VolnaUncensored';pkg.volna={version,engine:'volna-native',baseVersion:pkg.version,dataRepository:'Kamilhik/Volna-Uncensored-Data',profile:'VolnaUncensored'};
add('volna-entry.cjs',await readFile(path.join(root,'native/entry.cjs')));
add('volna/main.cjs',await readFile(path.join(root,'native/main.cjs')));
for(const name of ['discord.cjs','cover.cjs','rpc-preload.cjs','rpc-settings.html','rpc-settings.js','theme.cjs'])add('volna/'+name,await readFile(path.join(root,'native',name)));
add('volna/updater.cjs',(await readFile(path.join(root,'native/updater.cjs'),'utf8')).replace("VERSION='0.1.0'",`VERSION='${version}'`));
add('volna/catalogue.json',await readFile(path.join(root,'../Volna-Uncensored-Data/list_v2.json')));
add('index.js',patchMain(asar.extractFile(archive,'index.js').toString()));
add('preload.js',Buffer.concat([asar.extractFile(archive,'preload.js'),await readFile(path.join(root,'native/preload.cjs'))]));
const runtime=await build({entryPoints:[path.join(root,'native/runtime.mjs')],bundle:true,write:false,format:'iife',platform:'browser',target:'chrome130',minify:false,legalComments:'inline'});
add('app/volna/runtime.js',runtime.outputFiles[0].contents);
const hooks=[];
for(const name of names){
 const normalized=name.slice(1).replaceAll('\\','/');
 if(/^app\/.*\.html$/.test(normalized)){
  const html=asar.extractFile(archive,name.slice(1)).toString();
  if(html.includes('<head>'))add(normalized,html.replace('<head>','<head><script src="/volna/runtime.js"></script>'));
 }
 if(/^app\/_next\/static\/chunks\/.*\.js$/.test(normalized)){
  const text=asar.extractFile(archive,name.slice(1)).toString();
  if(!['getTracksMeta','getArtistTracks','getAlbumWithRichTracks','getInstantMixedSearch','getSpecialHeader','getMediaSourceBatch','getPlaylist','setTracks','collection/sync','new MediaMetadata'].some(word=>text.includes(word)))continue;
  const result=patchRenderer(text);if(result.hooks.length){add(normalized,result.code);hooks.push({file:normalized,methods:result.hooks});}
 }
}
for(const kind of ['tracks','albums','artists','search','landing','player','library','collection','media-artwork'])if(!hooks.some(row=>row.methods.some(method=>method.kind===kind)))throw Error('Missing native integration: '+kind);
pkg.volna.revision=sha(Buffer.concat([...replacements.values()]));add('package.json',JSON.stringify(pkg));
let offset=stock.length-dataStart;
for(const[name,bytes]of replacements){let node=header;for(const part of name.split('/')){node.files??={};node.files[part]??={};node=node.files[part];}for(const key of Object.keys(node))delete node[key];const blocks=[];for(let i=0;i<bytes.length;i+=4194304)blocks.push(sha(bytes.subarray(i,i+4194304)));if(!blocks.length)blocks.push(sha(Buffer.alloc(0)));Object.assign(node,{size:bytes.length,offset:String(offset),integrity:{algorithm:'SHA256',hash:sha(bytes),blockSize:4194304,blocks}});offset+=bytes.length;}
const json=Buffer.from(JSON.stringify(header)),payload=Math.ceil((json.length+4)/4)*4,nextHeader=Buffer.alloc(12+payload);nextHeader.writeUInt32LE(4,0);nextHeader.writeUInt32LE(payload+4,4);nextHeader.writeUInt32LE(payload,8);nextHeader.writeUInt32LE(json.length,12);json.copy(nextHeader,16);
await mkdir(path.join(destination,'resources'),{recursive:true});
for(const item of await readdir(source,{withFileTypes:true}))if(!item.name.endsWith('.exe')||!item.name.startsWith('Яндекс'))await cp(path.join(source,item.name),path.join(destination,item.name),{recursive:true,force:false,errorOnExist:false});
const next=Buffer.concat([nextHeader,stock.subarray(dataStart),...replacements.values()]);await writeFile(path.join(destination,'resources/app.asar'),next);
const executableName='Яндекс Музыка.exe';
const executable=await readFile(path.join(source,executableName)),oldHash=Buffer.from(sha(headerBytes)),position=executable.indexOf(oldHash);
if(position<0||executable.indexOf(oldHash,position+1)>=0)throw Error('Unknown official executable integrity resource');Buffer.from(sha(json)).copy(executable,position);await writeFile(path.join(destination,executableName),executable);
await unlink(path.join(destination,'Volna Uncensored.exe')).catch(error=>{if(error.code!=='ENOENT')throw error;});
const built=path.join(destination,'resources/app.asar');for(const[name,bytes]of replacements)if(!asar.extractFile(built,name.replaceAll('/',path.sep)).equals(bytes))throw Error('Built asset mismatch: '+name);
if(asar.listPackage(built).some(name=>/pulsesync|wolfylibrary/i.test(name)))throw Error('Unexpected upstream mod file');
const report={builtAt:new Date().toISOString(),product:'Volna Uncensored',version,engine:'volna-native',baseVersion:pkg.version,source:'official-yandex-installer',sourceAsarSha256:sha(stock),asarSha256:sha(next),exeSha256:sha(executable),profile:'VolnaUncensored',hooks,pulseSync:false,pulseSyncSdk:false};
await writeFile(path.join(destination,'BUILD-INFO.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({directory:destination,...report},null,2));
