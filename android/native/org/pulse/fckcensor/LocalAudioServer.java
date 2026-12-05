package org.pulse.fckcensor;

import android.content.Context;
import android.util.Log;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;

/** Supplies only registered replacement MP3 files to the native HTTP data source. */
public final class LocalAudioServer {
    private static ServerSocket server;
    private static String prefix;
    private static final Map<String,File> files=new ConcurrentHashMap<String,File>();
    public static synchronized String url(Context context,String id,String source) throws IOException {
        int colon=id.indexOf(':');if(colon>=0)id=id.substring(0,colon);
        if(!id.matches("[0-9]{1,20}"))throw new IOException("Invalid track ID");
        File file=new File(URI.create(source)).getCanonicalFile();
        String root=new File(context.getFilesDir(),"fckcensor-audio").getCanonicalPath()+File.separator;
        if(!file.getPath().startsWith(root)||!file.isFile())throw new IOException("Replacement file missing");
        if(server==null){
            server=new ServerSocket(0,8,InetAddress.getByName("127.0.0.1"));
            prefix="http://127.0.0.1:"+server.getLocalPort()+"/"+UUID.randomUUID().toString()+"/";
            final ExecutorService pool=new ThreadPoolExecutor(2,2,0L,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(16),new ThreadFactory(){public Thread newThread(Runnable job){Thread t=new Thread(job,"FckCensor-audio-request");t.setDaemon(true);return t;}});
            Thread accept=new Thread(new Runnable(){public void run(){while(!server.isClosed())try{
                final Socket socket=server.accept();socket.setSoTimeout(5000);
                try{pool.execute(new Runnable(){public void run(){serve(socket);}});}catch(RejectedExecutionException full){socket.close();}
            }catch(IOException error){if(!server.isClosed())Log.w(Catalog.TAG,"Local audio listener stopped");}}},"FckCensor-audio");
            accept.setDaemon(true);accept.start();
        }
        files.put(id,file);return prefix+id;
    }
    public static synchronized boolean isOwnUrl(String value){return prefix!=null&&value.startsWith(prefix)&&value.substring(prefix.length()).matches("[0-9]{1,20}")&&files.containsKey(value.substring(prefix.length()));}
    private static void serve(Socket socket){
        try{
            BufferedReader reader=new BufferedReader(new InputStreamReader(socket.getInputStream(),"US-ASCII"));
            String request=reader.readLine();if(request==null||request.length()>2048)return;
            String[] parts=request.split(" ");if(parts.length!=3||(!parts[0].equals("GET")&&!parts[0].equals("HEAD"))){respond(socket,405,"Method Not Allowed",0,null);return;}
            String range=null,line;int bytes=request.length();
            while((line=reader.readLine())!=null&&line.length()>0){bytes+=line.length();if(bytes>8192)return;if(line.toLowerCase(Locale.ROOT).startsWith("range:"))range=line.substring(6).trim();}
            String keyPath=new URL(prefix).getPath();
            String requestPath=new URI(parts[1]).getRawPath();
            if(requestPath==null||!requestPath.startsWith(keyPath)){Log.w(Catalog.TAG,"LOCAL_HTTP rejected path prefix");respond(socket,404,"Not Found",0,null);return;}
            String id=requestPath.substring(keyPath.length());File file=id.matches("[0-9]{1,20}")?files.get(id):null;
            if(file==null){Log.w(Catalog.TAG,"LOCAL_HTTP unregistered path="+id.replaceAll("[^0-9/._-]","?"));respond(socket,404,"Not Found",0,null);return;}
            long total=file.length(),start=0,end=total-1;boolean partial=range!=null;
            if(partial){
                if(!range.matches("bytes=[0-9]*-[0-9]*")||range.equals("bytes=-")){respond(socket,416,"Range Not Satisfiable",0,"bytes */"+total);return;}
                String[] span=range.substring(6).split("-",-1);
                try{if(span[0].length()==0){long suffix=Long.parseLong(span[1]);if(suffix<=0)throw new NumberFormatException();start=Math.max(0,total-suffix);}else{start=Long.parseLong(span[0]);if(span[1].length()>0)end=Math.min(end,Long.parseLong(span[1]));}}catch(NumberFormatException invalid){respond(socket,416,"Range Not Satisfiable",0,"bytes */"+total);return;}
                if(start>=total||start>end){respond(socket,416,"Range Not Satisfiable",0,"bytes */"+total);return;}
            }
            long length=end-start+1;Log.i(Catalog.TAG,"LOCAL_HTTP id="+id+" status="+(partial?206:200)+" start="+start+" bytes="+length);respond(socket,partial?206:200,partial?"Partial Content":"OK",length,partial?"bytes "+start+"-"+end+"/"+total:null);
            if(parts[0].equals("HEAD"))return;
            RandomAccessFile audio=new RandomAccessFile(file,"r");try{audio.seek(start);OutputStream out=socket.getOutputStream();byte[] buffer=new byte[65536];long left=length;while(left>0){int count=audio.read(buffer,0,(int)Math.min(buffer.length,left));if(count<0)break;out.write(buffer,0,count);left-=count;}out.flush();}finally{audio.close();}
        }catch(IOException ignored){}catch(URISyntaxException ignored){}finally{try{socket.close();}catch(IOException ignored){}}
    }
    private static void respond(Socket socket,int code,String status,long length,String range)throws IOException{
        String header="HTTP/1.1 "+code+" "+status+"\r\nContent-Type: audio/mpeg\r\nAccept-Ranges: bytes\r\nContent-Length: "+length+"\r\nConnection: close\r\n"+(range==null?"":"Content-Range: "+range+"\r\n")+"\r\n";
        socket.getOutputStream().write(header.getBytes("US-ASCII"));socket.getOutputStream().flush();
    }
}
