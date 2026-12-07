import{readdir,lstat,readFile,writeFile,mkdir}from'node:fs/promises';
import{spawn}from'node:child_process';import{createHash}from'node:crypto';import path from'node:path';
const root=path.resolve(import.meta.dirname,'..');
const {version}=JSON.parse(await readFile(path.join(root,'package.json')));
const source=path.join(root,`dist/Volna-Native-${version}-win-x64`);
const compiler=path.resolve(process.argv.slice(2).find(arg=>arg!=='--fifine')||path.join(root,'../../.research/build-tools/nsis/makensis.exe'));
const product='Volna Uncensored';
const legacyExe='Volna Uncensored.exe';
// The FIFINE plugin recognises the desktop player's process by this filename.
const installedExe='Яндекс Музыка.exe';
const uninstallKey='Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\VolnaUncensored';
const release=path.join(root,'dist/release');await mkdir(release,{recursive:true});
const output=path.join(release,`Volna-Uncensored-Setup-${version}.exe`);
const files=[],dirs=[];
async function visit(dir){for(const item of await readdir(path.join(source,dir),{withFileTypes:true})){const rel=path.join(dir,item.name);if((await lstat(path.join(source,rel))).isSymbolicLink())throw Error('Installer payload must not contain links');if(item.isDirectory()){dirs.push(rel);await visit(rel);}else files.push(rel);}}
await visit('');if(!files.includes(installedExe)||!files.includes('resources\\app.asar'))throw Error('Native app not built');
if(files.includes(legacyExe))throw Error('The build still contains the legacy executable');
const preflightFiles=[...files,legacyExe];
const quote=value=>String(value).replaceAll('$','$$').replaceAll('"','$\\"');
const script=[
 'Unicode true','!include "MUI2.nsh"','!include "FileFunc.nsh"',
 `Name "${product}"`,`BrandingText "${product}"`,`OutFile "${quote(output)}"`,
 `InstallDir "$LOCALAPPDATA\\Programs\\${product}"`,
 `InstallDirRegKey HKCU "${uninstallKey}" "DisplayIcon"`,
 'RequestExecutionLevel user','SetCompressor /SOLID zlib',
 `VIProductVersion "${version}.0"`,`VIAddVersionKey "ProductName" "${product}"`,`VIAddVersionKey "FileDescription" "${product} Setup"`,`VIAddVersionKey "FileVersion" "${version}"`,
 'Var TestMode','!insertmacro MUI_PAGE_WELCOME','!insertmacro MUI_PAGE_DIRECTORY','!insertmacro MUI_PAGE_INSTFILES','!insertmacro MUI_PAGE_FINISH','!insertmacro MUI_UNPAGE_CONFIRM','!insertmacro MUI_UNPAGE_INSTFILES','!insertmacro MUI_LANGUAGE "Russian"',
 'Function .onInit','  SetShellVarContext current','  StrCpy $TestMode "0"','  ${GetParameters} $R0','  ${GetOptions} $R0 "/TEST=" $TestMode','FunctionEnd',
 `Section "${product}"`,'  SetOutPath "$INSTDIR"','  SetOverwrite on','  preflight:',
 ...preflightFiles.flatMap((rel,index)=>[
  `  IfFileExists "$INSTDIR\\${quote(rel)}" 0 preflight_${index}`,'  ClearErrors',
  `  FileOpen $R1 "$INSTDIR\\${quote(rel)}" a`,'  IfErrors files_locked','  FileClose $R1',`  preflight_${index}:`,
 ]),
 '  Goto extract_payload','  files_locked:',
 '  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Закройте Volna Uncensored и повторите установку. Один из файлов приложения сейчас используется." /SD IDCANCEL IDRETRY preflight',
 '  SetErrorLevel 2','  Quit','  extract_payload:','  ClearErrors',`  File /r "${quote(source)}\\*.*"`,'  IfErrors extraction_failed',
 '  WriteUninstaller "$INSTDIR\\Uninstall.exe"','  IfErrors extraction_failed',
 `  Delete "$INSTDIR\\${legacyExe}"`,'  IfErrors extraction_failed',
 '  StrCmp $TestMode "1" done',
 `  CreateDirectory "$SMPROGRAMS\\${product}"`,`  CreateShortcut "$SMPROGRAMS\\${product}\\${product}.lnk" "$INSTDIR\\${installedExe}"`,`  CreateShortcut "$DESKTOP\\${product}.lnk" "$INSTDIR\\${installedExe}"`,
 `  WriteRegStr HKCU "${uninstallKey}" "DisplayName" "${product}"`,
 `  WriteRegStr HKCU "${uninstallKey}" "DisplayVersion" "${version}"`,
 `  WriteRegStr HKCU "${uninstallKey}" "UninstallString" '$\\"$INSTDIR\\Uninstall.exe$\\"'`,
 `  WriteRegStr HKCU "${uninstallKey}" "DisplayIcon" "$INSTDIR\\${installedExe}"`,
 '  done:','  Goto installation_finished','  extraction_failed:','  SetErrorLevel 3',
 '  MessageBox MB_OK|MB_ICONSTOP "Не удалось обновить все файлы Volna. Закройте приложение и повторите установку." /SD IDOK','  Quit','  installation_finished:',
 'SectionEnd','Section "Uninstall"','  SetShellVarContext current',
 ...preflightFiles.map(rel=>`  Delete "$INSTDIR\\${quote(rel)}"`),
 '  Delete "$INSTDIR\\Uninstall.exe"',...dirs.sort((a,b)=>b.length-a.length).map(rel=>`  RMDir "$INSTDIR\\${quote(rel)}"`),'  RMDir "$INSTDIR"',
 `  Delete "$DESKTOP\\${product}.lnk"`,`  Delete "$SMPROGRAMS\\${product}\\${product}.lnk"`,`  RMDir "$SMPROGRAMS\\${product}"`,
 `  DeleteRegKey HKCU "${uninstallKey}"`,'SectionEnd',
].join('\r\n')+'\r\n';
const scriptPath=path.join(release,'installer.nsi');await writeFile(scriptPath,'\ufeff'+script);
await new Promise((resolve,reject)=>{const child=spawn(compiler,['/V2',scriptPath],{windowsHide:true,stdio:'inherit'});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('NSIS exited '+code)));});
const bytes=await readFile(output);await writeFile(output+'.sha256',createHash('sha256').update(bytes).digest('hex')+'  '+path.basename(output)+'\n');
await writeFile(path.join(release,'installer-manifest.json'),JSON.stringify({product,version,bytes:bytes.length,files,appDataPreserved:true},null,2)+'\n');
console.log(JSON.stringify({installer:output,bytes:bytes.length},null,2));
