import{readdir,lstat,readFile,writeFile,mkdir}from'node:fs/promises';
import{spawn}from'node:child_process';import{createHash}from'node:crypto';import path from'node:path';
const root=path.resolve(import.meta.dirname,'..'),source=path.join(root,'dist/Volna-Native-0.2.0-win-x64');
const compiler=path.resolve(process.argv[2]||path.join(root,'../../.research/build-tools/nsis/makensis.exe'));
const release=path.join(root,'dist/release');await mkdir(release,{recursive:true});
const output=path.join(release,'Volna-Uncensored-Setup-0.2.0.exe');
const files=[],dirs=[];
async function visit(dir){for(const item of await readdir(path.join(source,dir),{withFileTypes:true})){const rel=path.join(dir,item.name);if((await lstat(path.join(source,rel))).isSymbolicLink())throw Error('Installer payload must not contain links');if(item.isDirectory()){dirs.push(rel);await visit(rel);}else files.push(rel);}}
await visit('');if(!files.includes('Volna Uncensored.exe')||!files.includes('resources\\app.asar'))throw Error('Native app not built');
const quote=value=>String(value).replaceAll('$','$$').replaceAll('"','$\\"');
const script=[
 'Unicode true','!include "MUI2.nsh"','!include "FileFunc.nsh"',
 'Name "Volna Uncensored"','BrandingText "Volna Uncensored"',`OutFile "${quote(output)}"`,
 'InstallDir "$LOCALAPPDATA\\Programs\\Volna Uncensored"','RequestExecutionLevel user','SetCompressor /SOLID lzma',
 'VIProductVersion "0.2.0.0"','VIAddVersionKey "ProductName" "Volna Uncensored"','VIAddVersionKey "FileDescription" "Volna Uncensored Setup"','VIAddVersionKey "FileVersion" "0.2.0"',
 'Var TestMode','!insertmacro MUI_PAGE_WELCOME','!insertmacro MUI_PAGE_DIRECTORY','!insertmacro MUI_PAGE_INSTFILES','!insertmacro MUI_PAGE_FINISH','!insertmacro MUI_UNPAGE_CONFIRM','!insertmacro MUI_UNPAGE_INSTFILES','!insertmacro MUI_LANGUAGE "Russian"',
 'Function .onInit','  SetShellVarContext current','  StrCpy $TestMode "0"','  ${GetParameters} $R0','  ${GetOptions} $R0 "/TEST=" $TestMode','FunctionEnd',
 'Section "Volna Uncensored"','  SetOutPath "$INSTDIR"',`  File /r "${quote(source)}\\*.*"`,'  WriteUninstaller "$INSTDIR\\Uninstall.exe"',
 '  StrCmp $TestMode "1" done',
 '  CreateDirectory "$SMPROGRAMS\\Volna Uncensored"','  CreateShortcut "$SMPROGRAMS\\Volna Uncensored\\Volna Uncensored.lnk" "$INSTDIR\\Volna Uncensored.exe"','  CreateShortcut "$DESKTOP\\Volna Uncensored.lnk" "$INSTDIR\\Volna Uncensored.exe"',
 '  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\VolnaUncensored" "DisplayName" "Volna Uncensored"',
 '  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\VolnaUncensored" "DisplayVersion" "0.2.0"',
 '  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\VolnaUncensored" "UninstallString" \'$\\"$INSTDIR\\Uninstall.exe$\\"\'',
 '  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\VolnaUncensored" "DisplayIcon" "$INSTDIR\\Volna Uncensored.exe"',
 '  done:','SectionEnd','Section "Uninstall"','  SetShellVarContext current',
 ...files.map(rel=>`  Delete "$INSTDIR\\${quote(rel)}"`),
 '  Delete "$INSTDIR\\Uninstall.exe"',...dirs.sort((a,b)=>b.length-a.length).map(rel=>`  RMDir "$INSTDIR\\${quote(rel)}"`),'  RMDir "$INSTDIR"',
 '  Delete "$DESKTOP\\Volna Uncensored.lnk"','  Delete "$SMPROGRAMS\\Volna Uncensored\\Volna Uncensored.lnk"','  RMDir "$SMPROGRAMS\\Volna Uncensored"',
 '  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\VolnaUncensored"','SectionEnd',
].join('\r\n')+'\r\n';
const scriptPath=path.join(release,'installer.nsi');await writeFile(scriptPath,'\ufeff'+script);
await new Promise((resolve,reject)=>{const child=spawn(compiler,['/V2',scriptPath],{windowsHide:true,stdio:'inherit'});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('NSIS exited '+code)));});
const bytes=await readFile(output);await writeFile(output+'.sha256',createHash('sha256').update(bytes).digest('hex')+'  '+path.basename(output)+'\n');
await writeFile(path.join(release,'installer-manifest.json'),JSON.stringify({product:'Volna Uncensored',version:'0.2.0',bytes:bytes.length,files,appDataPreserved:true},null,2)+'\n');
console.log(JSON.stringify({installer:output,bytes:bytes.length},null,2));
