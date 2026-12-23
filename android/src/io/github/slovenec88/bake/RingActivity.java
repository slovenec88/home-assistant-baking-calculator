package io.github.slovenec88.bake;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.os.*;
import android.view.*;
import android.widget.*;

public final class RingActivity extends Activity {
    private AlarmStore store;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String displayed = "";
    private int dp(int size) { return Math.round(size*getResources().getDisplayMetrics().density); }
    private final Runnable refresh = new Runnable() {
        public void run() {
            for (String id: AlarmStore.IDS) if (store.ringing(id)) {
                if (!displayed.equals(id)) show(id);
                handler.postDelayed(this,350);
                return;
            }
            finishAndRemoveTask();
        }
    };
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        store = new AlarmStore(this);
    }
    @Override protected void onResume() { super.onResume(); refresh.run(); }
    @Override protected void onPause() { handler.removeCallbacks(refresh); super.onPause(); }

    private void show(String id) {
        displayed = id;
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(0xff171612);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(24),dp(54),dp(24),dp(54));
        scroll.addView(box);
        TextView title = new TextView(this);
        title.setText("Bake   ·   "+android.text.format.DateFormat.getTimeFormat(this).format(new java.util.Date()));
        title.setTextColor(0xffffd551);
        title.setTextSize(19);
        box.addView(title);
        TextView label = new TextView(this);
        label.setGravity(Gravity.CENTER);
        label.setText(store.label(id));
        label.setTextColor(Color.WHITE);
        label.setTextSize(32);
        label.setPadding(0,dp(22),0,dp(34));
        box.addView(label);
        for (int minutes: new int[]{0,5,10,15}) {
            Button button = new Button(this);
            button.setAllCaps(false);
            button.setTextSize(19);
            button.setText(minutes==0 ? store.tr("Ustavi alarm","Stop alarm")
                : store.tr("Dremež · ","Snooze · ")+minutes+" min");
            button.setTextColor(minutes==0?0xff171612:Color.WHITE);
            android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
            bg.setCornerRadius(dp(18));
            bg.setColor(minutes==0?0xffffd551:0xff36342f);
            button.setBackground(bg);
            Intent action = RingService.action(this,store,id,minutes);
            button.setOnClickListener(v->startService(action));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,dp(62));
            lp.topMargin = dp(12);
            box.addView(button,lp);
        }
        setContentView(scroll);
    }
}
