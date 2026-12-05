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
    public static synchronized Object call(Method method,Object[] args){
        if(!method.getDeclaringClass().getName().equals("com.yandex.music.shared.network.repositories.retrofit.LikesDislikesApi")||!(method.getName().equals("m")||method.getName().equals("c"))||args==null||args.length!=2)return null;
        try{
            String uid=String.valueOf(args[0]);if(!uid.matches("[0-9]{1,24}"))return null;
            Collection<?> tracks=(Collection<?>)field(args[1],"a");List<Object> ordinary=new ArrayList<Object>();LinkedHashSet<String> ids=load(uid);int restored=0;
            for(Object track:tracks){String id=String.valueOf(field(track,"a")).split(":")[0];if(own(id)){if(method.getName().equals("m"))ids.add(id);else ids.remove(id);restored++;}else ordinary.add(track);}
            if(restored==0)return null;save(uid,ids);Log.i(Catalog.TAG,"LOCAL_LIKES count="+ids.size());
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
