import { mkdir, writeFile, open } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
const root=path.resolve(process.env.PULSE_FCKCENSOR_TEST_ROOT||'.research/android-emulator');
const avdRoot=path.join(root,'avd'), avd=path.join(avdRoot,'pulse-fckcensor.avd');
const runtime=path.join(process.env.LOCALAPPDATA,'Programs/ApkStart/resources/runtime');
const image=path.join(runtime,'system-images/android-34/google_apis_playstore/x86_64');
await mkdir(avd,{recursive:true});
await writeFile(path.join(avd,'config.ini'),[
  'AvdId=pulse-fckcensor','avd.ini.displayname=Pulse FckCensor Test','avd.ini.encoding=UTF-8',
  'abi.type=x86_64','hw.cpu.arch=x86_64','hw.cpu.ncore=4','hw.ramSize=2048','vm.heapSize=256',
  'image.sysdir.1='+image.replaceAll('\\','/')+'/', 'tag.id=google_apis_playstore',
  'disk.dataPartition.size=6144M','hw.gpu.enabled=yes','hw.gpu.mode=swiftshader_indirect',
  'hw.keyboard=yes','hw.lcd.width=720','hw.lcd.height=1280','hw.lcd.density=320',
  'hw.mainKeys=no','hw.audioInput=no','hw.camera.back=none','hw.camera.front=none','hw.sdCard=no',
].join('\n')+'\n');
await writeFile(path.join(avdRoot,'pulse-fckcensor.ini'),`avd.ini.encoding=UTF-8\npath=${avd}\ntarget=android-34\n`);
const stdout=await open(path.join(root,'stdout.log'),'w'), stderr=await open(path.join(root,'stderr.log'),'w');
const software=process.env.PULSE_FCKCENSOR_EMULATOR_SOFTWARE==='1';
const child=spawn(path.join(runtime,'emulator/emulator.exe'),['-avd','pulse-fckcensor','-no-window','-no-audio','-no-snapshot','-no-boot-anim','-no-metrics','-show-kernel','-gpu','swiftshader_indirect','-port','5562',...(software?['-accel','off','-cores','2','-feature','-Vulkan']:[])],{
  detached:true,windowsHide:true,stdio:['ignore',stdout.fd,stderr.fd],
  env:{...process.env,ANDROID_AVD_HOME:avdRoot,ANDROID_SDK_ROOT:runtime,ANDROID_EMULATOR_HOME:root},
});
child.unref();await stdout.close();await stderr.close();console.log(`Dedicated headless emulator PID ${child.pid}; data: ${root}`);
