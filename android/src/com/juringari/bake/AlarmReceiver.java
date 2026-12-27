package com.juringari.bake;

import android.content.*;

public final class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent i) {
        AlarmStore store = new AlarmStore(ctx);
        String action=i.getAction();
        if (AlarmStore.FIRE.equals(action) || AlarmStore.BACKUP.equals(action)) {
            String id=i.getStringExtra("id");
            if (AlarmStore.valid(id)) store.check(id,AlarmStore.FIRE.equals(action)?"Triggered":"Backup");
        } else store.restore();
    }
}
