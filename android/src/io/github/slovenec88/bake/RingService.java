package io.github.slovenec88.bake;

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
    private PowerManager.WakeLock wake;
    private Vibrator vibrator;
    private MediaPlayer player;
    private ToneGenerator tone;
    private AudioFocusRequest focus;
    private AlarmStore store;
    private String current;
    private static final String QUIET = "bake.quiet";
    private final Runnable resumeSound = this::sound;

    static Intent quiet(Context ctx, AlarmStore store, String id) {
        return new Intent(ctx,RingService.class).setAction(QUIET)
            .putExtra("id",id).putExtra("end",store.end(id));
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
        return new Intent(ctx,RingService.class).setAction("timer."+id+"."+minutes)
            .putExtra("id",id).putExtra("end",store.end(id)).putExtra("minutes",minutes);
    }
    private Notification.Action button(String id, int minutes, String title) {
        return new Notification.Action.Builder((android.graphics.drawable.Icon)null,title,
            PendingIntent.getService(this,minutes,action(this,store,id,minutes),AlarmStore.FLAGS)).build();
    }
    private Notification notification(String id, int count) {
        Intent screen = new Intent(this,RingActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent open = PendingIntent.getActivity(this,1,screen,AlarmStore.FLAGS);
        Notification.Builder n = new Notification.Builder(this,AlarmStore.CHANNEL)
            .setSmallIcon(R.drawable.timer).setContentTitle(store.title(id))
            .setContentText(store.label(id)+(count>1 ? "   ·   +"+(count-1) : ""))
            .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true).setContentIntent(open).setFullScreenIntent(open,true)
            .addAction(button(id,5,store.tr("Dremež 5 min","Snooze 5 min")));
        boolean more = store.round(id)<store.count(id);
        if (more) n.addAction(button(id,-1,store.tr("Naslednji pregib","Next fold")));
        return n.addAction(button(id,0,more?store.tr("Končaj pregibe","End folds"):store.tr("Ustavi","Stop"))).build();
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        synchronized (AlarmStore.class) {
            // Quiet only the displayed occurrence. A second alarm must stay audible.
            if (intent!=null && QUIET.equals(intent.getAction()) && current!=null
                    && current.equals(intent.getStringExtra("id")) && store.ringing(current)
                    && store.end(current)==intent.getLongExtra("end",0)) {
                boolean alone = true;
                for (String id:store.ids()) {
                    if (!current.equals(id) && (store.ringing(id) || store.due(id))) alone=false;
                }
                if (alone) {
                    silence();
                    loop.postDelayed(resumeSound,60000);
                    android.widget.Toast.makeText(this,store.tr("Utišano za eno minuto","Quiet for one minute"),0).show();
                    return START_STICKY;
                }
                android.widget.Toast.makeText(this,store.tr("Zvonita vsaj dva časovnika","Multiple timers are ringing"),0).show();
            }
            if (intent != null && intent.hasExtra("minutes")) {
                String id = intent.getStringExtra("id");
                if (store.ringing(id) && store.end(id)==intent.getLongExtra("end",0)) {
                    int mins = intent.getIntExtra("minutes",0);
                    if (mins==0) store.cancel(id);
                    else {
                        TimerPlan plan = new TimerPlan(store.round(id),store.count(id),store.interval(id));
                        if (!store.schedule(id,plan.delay(mins),plan.nextRound(mins),plan.count,plan.interval)) {
                            android.widget.Toast.makeText(this,store.tr("Dremež ni nastavljen","Snooze failed"),1).show();
                        }
                    }
                }
            }
            ArrayList<String> active = new ArrayList<>();
            for (String id: store.ids()) {
                if (store.due(id) || store.ringing(id)) {
                    active.add(id);
                    store.prefs.edit().putBoolean(id+".ring",true).commit();
                }
            }
            Countdown.update(store);
            if (active.isEmpty()) {
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
                return START_NOT_STICKY;
            }
            boolean changed = !active.get(0).equals(current) || active.size()>1;
            current = active.get(0);
            startForeground(NOTICE,notification(current,active.size()));
            if (!wake.isHeld()) {
                wake.acquire();
                sound();
            } else if (changed && player==null && tone==null) {
                loop.removeCallbacks(resumeSound);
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
        silence();
        if (wake.isHeld()) wake.release();
        super.onDestroy();
    }
}
