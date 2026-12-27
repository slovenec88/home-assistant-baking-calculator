package com.juringari.bake;

import android.app.*;
import android.content.*;
import android.os.*;
import java.util.*;

final class Countdown {
    static final String CHANNEL = "bake.countdown";
    static final String OPEN = "com.juringari.bake.TIMERS";
    static void update(AlarmStore s) {
        synchronized (AlarmStore.class) {
            // Notification settings or OEM behavior must never prevent an alarm.
            try { post(s); } catch (RuntimeException e) { android.util.Log.w("Bake","Countdown unavailable",e); }
        }
    }
    private static void post(AlarmStore s) {
        ArrayList<String> ids = new ArrayList<>();
        for (String id: s.ids())
            if (s.end(id)>0 && !s.ringing(id) && !s.due(id)) ids.add(id);
        if (ids.isEmpty() || !s.exact()) { s.notices.cancel(82); return; }

        String first = ids.get(0);
        NotificationChannel channel = new NotificationChannel(CHANNEL,s.tr("Časovniki","Timers"),NotificationManager.IMPORTANCE_LOW);
        channel.setSound(null,null);
        s.notices.createNotificationChannel(channel);
        java.text.DateFormat clock = android.text.format.DateFormat.getTimeFormat(s.ctx);
        StringBuilder text = new StringBuilder(s.tr("Do ","Until ")).append(clock.format(new Date(s.end(first))));
        for (int i=1;i<ids.size();i++) {
            String id = ids.get(i);
            text.append("   ·   ").append(s.title(id)).append(" ").append(clock.format(new Date(s.end(id))));
        }
        Intent intent = new Intent(s.ctx,MainActivity.class).setAction(OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification.Builder n = new Notification.Builder(s.ctx,CHANNEL)
            .setSmallIcon(R.drawable.timer).setColor(0xffffb300)
            .setContentIntent(PendingIntent.getActivity(s.ctx,82,intent,AlarmStore.FLAGS))
            .setContentTitle(s.title(first)).setContentText(text.toString())
            .setStyle(new Notification.BigTextStyle().bigText(text.toString()))
            .setTimeoutAfter(Math.max(1,s.end(first)-System.currentTimeMillis()))
            .setWhen(s.end(first)).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            .setOngoing(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory("stopwatch");
        if (Build.VERSION.SDK_INT>=36) n.getExtras().putBoolean("android.requestPromotedOngoing",true);
        s.notices.notify(82,n.build());
    }
}
