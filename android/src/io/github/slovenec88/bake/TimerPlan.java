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

    static long restore(long deadline,long elapsedDeadline,long savedBoot,long boot,long now,long elapsed) {
        if (boot < 0 || boot != savedBoot || elapsedDeadline <= 0) return deadline;
        return now + elapsedDeadline - elapsed;
    }
    static long trigger(long deadline,long now) { return Math.max(deadline,now+1500); }
}
