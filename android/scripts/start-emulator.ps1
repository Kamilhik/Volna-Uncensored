$ErrorActionPreference = 'Stop'
$workspace = (Get-Location).Path
$testRoot = Join-Path $workspace '.research/android-emulator'
$avdRoot = Join-Path $testRoot 'avd'
$avdPath = Join-Path $avdRoot 'pulse-fckcensor.avd'
$runtime = Join-Path $env:LOCALAPPDATA 'Programs/ApkStart/resources/runtime'
$image = Join-Path $runtime 'system-images/android-34/google_apis_playstore/x86_64'
if (!(Test-Path -LiteralPath (Join-Path $image 'system.img'))) { throw 'Android test image is missing' }
New-Item -ItemType Directory -Force -Path $avdPath | Out-Null
$config = @(
  'AvdId=pulse-fckcensor', 'avd.ini.displayname=Pulse FckCensor Test', 'avd.ini.encoding=UTF-8',
  'abi.type=x86_64', 'hw.cpu.arch=x86_64', 'hw.cpu.ncore=4', 'hw.ramSize=2048', 'vm.heapSize=256',
  "image.sysdir.1=$($image.Replace('\','/'))/", 'tag.id=google_apis_playstore',
  'disk.dataPartition.size=2048M', 'hw.gpu.enabled=yes', 'hw.gpu.mode=swiftshader_indirect',
  'hw.keyboard=yes', 'hw.lcd.width=720', 'hw.lcd.height=1280', 'hw.lcd.density=320',
  'hw.mainKeys=no', 'hw.audioInput=no', 'hw.camera.back=none', 'hw.camera.front=none', 'hw.sdCard=no'
)
$config | Set-Content -LiteralPath (Join-Path $avdPath 'config.ini') -Encoding utf8
@('avd.ini.encoding=UTF-8', "path=$avdPath", 'target=android-34') | Set-Content -LiteralPath (Join-Path $avdRoot 'pulse-fckcensor.ini') -Encoding utf8
$env:ANDROID_AVD_HOME = $avdRoot
$env:ANDROID_SDK_ROOT = $runtime
$env:ANDROID_EMULATOR_HOME = $testRoot
$process = Start-Process -FilePath (Join-Path $runtime 'emulator/emulator.exe') -ArgumentList @('-avd','pulse-fckcensor','-no-window','-no-audio','-no-snapshot','-gpu','swiftshader_indirect','-port','5562') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $testRoot 'stdout.log') -RedirectStandardError (Join-Path $testRoot 'stderr.log') -PassThru
Write-Output "Test emulator PID $($process.Id); AVD data stays in $testRoot"
