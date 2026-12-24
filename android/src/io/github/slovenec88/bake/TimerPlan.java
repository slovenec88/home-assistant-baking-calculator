package io.github.slovenec88.bake;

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

    static long restore(long deadline,long elapsedDeadline,long savedBoot,long boot,long now,long elapsed) {
        if (boot < 0 || boot != savedBoot || elapsedDeadline <= 0) return deadline;
        return now + elapsedDeadline - elapsed;
    }
    static long trigger(long deadline,long now) { return Math.max(deadline,now+1500); }
}
