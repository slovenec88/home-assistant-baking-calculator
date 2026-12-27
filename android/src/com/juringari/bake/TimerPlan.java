package com.juringari.bake;

final class TimerPlan {
    final int round, count;
    final long interval;

    TimerPlan(int round, int count, long interval) {
        this.round = round;
        this.count = count;
        this.interval = interval;
    }

    // Only the explicit next-fold action advances the series. Snoozing keeps
    // both the fold number and its original interval.
    int nextRound(int action) { return action == -1 ? round+1 : round; }
    long delay(int action) { return action == -1 ? interval : action*60000L; }

    // Keep acknowledged steps available, but always show a sounding timer first.
    static String foreground(Iterable<String> active, java.util.function.Predicate<String> muted) {
        String waiting = null;
        for (String id : active) {
            if (!muted.test(id)) return id;
            if (waiting == null) waiting = id;
        }
        return waiting;
    }

    static final int REPEAT = -300;
    static final long PERIOD = 300000L;

    static boolean needsWake(long deadline, long repeatAt, boolean ringing, boolean muted, boolean playing, long now) {
        if (deadline<=0 || muted) return false;
        if (repeatAt>0) return now>=repeatAt;
        return ringing ? !playing : deadline<=now;
    }

    static boolean validDuration(int seconds) {
        return seconds==REPEAT || seconds==0 || seconds==30 || seconds==60 || seconds==120 || seconds==300;
    }
    // Zero means keep ringing. Do not restart the limit on another timer's arrival.
    static long remaining(long since,long now,int seconds) {
        if (seconds==REPEAT) seconds=30;
        if (!validDuration(seconds)) seconds=120;
        return seconds==0 ? Long.MAX_VALUE : Math.max(0,seconds*1000L-Math.max(0,now-since));
    }

    static long restore(long deadline,long elapsedDeadline,long savedBoot,long boot,long now,long elapsed) {
        if (boot < 0 || boot != savedBoot || elapsedDeadline <= 0) return deadline;
        return now + elapsedDeadline - elapsed;
    }
    static long trigger(long deadline,long now) { return Math.max(deadline,now+1500); }
}
