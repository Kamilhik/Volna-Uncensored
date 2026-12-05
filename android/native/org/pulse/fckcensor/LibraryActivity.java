package org.pulse.fckcensor;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.util.*;

/** Native additional screen inside ru.yandex.music, including fully removed catalog entries. */
public final class LibraryActivity extends Activity {
    private TextView status, now;
    private EditText search;
    private ListView list;
    private MediaPlayer player;
    private AudioManager audio;
    private SeekBar seek;
    private Button pause;
    private boolean prepared;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private List<Catalog.Entry> visible=Collections.emptyList();
    private BaseAdapter adapter;
    private int generation;
    private boolean blockedOnly;
    private final AudioManager.OnAudioFocusChangeListener focus=new AudioManager.OnAudioFocusChangeListener(){public void onAudioFocusChange(int change){if(change<=0&&player!=null&&prepared){player.pause();pause.setText("Продолжить");}}};
    private final Runnable progress=new Runnable(){public void run(){if(player!=null&&prepared){try{seek.setMax(player.getDuration());seek.setProgress(player.getCurrentPosition());}catch(IllegalStateException ignored){}}handler.postDelayed(this,1000);}};
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);Catalog.init(this);audio=(AudioManager)getSystemService(AUDIO_SERVICE);
        if(getIntent().getBooleanExtra("pulse_open_settings",false)){startActivity(new Intent().setClassName(this,"ru.yandex.music.settings.SettingsActivity"));finish();return;}
        getWindow().setStatusBarColor(0xff161715);getWindow().setNavigationBarColor(0xff161715);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(18),dp(28),dp(18),dp(16));root.setBackgroundColor(0xff161715);
        setContentView(root);
        TextView heading=text("Volna Uncensored",28,0xffd9ff65);root.addView(heading);
        TextView subtitle=text("Восстановленные записи · нативный порт",14,0xffc1c3ba);root.addView(subtitle);
        LinearLayout actions=new LinearLayout(this);root.addView(actions);
        Button back=button("Назад"), refresh=button("Обновить базу");actions.addView(back);actions.addView(refresh);
        Button modUpdate = button("Обновить Volna");
        root.addView(modUpdate);
        modUpdate.setOnClickListener(v -> ModUpdates.check(this, true));
        back.setOnClickListener(v->finish());
        Button mode=button("Блокировки РКН: "+Catalog.blockedCount());root.addView(mode);
        mode.setOnClickListener(v->{blockedOnly=!blockedOnly;mode.setText(blockedOnly?"Показать весь каталог":"Блокировки РКН: "+Catalog.blockedCount());update();});
        Button face=button("FACE · "+Catalog.faceCount()+" записей");root.addView(face);
        face.setOnClickListener(v->{blockedOnly=false;mode.setText("Блокировки РКН: "+Catalog.blockedCount());search.setText("FACE");status.setText("FACE: каталог исполнителя, отдельно от блокировок РКН");});
        status=text(Catalog.status,12,0xffc1c3ba);root.addView(status);
        refresh.setOnClickListener(v->{refresh.setEnabled(false);status.setText("Обновляем источники…");boolean started=Catalog.refresh(()->runOnUiThread(()->{if(isFinishing())return;refresh.setEnabled(true);update();}));if(!started){refresh.setEnabled(true);status.setText("Обновление уже выполняется");}});
        search=new EditText(this);search.setSingleLine(true);search.setTextColor(Color.WHITE);search.setHintTextColor(0xffb4b6ae);search.setHint("Трек, исполнитель или ID");root.addView(search);
        search.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence s,int a,int c,int f){}public void onTextChanged(CharSequence s,int a,int b,int c){update();}public void afterTextChanged(Editable e){}});
        list=new ListView(this);list.setDividerHeight(1);root.addView(list,new LinearLayout.LayoutParams(-1,0,1));
        adapter=new BaseAdapter(){
            public int getCount(){return visible.size();} public Object getItem(int position){return visible.get(position);}public long getItemId(int position){return position;}
            public View getView(int position,View convert,ViewGroup parent){TextView row=convert instanceof TextView?(TextView)convert:text("",15,Color.WHITE);row.setPadding(dp(4),dp(14),dp(4),dp(14));row.setText(visible.get(position).label());return row;}
        };list.setAdapter(adapter);
        list.setOnItemClickListener((parent,view,position,id)->play(visible.get(position)));
        list.setOnItemLongClickListener((parent,view,position,id)->{Catalog.Entry entry=visible.get(position);try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("yandexmusic://track/"+entry.id)).setPackage(getPackageName()));}catch(Exception error){status.setText("Штатный плеер не открыл этот ID. Нажмите на запись для прямого воспроизведения.");}return true;});
        now=text("Нажмите на трек, чтобы слушать запись",14,0xffd9ff65);root.addView(now);
        seek=new SeekBar(this);seek.setEnabled(false);root.addView(seek);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar s,int value,boolean user){if(user&&prepared&&player!=null)player.seekTo(value);}public void onStartTrackingTouch(SeekBar s){}public void onStopTrackingTouch(SeekBar s){}});
        LinearLayout controls=new LinearLayout(this);root.addView(controls);pause=button("Пауза");Button stop=button("Стоп");pause.setEnabled(false);controls.addView(pause);controls.addView(stop);
        pause.setOnClickListener(v->{if(!prepared||player==null)return;if(player.isPlaying()){player.pause();pause.setText("Продолжить");}else{if(audio.requestAudioFocus(focus,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED){player.start();pause.setText("Пауза");}}});
        stop.setOnClickListener(v->{release();now.setText("Остановлено");});
        TextView note=text("Долгое нажатие — открыть ID в штатном плеере. Аудио загружается из внешних баз. Плеер записей останавливается при выходе из этого раздела.",11,0xffc1c3ba);root.addView(note);
        update();handler.post(progress);
        if(getIntent().getBooleanExtra("pulse_self_test",false))selfTest();
        String playId=getIntent().getStringExtra("pulse_play_id");
        if(playId!=null)for(Catalog.Entry entry:Catalog.search(playId))if(entry.id.equals(playId)){search.setText(entry.title);play(entry);break;}
    }
    private void update(){visible=Catalog.search(search.getText().toString(),blockedOnly);adapter.notifyDataSetChanged();status.setText(Catalog.status+" · найдено "+visible.size());}
    private void play(final Catalog.Entry entry){
        if(entry.url==null){now.setText("Аудиозапись пока не найдена: "+entry.title);return;}
        release();final int request=++generation;now.setText("Загрузка: "+entry.title);
        try{
            if(!Catalog.allowed(entry.url))throw new IllegalArgumentException("Источник не разрешён");
            final MediaPlayer next=new MediaPlayer();player=next;next.setAudioStreamType(AudioManager.STREAM_MUSIC);next.setDataSource(entry.url);
            next.setOnPreparedListener(mp->{if(request!=generation||player!=mp)return;prepared=true;seek.setEnabled(true);pause.setEnabled(true);pause.setText("Пауза");now.setText(entry.title+" · "+entry.artists);if(audio.requestAudioFocus(focus,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED){mp.start();android.util.Log.i(Catalog.TAG,"PLAYING id="+entry.id+" duration="+mp.getDuration());}else now.setText("Не удалось получить аудиофокус. Нажмите «Продолжить».");});
            next.setOnErrorListener((mp,what,extra)->{if(player==mp){release();now.setText("Источник недоступен: "+entry.title+" ("+what+"/"+extra+")");}return true;});
            next.setOnCompletionListener(mp->{pause.setText("Сначала");seek.setProgress(0);});next.prepareAsync();
        }catch(Exception error){release();now.setText("Не удалось открыть запись: "+error.getMessage());}
    }
    private void release(){generation++;prepared=false;if(player!=null){player.release();player=null;}if(audio!=null)audio.abandonAudioFocus(focus);if(pause!=null)pause.setEnabled(false);if(seek!=null){seek.setEnabled(false);seek.setProgress(0);}}
    @Override protected void onStop(){super.onStop();release();}
    @Override protected void onDestroy(){handler.removeCallbacksAndMessages(null);release();super.onDestroy();}
    private int dp(int value){return (int)(getResources().getDisplayMetrics().density*value);}
    private TextView text(String value,int size,int color){TextView view=new TextView(this);view.setText(value);view.setTextSize(size);view.setTextColor(color);return view;}
    private Button button(String value){Button view=new Button(this);view.setText(value);return view;}
    private void selfTest(){
        try{
            Class<?> bridge=Class.forName("org.pulse.fckcensor.NativeBridge");
            String sample="https://raw.githubusercontent.com/Hazzz895/FckCensorData/refs/heads/main/tracks/42";
            Object result=bridge.getMethod("stream",String.class).invoke(null,sample);
            Object info=result.getClass().getField("a").get(result);
            if(!"y2e".equals(info.getClass().getName())||!sample.equals(info.getClass().getField("e").get(info)))throw new IllegalStateException("Wrong native file-info DTO");
            Object cast=bridge.getMethod("cast",String.class).invoke(null,sample);
            if(!(((List<?>)cast).get(0).getClass().getName().equals("mxb")))throw new IllegalStateException("Wrong cast DTO");
            for(String[] pair:new String[][]{{"137292084","e"},{"34972337","f"},{"151855578","g"}}){
                String url=Catalog.url(pair[0]);
                if(url==null)throw new IllegalStateException("Codec sample missing: "+pair[0]);
                Object value=bridge.getMethod("stream",String.class).invoke(null,url);
                Object dto=value.getClass().getField("a").get(value);
                Object expected=Class.forName("do5").getField(pair[1]).get(null);
                if(!expected.equals(dto.getClass().getField("b").get(dto)))throw new IllegalStateException("Wrong native codec: "+pair[0]);
            }
            if(!BuildIdentity.matches(this))throw new IllegalStateException("Local APK identity mismatch");
            if((getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)==0)throw new IllegalStateException("Passport debug account requires debug build");
            Class<?> dtoClass=Class.forName("com.yandex.music.shared.dto.track.TrackDto");
            Object gson=Class.forName("com.google.gson.Gson").getDeclaredConstructor().newInstance();
            java.lang.reflect.Method parse=gson.getClass().getMethod("e",String.class,java.lang.reflect.Type.class);
            Object mappedDto=parse.invoke(gson,"{\"id\":\"137292084\",\"title\":\"Mapped\",\"available\":false,\"error\":\"no-rights\"}",dtoClass);
            if(!Boolean.TRUE.equals(dtoClass.getMethod("c").invoke(mappedDto))||dtoClass.getMethod("o").invoke(mappedDto)!=null)throw new IllegalStateException("Mapped track still blocked");
            Object unknownDto=parse.invoke(gson,"{\"id\":\"99999999999999999999\",\"title\":\"Unknown\",\"available\":false,\"error\":\"no-rights\"}",dtoClass);
            if(!Boolean.FALSE.equals(dtoClass.getMethod("c").invoke(unknownDto))||!"no-rights".equals(dtoClass.getMethod("o").invoke(unknownDto)))throw new IllegalStateException("Unknown track rights changed");
            for(String id:new String[]{"112870622","137292084"}){
                String json="{\"id\":\""+id+"\",\"title\":\"Fixture\",\"type\":\"music\",\"durationMs\":190370,\"available\":false,\"error\":\"no-rights\",\"artists\":[],\"albums\":[],\"disclaimers\":[\"modal:"+Catalog.RKN_DISCLAIMER+"\",\"modal:"+Catalog.RKN_ALBUM_DISCLAIMER+"\",\"modal\",\"explicit\"]}";
                Object fixture=parse.invoke(gson,json,dtoClass);
                Object model=Class.forName("wox").getMethod("a",dtoClass).invoke(null,fixture);
                if(model==null)throw new IllegalStateException("Track model fixture missing");
                java.lang.reflect.Field noticesField=model.getClass().getField("C");
                noticesField.setAccessible(true);
                noticesField.set(model,Arrays.asList("modal:"+Catalog.RKN_DISCLAIMER,"modal:"+Catalog.RKN_ALBUM_DISCLAIMER,"modal","explicit"));
                java.lang.reflect.Field availableField=model.getClass().getField("i"),errorField=model.getClass().getField("j");availableField.setAccessible(true);errorField.setAccessible(true);
                availableField.setBoolean(model,false);
                errorField.set(model,Class.forName("z03").getField("c").get(null));
                Parcel parcel=Parcel.obtain();try{
                    ((Parcelable)model).writeToParcel(parcel,0);parcel.setDataPosition(0);
                    Parcelable.Creator<?> creator=(Parcelable.Creator<?>)model.getClass().getField("CREATOR").get(null);
                    Object restored=creator.createFromParcel(parcel);
                    if(!restored.getClass().getField("i").getBoolean(restored)||restored.getClass().getField("j").get(restored)!=Class.forName("z03").getField("b").get(null)||!Arrays.asList("explicit").equals(noticesField.get(restored)))throw new IllegalStateException("Cached track still blocked: "+id);
                }finally{parcel.recycle();}
            }
            Class<?> albumClass=Class.forName("vx");
            Object single=parse.invoke(gson,"{\"id\":\"25457654\",\"title\":\"Single\",\"trackCount\":1,\"available\":false,\"disclaimers\":[\"modal:"+Catalog.RKN_ALBUM_DISCLAIMER+"\",\"modal\",\"explicit\"]}",albumClass);
            if(!Boolean.TRUE.equals(albumClass.getMethod("c").invoke(single))||!Arrays.asList("explicit").equals(albumClass.getMethod("n").invoke(single)))throw new IllegalStateException("Single album still blocked");
            if(Catalog.albumAvailable("25457654",2)||Catalog.albumAvailable("999999999",1))throw new IllegalStateException("Unmapped album became available");
            String accountType="com.yandex.passport.pulse.music";
            int accountResource=getResources().getIdentifier("passport_account_type","string",getPackageName());
            if(accountResource==0||!accountType.equals(getString(accountResource)))throw new IllegalStateException("Account resource is not isolated");
            if(!accountType.equals(Class.forName("com.yandex.plus.core.locale.b").getField("b").get(null)))throw new IllegalStateException("Passport runtime account type differs");
            boolean ownsAuthenticator=false;
            for(android.accounts.AuthenticatorDescription description:android.accounts.AccountManager.get(this).getAuthenticatorTypes())if(accountType.equals(description.type)&&getPackageName().equals(description.packageName))ownsAuthenticator=true;
            if(!ownsAuthenticator)throw new IllegalStateException("Private account authenticator missing");
            if(getPackageManager().checkPermission("com.yandex.permission.READ_CREDENTIALS.pulse.music",getPackageName())!=android.content.pm.PackageManager.PERMISSION_GRANTED)throw new IllegalStateException("Private account permission missing");
            if(Catalog.allowed("https://evil.example/42"))throw new IllegalStateException("URL policy failed");
            if(Catalog.url("137292084")==null)throw new IllegalStateException("Requested Noize recording missing");
            for(String stale:new String[]{Catalog.url("137292084"),"http://127.0.0.1:49152/00000000-0000-0000-0000-000000000000/137292084?native=1"}){
                Uri fresh=Catalog.resolvePlaybackUri(Uri.parse(stale));
                if(!Catalog.nativeUrl("137292084").equals(fresh.toString()))throw new IllegalStateException("Stale native URI not refreshed");
            }
            List<?> localSearch=NativeMetadata.search("FACE",Collections.emptyList());
            if(localSearch==null||localSearch.size()!=Catalog.faceCount()||NativeMetadata.search("фейс",Collections.emptyList()).size()!=localSearch.size())throw new IllegalStateException("FACE native search incomplete");
            long previous=Long.MAX_VALUE;int ranked=0;
            for(Catalog.Entry entry:Catalog.search("FACE")){
                if(!entry.artists.toUpperCase(Locale.ROOT).startsWith("FACE"))continue;
                org.json.JSONObject metadata=Catalog.metadata(entry.id);
                if(metadata==null||metadata.optString("coverUri").length()==0||metadata.getJSONArray("artists").getJSONObject(0).optString("coverUri").length()==0||metadata.getJSONArray("albums").getJSONObject(0).optString("coverUri").length()==0)throw new IllegalStateException("FACE artwork missing");
                long score=Catalog.popularity(entry.id);if(score>previous)throw new IllegalStateException("FACE popularity order changed");previous=score;if(score>=0)ranked++;
                if(NativeMetadata.model(entry.id)==null)throw new IllegalStateException("FACE native model missing: "+entry.id);
            }
            if(ranked!=138)throw new IllegalStateException("FACE ranking incomplete");
            if(NativeMetadata.single("600002331573796")==null||NativeMetadata.all(Arrays.asList("600002331573796","600000001000093"))==null)throw new IllegalStateException("Local repository metadata missing");
            Uri ordinary=Uri.parse("https://example.com/audio.mp3"),unregistered=Uri.parse("file:///data/local/tmp/private.mp3");
            if(Catalog.resolvePlaybackUri(ordinary)!=ordinary||Catalog.resolvePlaybackUri(unregistered)!=unregistered)throw new IllegalStateException("Unrelated URI changed");
            List<String> notices=Arrays.asList("foreignAgent","modal:"+Catalog.RKN_DISCLAIMER,"modal","explicit");
            List<String> filtered=Catalog.disclaimers("137292084",notices);
            if(filtered.size()!=2||!filtered.contains("explicit")||!filtered.contains("foreignAgent"))throw new IllegalStateException("Disclaimer filtering failed");
            if(Catalog.disclaimers("99999999999999999999",notices)!=notices)throw new IllegalStateException("Unknown ID changed");
            for(String patched:new String[]{"sjn","pxn","vsx","gj","k04","kz5","bl4","pz4","j8p","nhp","jp","ki"})Class.forName(patched,true,getClassLoader());
            NativeFavorites.selfTest();
            ModUpdates.selfTest();
            android.util.Log.i(Catalog.TAG,"SELFTEST PASS: stream/cast DTOs, codecs, private Passport account, scoped track/album RKN, cached album/single models, FACE artwork, popularity and local likes sync");
        }catch(Throwable error){android.util.Log.e(Catalog.TAG,"SELFTEST FAILED",error);status.setText("Тест нативного адаптера не пройден: "+error);}
    }
}
