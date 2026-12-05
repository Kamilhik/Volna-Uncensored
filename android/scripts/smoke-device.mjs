import{execFile}from'node:child_process';
import{promisify}from'node:util';
import{readFile,writeFile,mkdir}from'node:fs/promises';
import{createHash}from'node:crypto';
const exec=promisify(execFile);
const adb=process.env.LOCALAPPDATA+'/Programs/ApkStart/resources/runtime/platform-tools/adb.exe';
// Dedicated disposable emulator created by start-emulator.mjs, never a user's phone.
const serial='emulator-5562';
const command=async args=>(await exec(adb,['-s',serial,...args],{windowsHide:true,maxBuffer:8*1024*1024})).stdout;
async function ui(){await command(['shell','uiautomator','dump','/sdcard/pulse-smoke.xml']);return command(['shell','cat','/sdcard/pulse-smoke.xml']);}
function center(xml,label){for(const node of xml.matchAll(/<node\b[^>]+>/g)){const text=node[0].match(/\btext="([^"]*)"/)?.[1];if(text?.toLowerCase()===label.toLowerCase()){const b=node[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);if(b)return[String(Math.round((Number(b[1])+Number(b[3]))/2)),String(Math.round((Number(b[2])+Number(b[4]))/2))];}}return null;}
const apk='dist/android/Yandex-Music-FckCensor-24026582-test.apk';
const report={checkedAt:new Date().toISOString(),serial,apkSha256:createHash('sha256').update(await readFile(apk)).digest('hex'),uiButton:false,selfTest:false,playback:[]};
console.log((await command(['install','-r',apk])).trim());
await command(['shell','am','force-stop','ru.yandex.music']);await command(['logcat','-c']);
await command(['shell','am','start','-W','-n','ru.yandex.music/ru.yandex.music.main.MainScreenActivity']);
let xml=await ui();const deny=center(xml,'Don’t allow');if(deny){
 await command(['shell','input','tap',...deny]);xml=await ui();
 // Updating while Android's permission dialog is open can leave its old task behind.
 // Dismissing that orphan closes the old task; launch the newly installed process once.
 if(!center(xml,'FCKCENSOR')){await command(['shell','am','start','-W','-n','ru.yandex.music/ru.yandex.music.main.MainScreenActivity']);xml=await ui();}
}
const button=center(xml,'FCKCENSOR');if(!button)throw Error('Visible entry button missing');
await command(['shell','input','tap',...button]);xml=await ui();
const rkn=JSON.parse(await readFile('android/catalog/rkn-index.json','utf8'));
if(!xml.includes('БЛОКИРОВКИ РКН: '+rkn.count))throw Error('Visible button did not open native catalog');
report.uiButton=true;console.log('PASS: visible button opens native catalog without account login');
for(const id of ['137292084','34972337','151855578']){
 await command(['shell','am','force-stop','ru.yandex.music']);
 await command(['shell','am','start','-W','-n','ru.yandex.music/org.pulse.fckcensor.LibraryActivity','--ez','pulse_self_test','true','--es','pulse_play_id',id]);
 const deadline=Date.now()+25000;let logs='',playing;
 do{logs=await command(['logcat','-d','PulseFckCensor:I','PassportRuntime:E','AndroidRuntime:E','*:S']);playing=logs.match(new RegExp('PLAYING id='+id+' duration=(\\d+)'));if(playing)break;if(logs.includes('SELFTEST FAILED')||logs.includes('Application exception'))throw Error(logs.slice(-3000));await new Promise(r=>setTimeout(r,500));}while(Date.now()<deadline);
 if(!playing)throw Error('Playback not confirmed: '+id+'\n'+logs.slice(-3000));
 if(!logs.includes('SELFTEST PASS: stream DTO, cast DTO, MP3/AAC/FLAC codecs'))throw Error('Native adapter smoke test missing');
 report.selfTest=true;report.playback.push({id,durationMs:Number(playing[1]),ok:true});console.log('PASS: audio '+id+' duration='+playing[1]);
}
await mkdir('.research',{recursive:true});
await writeFile('.research/android-smoke-test.json',JSON.stringify(report,null,2)+'\n');
await writeFile('.research/android-runtime.log',await command(['logcat','-d','PulseFckCensor:I','PassportRuntime:E','AndroidRuntime:E','*:S']));
console.log(JSON.stringify(report,null,2));
