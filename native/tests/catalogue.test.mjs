import{test}from'node:test';
import assert from'node:assert/strict';
import{readFileSync}from'node:fs';
import{createCatalogue}from'../catalogue.mjs';
const data=JSON.parse(readFileSync(new URL('../../../Volna-Uncensored-Data/list_v2.json',import.meta.url)));
const c=createCatalogue(data);
test('all FACE recordings have real covers and native album metadata',()=>{
 const tracks=c.artistTracks('5330511');assert.equal(tracks.length,152);for(const t of tracks){assert.ok(t.coverUri);assert.ok(t.artists[0].coverUri);assert.equal(t.available,true);assert.ok(c.urls.has(String(t.id)));}
 const albums=c.artistAlbums('5330511');assert.equal(albums.length,34);assert.ok(albums.every(a=>a.coverUri));
});
test('FACE list uses descending public popularity, keeping unknown counts last',()=>{
 const tracks=c.artistTracks(5330511);assert.equal(tracks[0].title.toLowerCase(),'антидепрессант');for(let i=1;i<tracks.length;i++)assert.ok(c.score(tracks[i-1])>=c.score(tracks[i]));assert.equal(tracks.filter(t=>c.score(t)>0).length,138);
});
test('native search handles mixed type arrays, Cyrillic and all 152 paginated tracks',()=>{
 const result=[];for(let page=0;page<5;page++){const r=c.search({results:[],bestResults:[],lastPage:true},{text:'фейс',type:['track','artist','album'],filter:'tracks',page,pageSize:36});result.push(...r.results.map(row=>String(row.track.id)));}
 assert.equal(new Set(result).size,152);const all=c.search({results:[],bestResults:[]},{text:'FACE',type:['track','artist'],withBestResults:true});assert.equal(all.bestResults[0].best_result_artist.artist.id,5330511);assert.equal(all.results[0].track.title.toLowerCase(),'антидепрессант');
});
test('rich album responses contain full native tracks in the release order',()=>{
 for(const album of c.albums.values()){const a=c.album(album.id,true);assert.deepEqual(a.volumes.flat().map(t=>String(t.id)),album.volumes.flat().map(t=>String(t.id)));assert.ok(a.volumes.flat().every(t=>t.title&&t.artists.length));}
});
test('restoration removes only RKN notices for recordings with audio',()=>{
 const code='65256e7f0ec8594f3459e3fa';const track={id:112870622,durationMs:188240,available:false,disclaimers:['foreignAgent:abc','modal:'+code,'modal','modal:66aa55afdc3a4f20f02c2f0c']};const restored=c.restore(track);assert.equal(restored.available,true);assert.deepEqual(restored.disclaimers,['foreignAgent:abc']);const unknown={...track,id:999};assert.deepEqual(c.restore(unknown),unknown);
});
