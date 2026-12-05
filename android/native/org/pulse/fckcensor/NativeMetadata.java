package org.pulse.fckcensor;

import android.util.Log;
import java.util.*;
import java.lang.reflect.*;
import org.json.*;

/** Supplies local catalogue DTOs through the official search and track repository. */
public final class NativeMetadata {
    private static final Map<String,Object> tracks=new HashMap<String,Object>();
    public static synchronized void invalidate(){tracks.clear();}
    private static String normalize(String value){return java.text.Normalizer.normalize(value,java.text.Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).replace('ё','е').replace("фейс","face").replace("фэйс","face").replace("facr","face").trim();}
    private static boolean local(Catalog.Entry entry){return entry!=null&&entry.id.matches("6[0-9]{14}")&&entry.artists.toUpperCase(Locale.ROOT).startsWith("FACE")&&entry.url!=null;}
    private static Object parse(JSONObject json,String type)throws Exception{
        Class<?> gson=Class.forName("com.google.gson.Gson");Object instance=gson.getDeclaredConstructor().newInstance();
        return gson.getMethod("e",String.class,Type.class).invoke(instance,json.toString(),Class.forName(type));
    }
    public static synchronized Object track(String id){
        Catalog.Entry e=Catalog.find(id);if(!local(e))return null;
        Object existing=tracks.get(e.id);if(existing!=null)return existing;
        try{
            JSONArray artists=new JSONArray().put(new JSONObject().put("id","5330511").put("name","FACE"));
            JSONObject json=Catalog.metadata(e.id);if(json==null)json=new JSONObject().put("artists",artists).put("albums",new JSONArray());
            json.put("id",e.id).put("realId",e.id).put("title",e.title).put("type","music").put("durationMs",e.durationMs).put("available",true).put("error",JSONObject.NULL).put("availableForPremiumUsers",true).put("availableFullWithoutPermission",true).put("disclaimers",new JSONArray());
            Object value=parse(json,"com.yandex.music.shared.dto.track.TrackDto");tracks.put(e.id,value);return value;
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot create local track metadata",error);return null;}
    }
    public static Object model(String id){try{Object dto=track(id);return dto==null?null:Class.forName("wox").getMethod("a",dto.getClass()).invoke(null,dto);}catch(Exception error){Log.e(Catalog.TAG,"Cannot create local track model",error);return null;}}
    private static Object success(Object value)throws Exception{return Class.forName("er7").getConstructor(Object.class).newInstance(value);}
    public static Object single(String id){try{Object value=model(id);return value==null?null:success(value);}catch(Exception ignored){return null;}}
    public static Object all(Iterable<?> ids){
        if(ids==null)return null;List<Object> result=new ArrayList<Object>();
        for(Object value:ids){Object item=model(String.valueOf(value));if(item==null)return null;result.add(item);}
        if(result.isEmpty())return null;
        try{return success(result);}catch(Exception ignored){return null;}
    }
    public static List<?> search(String query,List<?> original){
        if(query==null||normalize(query).length()<2)return original;
        List<Object> additions=new ArrayList<Object>();Set<String> present=new HashSet<String>();
        if(original!=null)for(Object item:original)try{Object dto=item.getClass().getMethod("y").invoke(item);if(dto!=null)present.add(String.valueOf(dto.getClass().getMethod("q").invoke(dto)));}catch(Exception ignored){}
        for(Catalog.Entry entry:Catalog.search(normalize(query))){
            if(!local(entry)||present.contains(entry.id))continue;
            try{
                Object dto=track(entry.id);if(dto==null)continue;
                // Parse the wrapper separately, then attach our already validated DTO.
                Object wrapper=parse(new JSONObject().put("type","track"),"g5t");Field field=wrapper.getClass().getDeclaredField("c");field.setAccessible(true);field.set(wrapper,dto);
                additions.add(wrapper);present.add(entry.id);
            }catch(Exception error){Log.e(Catalog.TAG,"Cannot extend native search",error);}
        }
        if(additions.isEmpty())return original;
        if(original!=null)additions.addAll(original);
        Log.i(Catalog.TAG,"SEARCH_LOCAL results="+present.size());return additions;
    }
}
