import{readFile}from'node:fs/promises';
import{unzipSync}from'fflate';
const needle=process.argv[2]||'application signature mismatch';
const dexes=unzipSync(await readFile('.research/android-original/b77b910b-0fe0-4599-81c3-91464e9661b0.apk'),{filter:entry=>/^classes\d*\.dex$/.test(entry.name)});
for(const[name,array]of Object.entries(dexes)){
 const b=Buffer.from(array);const u32=o=>b.readUInt32LE(o),u16=o=>b.readUInt16LE(o);
 function uleb(cursor){let n=0,shift=0,v;do{v=b[cursor.p++];n|=(v&127)<<shift;shift+=7;}while(v&128);return n>>>0;}
 const stringOff=u32(60),typeOff=u32(68),methodOff=u32(92),strings=[];const hits=new Set();
 for(let i=0;i<u32(56);i++){const c={p:u32(stringOff+i*4)};uleb(c);const end=b.indexOf(0,c.p);const s=b.toString('utf8',c.p,end);strings.push(s);if(process.argv.includes('--exact')?s===needle:s.includes(needle))hits.add(i);}
 if(!hits.size)continue;
 function visit(count,cursor){let index=0;for(let i=0;i<count;i++){index+=uleb(cursor);uleb(cursor);const code=uleb(cursor);if(!code)continue;const end=code+16+u32(code+12)*2;for(let p=code+16;p<end-2;p+=2){const op=b[p];if((op===0x1a&&hits.has(u16(p+2)))||(op===0x1b&&p+6<=end&&hits.has(u32(p+2)))){const method=methodOff+index*8;const owner=strings[u32(typeOff+u16(method)*4)];console.log(JSON.stringify({dex:name,owner,method:strings[u32(method+4)],string:strings[op===0x1a?u16(p+2):u32(p+2)]}));}}}}
 for(let i=0;i<u32(96);i++){const offset=u32(u32(100)+i*32+24);if(!offset)continue;const cursor={p:offset};const sf=uleb(cursor),inf=uleb(cursor),dm=uleb(cursor),vm=uleb(cursor);for(let f=0;f<sf+inf;f++){uleb(cursor);uleb(cursor);}visit(dm,cursor);visit(vm,cursor);}
}
