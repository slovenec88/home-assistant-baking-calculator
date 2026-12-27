package com.juringari.bake;

import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.media.AudioManager;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONObject;

// The scheduler, receiver and service share one process. Serialize timer changes
// with calls from the WebView bridge, which runs on its own thread.
final class AlarmStore {
    // The index is also the PendingIntent request code. Append only.
    static final String[] IDS = {"step:Rest", "fold:Rest", "step:Chill", "test", "step:Autolyse", "step:Proof", "step:Bake"};
    static final String CHANNEL = "bake.alarms.v1";
    static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    static final String FIRE = "com.juringari.bake.FIRE";
    static final String BACKUP = FIRE+".BACKUP";
    final Context ctx;
    final SharedPreferences prefs;
    final AlarmManager manager;
    final NotificationManager notices;

    AlarmStore(Context c) {
        ctx = c.createDeviceProtectedStorageContext();
        prefs = ctx.getSharedPreferences("alarm", 0);
        manager = ctx.getSystemService(AlarmManager.class);
        notices = ctx.getSystemService(NotificationManager.class);
        if (notices.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL,"Bake · Alarms",NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(null,null); // RingService owns the looping alarm audio.
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            notices.createNotificationChannel(channel);
        }
    }

    static String phase(String id) { return id.split("@",2)[0]; }
    static boolean valid(String id) {
        return id!=null && id.matches("[a-zA-Z:]+(@[0-9]{1,6})?") && java.util.Arrays.asList(IDS).contains(phase(id));
    }
    java.util.List<String> ids() {
        java.util.List<String> ids = new java.util.ArrayList<>();
        for (String id:prefs.getAll().keySet()) if (valid(id) && end(id)>0) ids.add(id);
        ids.sort(java.util.Comparator.comparingLong(this::end).thenComparing(java.util.Comparator.naturalOrder()));
        return ids;
    }
    String batch(String id) { return prefs.getString(id+".batch",""); }
    boolean sl() { return prefs.getBoolean("sl", "sl".equals(java.util.Locale.getDefault().getLanguage())); }
    private static JSONObject catalog;
    // Use the same offline translations in the WebView, notifications and lock screen.
    private String translate(String en) {
        String code = prefs.getString("language","en");
        if ("en".equals(code) || "sl".equals(code) || en.isEmpty()) return en;
        synchronized (AlarmStore.class) {
            if (catalog==null) {
                try (java.io.InputStream in = ctx.getAssets().open("languages.js");
                     java.io.InputStreamReader reader = new java.io.InputStreamReader(in,"UTF-8")) {
                    StringBuilder text = new StringBuilder();
                    char[] buf = new char[4096];
                    for (int n; (n=reader.read(buf))!=-1;) text.append(buf,0,n);
                    catalog = new JSONObject(text.substring(text.indexOf("{"),text.lastIndexOf("}")+1));
                } catch (Exception e) {
                    android.util.Log.w("Bake","Could not load alarm translations",e);
                    catalog = new JSONObject();
                }
            }
            JSONObject words = catalog.optJSONObject(code);
            return words==null ? en : words.optString(en,en);
        }
    }
    String tr(String sl, String en) { return sl() ? sl : translate(en); }
    boolean dark() {
        String mode = prefs.getString("theme","system");
        return "dark".equals(mode) || ("system".equals(mode) && (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES);
    }
    int round(String id) { return prefs.getInt(id+".round",1); }
    int count(String id) { return prefs.getInt(id+".count",1); }
    long interval(String id) { return prefs.getLong(id+".interval",1800000); }
    String title(String id) {
        return (batch(id).isEmpty()?"":batch(id)+" · ")+phaseTitle(id);
    }
    private String phaseTitle(String id) {
        switch(phase(id)) {
            case "fold:Rest": return tr("Pregib","Fold")+" "+round(id)+"/"+count(id);
            case "step:Rest": return tr("Počitek testa","Dough rest");
            case "step:Chill": return tr("Hladno vzhajanje","Cold proof");
            case "step:Autolyse": return tr("Avtoliza","Autolyse");
            case "step:Proof": return tr("Končno vzhajanje","Final proof");
            case "step:Bake": return tr("Peka","Baking");
            default: return tr("Preizkus alarma","Test alarm");
        }
    }
    RingStep step(String id) {
        String mode = "";
        JSONObject pizza = null;
        String snapshot = prefs.getString(id+".recipe","");
        if (!snapshot.isEmpty()) {
            try {
                JSONObject recipe = new JSONObject(snapshot);
                mode = recipe.optString("mode");
                pizza = recipe.optJSONObject("pizza");
            } catch (org.json.JSONException ignored) { /* Use generic copy for legacy timers. */ }
        }
        RingStep step = RingStep.forTimer(phase(id),sl(),mode,
            pizza!=null && "sourdough".equals(pizza.optString("yeastType")),
            pizza!=null && "nextDay".equals(pizza.optString("proof")),round(id)<count(id));
        if (sl()) return step;
        return new RingStep(translate(step.title),translate(step.instruction),translate(step.next),step.clip);
    }
    String label(String id) { return step(id).title; }
    boolean exact() { return Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms(); }
    boolean enabled() {
        return notices.areNotificationsEnabled() && notices.getNotificationChannel(CHANNEL).getImportance() >= NotificationManager.IMPORTANCE_HIGH;
    }
    int volume() { return ctx.getSystemService(AudioManager.class).getStreamVolume(AudioManager.STREAM_ALARM); }

    private PendingIntent alarm(String id,String action) {
        int code = java.util.Arrays.asList(IDS).indexOf(phase(id));
        if (code < 0) throw new IllegalArgumentException(id);
        Intent i = new Intent(ctx,AlarmReceiver.class).setAction(action).putExtra("id",id)
            .addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        if (id.contains("@")) i.setData(android.net.Uri.fromParts("bake",id,null));
        return PendingIntent.getBroadcast(ctx,code,i,FLAGS);
    }

    private void arm(String id, long end) {
        PendingIntent show = PendingIntent.getActivity(ctx,0,new Intent(ctx,MainActivity.class),FLAGS);
        manager.setAlarmClock(new AlarmManager.AlarmClockInfo(end,show),alarm(id,FIRE));
        // A separate elapsed-time alarm is a second chance if the first
        // broadcast or foreground service start fails. Never replace FIRE.
        try {
            long delay=Math.max(0,end-System.currentTimeMillis())+20000;
            manager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime()+delay,alarm(id,BACKUP));
        } catch (RuntimeException e) { log(id,"Backup unavailable",e,end); }
    }

    void disarm(String id) {
        for (String action:new String[]{FIRE,BACKUP}) {
            try { manager.cancel(alarm(id,action)); }
            catch (RuntimeException e) { log(id,"Alarm error",e); }
        }
    }

    long repeatAt(String id) { return prefs.getLong(id+".repeatAt",0); }

    boolean repeat(String id,long at) {
        try {
            arm(id,at);
            prefs.edit().putLong(id+".repeatAt",at).commit();
            log(id,"Repeat scheduled",null);
            return true;
        } catch (RuntimeException e) { log(id,"Alarm error",e); return false; }
    }

    void mute(String id) {
        prefs.edit().remove(id+".repeatAt").putBoolean(id+".muted",true).commit();
        disarm(id);
        log(id,"Silenced",null);
    }

    // Only operational metadata, never a recipe or a dough name.
    private SharedPreferences history() { return ctx.getSharedPreferences("alarmLog",0); }
    String historyText() { return history().getString("events","[]"); }
    void clearHistory() { synchronized (AlarmStore.class) { history().edit().clear().apply(); } }
    void log(String id,String event,Exception error) {
        log(id,event,error,repeatAt(id)>0 ? repeatAt(id) : end(id));
    }
    private void log(String id,String event,Exception error,long deadline) {
        synchronized (AlarmStore.class) {
            try {
                JSONArray rows=new JSONArray(historyText());
                while (rows.length()>=60) rows.remove(0);
                JSONObject row=new JSONObject().put("time",System.currentTimeMillis()).put("event",event)
                    .put("id",id).put("end",deadline).put("volume",volume())
                    .put("dnd",notices.getCurrentInterruptionFilter());
                if (error!=null) row.put("error",error.getClass().getSimpleName());
                history().edit().putString("events",rows.put(row).toString()).apply();
            } catch (Exception e) { android.util.Log.w("Bake","Alarm log unavailable",e); }
        }
    }

    // All entry points consult current state, including stale deliveries
    // after a snooze, cancellation or another batch reusing this id.
    void check(String target,String event) {
        synchronized (AlarmStore.class) {
            if (!exact()) return;
            long now=System.currentTimeMillis();
            for (String id:target==null?ids():java.util.Collections.singletonList(target)) {
                if (end(id)<=0 || muted(id)) continue;
                long at=repeatAt(id)>0?repeatAt(id):end(id);
                if (target!=null && at>now && (!ringing(id)||repeatAt(id)>0)) {
                    try { arm(id,at); } catch (RuntimeException e) { log(id,"Alarm error",e); }
                    continue;
                }
                if (!TimerPlan.needsWake(end(id),repeatAt(id),ringing(id),muted(id),RingService.playing,now)) continue;
                log(id,event,null);
                Countdown.update(this);
                try { ctx.startForegroundService(new Intent(ctx,RingService.class)); }
                catch (RuntimeException e) { log(id,"Alarm error",e); }
                break; // RingService scans every timer under this same lock.
            }
        }
    }

    long end(String id) { return prefs.getLong(id,0); }
    boolean muted(String id) { return prefs.getBoolean(id+".muted",false); }
    boolean ringing(String id) { return prefs.getBoolean(id+".ring",false); }
    long boot() { return Settings.Global.getInt(ctx.getContentResolver(),Settings.Global.BOOT_COUNT,-1); }

    boolean start(String id,long ms) { return schedule(id,ms,1,1,ms); }
    boolean schedule(String id,long ms,int round,int count,long interval) {
        return schedule(id,ms,round,count,interval,null,null);
    }
    boolean schedule(String id,long ms,int round,int count,long interval,String batch,String recipe) {
        synchronized (AlarmStore.class) {
            // Undo can restore a running timer with less than 30 seconds remaining.
            if (!exact() || ms < 1000 || ms > 259200000 || round<1 || count<round || count>6 || (count>1 && !"fold:Rest".equals(phase(id)))) return false;
            long deadline = System.currentTimeMillis()+ms;
            try {
                arm(id,deadline);
                // Only a new timer supplies a snapshot. Preserve it across snoozes and folds.
                SharedPreferences.Editor edit = prefs.edit();
                if (recipe!=null) edit.putString(id+".batch",batch).putString(id+".recipe",recipe);
                if (edit.putLong(id,deadline).putLong(id+".boot",boot())
                    .putLong(id+".elapsed",SystemClock.elapsedRealtime()+ms).putLong(id+".length",ms)
                    .putInt(id+".round",round).putInt(id+".count",count).putLong(id+".interval",interval)
                    .remove(id+".repeatAt").remove(id+".soundingSince").remove(id+".muted").putBoolean(id+".ring",false).commit()) {
                    log(id,"Scheduled",null);
                    Countdown.update(this);
                    return true;
                }
                cancel(id);
            } catch (RuntimeException e) { log(id,"Alarm error",e,deadline); }
            return false;
        }
    }

    void cancel(String id) {
        synchronized (AlarmStore.class) {
            log(id,"Stopped",null);
            disarm(id);
            prefs.edit().remove(id).remove(id+".batch").remove(id+".recipe").remove(id+".elapsed").remove(id+".boot")
                .remove(id+".round").remove(id+".count").remove(id+".interval")
                .remove(id+".length").remove(id+".ring").remove(id+".repeatAt").remove(id+".soundingSince").remove(id+".muted").commit();
            Countdown.update(this);
        }
    }

    boolean due(String id) {
        long time = end(id);
        return time > 0 && time <= System.currentTimeMillis();
    }

    // Preserve remaining duration across wall clock changes on the same boot.
    // After reboot use the saved date, including before the first unlock.
    void restore() {
        synchronized (AlarmStore.class) {
            if (!exact()) return;
            long now = System.currentTimeMillis();
            for (String id: ids()) {
                long time = end(id);
                if (time == 0 || muted(id)) continue;
                long endBefore=time;
                long currentBoot = boot();
                long elapsed = SystemClock.elapsedRealtime();
                time = TimerPlan.restore(time,prefs.getLong(id+".elapsed",0),
                    prefs.getLong(id+".boot",-1),currentBoot,now,elapsed);
                prefs.edit().putLong(id,time).putLong(id+".boot",currentBoot)
                    .putLong(id+".elapsed",elapsed+time-now).commit();
                long since=prefs.getLong(id+".soundingSince",0);
                if (since>0) prefs.edit().putLong(id+".soundingSince",since+time-endBefore).commit();
                long repeat=repeatAt(id);
                if (repeat>0) {
                    repeat+=time-endBefore;
                    prefs.edit().putLong(id+".repeatAt",repeat).commit();
                }
                try { arm(id,TimerPlan.trigger(repeat>0?repeat:time,now)); }
                catch (RuntimeException e) { log(id,"Alarm error",e); }
            }
            Countdown.update(this);
            RingService.repost(this);
        }
    }

    String timers() {
        synchronized (AlarmStore.class) {
            JSONArray rows = new JSONArray();
            for (String id: ids()) if (end(id)>0) {
                JSONObject t = new JSONObject();
                try {
                    t.put("id",id).put("batch",batch(id)).put("recipe",prefs.getString(id+".recipe","")).put("kind",id.startsWith("fold:")?"fold":"step")
                        .put("step",id.equals("test")?"test":phase(id).substring(5))
                        .put("end",end(id)).put("total",prefs.getLong(id+".length",0))
                        .put("round",round(id)).put("count",count(id)).put("interval",interval(id)).put("ringing",ringing(id));
                    if (ringing(id)) {
                        RingStep guide=step(id);
                        t.put("repeatAt",repeatAt(id)).put("muted",muted(id)).put("title",guide.title).put("instruction",guide.instruction)
                            .put("next",guide.next).put("clip",guide.clip);
                    }
                    rows.put(t);
                } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
            }
            return rows.toString();
        }
    }
}
