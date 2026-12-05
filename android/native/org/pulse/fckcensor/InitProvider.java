package org.pulse.fckcensor;

import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.widget.*;

/** Starts inside the official application's process; the browser is never involved. */
public final class InitProvider extends ContentProvider {
    @Override public boolean onCreate() {
        try {
            Catalog.init(getContext());
            ((Application)getContext().getApplicationContext()).registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
                public void onActivityResumed(final Activity activity) {
                    String screen=activity.getClass().getName();
                    if (screen.equals("ru.yandex.music.main.MainScreenActivity")) ModUpdates.check(activity, false);
                    if(!screen.equals("ru.yandex.music.settings.SettingsActivity"))return;
                    // Reserve real layout space in Settings; nothing floats over the player.
                    activity.getWindow().getDecorView().post(new Runnable(){public void run(){
                        ViewGroup content=(ViewGroup)activity.findViewById(android.R.id.content);
                        if(content==null||content.getChildCount()!=1||content.findViewWithTag("pulse-fckcensor-open")!=null)return;
                        View settings=content.getChildAt(0);content.removeView(settings);
                        LinearLayout layout=new LinearLayout(activity);layout.setOrientation(LinearLayout.VERTICAL);
                        layout.addView(settings,new LinearLayout.LayoutParams(-1,0,1));
                        TextView open=new TextView(activity);open.setTag("pulse-fckcensor-open");
                        open.setText("Восстановленные записи  ›\nVolna · каталог и обновления");open.setTextSize(15);open.setGravity(Gravity.CENTER_VERTICAL);
                        int pad=(int)(activity.getResources().getDisplayMetrics().density*16);open.setPadding(pad,pad/2,pad,pad/2);open.setMinHeight(pad*4);
                        android.content.res.TypedArray style=activity.obtainStyledAttributes(new int[]{android.R.attr.textColorPrimary,android.R.attr.selectableItemBackground});
                        open.setTextColor(style.getColorStateList(0));open.setBackgroundResource(style.getResourceId(1,0));style.recycle();
                        open.setContentDescription("Восстановленные записи Volna");open.setClickable(true);open.setFocusable(true);
                        open.setOnClickListener(new View.OnClickListener(){public void onClick(View view){activity.startActivity(new Intent(activity,LibraryActivity.class));}});
                        layout.addView(open,new LinearLayout.LayoutParams(-1,-2));content.addView(layout,new ViewGroup.LayoutParams(-1,-1));
                    }});
                }
                public void onActivityCreated(Activity a,Bundle b){} public void onActivityStarted(Activity a){} public void onActivityPaused(Activity a){} public void onActivityStopped(Activity a){} public void onActivitySaveInstanceState(Activity a,Bundle b){} public void onActivityDestroyed(Activity a){}
            });
        } catch(Throwable error) {android.util.Log.e(Catalog.TAG,"Cannot initialize native addon",error);}
        return true;
    }
    public Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
    public String getType(Uri u){return null;} public Uri insert(Uri u,ContentValues v){return null;}
    public int delete(Uri u,String s,String[] a){return 0;} public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
}
