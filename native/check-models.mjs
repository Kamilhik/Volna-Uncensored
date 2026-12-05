import * as asar from '@electron/asar';
import vm from 'node:vm';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {createCatalogue} from './catalogue.mjs';
import {verifyLibrary} from './verify-library.mjs';
const root=path.resolve(import.meta.dirname,'..');
const {version}=JSON.parse(await readFile(path.join(root,'package.json')));
const archive=path.join(root,`dist/Volna-Native-${version}-win-x64/resources/app.asar`);
const modules={},cache={};
process.on('uncaughtException',error=>{console.error(error.name+': '+error.message);console.error(error.stack?.split('\n').slice(1,7).join('\n'));process.exit(1);});
const context=vm.createContext({console,URL,URLSearchParams,TextEncoder,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,performance,AbortController,structuredClone,crypto:globalThis.crypto});
context.self=context;context.window=context;context.global=context;context.navigator={language:'ru',userAgent:'Volna compatibility test'};context.location=new URL('https://music.yandex.ru');context.addEventListener=()=>{};context.removeEventListener=()=>{};
context.webpackChunk_N_E={push(chunk){for(const [id,factory]of Object.entries(chunk[1]))modules[id]??=factory;}};
for(const name of asar.listPackage(archive)){
 if(!/\\app\\_next\\static\\chunks\\.*\.js$/.test(name)||/\\webpack-/.test(name))continue;
 const text=asar.extractFile(archive,name.slice(1)).toString();
 if(/(?:self|globalThis)\.webpackChunk_N_E/.test(text))vm.runInContext(text,context,{filename:name,timeout:3000});
}
function requireModule(id){if(cache[id])return cache[id].exports;if(!modules[id])throw Error('Missing webpack module '+id);const module={exports:{}};cache[id]=module;try{modules[id](module,module.exports,requireModule);}catch(e){delete cache[id];throw e;}return module.exports;}
requireModule.d=(target,fields)=>{for(const[name,get]of Object.entries(fields))if(!Object.hasOwn(target,name))Object.defineProperty(target,name,{get,enumerable:true});};
requireModule.o=(object,key)=>Object.hasOwn(object,key);
requireModule.r=target=>Object.defineProperty(target,'__esModule',{value:true});
requireModule.n=module=>{const getter=module?.__esModule?()=>module.default:()=>module;requireModule.d(getter,{a:getter});return getter;};
requireModule.nmd=module=>module;requireModule.g=context;requireModule.p='/';
// Models' URL/store views are not exercised by snapshot validation.
cache[50633]={exports:{M:()=>({})}};
cache[35994]={exports:{R:()=>({href:'/artist/5330511'})}};
cache[38514]={exports:{L:()=>({href:'/album/1'})}};
const snapshot=JSON.parse(await readFile(path.join(root,'../Volna-Uncensored-Data/list_v2.json')));
const catalogue=createCatalogue(snapshot),tracks=catalogue.artistTracks('5330511');
const artists=Object.assign({},...snapshot.sources.map(source=>source.artists));
const albums=Object.assign({},...snapshot.sources.map(source=>source.albums));
const enrichArtist=artist=>({...artist,...artists[String(artist.id)]});
const enrichAlbum=album=>{const value={...album,...albums[String(album.id)]};return{...value,artists:value.artists?.map(enrichArtist)};};
const adapter=requireModule(76626).v;
const trackModel=requireModule(96826).v;
console.log('Native track adapter loaded, records:',tracks.length);
for(const track of tracks){const result=adapter(structuredClone(track));if(result.title!==track.title)throw Error('Invalid title');try{trackModel.create(result,{});}catch(error){console.error('Rejected track',track.id);console.error(String(error.message).slice(0,2500));process.exitCode=1;break;}}
console.log('Native adapter accepted every FACE record.');
console.log(`Embedded artist/album snapshots cover ${Object.keys(albums).length} albums and ${Object.keys(artists).length} artists.`);
verifyLibrary({context,modules,cache,requireModule,catalogue,adapter,trackModel});

