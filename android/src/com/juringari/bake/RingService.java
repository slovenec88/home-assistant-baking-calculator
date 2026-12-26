package com.juringari.bake;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.util.ArrayList;

public final class RingService extends Service {
    private static final int NOTICE = 81;
    private static final AudioAttributes AUDIO = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    private final Handler loop = new Handler(Looper.getMainLooper());
    private final Handler cutoff = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wake;
    private Vibrator vibrator;
    private MediaPlayer player;
    private ToneGenerator tone;
    private AudioFocusRequest focus;
    private AlarmStore store;
    private static final String QUIET = "bake.quiet";

    // Extras are not part of PendingIntent identity. Keep an old notification
    // bound to its own timer, even if a later bake reuses the same timer id.
    private static Intent target(Intent intent, AlarmStore store, String id) {
        long end = store.end(id);
        return intent.setData(new Uri.Builder().scheme("bake").authority("timer")
                .appendPath(id).appendPath(Long.toString(end)).build())
            .putExtra("id",id).putExtra("end",end);
    }

    static Intent quiet(Context ctx, AlarmStore store, String id) {
        return target(new Intent(ctx,RingService.class).setAction(QUIET),store,id);
    }

    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onCreate() {
        super.onCreate();
        store = new AlarmStore(this);
        vibrator = getSystemService(Vibrator.class);
        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Bake:alarm");
        wake.setReferenceCounted(false);
    }
    static Intent action(Context ctx, AlarmStore store, String id, int minutes) {
        return target(new Intent(ctx,RingService.class).setAction("timer."+id+"."+minutes),store,id)
            .putExtra("minutes",minutes);
    }
    private Notification.Action button(String id, int minutes, String title) {
        return new Notification.Action.Builder((android.graphics.drawable.Icon)null,title,
            PendingIntent.getService(this,minutes,action(this,store,id,minutes),AlarmStore.FLAGS)).build();
    }
    private Notification notification(String id, int count) {
        Intent screen = target(new Intent(this,MainActivity.class).setAction(Countdown.OPEN),store,id)
            .putExtra("timer",id).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(this,1,screen,AlarmStore.FLAGS);
        Notification.Builder n = new Notification.Builder(this,AlarmStore.CHANNEL)
            .setSmallIcon(R.drawable.timer).setContentTitle(store.title(id))
            .setContentText(store.label(id)+(count>1 ? "   ·   +"+(count-1) : ""))
            .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true).setContentIntent(open);
        if (store.muted(id)) n.setOngoing(false).setOnlyAlertOnce(true).setSubText(store.tr("Utišano","Silenced"));
        else n.addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,store.tr("Utišaj","Silence"),
            PendingIntent.getService(this,2,quiet(this,store,id),AlarmStore.FLAGS)).build());
        n.addAction(button(id,5,store.tr("Opomni čez 5 min","Remind in 5 min")));
        return n.addAction(button(id,0,store.tr("Ustavi","Stop"))).build();
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        synchronized (AlarmStore.class) {
            if (intent!=null && QUIET.equals(intent.getAction())) {
                String id = intent.getStringExtra("id");
                if (store.ringing(id) && store.end(id)==intent.getLongExtra("end",0)) {
                    store.prefs.edit().putBoolean(id+".muted",true).commit();
                }
            } else if (intent != null && intent.hasExtra("minutes")) {
                String id = intent.getStringExtra("id");
                if (store.ringing(id) && store.end(id)==intent.getLongExtra("end",0)) {
                    int mins = intent.getIntExtra("minutes",0);
                    if (mins==0) store.cancel(id);
                    else {
                        TimerPlan plan = new TimerPlan(store.round(id),store.count(id),store.interval(id));
                        if (!store.schedule(id,plan.delay(mins),plan.nextRound(mins),plan.count,plan.interval)) {
                            android.widget.Toast.makeText(this,store.tr("Opomnika ni bilo mogoče nastaviti.","Could not set reminder."),1).show();
                        }
                    }
                }
            }
            return refresh();
        }
    }

    private int refresh() {
        synchronized (AlarmStore.class) {
            cutoff.removeCallbacksAndMessages(null);
            long now=System.currentTimeMillis(), next=Long.MAX_VALUE;
            int seconds=store.prefs.getInt("durationSeconds",120);
            ArrayList<String> active = new ArrayList<>();
            for (String id: store.ids()) {
                if (store.due(id) || store.ringing(id)) {
                    active.add(id);
                    if (!store.ringing(id)) {
                        store.prefs.edit().putBoolean(id+".ring",true).putLong(id+".soundingSince",now).commit();
                    }
                    if (!store.muted(id)) {
                        long since=store.prefs.getLong(id+".soundingSince",store.end(id));
                        long left=TimerPlan.remaining(since,now,seconds);
                        if (left==0) store.prefs.edit().putBoolean(id+".muted",true).commit();
                        else next=Math.min(next,left);
                    }
                }
            }
            if (next!=Long.MAX_VALUE) cutoff.postDelayed(this::refresh,next);
            Countdown.update(store);
            if (active.isEmpty()) {
                store.notices.cancel(NOTICE);
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
                return START_NOT_STICKY;
            }
            String current = TimerPlan.foreground(active,store::muted);
            startForeground(NOTICE,notification(current,active.size()));
            if (store.muted(current)) {
                if (wake.isHeld()) {
                    silence();
                    wake.release();
                }
                // Acknowledged steps remain on the card without a running service.
                stopForeground(STOP_FOREGROUND_DETACH);
                stopSelf();
                return START_NOT_STICKY;
            } else if (!wake.isHeld()) {
                wake.acquire();
                sound();
            }
            return START_STICKY;
        }
    }

    private void sound() {
        vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,600,350,600,1050},0),AUDIO);
        play();
    }

    private void play() {
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(AUDIO).build();
        getSystemService(AudioManager.class).requestAudioFocus(focus);
        for (Uri uri: new Uri[]{android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI,android.provider.Settings.System.DEFAULT_RINGTONE_URI}) {
            MediaPlayer next = new MediaPlayer();
            try {
                next.setAudioAttributes(AUDIO);
                next.setDataSource(this,uri);
                next.setLooping(true);
                next.setVolume(.30f,.30f);
                next.setOnErrorListener((mp,what,extra)->{ fallback(); return true; });
                next.prepare();
                next.start();
                player = next;
                for (int i=1;i<=7;i++) {
                    final float volume = .30f+.10f*i;
                    loop.postDelayed(()->{ if (player!=null) player.setVolume(volume,volume); },i*1500);
                }
                return;
            } catch (Exception e) { next.release(); }
        }
        fallback();
    }
    private void fallback() {
        if (tone != null) return;
        tone = new ToneGenerator(AudioManager.STREAM_ALARM,100);
        loop.post(new Runnable() {
            @Override public void run() {
                tone.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD,900);
                loop.postDelayed(this,1400);
            }
        });
    }
    private void silence() {
        loop.removeCallbacksAndMessages(null);
        if (player!=null) player.release();
        if (tone!=null) tone.release();
        if (focus!=null) getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
        vibrator.cancel();
        player=null;
        tone=null;
        focus=null;
    }

    @Override public void onDestroy() {
        cutoff.removeCallbacksAndMessages(null);
        silence();
        if (wake.isHeld()) wake.release();
        super.onDestroy();
    }
}
