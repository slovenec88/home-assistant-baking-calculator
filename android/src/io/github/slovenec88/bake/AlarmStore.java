package io.github.slovenec88.bake;

import android.app.*;
import android.content.*;
import android.media.AudioManager;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONObject;

// The scheduler, receiver and service share one process. Serialize timer changes
// with calls from the WebView bridge, which runs on its own thread.
final class AlarmStore {
    static final String[] IDS = {"step:Rest", "fold:Rest", "step:Chill", "test"};
    static final String CHANNEL = "bake.alarms.v1";
    static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    static final String FIRE = "io.github.slovenec88.bake.FIRE";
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

    boolean sl() { return prefs.getBoolean("sl", "sl".equals(java.util.Locale.getDefault().getLanguage())); }
    String tr(String sl, String en) { return sl() ? sl : en; }
    String label(String id) {
        switch(id) {
            case "fold:Rest": return tr("Prepogni testo", "Fold the dough");
            case "step:Rest": return tr("Konec počitka testa", "Dough rest finished");
            case "step:Chill": return tr("Vzemi testo iz hladilnika", "Take the dough out of the fridge");
            default: return tr("Preizkus alarma", "Test alarm");
        }
    }
    boolean exact() { return Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms(); }
    boolean enabled() {
        return notices.areNotificationsEnabled() && notices.getNotificationChannel(CHANNEL).getImportance() >= NotificationManager.IMPORTANCE_HIGH;
    }
    boolean full() { return Build.VERSION.SDK_INT < 34 || notices.canUseFullScreenIntent(); }
    int volume() { return ctx.getSystemService(AudioManager.class).getStreamVolume(AudioManager.STREAM_ALARM); }

    private PendingIntent alarm(String id) {
        int code = java.util.Arrays.asList(IDS).indexOf(id);
        if (code < 0) throw new IllegalArgumentException(id);
        Intent i = new Intent(ctx,AlarmReceiver.class).setAction(FIRE).putExtra("id",id)
            .addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        return PendingIntent.getBroadcast(ctx,code,i,FLAGS);
    }

    private void arm(String id, long end) {
        PendingIntent show = PendingIntent.getActivity(ctx,0,new Intent(ctx,MainActivity.class),FLAGS);
        manager.setAlarmClock(new AlarmManager.AlarmClockInfo(end,show),alarm(id));
    }

    long end(String id) { return prefs.getLong(id,0); }
    boolean ringing(String id) { return prefs.getBoolean(id+".ring",false); }
    long boot() { return Settings.Global.getInt(ctx.getContentResolver(),Settings.Global.BOOT_COUNT,-1); }

    boolean start(String id, long ms) {
        synchronized (AlarmStore.class) {
            if (!exact() || ms < 30000 || ms > 86400000 || ringing(id)) return false;
            long deadline = System.currentTimeMillis()+ms;
            try {
                arm(id,deadline);
                if (prefs.edit().putLong(id,deadline).putLong(id+".boot",boot())
                    .putLong(id+".elapsed",SystemClock.elapsedRealtime()+ms).putLong(id+".length",ms)
                    .putBoolean(id+".ring",false).commit()) return true;
                cancel(id);
            } catch (RuntimeException e) { android.util.Log.e("Bake","Could not set alarm",e); }
            return false;
        }
    }

    void cancel(String id) {
        synchronized (AlarmStore.class) {
            manager.cancel(alarm(id));
            prefs.edit().remove(id).remove(id+".elapsed").remove(id+".boot")
                .remove(id+".length").remove(id+".ring").commit();
        }
    }

    boolean due(String id) {
        long time = end(id);
        return time > 0 && time <= System.currentTimeMillis()+500;
    }

    // Preserve remaining duration across wall clock changes on the same boot.
    // After reboot use the saved date, including before the first unlock.
    void restore() {
        synchronized (AlarmStore.class) {
            if (!exact()) return;
            long now = System.currentTimeMillis();
            for (String id: IDS) {
                long time = end(id);
                if (time == 0) continue;
                long currentBoot = boot();
                if (currentBoot >= 0 && prefs.getLong(id+".boot",-1) == currentBoot) {
                    time = now + prefs.getLong(id+".elapsed",0) - SystemClock.elapsedRealtime();
                }
                prefs.edit().putLong(id,time).putLong(id+".boot",currentBoot)
                    .putLong(id+".elapsed",SystemClock.elapsedRealtime()+time-now).commit();
                arm(id,Math.max(time,now+1500));
            }
        }
    }

    String timers() {
        synchronized (AlarmStore.class) {
            JSONArray rows = new JSONArray();
            for (String id: IDS) if (end(id)>0) {
                JSONObject t = new JSONObject();
                try {
                    t.put("id",id).put("kind",id.startsWith("fold:")?"fold":"step")
                        .put("step",id.equals("step:Chill")?"Chill":"Rest")
                        .put("end",end(id)).put("total",prefs.getLong(id+".length",0))
                        .put("ringing",ringing(id));
                    rows.put(t);
                } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
            }
            return rows.toString();
        }
    }
}
