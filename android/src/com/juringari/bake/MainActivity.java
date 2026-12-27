package com.juringari.bake;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.*;
import android.provider.AlarmClock;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
    private WebView web;
    private AlarmStore store;
    private final Runnable refreshTimers = () -> web.evaluateJavascript("window.dispatchEvent(new Event('bake-timers'))",null);
    private final SharedPreferences.OnSharedPreferenceChangeListener changes = (prefs,key) -> {
        if (key!=null && (AlarmStore.valid(key) || key.endsWith(".muted") || key.endsWith(".ring") || key.endsWith(".repeatAt"))) {
            web.removeCallbacks(refreshTimers);
            web.postDelayed(refreshTimers,60);
        }
    };
    private static final String ORIGIN = "https://appassets.androidplatform.net";

    @Override public void onCreate(Bundle state) {
        store = new AlarmStore(this);
        if (store.dark()) setTheme(android.R.style.Theme_Material_NoActionBar);
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_ALARM);
        FrameLayout root = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets)->{
                android.graphics.Insets edges = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                v.setPadding(edges.left,edges.top,edges.right,edges.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        web.setHapticFeedbackEnabled(true);
        root.addView(web);
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req) {
                Uri u = req.getUrl();
                String path = u.getPath();
                if (u.toString().startsWith(ORIGIN+"/") && path!=null &&
                    (path.equals("/privacy/index.html") || path.equals("/index.html") || path.equals("/app.js") || path.equals("/languages.js") || path.equals("/qr.js") || path.equals("/method.js") || path.matches("/method/(fold|poke|stretch)[.]mp4") || path.equals("/recipes.js") || path.matches("/(fonts|icons)/[A-Za-z0-9._-]+\\.(woff2|png)"))) {
                    String mime = path.endsWith(".mp4") ? "video/mp4" : path.endsWith(".js") ? "application/javascript" : path.endsWith("png") ? "image/png" : path.endsWith("woff2") ? "font/woff2" : "text/html";
                    try {
                        return new WebResourceResponse(mime,"UTF-8",200,"OK",Collections.singletonMap(
                            "Content-Security-Policy","default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src blob:; connect-src 'self'; base-uri 'none'; frame-src 'none'"),
                            getAssets().open(path.substring(1)));
                    } catch(IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,null);
            }
        });
        store.prefs.registerOnSharedPreferenceChangeListener(changes);
        web.addJavascriptInterface(new Timers(),"BakeAndroid");
        web.loadUrl(ORIGIN+"/index.html"+timerHash(getIntent()));
    }
    private String timerHash(Intent intent) {
        if (!Countdown.OPEN.equals(intent.getAction())) return "";
        String id = intent.getStringExtra("timer");
        return AlarmStore.valid(id) ? "#timers/"+id : "#timers";
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String hash = timerHash(intent);
        if (!hash.isEmpty()) web.evaluateJavascript("location.hash="+org.json.JSONObject.quote(hash),null);
    }
    private final Runnable recover = new Runnable() {
        public void run() {
            store.check(null,"Recovered");
            web.postDelayed(this,3000);
        }
    };
    @Override public void onPause() {
        if (web!=null) web.removeCallbacks(recover);
        super.onPause();
    }
    @Override public void onResume() {
        super.onResume();
        if (store!=null && web!=null) { Countdown.update(store); web.post(recover); }
        refreshPermissions();
    }
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent event) {
        boolean handled=super.dispatchKeyEvent(event);
        int key=event.getKeyCode();
        if (event.getAction()==android.view.KeyEvent.ACTION_UP &&
            (key==android.view.KeyEvent.KEYCODE_VOLUME_UP || key==android.view.KeyEvent.KEYCODE_VOLUME_DOWN))
            web.postDelayed(this::refreshPermissions,150);
        return handled;
    }
    private void refreshPermissions() {
        if (isDestroyed()) return;
        web.evaluateJavascript("window.dispatchEvent(new Event('bake-permissions'))",null);
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if (code==1) refreshPermissions();
    }
    @Override public void onDestroy() { store.prefs.unregisterOnSharedPreferenceChangeListener(changes); web.removeCallbacks(refreshTimers); web.destroy(); super.onDestroy(); }

    private String tr(String sl,String en) { return store.tr(sl,en); }
    private void toast(String message) { runOnUiThread(()->Toast.makeText(this,message,Toast.LENGTH_LONG).show()); }
    private void launch(Intent i) {
        try { startActivity(i); }
        catch (RuntimeException e) { toast(tr("Odpri nastavitve telefona.","Open your phone settings.")); }
    }
    private boolean canPrompt() {
        return Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED
            && (!store.prefs.getBoolean("asked",false) || shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS));
    }
    private void notifyPermission() {
        if (canPrompt()) {
            store.prefs.edit().putBoolean("asked",true).apply();
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},1);
        } else if (!store.notices.areNotificationsEnabled()) {
            launch(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
        } else {
            launch(new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID,AlarmStore.CHANNEL));
        }
    }
    private boolean ready() {
        return store.exact() && store.enabled() && store.volume()>0;
    }

    // Only intercept Back while a web picker is above the current recipe or settings.
    private boolean picking;
    private Runnable removePickerBack;
    private void closePicker() {
        web.evaluateJavascript("window.closeBakePicker?.()",null);
    }
    private void setPicking(boolean open) {
        if (isDestroyed() || picking == open) return;
        picking = open;
        if (Build.VERSION.SDK_INT >= 33) {
            if (open) {
                android.window.OnBackInvokedCallback callback = this::closePicker;
                getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_OVERLAY, callback);
                removePickerBack = () -> getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(callback);
            } else {
                removePickerBack.run();
                removePickerBack = null;
            }
        }
    }
    @Override public void onBackPressed() {
        if (picking) closePicker();
        else super.onBackPressed();
    }

    public final class Timers {
        @JavascriptInterface public void pickerOpen(boolean open) {
            runOnUiThread(() -> setPicking(open));
        }
        @JavascriptInterface public String alarmAccess() {
            Map<String,Object> state = new HashMap<>();
            state.put("notifications",store.notices.areNotificationsEnabled());
            state.put("channel",store.enabled());
            state.put("prompt",canPrompt());
            state.put("exact",store.exact());
            state.put("volume",store.volume());
            state.put("max",getSystemService(AudioManager.class).getStreamMaxVolume(AudioManager.STREAM_ALARM));
            state.put("quiet",store.notices.getCurrentInterruptionFilter()!=NotificationManager.INTERRUPTION_FILTER_ALL);
            if (Build.VERSION.SDK_INT>=36) state.put("live",store.notices.canPostPromotedNotifications());
            state.put("test",store.end("test"));
            return new org.json.JSONObject(state).toString();
        }
        @JavascriptInterface public void requestAccess(String action) {
            runOnUiThread(()->{
                if (isFinishing() || isDestroyed() || !web.hasWindowFocus()) return;
                switch (action) {
                    case "notifications": notifyPermission(); break;
                    case "exact":
                        if (Build.VERSION.SDK_INT>=31 && !store.exact())
                            launch(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                Uri.fromParts("package",getPackageName(),null)));
                        break;
                    case "volume": launch(new Intent(Settings.ACTION_SOUND_SETTINGS)); break;
                    case "quiet": launch(new Intent("android.settings.ZEN_MODE_SETTINGS")); break;
                    case "live":
                        if (Build.VERSION.SDK_INT>=36)
                            launch(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
                        break;
                }
            });
        }
        @JavascriptInterface public boolean testAlarm() {
            synchronized (AlarmStore.class) {
                return ready() && store.end("test")<=0 && store.start("test",30000);
            }
        }
        @JavascriptInterface public void sliderTick(boolean major) {
            // The JS bridge runs off the UI thread. Drop stale taps after a busy frame.
            long requested = SystemClock.uptimeMillis();
            web.post(()->{
                if (!web.hasWindowFocus() || SystemClock.uptimeMillis()-requested>50) return;
                int effect = major ? HapticFeedbackConstants.VIRTUAL_KEY
                    : Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_TICK
                    : HapticFeedbackConstants.CLOCK_TICK;
                if (!web.performHapticFeedback(effect) && effect!=HapticFeedbackConstants.CLOCK_TICK) {
                    web.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                }
            });
        }

        @JavascriptInterface public void share(String url) {
            if (url == null || url.length()>800 || !url.startsWith("https://bake.juringari.com/#r1=")) return;
            runOnUiThread(()->launch(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT,url),"Bake")));
        }
        @JavascriptInterface public String alarmLog() { return store.historyText(); }
        @JavascriptInterface public void clearAlarmLog() { store.clearHistory(); }
        @JavascriptInterface public int ringDuration() {
            return store.prefs.getInt("durationSeconds",120);
        }
        @JavascriptInterface public void setRingDuration(int seconds) {
            if (TimerPlan.validDuration(seconds)) store.prefs.edit().putInt("durationSeconds",seconds).apply();
        }
        @JavascriptInterface public void respond(String id,long end,int action) {
            if (!AlarmStore.valid(id)) return;
            runOnUiThread(()->{
                synchronized (AlarmStore.class) {
                    if (!store.ringing(id) || store.end(id)!=end) return;
                    if (action==-1 && store.round(id)>=store.count(id)) return;
                    if (action!=-2 && action!=-1 && action!=0 && action!=5 && action!=10 && action!=15) return;
                    startService(action==-2 ? RingService.quiet(MainActivity.this,store,id)
                        : RingService.action(MainActivity.this,store,id,action));
                }
            });
        }
        @JavascriptInterface public void language(String code) {
            if (code!=null && code.matches("sl|en|de|es|fr|it|pt"))
                store.prefs.edit().putString("language",code).putBoolean("sl","sl".equals(code)).apply();
        }
        @JavascriptInterface public String list() { return store.timers(); }
        @JavascriptInterface public boolean theme(String mode,boolean sl) {
            store.prefs.edit().putString("theme",mode).putBoolean("sl",sl).apply();
            boolean dark = store.dark();
            runOnUiThread(()->{
                setTheme(dark?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);
                getWindow().getDecorView().setSystemUiVisibility(dark?0:8208);
                getWindow().setStatusBarColor(dark?0xff141412:0xffe6e3db);
                getWindow().setNavigationBarColor(dark?0xff141412:0xffe6e3db);
                Countdown.update(store);
            });
            return dark;
        }
        @JavascriptInterface public boolean schedule(String id,long duration,boolean sl,int count,String batch,String recipe) {
            store.prefs.edit().putBoolean("sl",sl).apply();
            if (!AlarmStore.valid(id) || !ready()) return false;
            synchronized (AlarmStore.class) {
                if (store.end(id)>0 || batch==null || batch.length()>40 || recipe==null || recipe.length()>1024) return false;
                if (store.schedule(id,duration,1,count,duration,batch.trim(),recipe)) {
                    if (store.notices.getCurrentInterruptionFilter()!=NotificationManager.INTERRUPTION_FILTER_ALL)
                        toast(tr("Preveri, ali način Ne moti dovoljuje alarme.","Check that Do Not Disturb allows alarms."));
                    return true;
                }
            }
            toast(tr("Alarma ni bilo mogoče nastaviti.","Could not set alarm."));
            return false;
        }
        @JavascriptInterface public boolean extend(String id) {
            synchronized (AlarmStore.class) {
                if (!AlarmStore.valid(id) || store.end(id)<=0 || store.due(id) || store.ringing(id)) return false;
                long left = store.end(id)-System.currentTimeMillis()+300000;
                if (left>259200000 || !ready()) return false;
                long total = store.prefs.getLong(id+".length",0);
                if (!store.schedule(id,left,store.round(id),store.count(id),store.interval(id))) return false;
                store.prefs.edit().putLong(id+".length",total+300000).commit();
                return true;
            }
        }
        @JavascriptInterface public void stop(String id) {
            if (!AlarmStore.valid(id)) return;
            synchronized (AlarmStore.class) {
                if (store.ringing(id)) {
                    Intent stop=RingService.action(MainActivity.this,store,id,0);
                    runOnUiThread(()->startService(stop));
                } else store.cancel(id);
            }
        }
        // User confirms in their calendar app. No calendar read/write permission.
        @JavascriptInterface public void calendar(long at, String action) {
            if (at<=System.currentTimeMillis() || action==null || action.length()>100) return;
            Intent event = new Intent(Intent.ACTION_INSERT, android.provider.CalendarContract.Events.CONTENT_URI)
                .putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME, at)
                .putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME, at+300000L)
                .putExtra(android.provider.CalendarContract.Events.TITLE, "Bake · "+action);
            runOnUiThread(()->{
                try { startActivity(event); }
                catch (RuntimeException e) { toast(tr("Koledar ni na voljo.", "No calendar app available.")); }
            });
        }
        @JavascriptInterface public void clock(String id, long duration) {
            if (duration<1000 || duration>86400000) return;
            runOnUiThread(()->launch(new Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_MESSAGE,"Bake · "+store.title(id))
                .putExtra(AlarmClock.EXTRA_LENGTH,(int)((duration+999)/1000))
                .putExtra(AlarmClock.EXTRA_SKIP_UI,false)));
        }
    }
}
