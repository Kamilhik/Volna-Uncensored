import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const serial=process.argv[2];
if(!serial)throw Error('Explicit authorized device serial is required');
const exec=promisify(execFile),adb=process.env.LOCALAPPDATA+'/Programs/ApkStart/resources/runtime/platform-tools/adb.exe';
const command=async args=>(await exec(adb,['-s',serial,...args],{windowsHide:true,maxBuffer:4*1024*1024,timeout:120000})).stdout;
const apk='dist/android/Volna-Uncensored-24026582.apk';
const report={checkedAt:new Date().toISOString(),apkSha256:createHash('sha256').update(await readFile(apk)).digest('hex'),install:false,selfTest:false,playback:[]};
// Updating our existing package preserves account and app data. Never clear data or logs.
console.log((await command(['install','-r',apk])).trim());report.install=true;
await command(['push',apk,'/sdcard/Download/Volna-Uncensored.apk']);
for(const id of ['137292084','600000001000165','600000827774199']){
 await command(['shell','am','force-stop','ru.yandex.music']);
 await command(['shell','am','start','-W','-n','ru.yandex.music/org.pulse.fckcensor.LibraryActivity','--ez','pulse_self_test','true','--es','pulse_play_id',id]);
 const pid=(await command(['shell','pidof','ru.yandex.music'])).trim().split(/\s/)[0];if(!/^\d+$/.test(pid))throw Error('App process missing');
 const deadline=Date.now()+35000;let logs='',playing;
 do{
  logs=await command(['logcat','-d','--pid',pid,'PulseFckCensor:V','*:S']);
  // This tag contains only our adapter diagnostics. Strip any network address.
  logs=logs.replace(/https?:\/\/[^\s]+/g,'[audio URL]');
  if(logs.includes('SELFTEST FAILED')||logs.includes('Application exception'))throw Error(logs.slice(-5000));
  playing=logs.match(new RegExp('PLAYING id='+id+' duration=(\\d+)'));
  if(playing&&logs.includes('SELFTEST PASS:'))break;
  await new Promise(resolve=>setTimeout(resolve,750));
 }while(Date.now()<deadline);
 if(!playing||!logs.includes('SELFTEST PASS:'))throw Error('Playback/self-test not confirmed: '+id+'\n'+logs.slice(-4000));
 report.selfTest=true;report.playback.push({id,durationMs:Number(playing[1]),ok:true});
 console.log('PASS native metadata and direct catalogue playback: '+id+' ('+playing[1]+' ms)');
 await mkdir('.research',{recursive:true});await writeFile('.research/android-volna-phone-adapter.log',logs);
}
// Stop test playback and leave the ordinary application screen open.
await command(['shell','am','force-stop','ru.yandex.music']);
await command(['shell','am','start','-W','-n','ru.yandex.music/ru.yandex.music.main.MainScreenActivity']);
await writeFile('dist/android/oneplus-verification.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
