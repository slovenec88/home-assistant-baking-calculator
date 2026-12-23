package io.github.slovenec88.bake;

public class TimerPlanTest {
    public static void main(String[] args) {
        long now=1700000000000L, end=now+1800000;
        // New boot or unavailable boot counter retains the original wall deadline.
        assert TimerPlan.restore(end,2000000,8,9,now,9000)==end;
        assert TimerPlan.restore(end,2000000,-1,-1,now,9000)==end;
        // Time corrections on the same boot keep the remaining duration.
        assert TimerPlan.restore(end,2000000,8,8,now,1900000)==now+100000;
        assert TimerPlan.trigger(end,end+20000)==end+21500;
        assert TimerPlan.trigger(end,now)==end;
        TimerPlan fold = new TimerPlan(2,4,1800000);
        assert fold.nextRound(5)==2 && fold.delay(5)==300000;
        long snoozed=TimerPlan.restore(now+fold.delay(5),999999,8,9,now,800);
        assert snoozed==now+300000;
        assert fold.nextRound(-1)==3 && fold.delay(-1)==1800000;
    }
}
