import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
await mkdir('.research/android-http-test',{recursive:true});
const root=await mkdtemp(path.resolve('.research/android-http-test/run-'));
try{
 const sources={
  'android/content/Context.java':`package android.content; public class Context {private final java.io.File root; public Context(java.io.File root){this.root=root;} public java.io.File getFilesDir(){return root;}}`,
  'android/util/Log.java':`package android.util; public class Log {public static int i(String t,String m){return 0;} public static int w(String t,String m){return 0;}}`,
  'org/pulse/fckcensor/Catalog.java':`package org.pulse.fckcensor; public class Catalog {public static final String TAG="test";}`,
  'org/pulse/fckcensor/LocalAudioServer.java':await readFile('android/native/org/pulse/fckcensor/LocalAudioServer.java','utf8'),
  'Test.java':`import java.net.*;import java.nio.file.*;import java.util.*;import org.pulse.fckcensor.LocalAudioServer;
public class Test {
 static HttpURLConnection request(String url,String method,String range)throws Exception{HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setRequestMethod(method);c.setConnectTimeout(2000);c.setReadTimeout(2000);if(range!=null)c.setRequestProperty("Range",range);return c;}
 static void check(boolean value,String what){if(!value)throw new AssertionError(what);}
 public static void main(String[] args)throws Exception{
  Path root=Paths.get(args[0]),dir=Files.createDirectories(root.resolve("fckcensor-audio")),file=dir.resolve("sample.mp3");byte[] data=new byte[4096];new Random(5).nextBytes(data);Files.write(file,data);
  android.content.Context ctx=new android.content.Context(root.toFile());String url=LocalAudioServer.url(ctx,"137292084:1",file.toUri().toString());
  check(LocalAudioServer.isOwnUrl(url),"registered URL");check(!LocalAudioServer.isOwnUrl(url+"/other"),"unregistered URL");
  HttpURLConnection c=request(url,"GET",null);check(c.getResponseCode()==200,"full response");check(Arrays.equals(c.getInputStream().readAllBytes(),data),"full bytes");c.disconnect();
  c=request(url+"?native=1","GET","bytes=100-199");check(c.getResponseCode()==206,"query/range status");check("bytes 100-199/4096".equals(c.getHeaderField("Content-Range")),"range header");check(Arrays.equals(c.getInputStream().readAllBytes(),Arrays.copyOfRange(data,100,200)),"range bytes");c.disconnect();
  c=request(url,"HEAD",null);check(c.getResponseCode()==200&&c.getContentLength()==4096&&c.getInputStream().read()==-1,"HEAD");c.disconnect();
  c=request(url,"GET","bytes=-32");check(c.getResponseCode()==206&&Arrays.equals(c.getInputStream().readAllBytes(),Arrays.copyOfRange(data,4064,4096)),"suffix range");c.disconnect();
  c=request(url,"GET","bytes=4096-");check(c.getResponseCode()==416,"unsatisfiable range");c.disconnect();
  c=request(url+"/../../sample.mp3","GET",null);check(c.getResponseCode()==404,"path traversal");c.disconnect();
  c=request(url.replace("137292084","999999999"),"GET",null);check(c.getResponseCode()==404,"unregistered ID");c.disconnect();
  boolean rejected=false;try{LocalAudioServer.url(ctx,"42",root.resolve("outside.mp3").toUri().toString());}catch(java.io.IOException expected){rejected=true;}check(rejected,"outside file");
  System.out.println("PASS: full audio, HEAD, native query, byte ranges, suffix, 416, ID/path isolation");
 }
}`
 };
 for(const [name,value]of Object.entries(sources)){const file=path.join(root,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,value);}
 for(const [cmd,args]of [['javac',['-encoding','UTF-8','-d',root,...Object.keys(sources).map(name=>path.join(root,name))]],['java',['-cp',root,'Test',root]]]){const result=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true,timeout:30000});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error(cmd+' failed');}
}finally{await rm(root,{recursive:true,force:true});}
