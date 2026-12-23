package io.github.slovenec88.bake;

import android.content.*;

public final class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent i) {
        AlarmStore store = new AlarmStore(ctx);
        if (AlarmStore.FIRE.equals(i.getAction())) {
            String id = i.getStringExtra("id");
            if (store.due(id)) ctx.startForegroundService(new Intent(ctx,RingService.class));
        } else {
            store.restore();
        }
    }
}
