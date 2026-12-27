package com.juringari.bake;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.util.ArrayList;

public final class RingService extends Service {
    static boolean playing; // Accessed on the main thread.
    private String current;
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
    private static Notification.Action button(AlarmStore store,String id, int minutes, String title) {
        return new Notification.Action.Builder((android.graphics.drawable.Icon)null,title,
            PendingIntent.getService(store.ctx,minutes,action(store.ctx,store,id,minutes),AlarmStore.FLAGS)).build();
    }
    private static Notification notification(AlarmStore store,String id, int count) {
        Intent screen = target(new Intent(store.ctx,MainActivity.class).setAction(Countdown.OPEN),store,id)
            .putExtra("timer",id).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(store.ctx,1,screen,AlarmStore.FLAGS);
        Notification.Builder n = new Notification.Builder(store.ctx,AlarmStore.CHANNEL)
            .setSmallIcon(R.drawable.timer).setContentTitle(store.title(id))
            .setContentText(store.label(id)+(count>1 ? "   ·   +"+(count-1) : ""))
            .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true).setContentIntent(open);
        if (store.repeatAt(id)>0) n.setSubText(store.tr("Naslednji opomnik","Next reminder")+" "+
            android.text.format.DateFormat.getTimeFormat(store.ctx).format(new java.util.Date(store.repeatAt(id))));
        if (store.muted(id)) n.setOngoing(false).setOnlyAlertOnce(true).setSubText(store.tr("Utišano","Silenced"));
        else n.addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,store.tr("Utišaj","Silence"),
            PendingIntent.getService(store.ctx,2,quiet(store.ctx,store,id),AlarmStore.FLAGS)).build());
        n.addAction(button(store,id,5,store.tr("Opomni čez 5 min","Remind in 5 min")));
        return n.addAction(button(store,id,0,store.tr("Ustavi","Stop"))).build();
    }
    // Clock corrections change the end token used to reject stale actions.
    // Replace an existing card without starting a service or reviving dismissed cards.
    static void repost(AlarmStore store) {
        try {
            for (android.service.notification.StatusBarNotification n:store.notices.getActiveNotifications()) {
                if (n.getId()!=NOTICE) continue;
                ArrayList<String> active=new ArrayList<>();
                for (String id:store.ids()) if (store.ringing(id)) active.add(id);
                if (active.isEmpty()) return;
                String id=primary(store,active);
                store.notices.notify(NOTICE,notification(store,id,active.size()));
            }
        } catch (RuntimeException e) { android.util.Log.w("Bake","Alarm notification unavailable",e); }
    }

    private static String primary(AlarmStore store,ArrayList<String> active) {
        String id=TimerPlan.foreground(active,key->store.muted(key)||store.repeatAt(key)>0);
        return store.muted(id)?TimerPlan.foreground(active,store::muted):id;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        synchronized (AlarmStore.class) {
            if (intent!=null && QUIET.equals(intent.getAction())) {
                String id = intent.getStringExtra("id");
                if (store.ringing(id) && store.end(id)==intent.getLongExtra("end",0)) {
                    store.mute(id);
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
                    if (store.muted(id) || store.repeatAt(id)>now) continue;
                    if (!store.ringing(id) || store.repeatAt(id)>0) {
                        store.prefs.edit().remove(id+".repeatAt").putBoolean(id+".ring",true).putLong(id+".soundingSince",now).commit();
                    }
                    long since=store.prefs.getLong(id+".soundingSince",store.end(id));
                    long left=TimerPlan.remaining(since,now,seconds);
                    if (left==0 && seconds==TimerPlan.REPEAT && !"test".equals(id)) {
                        // Sleep between bursts. If scheduling fails, keep ringing
                        // instead of dropping a requested reminder.
                        if (store.repeat(id,Math.max(now+1500,since+TimerPlan.PERIOD))) continue;
                        left=30000;
                    }
                    if (left==0) store.mute(id);
                    else next=Math.min(next,left);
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
            current=primary(store,active);
            try {
                startForeground(NOTICE,notification(store,current,active.size()));
            } catch (RuntimeException e) {
                store.log(current,"Alarm error",e);
                cutoff.removeCallbacksAndMessages(null);
                stopSelf();
                return START_NOT_STICKY;
            }
            if (store.muted(current) || store.repeatAt(current)>0) {
                if (wake.isHeld()) {
                    silence();
                    wake.release();
                }
                // Acknowledged steps remain on the card without a running service.
                stopForeground(STOP_FOREGROUND_DETACH);
                stopSelf();
                return START_NOT_STICKY;
            } else {
                if (!wake.isHeld()) wake.acquire();
                if (!playing) { silence(); sound(); }
            }
            return START_STICKY;
        }
    }

    private void sound() {
        try { vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,600,350,600,1050},0),AUDIO); }
        catch (RuntimeException e) { store.log(current,"Vibration error",e); }
        play();
    }

    private void play() {
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(AUDIO).build();
        try {
            if (getSystemService(AudioManager.class).requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
                store.log(current,"Focus denied",null);
        } catch (RuntimeException e) { store.log(current,"Focus denied",e); }
        for (Uri uri: new Uri[]{android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI,android.provider.Settings.System.DEFAULT_RINGTONE_URI}) {
            MediaPlayer next = null;
            try {
                next=new MediaPlayer();
                next.setAudioAttributes(AUDIO);
                next.setDataSource(this,uri);
                next.setLooping(true);
                next.setVolume(.30f,.30f);
                next.setOnErrorListener((mp,what,extra)->{
                    if (mp==player) {
                        store.log(current,"Audio error",null);
                        player=null;
                        mp.release();
                        fallback();
                    }
                    return true;
                });
                next.prepare();
                next.start();
                player = next;
                playing=true;
                store.log(current,"Playback started",null);
                for (int i=1;i<=7;i++) {
                    final float volume = .30f+.10f*i;
                    loop.postDelayed(()->{ if (player!=null) player.setVolume(volume,volume); },i*1500);
                }
                return;
            } catch (Exception e) { if (next!=null) next.release(); store.log(current,"Audio error",e); }
        }
        fallback();
    }
    private void fallback() {
        if (tone != null) return;
        playing=false;
        try { tone = new ToneGenerator(AudioManager.STREAM_ALARM,100); }
        catch (RuntimeException e) { store.log(current,"Audio error",e); return; }
        loop.post(new Runnable() {
            @Override public void run() {
                try {
                    boolean started=tone.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD,900);
                    if (!playing || !started) store.log(current,started?"Backup tone":"Audio error",null);
                    playing=started;
                } catch (RuntimeException e) { playing=false; store.log(current,"Audio error",e); }
                loop.postDelayed(this,1400);
            }
        });
    }
    private void silence() {
        playing=false;
        loop.removeCallbacksAndMessages(null);
        if (player!=null) player.release();
        if (tone!=null) tone.release();
        try { if (focus!=null) getSystemService(AudioManager.class).abandonAudioFocusRequest(focus); }
        catch (RuntimeException ignored) {}
        try { vibrator.cancel(); } catch (RuntimeException ignored) {}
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
