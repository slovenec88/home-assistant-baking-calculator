package io.github.slovenec88.bake;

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
        if (key!=null && (AlarmStore.valid(key) || key.endsWith(".muted") || key.endsWith(".ring"))) {
            web.removeCallbacks(refreshTimers);
            web.postDelayed(refreshTimers,60);
        }
    };
    private final Uri pkg = Uri.parse("package:io.github.slovenec88.bake");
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
    @Override public void onResume() {
        super.onResume();
        if (store!=null) Countdown.update(store);
    }
    @Override public void onDestroy() { store.prefs.unregisterOnSharedPreferenceChangeListener(changes); web.removeCallbacks(refreshTimers); web.destroy(); super.onDestroy(); }

    private String tr(String sl,String en) { return store.tr(sl,en); }
    private void toast(String message) { runOnUiThread(()->Toast.makeText(this,message,Toast.LENGTH_LONG).show()); }
    private void launch(Intent i) {
        try { startActivity(i); }
        catch (RuntimeException e) { toast(tr("Odpri nastavitve telefona.","Open your phone settings.")); }
    }
    private void notifyPermission() {
        if (Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED
            && (!store.prefs.getBoolean("asked",false) || shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS))) {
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
        if (store.exact() && store.enabled() && store.volume()>0) return true;
        runOnUiThread(()->{
            toast(tr("Alarm ni nastavljen. Preveri dovoljenja in glasnost, nato ga zaženi znova.",
                "Alarm not set. Check permissions and volume, then start it again."));
            options();
        });
        return false;
    }
    private void options() {
        AudioManager audio = getSystemService(AudioManager.class);
        int filter = store.notices.getCurrentInterruptionFilter();
        boolean testing = store.end("test")>0;
        ArrayList<String> items = new ArrayList<>();
        ArrayList<Runnable> actions = new ArrayList<>();
        String ok = "✓  ", missing = "!  ";
        if (Build.VERSION.SDK_INT>=31) {
            items.add((store.exact()?ok:missing)+tr("Alarmi in opomniki","Alarms & reminders"));
            actions.add(()->launch(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,pkg)));
        }
        items.add((store.enabled()?ok:missing)+tr("Obvestila o alarmih","Alarm notifications"));
        actions.add(this::notifyPermission);
        items.add(tr("Glasnost alarma  ","Alarm volume  ")+store.volume()+"/"+audio.getStreamMaxVolume(AudioManager.STREAM_ALARM));
        actions.add(()->launch(new Intent(Settings.ACTION_SOUND_SETTINGS)));
        items.add((filter==NotificationManager.INTERRUPTION_FILTER_ALL?"":"!  ")+tr("Ne moti · dovoli alarme","Do Not Disturb · allow alarms"));
        actions.add(()->launch(new Intent("android.settings.ZEN_MODE_SETTINGS")));
        if (Build.VERSION.SDK_INT>=36) {
            items.add((store.notices.canPostPromotedNotifications()?ok:missing)+tr("Obvestila v živo","Live Updates"));
            actions.add(()->launch(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName())));
        }
        items.add(testing ? tr("Prekliči preizkus","Cancel test") : tr("Preizkusi alarm čez 30 s","Test alarm in 30 s"));
        actions.add(()->{
            if (testing) new Timers().stop("test");
            else if (ready() && store.start("test",30000))
                toast(tr("Zakleni zaslon. Alarm čez 30 sekund.","Lock the screen. Alarm in 30 seconds."));
            else if (store.exact() && store.enabled() && store.volume()>0) toast(tr("Preizkus ni nastavljen.","Test not scheduled."));
        });
        for (String id:store.ids()) if (!id.equals("test") && store.end(id)>0) {
            items.add(tr("Prekliči · ","Cancel · ")+store.title(id)+" · "+
                android.text.format.DateFormat.getTimeFormat(this).format(new Date(store.end(id))));
            actions.add(()->new Timers().stop(id));
        }
        new AlertDialog.Builder(this).setTitle(tr("Alarmi Bake","Bake alarms"))
            .setItems(items.toArray(new String[0]),(dialog,index)->actions.get(index).run())
            .setNegativeButton(android.R.string.cancel,null).show();
    }

    public final class Timers {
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
        @JavascriptInterface public void settings(boolean sl) {
            store.prefs.edit().putBoolean("sl",sl).apply();
            runOnUiThread(MainActivity.this::options);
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
            if (store.ringing(id)) runOnUiThread(()->startService(RingService.action(MainActivity.this,store,id,0)));
            else store.cancel(id);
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
