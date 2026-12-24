package io.github.slovenec88.bake;

public final class RingStepTest {
    public static void main(String[] args) {
        for (boolean sl:new boolean[]{true,false}) {
            for (String mode:new String[]{"instant","sourdough","pizza"}) {
                for (boolean starter:new boolean[]{true,false}) {
                    for (boolean overnight:new boolean[]{true,false}) {
                        for (String phase:new String[]{"step:Rest","step:Chill","step:Proof","step:Bake","step:Autolyse","fold:Rest"}) {
                            RingStep step=RingStep.forTimer(phase,sl,mode,starter,overnight,false);
                            assert !step.title.isEmpty() && !step.instruction.isEmpty();
                            boolean pizza=mode.equals("pizza");
                            if (phase.equals("fold:Rest")) {
                                assert "fold".equals(step.clip);
                                assert !step.next.equals(RingStep.forTimer(phase,sl,mode,starter,overnight,true).next);
                            } else if (phase.equals("step:Proof")) {
                                assert (pizza?"stretch":"poke").equals(step.clip);
                            } else assert step.clip==null;
                            if (pizza && phase.equals("step:Rest"))
                                assert step.next.contains(sl?"hladilnik":"refrigerate") == (starter && overnight);
                            if (pizza && phase.equals("step:Chill"))
                                assert step.next.contains(sl?"razdeli":"divide") == !starter;
                        }
                    }
                }
            }
            for (String phase:new String[]{"test","step:Proof","step:Rest","step:Bake"}) {
                RingStep legacy=RingStep.forTimer(phase,sl,"",false,false,false);
                assert !legacy.title.isEmpty() && legacy.clip==null;
            }
        }
    }
}
