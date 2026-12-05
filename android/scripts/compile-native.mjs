import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { unzipSync } from 'fflate';
import path from 'node:path';
const tools=path.resolve('.research/android-tools');
const build=path.resolve('.research/android-native');
const decoded=path.resolve(process.argv[2]||'.research/android-decoded');
await mkdir(build,{recursive:true});
try {await readFile(path.join(tools,'android.jar'));}catch{
  const zip=unzipSync(await readFile(path.join(tools,'platform.zip')),{filter:entry=>entry.name.endsWith('/android.jar')});
  const jar=Object.values(zip)[0];if(!jar)throw Error('Android SDK archive has no android.jar');
  await writeFile(path.join(tools,'android.jar'),jar);
}
async function run(command,args){console.log(command,args.join(' '));const code=await new Promise((resolve,reject)=>{const p=spawn(command,args,{stdio:'inherit',windowsHide:true});p.on('error',reject);p.on('close',resolve);});if(code!==0)throw Error(`${command} exited ${code}`);}
const native='android/native/org/pulse/fckcensor';
const sources=(await readdir(native)).filter(n=>n.endsWith('.java')).map(n=>path.join(native,n));
const classes=path.join(build,'classes'),dex=path.join(build,'dex');
await mkdir(classes,{recursive:true});await mkdir(dex,{recursive:true});
await run('javac',['-encoding','UTF-8','-source','8','-target','8','-classpath',path.join(tools,'android.jar'),'-d',classes,...sources]);
await run('jar',['--create','--file',path.join(build,'native.jar'),'-C',classes,'.']);
const jadx=path.join(tools,'jadx/lib/jadx-1.5.7-all.jar');
await run('java',['-cp',jadx,'com.android.tools.r8.D8','--min-api','24','--lib',path.join(tools,'android.jar'),'--output',dex,path.join(build,'native.jar')]);
await run('java',['-cp',jadx,'com.android.tools.smali.baksmali.Main','disassemble',path.join(dex,'classes.dex'),'-o',path.join(decoded,'smali_classes8')]);
console.log('Native Java compiled and disassembled into classes8');
