package com.juringari.bake;

public class TimerPlanTest {
    public static void main(String[] args) {
        java.util.List<String> active = new java.util.ArrayList<>();
        java.util.Set<String> muted = new java.util.HashSet<>();
        assert TimerPlan.foreground(active,muted::contains)==null;
        active.add("fold:Rest");
        muted.add("fold:Rest");
        assert TimerPlan.foreground(active,muted::contains).equals("fold:Rest");
        active.add("fold:Rest@2");
        assert TimerPlan.foreground(active,muted::contains).equals("fold:Rest@2");
        active.remove("fold:Rest@2");
        assert TimerPlan.foreground(active,muted::contains).equals("fold:Rest");

        assert TimerPlan.remaining(1000,31000,30)==0;
        assert TimerPlan.remaining(1000,31000,120)==90000;
        assert TimerPlan.remaining(1000,400000,0)==Long.MAX_VALUE;
        assert TimerPlan.remaining(1000,400000,300)==0;
        assert TimerPlan.remaining(1000,3000,-1)==118000;
        assert TimerPlan.validDuration(60) && !TimerPlan.validDuration(600);
        assert TimerPlan.validDuration(TimerPlan.REPEAT);
        assert TimerPlan.remaining(1000,30999,TimerPlan.REPEAT)==1;
        assert TimerPlan.remaining(1000,31000,TimerPlan.REPEAT)==0;
        assert !TimerPlan.needsWake(0,0,false,false,false,20000);
        assert !TimerPlan.needsWake(50000,0,false,false,false,20000);
        assert TimerPlan.needsWake(1000,0,false,false,true,21000);
        assert !TimerPlan.needsWake(1000,0,true,false,true,21000);
        assert TimerPlan.needsWake(1000,0,true,false,false,21000);
        assert !TimerPlan.needsWake(1000,0,true,true,false,21000);
        assert !TimerPlan.needsWake(1000,301000,true,false,false,300999);
        assert TimerPlan.needsWake(1000,301000,true,false,true,301000);
        assert !TimerPlan.needsWake(1000,301000,true,true,false,301000);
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
