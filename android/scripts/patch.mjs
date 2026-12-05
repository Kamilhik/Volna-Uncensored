import { readFile, writeFile as fsWriteFile, mkdir, readdir,unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const profile=JSON.parse(await readFile('android/profile-24026582.json','utf8'));
const decoded=path.resolve(process.argv[2]||'.research/android-decoded');
const originalApk=process.argv[3]||'.research/android-original/b77b910b-0fe0-4599-81c3-91464e9661b0.apk';
const sha=value=>createHash('sha256').update(value).digest('hex');
async function writeFile(file,value){
  const bytes=typeof value==='string'?Buffer.from(value):value;
  try{if((await readFile(file)).equals(bytes))return;}catch(error){if(error.code!=='ENOENT')throw error;}
  await fsWriteFile(file,bytes);
}
async function copyFile(source,destination){await writeFile(destination,await readFile(source));}
if(sha(await readFile(originalApk))!==profile.apkSha256)throw Error('Unsupported original APK hash. Inspect this version before creating a new profile.');
const originals='.research/android-patch-originals';await mkdir(originals,{recursive:true});
async function baseline(relative){
  const saved=path.join(originals,relative.replaceAll('/','__'));
  let contents;
  try{contents=await readFile(saved,'utf8');}catch{contents=await readFile(path.join(decoded,relative),'utf8');if(profile.smaliSha256[relative]&&sha(contents)!==profile.smaliSha256[relative])throw Error(`Unexpected baseline: ${relative}`);await writeFile(saved,contents);}
  if(profile.smaliSha256[relative]&&sha(contents)!==profile.smaliSha256[relative])throw Error(`Unexpected saved baseline: ${relative}`);
  return contents;
}
function exact(source,from,to){if(source.split(from).length!==2)throw Error(`Patch anchor must occur once: ${from}`);return source.replace(from,to);}
{
 const file='smali/vsx.smali',source=await baseline(file);
 const anchor=source.match(/\.method public final k\(Lky6;Ln5i;Lfn7;\)Ljava\/lang\/Object;\r?\n    \.locals 10/)?.[0];
 if(!anchor)throw Error('Native like click action changed');
 await writeFile(path.join(decoded,file),exact(source,anchor,anchor+'\n    invoke-static {p0, p1, p2}, Lorg/pulse/fckcensor/NativeFavorites;->change(Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)V\n'));
}
// Reset call sites changed by older patch scripts when rebuilding an existing
// decoded tree. The snapshot constructor now handles the merge in one place.
for (const name of ['k04', 'kz5', 'bl4', 'pz4', 'gj']) {
 const relative = `smali_classes4/${name}.smali`;
 const oldLocation = path.join(decoded, `smali_classes8/${name}.smali`);
 try { await readFile(oldLocation); } catch (error) {
   if (error.code === 'ENOENT') continue;
   throw error;
 }
 await writeFile(path.join(decoded, relative), await baseline(relative));
 await unlink(oldLocation);
}
for (const relative of ['smali_classes3/d8n.smali', 'smali_classes5/vtn.smali']) {
 const file = path.join(decoded, relative);
 if ((await readFile(file, 'utf8')).includes('NativeFavorites;->models')) {
   await writeFile(file, await baseline(relative));
 }
}
// All playlist snapshots, including restored parcels, use this constructor.
{
 const file='smali_classes4/j8p.smali',source=await baseline(file);
 const constructor=source.match(/\.method public constructor <init>\(Lccp;Ljava\/util\/List;Ljava\/util\/List;\)V[\s\S]*?\.end method/)?.[0];
 if(!constructor?.includes('iput-object p3, p0, Lj8p;->c:Ljava/util/List;'))throw Error('Playlist snapshot constructor changed');
 const patched=exact(constructor,'    iput-object p2, p0, Lj8p;->b:Ljava/util/List;',`    invoke-static {p1, p2}, Lorg/pulse/fckcensor/NativeFavorites;->references(Ljava/lang/Object;Ljava/util/List;)Ljava/util/List;
    move-result-object p2
    invoke-static {p1, p3}, Lorg/pulse/fckcensor/NativeFavorites;->models(Ljava/lang/Object;Ljava/util/List;)Ljava/util/List;
    move-result-object p3
    iput-object p2, p0, Lj8p;->b:Ljava/util/List;`);
 await writeFile(path.join(decoded,'smali_classes8/j8p.smali'),exact(source,constructor,patched));
 try{await unlink(path.join(decoded,file));}catch(error){if(error.code!=='ENOENT')throw error;}
}
// PlaylistScreenViewModel maps both local and rich network results into the
// visible track list here. Some flows reach this mapper without a j8p snapshot.
{
 const file = 'smali_classes4/nhp.smali';
 const source = await baseline(file);
 const call = '    invoke-static {v1, v2}, Lrq6;->x(Lccp;Ljava/util/Collection;)Lkzb;';
 if (source.split(call).length !== 3) throw Error('Playlist screen track mapper changed');
 let patched = source.replaceAll(call, `    invoke-static {v1, v2}, Lorg/pulse/fckcensor/NativeFavorites;->visibleTracks(Ljava/lang/Object;Ljava/util/Collection;)Ljava/util/Collection;
    move-result-object v2
${call}`);
 const cached = '    invoke-virtual {v1}, Llb5;->a()Ljava/util/ArrayList;';
 patched = exact(patched, cached, `    invoke-static {v1}, Lorg/pulse/fckcensor/NativeFavorites;->observeCachedTracks(Ljava/lang/Object;)V
${cached}`);
 await writeFile(path.join(decoded, 'smali_classes8/nhp.smali'), patched);
 try { await unlink(path.join(decoded, file)); } catch (error) {
   if (error.code !== 'ENOENT') throw error;
 }
}
// Apply ordering before the collection's small preview is truncated. The
// query reads extra rows so old native cache copies of FACE cannot fill it.
{
 const file = 'smali_classes5/jp.smali';
 const source = await baseline(file);
 const limit = '    check-cast v18, Ljava/lang/Integer;';
 const original = source.match(/    :pswitch_e\r?\n    instance-of v3, v2, Lxz5;[\s\S]*?    :goto_3b/)?.[0];
 const emit = original?.match(/    :goto_38\r?\n    check-cast v0, Ljava\/util\/List;/)?.[0];
 if (!original || !emit) throw Error('Collection favorites flow changed');
 let patched = exact(original, limit, `${limit}
    invoke-static/range {v18 .. v18}, Lorg/pulse/fckcensor/NativeFavorites;->previewReadLimit(Ljava/lang/Integer;)Ljava/lang/Integer;
    move-result-object v18`);
 patched = exact(patched, emit, `${emit}
    move-object/from16 v5, v11
    check-cast v5, Ljava/lang/String;
    move-object/from16 v6, v14
    check-cast v6, Ljava/lang/Integer;
    invoke-static {v5, v0, v6}, Lorg/pulse/fckcensor/NativeFavorites;->previewTracks(Ljava/lang/String;Ljava/util/List;Ljava/lang/Integer;)Ljava/util/List;
    move-result-object v0`);
 await writeFile(path.join(decoded, file), exact(source, original, patched));
}
{
 const file = 'smali_classes6/ki.smali';
 const source = await baseline(file);
 const mapper = /    invoke-static \{v1\}, Lq5n;->W\(Ldtx;\)Lzlx;\r?\n(?:\r?\n|    \.line \d+\r?\n)*    move-result-object v1/g;
 if ([...source.matchAll(mapper)].length !== 2) throw Error('Collection cache mapper changed');
 const patched = source.replace(mapper, match => match.replace(/move-result-object v1$/, `move-result-object v5
    invoke-static {v1, v5}, Lorg/pulse/fckcensor/NativeFavorites;->setPreviewLikeDate(Ljava/lang/Object;Ljava/lang/Object;)V
    move-object v1, v5`));
 await writeFile(path.join(decoded, 'smali_classes8/ki.smali'), patched);
 try { await unlink(path.join(decoded, file)); } catch (error) {
   if (error.code !== 'ENOENT') throw error;
 }
}
{
 const file='smali_classes4/pxn.smali',source=await baseline(file);
 await writeFile(path.join(decoded,'smali_classes8/pxn.smali'),exact(source,'.field public q:I','.field public q:I\n\n.field public volnaUid:Ljava/lang/String;'));
 try{await unlink(path.join(decoded,file));}catch(error){if(error.code!=='ENOENT')throw error;}
}
{
 const file='smali_classes5/sjn.smali',source=await baseline(file);
 const section=source.match(/\.method public U\(Ljava\/lang\/String;Lkv3;Lryc;Lfn7;\)Ljava\/lang\/Object;[\s\S]*?\.end method/)?.[0];
 if(!section?.includes('.locals 18'))throw Error('Track sync action changed');
 // Save account identity in this coroutine, rather than a global current-user variable.
 const initial=section.match(/    :cond_3\r?\n/)?.[0];if(!initial)throw Error('Track sync initial state changed');
 if(/\bv18\b/.test(section))throw Error('Track sync extra register is not free');
 let patched=exact(section,'.locals 18','.locals 19');
 const state=patched.match(/    :goto_1\r?\n/)?.[0];if(!state)throw Error('Track sync continuation anchor changed');
 patched=exact(patched,state,state+'    move-object/from16 v18, v5\n');
 patched=exact(patched,initial,initial+'    move-object/from16 v4, p1\n    iput-object v4, v5, Lpxn;->volnaUid:Ljava/lang/String;\n');
 const calls=/    invoke-virtual \{v6, (v1|v3), v12\}, Lbf;->h\(Ljava\/util\/Collection;Ljava\/util\/Collection;\)V/g;
 if([...patched.matchAll(calls)].length!==2)throw Error('Track membership applications changed');
 patched=patched.replace(calls,(line,likes)=>`    move-object/from16 v0, v18\n    iget-object v0, v0, Lpxn;->volnaUid:Ljava/lang/String;\n    const/4 v2, 0x1\n    invoke-static {v0, ${likes}, v2}, Lorg/pulse/fckcensor/NativeFavorites;->membership(Ljava/lang/String;Ljava/util/Collection;Z)Ljava/util/Collection;\n    move-result-object ${likes}\n    const/4 v2, 0x0\n    invoke-static {v0, v12, v2}, Lorg/pulse/fckcensor/NativeFavorites;->membership(Ljava/lang/String;Ljava/util/Collection;Z)Ljava/util/Collection;\n    move-result-object v12\n${line}`);
 await writeFile(path.join(decoded,file),exact(source,section,patched));
}
{
 const file='smali_classes4/jcp.smali',source=await baseline(file);
 const getter=source.match(/\.method public final e\(\)Ljava\/util\/List;[\s\S]*?\.end method/)?.[0];
 if(!getter?.includes('->A:Ljava/util/List;'))throw Error('Playlist tracks getter changed');
 // The original classes4 DEX is at its method-reference limit. Relocate this
 // complete class into our additional DEX rather than overflowing that limit.
 await writeFile(path.join(decoded,'smali_classes8/jcp.smali'),exact(source,getter,'.method public final e()Ljava/util/List;\n    .locals 1\n    iget-object v0, p0, Ljcp;->A:Ljava/util/List;\n    invoke-static {p0, v0}, Lorg/pulse/fckcensor/NativeFavorites;->playlist(Ljava/lang/Object;Ljava/util/List;)Ljava/util/List;\n    move-result-object v0\n    return-object v0\n.end method'));
 try{await unlink(path.join(decoded,file));}catch(error){if(error.code!=='ENOENT')throw error;}
}
{
 const file='smali/aas.smali',source=await baseline(file);
 const anchor=source.match(/\.method public final invoke\(Ljava\/lang\/Object;Ljava\/lang\/reflect\/Method;\[Ljava\/lang\/Object;\)Ljava\/lang\/Object;\r?\n    \.locals 3/)?.[0];
 if(!anchor)throw Error('Retrofit invocation bridge changed');
 await writeFile(path.join(decoded,file),exact(source,anchor,anchor+'\n    iget-object v0, p0, Laas;->d:Lcas;\n    invoke-static {v0, p2, p3}, Lorg/pulse/fckcensor/NativeApi;->call(Ljava/lang/Object;Ljava/lang/reflect/Method;[Ljava/lang/Object;)Ljava/lang/Object;\n    move-result-object v0\n    if-eqz v0, :volna_original_api\n    return-object v0\n    :volna_original_api\n'));
}
{
  const file='smali/gp2.smali',source=await baseline(file);
  const start=source.indexOf('.method private final j(Ljava/lang/Object;)Ljava/lang/Object;');
  const end=source.indexOf('.end method',start);
  if(start<0||!source.slice(start,end).includes('Internal error, application signature mismatch'))throw Error('Passport startup check changed');
  const section=source.slice(start,end);
  const anchor=section.match(/    :cond_2\r?\n(?=    invoke-virtual \{v0\}, Lcom\/yandex\/passport\/internal\/entities\/t;->d\(\)Z)/)?.[0];
  if(!anchor)throw Error('Passport context anchor changed');
  // Let the SDK configure its account type before permitting our local certificate.
  const check='    invoke-static {p1}, Lorg/pulse/fckcensor/BuildIdentity;->matches(Landroid/content/Context;)Z\n    move-result v4\n    if-eqz v4, :pulse_passport_original\n    sget-object v4, Lkotlin/Unit;->a:Lkotlin/Unit;\n    return-object v4\n    :pulse_passport_original\n';
  await writeFile(path.join(decoded,file),source.slice(0,start)+exact(section,anchor,anchor+check)+source.slice(end));
}
for(const [file,signature,locals,kind] of [
  ['smali/o4f.smali','.method public final a(Lerx;Lgtq;Luf2;Lfn7;)Ljava/lang/Object;',29,'stream'],
  ['smali/in9.smali','.method public final a(Lerx;Lfn7;)Ljava/lang/Object;',11,'cast'],
]){
  const source=await baseline(file);
  const anchor=source.match(new RegExp(signature.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\r?\\n    \\.locals '+locals))?.[0];
  if(!anchor)throw Error(`Method changed: ${file}`);
  const hook=`\n\n    # Pulse FckCensor: exact-ID external audio; untouched native path for all other tracks.\n    move-object/from16 v0, p1\n    if-eqz v0, :pulse_original\n    invoke-virtual {v0}, Lerx;->a()Ljava/lang/String;\n    move-result-object v0\n    invoke-static {v0}, Lorg/pulse/fckcensor/Catalog;->url(Ljava/lang/String;)Ljava/lang/String;\n    move-result-object v0\n    if-eqz v0, :pulse_original\n    invoke-static {v0}, Lorg/pulse/fckcensor/NativeBridge;->${kind}(Ljava/lang/String;)Ljava/lang/Object;\n    move-result-object v0\n    return-object v0\n    :pulse_original\n`;
  await writeFile(path.join(decoded,file),exact(source,anchor,anchor+hook.replace('Catalog;->url','Catalog;->nativeUrl')));
}
const trackPath='smali/com/yandex/music/shared/dto/track/TrackDto.smali';
{
  const file='smali_classes5/l6t.smali';let source=await baseline(file);
  const getter=source.match(/\.method public final f\(\)Ljava\/util\/List;[\s\S]*?\.end method/)?.[0];
  if(!getter?.includes('->g:Ljava/util/List;'))throw Error('Search result getter changed');
  source=exact(source,getter,`.method public final f()Ljava/util/List;\n    .locals 2\n    iget-object v0, p0, Ll6t;->a:Ljava/lang/String;\n    iget-object v1, p0, Ll6t;->g:Ljava/util/List;\n    invoke-static {v0, v1}, Lorg/pulse/fckcensor/NativeMetadata;->search(Ljava/lang/String;Ljava/util/List;)Ljava/util/List;\n    move-result-object v0\n    return-object v0\n.end method`);
  await writeFile(path.join(decoded,file),source);
}
{
  const file='smali/owx.smali';let source=await baseline(file);
  for(const[signature,locals,kind]of [['.method public final c(Ljava/lang/String;Lcrf;Lfn7;)Ljava/lang/Object;',11,'single'],['.method public final d(Ljava/lang/Iterable;ZLcrf;Lfn7;)Ljava/lang/Object;',2,'all'],['.method public final e(Ljava/lang/Iterable;Lcrf;Lfn7;)Ljava/lang/Object;',10,'all']]){
    const anchor=source.match(new RegExp(signature.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\r?\\n    \\.locals '+locals))?.[0];if(!anchor)throw Error('Track repository method changed');
    const type=kind==='single'?'Ljava/lang/String;':'Ljava/lang/Iterable;';
    const hook=`\n    move-object/from16 v0, p1\n    invoke-static {v0}, Lorg/pulse/fckcensor/NativeMetadata;->${kind}(${type})Ljava/lang/Object;\n    move-result-object v0\n    if-eqz v0, :pulse_native_metadata_original\n    return-object v0\n    :pulse_native_metadata_original\n`;
    source=exact(source,anchor,anchor+hook);
  }
  await writeFile(path.join(decoded,file),source);
}
{
  const file='smali_classes3/wom.smali',source=await baseline(file);
  const anchor=source.match(/\.method public final b\(Lmm8;\)J\r?\n    \.locals 23/)?.[0];
  if(!anchor)throw Error('Native HTTP data source changed');
  const hook=`\n    move-object/from16 v0, p1\n    iget-object v1, v0, Lmm8;->a:Landroid/net/Uri;\n    invoke-static {v1}, Lorg/pulse/fckcensor/Catalog;->resolvePlaybackUri(Landroid/net/Uri;)Landroid/net/Uri;\n    move-result-object v1\n    iget-object v2, v0, Lmm8;->a:Landroid/net/Uri;\n    if-eq v1, v2, :pulse_http_original\n    invoke-virtual {v0}, Lmm8;->a()Llm8;\n    move-result-object v0\n    iput-object v1, v0, Llm8;->a:Landroid/net/Uri;\n    invoke-virtual {v0}, Llm8;->a()Lmm8;\n    move-result-object v0\n    move-object/from16 p1, v0\n    :pulse_http_original\n`;
  await writeFile(path.join(decoded,file),exact(source,anchor,anchor+hook));
}
let track=await baseline(trackPath);
const getter=/\.method public final c\(\)Ljava\/lang\/Boolean;[\s\S]*?\.end method/;
const originalGetter=track.match(getter)?.[0];if(!originalGetter)throw Error('Availability getter not found');
track=exact(track,originalGetter,`.method public final c()Ljava/lang/Boolean;\n    .locals 1\n    iget-object v0, p0, Lcom/yandex/music/shared/dto/track/TrackDto;->a:Ljava/lang/String;\n    invoke-static {v0}, Lorg/pulse/fckcensor/Catalog;->url(Ljava/lang/String;)Ljava/lang/String;\n    move-result-object v0\n    if-eqz v0, :pulse_unavailable\n    sget-object v0, Ljava/lang/Boolean;->TRUE:Ljava/lang/Boolean;\n    return-object v0\n    :pulse_unavailable\n    iget-object v0, p0, Lcom/yandex/music/shared/dto/track/TrackDto;->k:Ljava/lang/Boolean;\n    return-object v0\n.end method`);
const errorGetter=track.match(/\.method public final o\(\)Ljava\/lang\/String;[\s\S]*?\.end method/)?.[0];
if(!errorGetter?.includes('->r:Ljava/lang/String;'))throw Error('Track error getter changed');
track=exact(track,errorGetter,`.method public final o()Ljava/lang/String;\n    .locals 1\n    iget-object v0, p0, Lcom/yandex/music/shared/dto/track/TrackDto;->a:Ljava/lang/String;\n    invoke-static {v0}, Lorg/pulse/fckcensor/Catalog;->url(Ljava/lang/String;)Ljava/lang/String;\n    move-result-object v0\n    if-eqz v0, :pulse_original_error\n    const/4 v0, 0x0\n    return-object v0\n    :pulse_original_error\n    iget-object v0, p0, Lcom/yandex/music/shared/dto/track/TrackDto;->r:Ljava/lang/String;\n    return-object v0\n.end method`);
const disclaimerGetter=[...track.matchAll(/\.method public final [\s\S]*?\.end method/g)].map(m=>m[0]).find(s=>s.includes('->E:Ljava/util/List;'));
if(!disclaimerGetter)throw Error('Disclaimer getter not found');
const disclaimerSignature=disclaimerGetter.split(/\r?\n/)[0];
track=exact(track,disclaimerGetter,`${disclaimerSignature}\n    .locals 2\n    iget-object v0, p0, Lcom/yandex/music/shared/dto/track/TrackDto;->a:Ljava/lang/String;\n    iget-object v1, p0, Lcom/yandex/music/shared/dto/track/TrackDto;->E:Ljava/util/List;\n    invoke-static {v0, v1}, Lorg/pulse/fckcensor/Catalog;->disclaimers(Ljava/lang/String;Ljava/util/List;)Ljava/util/List;\n    move-result-object v0\n    return-object v0\n.end method`);
await writeFile(path.join(decoded,trackPath),track);
// Persisted and parcelled tracks also pass through this constructor. Keep the
// same exact-ID policy when old blocked metadata is read from the local cache.
{
  const file='smali/zlx.smali';let source=await baseline(file);
  const anchor='    iput-object p2, p0, Lzlx;->C:Ljava/util/List;';
  const hook=`    invoke-static {p1, p2}, Lorg/pulse/fckcensor/Catalog;->disclaimers(Ljava/lang/String;Ljava/util/List;)Ljava/util/List;\n    move-result-object p2\n${anchor}\n    invoke-static {p1}, Lorg/pulse/fckcensor/Catalog;->url(Ljava/lang/String;)Ljava/lang/String;\n    move-result-object v3\n    if-eqz v3, :pulse_cached_original\n    const/4 v3, 0x1\n    iput-boolean v3, p0, Lzlx;->i:Z\n    sget-object v3, Lz03;->b:Lz03;\n    iput-object v3, p0, Lzlx;->j:Lz03;\n    :pulse_cached_original\n`;
  source=exact(source,anchor,hook);await writeFile(path.join(decoded,file),source);
}
{
  const file='smali_classes4/vx.smali';let source=await baseline(file);
  const getter=source.match(/\.method public final n\(\)Ljava\/util\/List;[\s\S]*?\.end method/)?.[0];
  if(!getter?.includes('->G:Ljava/util/List;'))throw Error('Album disclaimer getter changed');
  source=exact(source,getter,`.method public final n()Ljava/util/List;\n    .locals 2\n    iget-object v0, p0, Lvx;->a:Ljava/lang/String;\n    iget-object v1, p0, Lvx;->G:Ljava/util/List;\n    invoke-static {v0, v1}, Lorg/pulse/fckcensor/Catalog;->albumDisclaimers(Ljava/lang/String;Ljava/util/List;)Ljava/util/List;\n    move-result-object v0\n    return-object v0\n.end method`);
  const available=source.match(/\.method public final c\(\)Ljava\/lang\/Boolean;[\s\S]*?\.end method/)?.[0];
  if(!available?.includes('->j:Ljava/lang/Boolean;')||!source.includes('.field private final l:Ljava/lang/Integer;'))throw Error('Album availability fields changed');
  source=exact(source,available,`.method public final c()Ljava/lang/Boolean;\n    .locals 2\n    iget-object v0, p0, Lvx;->a:Ljava/lang/String;\n    iget-object v1, p0, Lvx;->l:Ljava/lang/Integer;\n    invoke-static {v0, v1}, Lorg/pulse/fckcensor/Catalog;->albumAvailable(Ljava/lang/String;Ljava/lang/Integer;)Z\n    move-result v0\n    if-eqz v0, :pulse_album_original\n    sget-object v0, Ljava/lang/Boolean;->TRUE:Ljava/lang/Boolean;\n    return-object v0\n    :pulse_album_original\n    iget-object v0, p0, Lvx;->j:Ljava/lang/Boolean;\n    return-object v0\n.end method`);
  await writeFile(path.join(decoded,file),source);
}
// The app's crash handler normally sends errors to its own reporter and then exits silently.
// Keep that behavior, but also expose the stack in Android's standard log for this test build.
for(const directory of await readdir(decoded))if(directory.startsWith('smali')){
  const relative=directory+'/tz7.smali';
  try{
    const handler=await baseline(relative);
    const anchor=handler.match(/\.method public final uncaughtException\(Ljava\/lang\/Thread;Ljava\/lang\/Throwable;\)V\r?\n    \.locals 3/)?.[0];
    if(anchor)await writeFile(path.join(decoded,relative),exact(handler,anchor,anchor+'\n    const-string v0, "PulseFckCensor"\n    const-string v1, "Application exception"\n    invoke-static {v0, v1, p2}, Landroid/util/Log;->e(Ljava/lang/String;Ljava/lang/String;Ljava/lang/Throwable;)I\n'));
  }catch(error){if(error.code!=='ENOENT')throw error;}
}
let manifest=await baseline('AndroidManifest.xml');
if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
 manifest=exact(manifest,'</manifest>','    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>\n</manifest>');
}
if(profile.productName)manifest=manifest.replaceAll('android:label="@string/app_name_short"',`android:label="${profile.productName}"`);
// Passport explicitly permits custom debug account types only in debug builds.
// This is an app-local test flag; no device settings or other packages change.
if(profile.debuggable!==true)throw Error('Private debug account requires a local debug build');
const applicationTag=manifest.match(/<application\b[^>]*>/)?.[0];
if(!applicationTag)throw Error('Application tag missing');
manifest=exact(manifest,applicationTag,/android:debuggable=/.test(applicationTag)?applicationTag.replace(/android:debuggable="[^"]*"/,'android:debuggable="true"'):applicationTag.replace('<application','<application android:debuggable="true"'));
// Passport already supports app-specific account types via this resource. The
// authenticator, sync adapter and SDK must all use the same private namespace.
const accountType=profile.passportAccountType;
if(!/^com\.yandex\.passport\.[a-z][a-z0-9.]+$/.test(accountType))throw Error('Missing private Passport account type');
const stringsPath='res/values/strings.xml';
const strings=await baseline(stringsPath);
await writeFile(path.join(decoded,stringsPath),exact(strings,'<string name="passport_account_type">com.yandex.passport</string>',`<string name="passport_account_type">${accountType}</string>`));
// The SDK's initial value must match the authenticator even before async startup
// checks run (the added library screen can be opened before Passport initializes).
const accountConfigPath='smali/com/yandex/plus/core/locale/b.smali';
const accountConfig=await baseline(accountConfigPath);
await writeFile(path.join(decoded,accountConfigPath),exact(accountConfig,'.field public static b:Ljava/lang/String; = "com.yandex.passport"',`.field public static b:Ljava/lang/String; = "${accountType}"`));
// This copy owns only its private signature permission, rather than a global
// permission owned by official Yandex apps signed by a different certificate.
const sharedCredentialPermission=manifest.match(/^[ \t]*<permission\b[^>]*android:name="com\.yandex\.permission\.READ_CREDENTIALS"[^>]*\/>\r?\n/m)?.[0];
if(!sharedCredentialPermission)throw Error('Shared credential permission declaration changed');
const privateCredentialPermission='com.yandex.permission.READ_CREDENTIALS'+accountType.slice('com.yandex.passport'.length);
manifest=manifest.replaceAll('"com.yandex.permission.READ_CREDENTIALS"',`"${privateCredentialPermission}"`);
if(!manifest.includes(`<uses-permission android:name="${privateCredentialPermission}"`))throw Error('Private credential permission request missing');
manifest=exact(manifest,'</application>',`    <provider android:name="org.pulse.fckcensor.InitProvider" android:authorities="ru.yandex.music.pulse.fckcensor.init" android:exported="false" android:initOrder="10" />\n        <activity android:name="org.pulse.fckcensor.LibraryActivity" android:exported="true" android:label="Volna · восстановленные записи" android:theme="@android:style/Theme.Material.NoActionBar" />\n    </application>`);
manifest = exact(manifest, '</application>', '    <receiver android:name="org.pulse.fckcensor.UpdateResult" android:exported="false" />\n    </application>');
await writeFile(path.join(decoded,'AndroidManifest.xml'),manifest);
await mkdir(path.join(decoded,'smali/org/pulse/fckcensor'),{recursive:true});
await copyFile('android/native/NativeBridge.smali',path.join(decoded,'smali/org/pulse/fckcensor/NativeBridge.smali'));
const records=JSON.parse(await readFile('android/catalog/records.json','utf8'));
if(!records.tracks?.length)throw Error('Missing built-in catalog');
await mkdir(path.join(decoded,'assets'),{recursive:true});
const {version} = JSON.parse(await readFile('package.json', 'utf8'));
if (!/^\d{1,6}(\.\d{1,6}){2}$/.test(version)) throw Error('Invalid Volna version');
await writeFile(path.join(decoded, 'assets/volna-version.txt'), version + '\n');
await copyFile('android/catalog/records.json',path.join(decoded,'assets/fckcensor-catalog.json'));
await copyFile('android/catalog/rkn-index.json',path.join(decoded,'assets/fckcensor-rkn.json'));
await copyFile('android/catalog/face-index.json',path.join(decoded,'assets/fckcensor-face.json'));
await copyFile('android/catalog/native-metadata.json',path.join(decoded,'assets/volna-metadata.json'));
try {
  const extraRoot=path.join(decoded,'assets/fckcensor-extra');await mkdir(extraRoot,{recursive:true});
  const needed=new Set(records.tracks.filter(t=>t.url.startsWith('asset:tracks/')).map(t=>t.url.slice('asset:tracks/'.length)));
  for(const name of await readdir(extraRoot))if(/^[a-z0-9-]+\.mp3$/.test(name)&&!needed.has(name))await unlink(path.join(extraRoot,name));
  for(const name of needed){if(!/^[a-z0-9-]+\.mp3$/.test(name))throw Error('Invalid audio asset');await copyFile(path.join('.research/android-extra-audio',name),path.join(extraRoot,name));}
} catch(error) {if(error.code!=='ENOENT')throw error;}
await writeFile('.research/android-patch-report.json',JSON.stringify({input:profile,tracks:records.tracks.length,patches:['native file-info result','native cast download result','known-ID availability','RKN disclaimer only for mapped IDs','native library screen and private startup provider','app-private Passport account type and signature permission'],patchedAt:new Date().toISOString()},null,2));
console.log(`Patched official ${profile.versionName}: ${records.tracks.length} catalog entries`);
