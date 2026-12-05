package org.pulse.fckcensor;

import java.lang.reflect.*;
import java.util.*;
import org.json.*;
import android.content.SharedPreferences;
import android.util.Log;

/** Local, account-scoped likes for synthetic IDs. No network storage or account credentials. */
public final class NativeFavorites {
    private static final Map<String, Map<String, Long>> ordinaryTimes = new HashMap<>();

    private static SharedPreferences prefs(){return Catalog.application().getSharedPreferences("volna-local-favorites",0);}
    private static Object field(Object value,String name)throws Exception{Field field=value.getClass().getDeclaredField(name);field.setAccessible(true);return field.get(value);}
    private static boolean own(String id){Catalog.Entry e=Catalog.find(id);return e!=null&&id.matches("6[0-9]{14}")&&e.artists.toUpperCase(Locale.ROOT).startsWith("FACE");}
    private static String key(String uid){return "likes:"+uid;}
    private static LinkedHashSet<String> load(String uid){LinkedHashSet<String> result=new LinkedHashSet<String>();try{JSONArray values=new JSONArray(prefs().getString(key(uid),"[]"));for(int i=0;i<values.length();i++){String id=values.getString(i);if(own(id))result.add(id);}}catch(Exception ignored){}return result;}
    private static String timesKey(String uid) { return "liked-at:" + uid; }

    private static JSONObject localTimes(String uid) {
        try {
            return new JSONObject(prefs().getString(timesKey(uid), "{}"));
        } catch (JSONException ignored) {
            return new JSONObject();
        }
    }

    private static void save(String uid, Set<String> ids, JSONObject times) {
        JSONArray values = new JSONArray();
        for (String id : ids) values.put(id);
        if (!prefs().edit().putString(key(uid), values.toString())
                .putString(timesKey(uid), times.toString()).commit()) {
            throw new IllegalStateException("Local favorite was not persisted");
        }
    }

    private static void update(Set<String> ids, JSONObject times, String id, boolean liked) throws JSONException {
        if (liked) {
            if (ids.add(id)) times.put(id, System.currentTimeMillis());
        } else {
            ids.remove(id);
            times.remove(id);
        }
    }
    public static synchronized void change(Object center,Object track,Object status){
        if(track==null||status==null)return; // A resumed native coroutine has no new click.
        try{
            String id=itemId(track);
            Object users=field(center,"b");Method current=Class.forName("wsy").getMethod("c");current.setAccessible(true);
            String uid=String.valueOf(field(current.invoke(users),"a"));if(!uid.matches("[0-9]{1,24}"))return;
            boolean liked=status==Class.forName("n5i").getField("a").get(null);
            if (!own(id)) {
                Map<String, Long> times = ordinaryTimes.get(uid);
                if (times != null) {
                    if (liked) times.put(id, System.currentTimeMillis());
                    else times.remove(id);
                }
                return;
            }
            LinkedHashSet<String> ids = load(uid);
            JSONObject times = localTimes(uid);
            update(ids, times, id, liked);
            save(uid, ids, times);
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

    private interface FavoriteFactory {
        Object create(String id, long likedAt) throws Exception;
    }

    private static long ordinaryDate(Object item) throws Exception {
        Object date;
        switch (item.getClass().getName()) {
            case "zjp":
                date = field(item, "b");
                break;
            case "g120":
                Object stamp = field(item, "c");
                date = stamp == null ? null : stamp.getClass().getField("b").get(stamp);
                break;
            default:
                date = null;
        }
        return date instanceof Date ? ((Date) date).getTime() : 0L;
    }

    private static List<Object> ordered(String uid, Collection<?> original, FavoriteFactory factory) throws Exception {
        List<String> local = new ArrayList<>(load(uid));
        JSONObject dates = localTimes(uid);
        Collections.reverse(local);
        local.sort((a, b) -> Long.compare(dates.optLong(b), dates.optLong(a)));

        Map<String, Long> known = ordinaryTimes.computeIfAbsent(uid, key -> new HashMap<>());
        // The native list is already ordered. Missing dates do not justify
        // moving every local favorite ahead of the current official list.
        long estimatedTime = System.currentTimeMillis();
        List<Object> result = new ArrayList<>();
        int next = 0;
        if (original != null) {
            for (Object track : original) {
                if (track == null) {
                    result.add(null);
                    continue;
                }
                String id = itemId(track);
                if (own(id)) continue;
                long officialDate = ordinaryDate(track);
                if (officialDate > 0) known.put(id, officialDate);
                if (!known.containsKey(id)) known.put(id, estimatedTime);
                estimatedTime--;
                long current = known.get(id);
                while (next < local.size() && dates.optLong(local.get(next)) > current) {
                    String added = local.get(next++);
                    Object item = factory.create(added, dates.optLong(added));
                    if (item != null) result.add(item);
                }
                result.add(track);
            }
        }
        while (next < local.size()) {
            String added = local.get(next++);
            Object item = factory.create(added, dates.optLong(added));
            if (item != null) result.add(item);
        }
        return result;
    }
    /** UI snapshots only. Never put synthetic entries into server revisions/checksums. */
    public static synchronized List<?> models(Object playlist,List<?> original){
        if (original == null) return null;
        try {
            String uid = owner(playlist);
            return uid == null ? original : modelsForOwner(uid, original);
        } catch (Exception error) {
            Log.e(Catalog.TAG, "Cannot restore favorite models", error);
            return original;
        }
    }
    private static List<?> modelsForOwner(String uid, Collection<?> original) throws Exception {
        return ordered(uid, original, (id, likedAt) -> {
            Object model = NativeMetadata.model(id);
            if (model != null) model.getClass().getField("v0").set(model, new Date(likedAt));
            return model;
        });
    }

    public static Integer previewReadLimit(Integer limit) {
        if (limit == null || limit <= 0 || limit > 50) return limit;
        return limit + Catalog.faceCount();
    }

    public static synchronized List<?> previewTracks(String uid, List<?> original, Integer limit) {
        if (original == null || uid == null || !uid.matches("[0-9]{1,24}")) return original;
        try {
            Map<String, Long> known = ordinaryTimes.computeIfAbsent(uid, key -> new HashMap<>());
            for (Object item : original) {
                if (item == null || !"zlx".equals(item.getClass().getName())) continue;
                Object value = field(item, "v0");
                if (!(value instanceof Date) || ((Date) value).getTime() <= 0) continue;
                String id = itemId(item);
                if (!own(id)) known.put(id, ((Date) value).getTime());
            }
            List<?> merged = modelsForOwner(uid, original);
            List<?> visible = limit == null || limit < 0 || merged.size() <= limit
                    ? merged : new ArrayList<>(merged.subList(0, limit));
            logOrder("FAVORITES_PREVIEW", uid, visible);
            return visible;
        } catch (Exception error) {
            Log.e(Catalog.TAG, "Cannot order favorites preview", error);
            return limit == null || limit < 0 || original.size() <= limit ? original : original.subList(0, limit);
        }
    }

    public static void setPreviewLikeDate(Object row, Object model) {
        try {
            // dtx.i is the track cache timestamp. dtx.j is liked_timestamp.
            String likedAt = (String) field(row, "j");
            Date date = new Date(0);
            if (likedAt != null && !likedAt.isEmpty()) {
                Object parser = Class.forName("jp8").getField("a").get(null);
                Object parsed = parser.getClass().getMethod("b", String.class).invoke(parser, likedAt);
                if (parsed instanceof Date) date = (Date) parsed;
            }
            model.getClass().getField("v0").set(model, date);
        } catch (Exception error) {
            Log.e(Catalog.TAG, "Cannot read collection like date", error);
        }
    }

    public static synchronized void observeCachedTracks(Object cached) {
        try {
            String uid = owner(field(cached, "a"));
            if (uid == null) return;
            Map<String, Long> known = ordinaryTimes.computeIfAbsent(uid, key -> new HashMap<>());
            for (Object row : (List<?>) field(cached, "b")) {
                Object item = field(row, "b");
                Object date = field(row, "c");
                if (item != null && date instanceof Date && ((Date) date).getTime() > 0) {
                    String id = itemId(item);
                    if (!own(id)) known.put(id, ((Date) date).getTime());
                }
            }
        } catch (Exception error) {
            Log.e(Catalog.TAG, "Cannot read cached like dates", error);
        }
    }

    private static void logOrder(String tag, String uid, Collection<?> tracks) throws Exception {
        int first = -1;
        int index = 0;
        for (Object item : tracks) {
            if (item != null && own(itemId(item))) {
                first = index;
                break;
            }
            index++;
        }
        Log.i(Catalog.TAG, tag + " saved=" + load(uid).size() + " firstLocal=" + first + " total=" + tracks.size());
    }
    public static synchronized Collection<?> visibleTracks(Object playlist, Collection<?> original) {
        try {
            String uid = owner(playlist);
            if (uid == null) return original;
            Collection<?> merged = modelsForOwner(uid, original);
            logOrder("FAVORITES_SCREEN", uid, merged);
            return merged;
        } catch (Exception error) {
            Log.e(Catalog.TAG, "Cannot restore visible favorites", error);
            return original;
        }
    }
    public static synchronized List<?> references(Object playlist,List<?> original){
        try{
            String uid=owner(playlist);if(uid==null)return original;
            Constructor<?> ref=Class.forName("zjp").getConstructor(Class.forName("ky6"),java.util.Date.class);
            return ordered(uid, original, (id, likedAt) ->
                    ref.newInstance(nativeId(id), likedAt > 0 ? new Date(likedAt) : null));
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot restore favorite references",error);return original;}
    }
    /** Called after native sync applies its response, with the coroutine's own account. */
    public static synchronized Collection<?> membership(String uid,Collection<?> original,boolean liked){
        if(uid==null||!uid.matches("[0-9]{1,24}"))return original;
        try{
            List<Object> result=new ArrayList<Object>();
            if(original!=null)for(Object item:original)if(item==null||!own(itemId(item)))result.add(item);
            LinkedHashSet<String> local=load(uid);if(liked)for(String id:local)result.add(nativeId(id));
            Log.i(Catalog.TAG,"FAVORITES_SYNC liked="+liked+" local="+local.size()+" total="+result.size());
            return result;
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot restore favorite state",error);return original;}
    }
    public static synchronized void selfTest()throws Exception{
        String uid="000000000000000000000000",id="600000001000165",previous=prefs().getString(key(uid),null);
        String oldTimes = prefs().getString(timesKey(uid), null);
        try{
            prefs().edit().remove(key(uid)).remove(timesKey(uid)).commit();
            Class<?> requestType=Class.forName("isx"),api=Class.forName("com.yandex.music.shared.network.repositories.retrofit.LikesDislikesApi");
            Method add=api.getMethod("m",String.class,requestType),remove=api.getMethod("c",String.class,requestType);
            Object addRequest=NativeApi.parse(new JSONObject().put("tracks",new JSONArray().put(new JSONObject().put("trackId",id))),requestType);
            if(call(add,new Object[]{uid,addRequest})==null||!load(uid).contains(id))throw new IllegalStateException("Native like API did not persist/filter FACE");
            Object ordinary=Class.forName("ky6").getConstructor(String.class,String.class).newInstance("42","1");
            Object newer=ordinary.getClass().getConstructor(String.class,String.class).newInstance("43","1");
            Constructor<?> referenceType = Class.forName("zjp").getConstructor(ordinary.getClass(), Date.class);
            Collection<?> first=membership(uid,Arrays.asList(ordinary),true);
            Collection<?> refreshed=membership(uid,Arrays.asList(ordinary),true);
            if(first.size()!=2||refreshed.size()!=2||modelsForOwner(uid,Collections.emptyList()).size()!=1)throw new IllegalStateException("Local likes lost during ordinary sync");
            Object mixedRequest=NativeApi.parse(new JSONObject().put("tracks",new JSONArray().put(new JSONObject().put("trackId",id)).put(new JSONObject().put("trackId","42"))),requestType);
            Object[] mixedArgs=new Object[]{uid,mixedRequest};if(call(add,mixedArgs)!=null||!load(uid).contains(id))throw new IllegalStateException("Mixed native like request lost the local favorite");
            Collection<?> sent=(Collection<?>)field(mixedArgs[1],"a");if(sent.size()!=1||!"42".equals(String.valueOf(field(sent.iterator().next(),"a"))))throw new IllegalStateException("Mixed native request did not retain only the official track");
            Class<?> playlistType = Class.forName("ccp");
            Class<?> snapshotType = Class.forName("j8p");
            Constructor<?> snapshot = snapshotType.getConstructor(playlistType, List.class, List.class);
            Object playlist = NativeApi.parse(new JSONObject().put("a", "3").put("c", new JSONObject().put("a", uid)), playlistType);
            Object firstSnapshot = snapshot.newInstance(playlist, Collections.emptyList(), Collections.emptyList());
            List<?> refs = (List<?>) field(firstSnapshot, "b");
            List<?> tracks = (List<?>) field(firstSnapshot, "c");
            Object rebuilt = snapshot.newInstance(playlist, refs, tracks);
            if (refs.size() != 1 || tracks.size() != 1
                    || ((List<?>) field(rebuilt, "b")).size() != 1 || ((List<?>) field(rebuilt, "c")).size() != 1
                    || !id.equals(itemId(refs.get(0))) || !id.equals(itemId(tracks.get(0)))
                    || visibleTracks(playlist, Collections.emptyList()).size() != 1
                    || visibleTracks(playlist, tracks).size() != 1) {
                throw new IllegalStateException("Native playlist constructor lost or duplicated local likes");
            }
            long likedAt = localTimes(uid).getLong(id);
            List<?> chronological = references(playlist, Arrays.asList(
                    referenceType.newInstance(newer, new Date(likedAt + 1000)),
                    referenceType.newInstance(ordinary, new Date(likedAt - 1000))));
            if (!"43".equals(itemId(chronological.get(0))) || !id.equals(itemId(chronological.get(1)))
                    || !"42".equals(itemId(chronological.get(2)))) {
                throw new IllegalStateException("FACE favorite did not appear between newer and older official likes");
            }
            List<?> preview = previewTracks(uid, chronological, 2);
            if (preview.size() != 2 || !"43".equals(itemId(preview.get(0))) || !id.equals(itemId(preview.get(1)))
                    || previewReadLimit(4) <= 4) {
                throw new IllegalStateException("Collection preview did not use the same favorite order");
            }
            JSONObject legacyDates = localTimes(uid);
            legacyDates.remove(id);
            save(uid, load(uid), legacyDates);
            List<?> legacy = previewTracks(uid, chronological, 2);
            if (legacy.size() != 2 || !"43".equals(itemId(legacy.get(0))) || !"42".equals(itemId(legacy.get(1)))) {
                throw new IllegalStateException("Undated favorite still occupies the collection preview");
            }
            if(membership(uid,first,true).size()!=2||membership(uid,first,false).size()!=1)throw new IllegalStateException("Local likes duplicated or disliked");
            Object removeRequest=NativeApi.parse(new JSONObject().put("tracks",new JSONArray().put(new JSONObject().put("trackId",id))),requestType);
            if(call(remove,new Object[]{uid,removeRequest})==null||load(uid).contains(id))throw new IllegalStateException("Native unlike API did not remove local favorite");
            if(membership(uid,first,true).size()!=1||!modelsForOwner(uid,Collections.emptyList()).isEmpty())throw new IllegalStateException("Local unlike did not remove recording");
            Log.i(Catalog.TAG,"FAVORITES SELFTEST PASS: persistence, sync, deduplication and chronological order");
        } finally {
            SharedPreferences.Editor editor = prefs().edit();
            if (previous == null) editor.remove(key(uid)); else editor.putString(key(uid), previous);
            if (oldTimes == null) editor.remove(timesKey(uid)); else editor.putString(timesKey(uid), oldTimes);
            ordinaryTimes.remove(uid);
            editor.commit();
        }
    }
    public static synchronized Object call(Method method,Object[] args){
        if(!method.getDeclaringClass().getName().equals("com.yandex.music.shared.network.repositories.retrofit.LikesDislikesApi")||!(method.getName().equals("m")||method.getName().equals("c")||method.getName().equals("a"))||args==null||args.length!=2)return null;
        try{
            String uid=String.valueOf(args[0]);if(!uid.matches("[0-9]{1,24}"))return null;
            Collection<?> tracks=(Collection<?>)field(args[1],"a");List<Object> ordinary=new ArrayList<Object>();LinkedHashSet<String> ids=load(uid);int restored=0;
            JSONObject dates = localTimes(uid);
            boolean like=method.getName().equals("m"),unlike=method.getName().equals("c");
            for(Object track:tracks){String id=String.valueOf(field(track,"a")).split(":")[0];if(own(id)){restored++;if(like||unlike)update(ids,dates,id,like);}else ordinary.add(track);}
            // Persist again at the native API boundary, where the request carries
            // the authoritative account ID even if the click coroutine is stale.
            if(restored==0)return null;
            if(like||unlike){save(uid,ids,dates);Log.i(Catalog.TAG,"LOCAL_LIKES api="+(like?"add":"remove")+" local="+ids.size()+" ordinary="+ordinary.size());}
            if(!ordinary.isEmpty()){args[1]=args[1].getClass().getConstructor(ArrayList.class).newInstance(new ArrayList<Object>(ordinary));return null;}
            // This local acknowledgement does not advance the remote account's revision.
            return NativeApi.reply(method,new JSONObject().put("revision",0));
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot save local favorites",error);return null;}
    }
    public static synchronized List<?> playlist(Object dto,List<?> original){
        try{
            if(!"3".equals(String.valueOf(field(dto,"d"))))return original;
            String uid = String.valueOf(field(dto, "a"));
            if (!uid.matches("[0-9]{1,24}")) {
                Object owner = field(dto, "n");
                if (owner == null) return original;
                uid = String.valueOf(field(owner, "c"));
                if (!uid.matches("[0-9]{1,24}")) return original;
            }
            LinkedHashSet<String> ids=load(uid);
            // Import previously cached synthetic references once, deduplicating by ID.
            if(!prefs().contains(key(uid))&&original!=null){for(Object item:original){if(item!=null&&own(itemId(item)))ids.add(itemId(item));}save(uid,ids,localTimes(uid));}
            return ordered(uid, original, (id, likedAt) -> {
                JSONObject metadata = Catalog.metadata(id);
                if (metadata == null) return null;
                JSONArray albums = metadata.optJSONArray("albums");
                String album = albums != null && albums.length() > 0 ? albums.getJSONObject(0).optString("id") : "";
                return NativeApi.parse(new JSONObject().put("id", id).put("albumId", album).put("track", metadata), Class.forName("g120"));
            });
        }catch(Exception error){Log.e(Catalog.TAG,"Cannot merge local favorites",error);return original;}
    }
}
