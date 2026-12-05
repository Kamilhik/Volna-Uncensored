package org.pulse.fckcensor;

import java.lang.reflect.*;
import java.util.*;
import java.io.IOException;
import org.json.*;
import android.util.Log;

/** Supplies only our known artist/album resources; all other Retrofit calls remain original. */
public final class NativeApi {
    private static final String FACE="5330511";
    private static volatile Object configuredGson;
    private static void configure(Object retrofit){
        if(configuredGson!=null)return;
        try{Field converters=retrofit.getClass().getField("d");for(Object factory:(Iterable<?>)converters.get(retrofit))for(Field field:factory.getClass().getDeclaredFields())if(field.getType().getName().equals("com.google.gson.Gson")){field.setAccessible(true);configuredGson=field.get(factory);return;}}
        catch(Exception ignored){}
    }
    static Object parse(Object json,Type type)throws Exception{
        Class<?> gson=Class.forName("com.google.gson.Gson");Object instance=configuredGson==null?gson.getDeclaredConstructor().newInstance():configuredGson;
        return gson.getMethod("e",String.class,Type.class).invoke(instance,String.valueOf(json),type);
    }
    private static JSONArray tracks(int limit)throws Exception{
        JSONArray out=new JSONArray();for(Catalog.Entry entry:Catalog.search("FACE")){
            if(!entry.artists.toUpperCase(Locale.ROOT).startsWith("FACE"))continue;
            JSONObject value=Catalog.metadata(entry.id);if(value==null)continue;out.put(value);if(out.length()>=limit)break;
        }return out;
    }
    private static JSONObject pager(int page,int size,int total)throws Exception{return new JSONObject().put("page",page).put("perPage",size).put("per",size).put("total",total);}
    private static JSONObject paged(String key,JSONArray all,Object[] args)throws Exception{
        int page=args.length>1&&args[1] instanceof Number?Math.max(0,((Number)args[1]).intValue()):0;
        int size=args.length>2&&args[2] instanceof Number?Math.max(1,Math.min(500,((Number)args[2]).intValue())):all.length();
        JSONArray items=new JSONArray();long start=(long)page*size;for(long i=start;i<Math.min(all.length(),start+size);i++)items.put(all.get((int)i));
        return new JSONObject().put(key,items).put("pager",pager(page,size,all.length()));
    }
    private static Object skeleton()throws Exception{
        Object value=parse(new JSONObject().put("id","artist").put("title","FACE"),Class.forName("huu"));
        JSONObject source=new JSONObject().put("uri","/artists/5330511/tracks").put("count",Catalog.faceCount());
        JSONObject action=new JSONObject().put("deeplink","yandexmusic://artist/5330511/tracks").put("weblink","https://music.yandex.ru/artist/5330511/tracks");
        JSONObject json=new JSONObject().put("id","volna-face-tracks").put("type","ARTIST_POPULAR_TRACKS").put("data",new JSONObject().put("title","Популярные треки").put("showPolicy","SHOW_AND_LOAD").put("source",source).put("viewAllAction",action));
        Object block=parse(json,Class.forName("x02"));
        List<Object> blocks=new ArrayList<Object>(Arrays.asList(block));
        JSONObject albumData=new JSONObject().put("title","Альбомы FACE").put("showPolicy","SHOW_AND_LOAD").put("source",new JSONObject().put("uri","/volna/artists/5330511/albums").put("count",Catalog.albums(FACE).size())).put("viewAllAction",new JSONObject().put("deeplink","yandexmusic://artist/5330511/albums").put("weblink","https://music.yandex.ru/artist/5330511/albums"));
        try{Object albumBlock=parse(new JSONObject().put("id","volna-face-albums").put("type","ARTIST_ALBUMS").put("data",albumData),Class.forName("nv4"));if(albumBlock!=null)blocks.add(albumBlock);}catch(Exception error){Log.w(Catalog.TAG,"Artist albums unavailable; keeping tracks",error);}
        Field field=value.getClass().getDeclaredField("c");field.setAccessible(true);field.set(value,blocks);
        return value;
    }
    public static Object call(Object retrofit,Method method,Object[] args){
        if(args==null||args.length==0)return null;
        String owner=method.getDeclaringClass().getName(),name=method.getName();
        Object favorite=NativeFavorites.call(method,args);if(favorite!=null)return favorite;
        // Never inspect parameters of authentication, account or unrelated services.
        boolean artist=owner.equals("com.yandex.music.shared.network.repositories.retrofit.ArtistBriefInfoApi")||owner.equals("com.yandex.music.shared.network.repositories.retrofit.ArtistsApi")||owner.equals("com.yandex.music.screen.artist.albums.data.ArtistApi")||owner.equals("com.yandex.music.shared.artist.screen.network.ArtistSkeletonApi")||owner.equals("com.yandex.music.shared.skeleton.blocks.artisttracks.ArtistTracksBlockApi")||owner.equals("ru.yandex.music.api.AlbumApi");
        boolean album=owner.equals("com.yandex.music.shared.network.repositories.retrofit.AlbumApi"),carousel=owner.equals("com.yandex.music.shared.skeleton.blocks.carousel.CarouselBlockApi");
        if(!artist&&!album&&!carousel)return null;
        try{
            configure(retrofit);
            Object json=null,payload=null;String id=String.valueOf(args[0]);
            if(carousel){
                if(!"/volna/artists/5330511/albums".equals(android.net.Uri.parse(id).getPath()))return null;
                List<Object> items=new ArrayList<Object>();for(JSONObject item:Catalog.albums(FACE))items.add(parse(new JSONObject().put("type","album_item").put("data",new JSONObject().put("album",item).put("artists",item.optJSONArray("artists"))),Class.forName("xx")));
                payload=parse(new JSONObject(),Class.forName("lw4"));Field field=payload.getClass().getDeclaredField("a");field.setAccessible(true);field.set(payload,items);
            }else if(owner.endsWith("ArtistSkeletonApi")){
                if(args.length<2||!FACE.equals(String.valueOf(args[1])))return null;payload=skeleton();
            }else if(owner.endsWith("ArtistTracksBlockApi")){
                android.net.Uri uri=android.net.Uri.parse(id);if(!"/artists/5330511/tracks".equals(uri.getPath()))return null;
                json=new JSONObject().put("tracks",tracks(10));
            }else if(album){
                if(!name.equals("b")&&!name.equals("d"))return null;json=Catalog.album(id);if(json==null)return null;
            }else{
                if(!FACE.equals(id))return null;
                JSONArray albums=new JSONArray();for(JSONObject item:Catalog.albums(FACE))albums.put(item);
                if(owner.endsWith("ArtistBriefInfoApi")){
                    JSONObject info=Catalog.artist(FACE);if(info==null)return null;
                    json=new JSONObject().put("artist",info.put("available",true).put("error",JSONObject.NULL)).put("popularTracks",tracks(10)).put("albums",albums).put("discography",albums).put("alsoAlbums",new JSONArray()).put("lastReleases",albums);
                }else if(owner.endsWith("ArtistsApi")&&name.equals("b"))json=paged("tracks",tracks(500),args);
                else if(owner.equals("com.yandex.music.screen.artist.albums.data.ArtistApi")){
                    if(name.equals("d"))json=paged("tracks",tracks(500),args);
                    else if(name.equals("a")||name.equals("e"))json=paged("albums",albums,args);
                    else if(name.equals("c"))json=paged("albums",new JSONArray(),args);
                }else if(owner.equals("ru.yandex.music.api.AlbumApi")&&name.equals("a"))json=new JSONObject().put("albums",albums);
                if(json==null)return null;
            }
            Type result=((ParameterizedType)method.getGenericReturnType()).getActualTypeArguments()[0];
            if(payload==null){Object wrapper=parse(new JSONObject().put("result",json),result);Log.i(Catalog.TAG,"ARTIST_API "+method.getDeclaringClass().getSimpleName()+"."+name);return callFor(wrapper);}
            Object wrapper=Class.forName("r9l").getConstructors()[0].newInstance(payload,null,null);
            Log.i(Catalog.TAG,"ARTIST_API skeleton");return callFor(wrapper);
        }catch(Exception error){Log.e(Catalog.TAG,"Volna artist resource unavailable",error);return null;}
    }
    static Object reply(Method method,Object json)throws Exception{Type result=((ParameterizedType)method.getGenericReturnType()).getActualTypeArguments()[0];return callFor(parse(new JSONObject().put("result",json),result));}
    private static Object callFor(final Object body)throws Exception{
        final Class<?> call=Class.forName("retrofit2.Call"),callback=Class.forName("im4"),response=Class.forName("retrofit2.Response");
        return Proxy.newProxyInstance(call.getClassLoader(),new Class<?>[]{call},new InvocationHandler(){
            private volatile boolean cancelled;
            public Object invoke(Object proxy,Method method,Object[] args)throws Throwable{
                String name=method.getName();
                if(name.equals("cancel")){cancelled=true;return null;}if(name.equals("o"))return cancelled;
                if(name.equals("clone"))return callFor(body);
                if(name.equals("R")){
                    if(cancelled)callback.getMethod("y",call,Throwable.class).invoke(args[0],proxy,new IOException("Cancelled"));
                    else callback.getMethod("C",call,response).invoke(args[0],proxy,response.getMethod("b",Object.class).invoke(null,body));
                    return null;
                }
                if(name.equals("a")){Object builder=Class.forName("z0s").getConstructor().newInstance();builder.getClass().getMethod("g",String.class).invoke(builder,"https://api.music.yandex.net/artists/5330511/tracks");return builder.getClass().getMethod("b").invoke(builder);}
                if(name.equals("toString"))return "Volna local artist resource";
                if(name.equals("hashCode"))return System.identityHashCode(proxy);
                if(name.equals("equals"))return proxy==args[0];
                throw new UnsupportedOperationException(name);
            }
        });
    }
}
