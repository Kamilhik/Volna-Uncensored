package org.pulse.fckcensor;

import java.lang.reflect.*;
import java.util.*;
import org.json.*;
import android.content.SharedPreferences;
import android.util.Log;

/** Local, account-scoped likes for synthetic IDs. No network storage or account credentials. */
public final class NativeFavorites {
    private static SharedPreferences prefs(){return Catalog.application().getSharedPreferences("volna-local-favorites",0);}
    private static Object field(Object value,String name)throws Exception{Field field=value.getClass().getDeclaredField(name);field.setAccessible(true);return field.get(value);}
    private static boolean own(String id){Catalog.Entry e=Catalog.find(id);return e!=null&&id.matches("6[0-9]{14}")&&e.artists.toUpperCase(Locale.ROOT).startsWith("FACE");}
    private static String key(String uid){return "likes:"+uid;}
    private static LinkedHashSet<String> load(String uid){LinkedHashSet<String> result=new LinkedHashSet<String>();try{JSONArray values=new JSONArray(prefs().getString(key(uid),"[]"));for(int i=0;i<values.length();i++){String id=values.getString(i);if(own(id))result.add(id);}}catch(Exception ignored){}return result;}
    private static void save(String uid,Set<String> ids){JSONArray values=new JSONArray();for(String id:ids)values.put(id);prefs().edit().putString(key(uid),values.toString()).commit();}
    public static synchronized void change(Object center,Object track,Object status){
        if(track==null||status==null)return; // A resumed native coroutine has no new click.
        try{
            String id=itemId(track);if(!own(id))return;
            Object users=field(center,"b");Method current=Class.forName("wsy").getMethod("c");current.setAccessible(true);
            String uid=String.valueOf(field(current.invoke(users),"a"));if(!uid.matches("[0-9]{1,24}"))return;
            boolean liked=status==Class.forName("n5i").getField("a").get(null);
            LinkedHashSet<String> ids=load(uid);if(liked)ids.add(id);else ids.remove(id);save(uid,ids);
            Log.i(Catalog.TAG,"LOCAL_LIKES click="+(liked?"add":"remove")+" count="+ids.size());
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot save favorite click",error);}
    }
    private static String owner(Object playlist)throws Exception{
        if(!"3".equals(String.valueOf(field(playlist,"a"))))return null;
        String uid=String.valueOf(field(field(playlist,"c"),"a"));
        return uid.matches("[0-9]{1,24}")?uid:null;
    }
    private static String itemId(Object item)throws Exception{
        Object id=field(item,"a");
        return String.valueOf(id instanceof String?id:field(id,"a"));
    }
    private static Object nativeId(String id)throws Exception{
        JSONObject metadata=Catalog.metadata(id);JSONArray albums=metadata.optJSONArray("albums");
        String album=albums!=null&&albums.length()>0?albums.getJSONObject(0).optString("id"):null;
        return Class.forName("ky6").getConstructor(String.class,String.class).newInstance(id,album);
    }
    /** UI snapshots only. Never put synthetic entries into server revisions/checksums. */
    private static ArrayList<?> array(List<?> values){return values==null?null:values instanceof ArrayList?(ArrayList<?>)values:new ArrayList<Object>(values);}
    public static synchronized ArrayList<?> models(Object playlist,List<?> original){
        try{String uid=owner(playlist);return uid==null?array(original):modelsForOwner(uid,original);}catch(Exception error){Log.e(Catalog.TAG,"Cannot restore favorite models",error);return array(original);}
    }
    private static ArrayList<?> modelsForOwner(String uid,List<?> original)throws Exception{
        ArrayList<Object> result=new ArrayList<Object>();List<String> ids=new ArrayList<String>(load(uid));Collections.reverse(ids);
        for(String id:ids)result.add(NativeMetadata.model(id));
        if(original!=null)for(Object item:original)if(item==null||!own(itemId(item)))result.add(item);
        Log.i(Catalog.TAG,"FAVORITES_SNAPSHOT local="+ids.size()+" total="+result.size());return result;
    }
    public static synchronized ArrayList<?> references(Object playlist,List<?> original){
        try{
            String uid=owner(playlist);if(uid==null)return array(original);
            ArrayList<Object> result=new ArrayList<Object>();List<String> ids=new ArrayList<String>(load(uid));Collections.reverse(ids);
            Constructor<?> ref=Class.forName("zjp").getConstructor(Class.forName("ky6"),java.util.Date.class);
            for(String id:ids)result.add(ref.newInstance(nativeId(id),null));
            if(original!=null)for(Object item:original)if(item==null||!own(itemId(item)))result.add(item);
            return result;
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot restore favorite references",error);return array(original);}
    }
    /** Called after native sync applies its response, with the coroutine's own account. */
    public static synchronized Collection<?> membership(String uid,Collection<?> original,boolean liked){
        if(uid==null||!uid.matches("[0-9]{1,24}"))return original;
        try{
            List<Object> result=new ArrayList<Object>();
            if(original!=null)for(Object item:original)if(item==null||!own(itemId(item)))result.add(item);
            if(liked)for(String id:load(uid))result.add(nativeId(id));
            return result;
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot restore favorite state",error);return original;}
    }
    public static synchronized void selfTest()throws Exception{
        String uid="000000000000000000000000",id="600000001000165",previous=prefs().getString(key(uid),null);
        try{
            save(uid,new LinkedHashSet<String>(Arrays.asList(id,id)));
            Object ordinary=Class.forName("ky6").getConstructor(String.class,String.class).newInstance("42","1");
            Collection<?> first=membership(uid,Arrays.asList(ordinary),true);
            Collection<?> refreshed=membership(uid,Arrays.asList(ordinary),true);
            if(first.size()!=2||refreshed.size()!=2||modelsForOwner(uid,Collections.emptyList()).size()!=1)throw new IllegalStateException("Local likes lost during ordinary sync");
            Object playlist=NativeApi.parse(new JSONObject().put("a","3").put("c",new JSONObject().put("a",uid)),Class.forName("ccp"));
            List<?> refs=references(playlist,Collections.emptyList()),tracks=models(playlist,Collections.emptyList());
            if(refs.size()!=1||tracks.size()!=1||references(playlist,refs).size()!=1||models(playlist,tracks).size()!=1||!id.equals(itemId(refs.get(0)))||!id.equals(itemId(tracks.get(0))))throw new IllegalStateException("Native playlist snapshots lost local likes");
            if(membership(uid,first,true).size()!=2||membership(uid,first,false).size()!=1)throw new IllegalStateException("Local likes duplicated or disliked");
            save(uid,new LinkedHashSet<String>());
            if(membership(uid,first,true).size()!=1||!modelsForOwner(uid,Collections.emptyList()).isEmpty())throw new IllegalStateException("Local unlike did not remove recording");
            Log.i(Catalog.TAG,"FAVORITES SELFTEST PASS: ordinary sync, deduplication, models and explicit unlike");
        }finally{if(previous==null)prefs().edit().remove(key(uid)).commit();else prefs().edit().putString(key(uid),previous).commit();}
    }
    public static synchronized Object call(Method method,Object[] args){
        if(!method.getDeclaringClass().getName().equals("com.yandex.music.shared.network.repositories.retrofit.LikesDislikesApi")||!(method.getName().equals("m")||method.getName().equals("c")||method.getName().equals("a"))||args==null||args.length!=2)return null;
        try{
            String uid=String.valueOf(args[0]);if(!uid.matches("[0-9]{1,24}"))return null;
            Collection<?> tracks=(Collection<?>)field(args[1],"a");List<Object> ordinary=new ArrayList<Object>();int restored=0;
            for(Object track:tracks){String id=String.valueOf(field(track,"a")).split(":")[0];if(own(id)){restored++;}else ordinary.add(track);}
            // Clicks are saved immediately by change(). Delayed acknowledgements
            // must never resurrect a recording removed by a newer click.
            if(restored==0)return null;
            if(!ordinary.isEmpty()){args[1]=args[1].getClass().getConstructor(ArrayList.class).newInstance(new ArrayList<Object>(ordinary));return null;}
            // This local acknowledgement does not advance the remote account's revision.
            return NativeApi.reply(method,new JSONObject().put("revision",0));
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot save local favorites",error);return null;}
    }
    public static synchronized List<?> playlist(Object dto,List<?> original){
        try{
            if(!"3".equals(String.valueOf(field(dto,"d"))))return original;
            String uid=String.valueOf(field(dto,"a"));if(!uid.matches("[0-9]{1,24}"))return original;
            LinkedHashSet<String> ids=load(uid);
            // Import previously cached synthetic references once, deduplicating by ID.
            if(!prefs().contains(key(uid))&&original!=null){for(Object item:original){String id=String.valueOf(field(item,"a"));if(own(id))ids.add(id);}save(uid,ids);}
            List<Object> result=new ArrayList<Object>();List<String> newest=new ArrayList<String>(ids);Collections.reverse(newest);
            for(String id:newest){JSONObject metadata=Catalog.metadata(id);if(metadata==null)continue;JSONArray albums=metadata.optJSONArray("albums");String album=albums!=null&&albums.length()>0?albums.getJSONObject(0).optString("id"):"";result.add(NativeApi.parse(new JSONObject().put("id",id).put("albumId",album).put("track",metadata),Class.forName("g120")));}
            if(original!=null)for(Object item:original)if(item==null||!own(String.valueOf(field(item,"a"))))result.add(item);
            return result;
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot merge local favorites",error);return original;}
    }
}
