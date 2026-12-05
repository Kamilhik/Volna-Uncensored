import{readFile,writeFile,mkdir}from'node:fs/promises';
import{createHash}from'node:crypto';
import{unzipSync}from'fflate';
const folder='.research/android-tools/build-tools-36';
const archive='.research/android-tools/build-tools-36.zip';
const expected='f16ccffd34de8790dede813a6c7d8e2c11a27b50';
let bytes;try{bytes=await readFile(archive);}catch{}
if(!bytes||createHash('sha1').update(bytes).digest('hex')!==expected){
  const response=await fetch('https://dl.google.com/android/repository/build-tools_r36_windows.zip',{signal:AbortSignal.timeout(240000)});
  if(!response.ok)throw Error('SDK download HTTP '+response.status);
  const chunks=[];let total=0,last=0;
  for await(const chunk of response.body){chunks.push(Buffer.from(chunk));total+=chunk.length;if(total-last>5*1024*1024){console.log('SDK downloaded '+Math.round(total/1024/1024)+' MiB');last=total;}}
  bytes=Buffer.concat(chunks);
  if(bytes.length!==58699878||createHash('sha1').update(bytes).digest('hex')!==expected)throw Error('Official SDK checksum mismatch');
  await writeFile(archive,bytes);
}
await mkdir(folder,{recursive:true});
const files=unzipSync(bytes,{filter:entry=>/\/(?:zipalign\.exe|[^/]+\.dll)$/.test(entry.name)});
for(const[name,value]of Object.entries(files))await writeFile(folder+'/'+name.split('/').pop(),value);
console.log('Official Build Tools 36 zipalign extracted; checksum verified');
