package org.pulse.fckcensor;

import android.content.Context;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Local ID registry; no Yandex credentials, DRM keys or subscription state are read. */
public final class Catalog {
    private static final String OWN_BASE="https://raw.githubusercontent.com/Kamilhik/Volna-Uncensored-Data/main/";
    public static final String TAG = "PulseFckCensor";
    public static final String RKN_DISCLAIMER = "65256e7f0ec8594f3459e3fa";
    public static final String RKN_ALBUM_DISCLAIMER = "66aa55afdc3a4f20f02c2f0c";
    private static volatile Map<String,Set<String>> albumTracks=Collections.emptyMap();
    private static volatile Map<String, Entry> entries = Collections.emptyMap();
    private static volatile Map<String, Entry> rkn = Collections.emptyMap();
    private static volatile Map<String,String> trackMetadata=Collections.emptyMap();
    private static volatile Map<String,String> albumMetadata=Collections.emptyMap(),artistMetadata=Collections.emptyMap();
    private static volatile Map<String,Long> popularity=Collections.emptyMap();
    private static Context context;
    static Context application(){return context;}
    private static final AtomicBoolean refreshing = new AtomicBoolean();
    public static volatile String status = "Встроенный каталог";
    public static final class Entry {
        public final String id, title, artists, url, codec,album,reason;
        public final long durationMs;
        Entry(String id, String title, String artists, String url, long durationMs) {this(id,title,artists,url,durationMs,"mp3");}
        Entry(String id, String title, String artists, String url, long durationMs,String codec) {this(id,title,artists,url,durationMs,codec,"","");}
        Entry(String id,String title,String artists,String url,long durationMs,String codec,String album,String reason){
            this.id=id; this.title=title; this.artists=artists; this.url=url; this.durationMs=durationMs;this.codec=codec;this.album=album;this.reason=reason;
        }
        public String label() { return (title.length()==0 ? "Трек " + id : title) + "\n" + artists + (album.length()>0?" · "+album:"")+" · " + id + (url==null?" · аудио пока не найдено":""); }
    }
    public static synchronized void init(Context application) {
        if (context != null) return;
        context = application.getApplicationContext();
        Map<String, Entry> initial = new LinkedHashMap<String, Entry>();
        try { readSnapshot(new JSONObject(read(context.getAssets().open("fckcensor-catalog.json"), 4*1024*1024)), initial); }
        catch (Exception error) { Log.e(TAG, "Cannot load bundled catalog", error); }
        try { readSnapshot(new JSONObject(read(new FileInputStream(new File(context.getFilesDir(), "fckcensor-cache.json")),4*1024*1024)), initial); }
        catch (Exception ignored) { }
        entries = Collections.unmodifiableMap(initial);
        try { readMetadata(new JSONObject(read(context.getAssets().open("volna-metadata.json"),4*1024*1024))); }
        catch(Exception error){Log.e(TAG,"Cannot load Volna artwork and ranking",error);}
        try {
            JSONArray tracks=new JSONObject(read(context.getAssets().open("fckcensor-rkn.json"),4*1024*1024)).getJSONArray("tracks");
            Map<String,Entry> blocked=new LinkedHashMap<String,Entry>();
            Map<String,Set<String>> albums=new HashMap<String,Set<String>>();
            for(int i=0;i<tracks.length();i++){JSONObject track=tracks.getJSONObject(i);String id=track.getString("id");Entry playable=entries.get(id);blocked.put(id,new Entry(id,clean(track.optString("title")),clean(track.optString("artists")),playable==null?null:playable.url,track.optLong("durationMs")));
                JSONArray parents=track.optJSONArray("albums");if(playable!=null&&parents!=null)for(int n=0;n<parents.length();n++){String parent=parents.getJSONObject(n).optString("id");Set<String> ids=albums.get(parent);if(ids==null){ids=new HashSet<String>();albums.put(parent,ids);}ids.add(id);}
            }
            albumTracks=Collections.unmodifiableMap(albums);
            rkn=Collections.unmodifiableMap(blocked);
        }catch(Exception error){Log.w(TAG,"Cannot load blocked-track index",error);}
        status = "В базе " + entries.size() + " записей";
        long updated = context.getSharedPreferences("pulse-fckcensor",0).getLong("updated",0);
        if (System.currentTimeMillis()-updated > 6*60*60*1000L) refresh(null);
    }
    public static String url(String id) {
        if (id == null) return null;
        int colon = id.indexOf(':');
        Entry entry = entries.get(colon < 0 ? id : id.substring(0,colon));
        return entry == null ? null : entry.url;
    }
    public static Entry find(String id){if(id==null)return null;int colon=id.indexOf(':');return entries.get(colon<0?id:id.substring(0,colon));}
    public static JSONObject metadata(String id){try{String value=trackMetadata.get(id);return value==null?null:new JSONObject(value);}catch(Exception ignored){return null;}}
    public static JSONObject album(String id){try{String value=albumMetadata.get(id);return value==null?null:new JSONObject(value);}catch(Exception ignored){return null;}}
    public static JSONObject artist(String id){try{String value=artistMetadata.get(id);return value==null?null:new JSONObject(value);}catch(Exception ignored){return null;}}
    public static List<JSONObject> albums(String artistId){List<JSONObject> result=new ArrayList<JSONObject>();for(String id:albumMetadata.keySet()){JSONObject album=album(id);JSONArray artists=album.optJSONArray("artists");if(artists!=null)for(int i=0;i<artists.length();i++)if(artistId.equals(artists.optJSONObject(i).optString("id"))){result.add(album);break;}}Collections.sort(result,new Comparator<JSONObject>(){public int compare(JSONObject a,JSONObject b){return a.optString("title").compareToIgnoreCase(b.optString("title"));}});return result;}
    public static long popularity(String id){Long score=popularity.get(id);return score==null?-1:score;}
    private static void readMetadata(JSONObject root)throws Exception{
        Map<String,String> tracks=new HashMap<String,String>(),albums=new HashMap<String,String>(),artists=new HashMap<String,String>();Map<String,Long> scores=new HashMap<String,Long>();
        JSONArray sources=root.getJSONArray("sources");
        if(sources.length()>200)throw new IOException("Too many metadata sources");
        for(int i=0;i<sources.length();i++){
            JSONObject source=sources.getJSONObject(i);
            for(String kind:new String[]{"albums","artists"}){JSONObject values=source.optJSONObject(kind);if(values==null)continue;Iterator<String> ids=values.keys();while(ids.hasNext()){String id=ids.next();JSONObject item=values.optJSONObject(id);if(item!=null)("albums".equals(kind)?albums:artists).put(id,item.toString());}}
            JSONObject items=sources.getJSONObject(i).optJSONObject("tracks");if(items==null)continue;
            Iterator<String> keys=items.keys();while(keys.hasNext()){
                String id=keys.next();JSONObject item=items.optJSONObject(id);
                if(id.matches("[0-9]{1,20}")&&item!=null&&item.optJSONArray("artists")!=null)tracks.put(id,item.toString());
                if(tracks.size()>10000)throw new IOException("Too many metadata records");
            }
        }
        JSONObject extra=root.optJSONObject("volna"),ranked=extra==null?null:extra.optJSONObject("popularity");
        if(ranked!=null){Iterator<String> keys=ranked.keys();while(keys.hasNext()){String id=keys.next();JSONObject score=ranked.optJSONObject(id);if(score!=null&&score.optLong("playbackCount",-1)>=0)scores.put(id,score.getLong("playbackCount"));}}
        trackMetadata=Collections.unmodifiableMap(tracks);albumMetadata=Collections.unmodifiableMap(albums);artistMetadata=Collections.unmodifiableMap(artists);popularity=Collections.unmodifiableMap(scores);
    }
    public static String nativeUrl(String id) {
        String value=url(id);
        if(value!=null&&value.startsWith("file:"))try{value=LocalAudioServer.url(context,id,value);}catch(IOException error){Log.e(TAG,"Cannot serve replacement audio",error);return null;}
        String safe=String.valueOf(id).replaceAll("[^0-9:]","?");
        if(safe.length()>80)safe=safe.substring(0,80);
        String scheme=value==null?"missing":value.startsWith("http:")?"loopback-http":"https";
        Log.i(TAG,"NATIVE_MAP id="+safe+" source="+scheme);
        return value;
    }
    /** Native file-info can outlive the process, while the private loopback port cannot. */
    public static android.net.Uri resolvePlaybackUri(android.net.Uri original){
        if(original==null)return null;
        String id=null,value=original.toString(),scheme=original.getScheme();
        if("file".equals(scheme)){
            for(Entry entry:entries.values())if(entry.url.equals(value)){id=entry.id;break;}
        }else if("http".equals(scheme)&&"127.0.0.1".equals(original.getHost())){
            String path=original.getPath();
            if(path!=null&&path.matches("/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]{1,20}"))id=path.substring(path.lastIndexOf('/')+1);
        }else if("https".equals(scheme)&&allowed(value)&&"raw.githubusercontent.com".equals(original.getHost()))id=original.getLastPathSegment();
        String mapped=id==null?null:url(id);
        if(mapped==null)return original;
        String fresh=nativeUrl(id);return fresh==null||fresh.equals(value)?original:android.net.Uri.parse(fresh);
    }
    public static String codecForUrl(String url){for(Entry entry:entries.values())if(entry.url.equals(url))return entry.codec;return "mp3";}
    public static List<String> disclaimers(String id, List<String> original) {
        return url(id)==null?original:withoutRkn(original);
    }
    public static boolean albumAvailable(String id,Integer count){Set<String> mapped=albumTracks.get(id);return count!=null&&count>0&&mapped!=null&&mapped.size()>=count;}
    public static List<String> albumDisclaimers(String id,List<String> original){return albumTracks.containsKey(id)?withoutRkn(original):original;}
    private static List<String> withoutRkn(List<String> original){
        if(original==null||!original.contains(RKN_DISCLAIMER)&&!original.contains("modal:"+RKN_DISCLAIMER)&&!original.contains(RKN_ALBUM_DISCLAIMER)&&!original.contains("modal:"+RKN_ALBUM_DISCLAIMER))return original;
        List<String> copy = new ArrayList<String>(original);
        copy.removeAll(Collections.singleton(RKN_DISCLAIMER));
        copy.removeAll(Collections.singleton("modal:"+RKN_DISCLAIMER));
        copy.removeAll(Collections.singleton(RKN_ALBUM_DISCLAIMER));
        copy.removeAll(Collections.singleton("modal:"+RKN_ALBUM_DISCLAIMER));
        boolean anotherModal=false;
        for(String disclaimer:copy)if(disclaimer.startsWith("modal:"))anotherModal=true;
        if(!anotherModal)copy.removeAll(Collections.singleton("modal"));
        return copy;
    }
    public static int blockedCount(){return rkn.size();}
    public static int faceCount(){int count=0;for(Entry e:entries.values())if(e.artists.matches("(?i)(?:.*[, &] )?FACE(?:[, &].*)?"))count++;return count;}
    public static List<Entry> search(String query) {return search(query,false);}
    public static List<Entry> search(String query,boolean blockedOnly) {
        String normalized = norm(query);
        String[] terms = normalized.split(" +");
        List<Entry> found = new ArrayList<Entry>();
        final Map<String,Long> scores=popularity;
        for (Entry entry : (blockedOnly?rkn:entries).values()) {
            String text = norm(entry.title + " " + entry.artists + " " + entry.id);
            boolean match = true;
            for (String term : terms) if (!text.contains(term)) { match = false; break; }
            if (match) found.add(entry);
        }
        Collections.sort(found, new Comparator<Entry>() { public int compare(Entry a, Entry b) {
            long first=scores.containsKey(a.id)?scores.get(a.id):-1,second=scores.containsKey(b.id)?scores.get(b.id):-1;
            int ranked=Long.compare(second,first);if(ranked!=0)return ranked;
            return (a.title.length()==0 ? a.id : a.title).compareToIgnoreCase(b.title.length()==0 ? b.id : b.title);
        }});
        return found;
    }
    private static String norm(String text) { return java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).replace('ё','е').replace("фейс","face").replace("фэйс","face").replace("facr","face").replaceAll("[^\\p{L}\\p{N}]+", " ").trim(); }
    public static boolean allowed(String value) {
        if(LocalAudioServer.isOwnUrl(value))return true;
        try {
            URL url = new URL(value);
            if ("file".equals(url.getProtocol()) && context!=null && url.getHost().length()==0) {
                File root=new File(context.getFilesDir(),"fckcensor-audio");
                return new File(url.getPath()).getCanonicalPath().startsWith(root.getCanonicalPath()+File.separator);
            }
            if (!"https".equals(url.getProtocol()) || url.getUserInfo()!=null || url.getPort()!=-1 || url.getQuery()!=null || url.getRef()!=null) return false;
            if ("raw.githubusercontent.com".equals(url.getHost())) return url.getPath().matches("/(?:Kamilhik/Volna-Uncensored-Data|Hazzz895/FckCensorData|fcensor-data/FkCensorData(?:_0[1-9]|_[1-9][0-9])?|seuyh/FckCensorDataAdditional|kotzillac/FckCensorData|d1343243423234/FckCensorData|S4YN3X/FkCensorData|artikl95-source/FckCensorData)/(?:refs/heads/)?main/tracks/[0-9]{1,20}");
            // Artist-hosted public audio added through the checked-in supplementary manifest.
            return "noizemc.com".equals(url.getHost()) && url.getPath().matches("/wp-content/uploads/[A-Za-z0-9/_.%+-]+\\.mp3");
        } catch (Exception ignored) { return false; }
    }
    private static void readSnapshot(JSONObject value, Map<String, Entry> out) throws Exception {
        JSONArray tracks = value.getJSONArray("tracks");
        if (tracks.length()>10000) throw new IOException("Too many records");
        for (int i=0;i<tracks.length();i++) {
            JSONObject track = tracks.getJSONObject(i);
            String id = track.getString("id"), url = track.getString("url");
            if(url.startsWith("asset:tracks/")&&url.matches("asset:tracks/[a-z0-9-]+\\.mp3")) {
                String name=url.substring("asset:tracks/".length());
                File folder=new File(context.getFilesDir(),"fckcensor-audio");folder.mkdirs();
                File file=new File(folder,name);
                JSONObject provenance=track.optJSONObject("source");String expected=provenance==null?"":provenance.optString("audioSha256");
                File stamp=new File(folder,name+".sha256");String saved="";try{saved=read(new FileInputStream(stamp),128).trim();}catch(IOException ignored){}
                if(!file.isFile()||file.length()==0||expected.length()!=64||!expected.equals(saved)){
                    File temp=new File(folder,name+".tmp");InputStream input=context.getAssets().open("fckcensor-extra/"+name);FileOutputStream output=new FileOutputStream(temp);
                    try{byte[] buffer=new byte[65536];int count,total=0;while((count=input.read(buffer))!=-1){total+=count;if(total>24*1024*1024)throw new IOException("Local audio too large");output.write(buffer,0,count);}output.getFD().sync();}finally{input.close();output.close();}
                    if(!temp.renameTo(file))throw new IOException("Cannot install bundled audio");
                    FileOutputStream marker=new FileOutputStream(stamp);try{marker.write(expected.getBytes("US-ASCII"));}finally{marker.close();}
                }
                url=file.toURI().toString();
            }
            if (!id.matches("[0-9]{1,20}") || !allowed(url)) continue;
            Entry old=out.get(id);
            if(old!=null&&(old.url.startsWith("file:")||old.url.startsWith(OWN_BASE)&&!url.startsWith(OWN_BASE)))continue;
            String codec=track.optString("codec",old==null?"mp3":old.codec);
            if(!"flac".equals(codec)&&!"aac".equals(codec))codec="mp3";
            out.put(id, new Entry(id, clean(track.optString("title")), clean(track.optString("artists")), url, track.optLong("durationMs"),codec,clean(track.optString("album")),clean(track.optString("reason"))));
        }
    }
    private static String clean(String value) { return value.replaceAll("[\\p{Cntrl}]+", " ").trim().substring(0,Math.min(value.replaceAll("[\\p{Cntrl}]+", " ").trim().length(),320)); }
    public static boolean refresh(final Runnable done) {
        if (context==null || !refreshing.compareAndSet(false,true)) return false;
        new Thread(new Runnable() { public void run() {
            Map<String, Entry> next = new LinkedHashMap<String, Entry>(entries);
            int sources=0;
            try{
                JSONObject manifest=new JSONObject(download(OWN_BASE+"manifest.json"));String snapshot=download(OWN_BASE+"catalog.json");
                byte[] digest=java.security.MessageDigest.getInstance("SHA-256").digest(snapshot.getBytes("UTF-8"));StringBuilder hex=new StringBuilder();for(byte b:digest)hex.append(String.format(Locale.ROOT,"%02x",b&255));
                if(!hex.toString().equals(manifest.getString("catalogSha256")))throw new IOException("Catalogue hash mismatch");
                readSnapshot(new JSONObject(snapshot),next);sources++;
                String metadata=download(OWN_BASE+"list_v2.json");
                byte[] metadataDigest=java.security.MessageDigest.getInstance("SHA-256").digest(metadata.getBytes("UTF-8"));StringBuilder metadataHex=new StringBuilder();for(byte b:metadataDigest)metadataHex.append(String.format(Locale.ROOT,"%02x",b&255));
                if(!metadataHex.toString().equals(manifest.getString("fckcensorSha256")))throw new IOException("Metadata hash mismatch");
                readMetadata(new JSONObject(metadata));
            }catch(Exception error){Log.w(TAG,"Own catalogue update unavailable; preserving current catalogue",error);}
            String[] bases = {"Hazzz895/FckCensorData", "fcensor-data/FkCensorData"};
            for (String repo : bases) {
                try { mergeV2(new JSONObject(download("https://raw.githubusercontent.com/"+repo+"/refs/heads/main/list_v2.json")), next); sources++; }
                catch (Exception error) { Log.w(TAG,"Catalog refresh: "+repo, error); }
            }
            if (sources>0) {
                entries=Collections.unmodifiableMap(next);
                NativeMetadata.invalidate();
                try {
                    JSONObject snapshot=new JSONObject(); JSONArray tracks=new JSONArray();
                    for (Entry e:next.values()) tracks.put(new JSONObject().put("id",e.id).put("url",e.url).put("title",e.title).put("artists",e.artists).put("durationMs",e.durationMs).put("codec",e.codec));
                    snapshot.put("tracks",tracks);
                    File file=new File(context.getFilesDir(),"fckcensor-cache.json");
                    File temp=new File(context.getFilesDir(),"fckcensor-cache.tmp");
                    FileOutputStream stream=new FileOutputStream(temp);
                    try { stream.write(snapshot.toString().getBytes("UTF-8")); stream.getFD().sync(); } finally {stream.close();}
                    if (!temp.renameTo(file)) throw new IOException("Cannot save cache");
                    context.getSharedPreferences("pulse-fckcensor",0).edit().putLong("updated",System.currentTimeMillis()).apply();
                } catch(Exception error) { Log.w(TAG,"Cannot save cache",error); }
            }
            status=sources==0 ? "Источники недоступны. Используется сохранённая база ("+entries.size()+")" : "Обновлено: "+entries.size()+" записей · источников "+sources+"/3";
            refreshing.set(false);
            if (done!=null) done.run();
        }},"FckCensor-catalog").start();
        return true;
    }
    private static void mergeV2(JSONObject root, Map<String, Entry> out) throws Exception {
        JSONArray sources=root.getJSONArray("sources");
        if(sources.length()>200) throw new IOException("Too many sources");
        for(int i=0;i<sources.length();i++) {
            JSONObject source=sources.getJSONObject(i); JSONObject meta=source.optJSONObject("tracks");
            JSONArray stores=source.optJSONArray("tracksStorages"); if(stores==null) continue;
            for(int j=0;j<Math.min(stores.length(),512);j++) {
                JSONObject store=stores.getJSONObject(j); String template=store.optString("urlTemplate");
                if(template.indexOf("%%")<0) continue;
                if(!template.startsWith("https://")) template="https://"+template;
                JSONArray ids=store.optJSONArray("trackIds");
                if(ids!=null) for(int k=0;k<Math.min(ids.length(),10000);k++) {
                    Object raw=ids.get(k); JSONObject item=raw instanceof JSONObject?(JSONObject)raw:null;
                    String id=item==null?String.valueOf(raw):item.optString("id");
                    add(out,id,template.replace("%%",id),meta==null?null:meta.optJSONObject(id),item==null?0:item.optLong("durationMs"));
                }
                JSONObject mapped=store.optJSONObject("tracks");
                if(mapped!=null) {Iterator<String> keys=mapped.keys();while(keys.hasNext()) {
                    String id=keys.next();Object raw=mapped.get(id);JSONObject item=raw instanceof JSONObject?(JSONObject)raw:null;
                    String target=item==null?String.valueOf(raw):item.optString("url",item.optString("id"));
                    String url=target.matches("[0-9]{1,20}")?template.replace("%%",target):target;
                    if(url.startsWith("raw.githubusercontent.com/")) url="https://"+url;
                    add(out,id,url,meta==null?null:meta.optJSONObject(id),item==null?0:item.optLong("durationMs"));
                }}
            }
        }
    }
    private static void add(Map<String,Entry> out,String id,String url,JSONObject meta,long duration) throws Exception {
        if(!id.matches("[0-9]{1,20}")||!allowed(url)||out.size()>=10000&&!out.containsKey(id))return;
        Entry old=out.get(id);
        if(old!=null&&(old.url.startsWith("file:")||old.url.startsWith(OWN_BASE)))return;
        String title=meta==null?"":clean(meta.optString("title"));
        String artists="";
        if(meta!=null) { JSONArray names=meta.optJSONArray("artists"); if(names!=null)for(int i=0;i<names.length();i++){Object name=names.get(i);if(i>0)artists+=", ";artists+=name instanceof JSONObject?((JSONObject)name).optString("name"):String.valueOf(name);} }
        out.put(id,new Entry(id,title.length()>0?title:old==null?"":old.title,artists.length()>0?clean(artists):old==null?"":old.artists,url,duration>0?duration:old==null?0:old.durationMs,old==null?"mp3":old.codec));
    }
    private static String download(String value) throws Exception {
        HttpURLConnection connection=(HttpURLConnection)new URL(value).openConnection();
        connection.setConnectTimeout(8000);connection.setReadTimeout(8000);connection.setInstanceFollowRedirects(false);
        try {if(connection.getResponseCode()!=200)throw new IOException("HTTP "+connection.getResponseCode());return read(connection.getInputStream(),2*1024*1024);}finally{connection.disconnect();}
    }
    private static String read(InputStream stream,int max) throws Exception {
        try { ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int count;while((count=stream.read(buffer))!=-1){if(out.size()+count>max)throw new IOException("Catalog too large");out.write(buffer,0,count);}return new String(out.toByteArray(),"UTF-8"); }finally{stream.close();}
    }
}
