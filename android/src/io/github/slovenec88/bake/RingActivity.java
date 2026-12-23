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

    private TextView line(LinearLayout box,String text,int size,int color,boolean bold) {
        TextView v = new TextView(this);
        v.setText(text);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER);
        v.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));
        v.setLetterSpacing(-0.025f);
        v.setPadding(0,dp(4),0,dp(4));
        box.addView(v);
        return v;
    }
    private Button action(String id,int minutes,String text,int fill,int ink) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setText(text);
        b.setTextColor(ink);
        b.setTextSize(17);
        b.setMinWidth(0);
        b.setPadding(dp(6),0,dp(6),0);
        b.setElevation(0);
        b.setStateListAnimator(null);
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setCornerRadius(dp(18));
        shape.setColor(fill);
        b.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x30808080),shape,null));
        Intent task = RingService.action(this,store,id,minutes);
        b.setOnClickListener(v->startService(task));
        return b;
    }
    private void show(String id) {
        displayed = id;
        boolean dark = store.dark();
        int bg = dark?0xff141412:0xffe6e3db, panel = dark?0xff242421:0xfff3f1eb;
        int ink = dark?0xffeceae3:0xff1d1d1b, gold = dark?0xffffd54f:0xffffb300;
        getWindow().getDecorView().setSystemUiVisibility(dark?0:8208);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(bg);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(24),dp(56),dp(24),dp(48));
        scroll.addView(box);
        line(box,"Bake   ·   "+store.title(id),18,ink,true);
        View loaf = new View(this) {
            @Override protected void onDraw(Canvas c) {
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                c.scale(getWidth()/160f,getHeight()/140f);
                p.setColor(panel);
                c.drawCircle(80,70,68,p);
                p.setColor(gold);
                c.drawRoundRect(28,44,132,103,30,30,p);
                p.setColor(0xff603e22);
                p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeWidth(6);
                for (int x=53;x<=99;x+=23) c.drawLine(x,78,x+10,59,p);
            }
        };
        LinearLayout.LayoutParams icon = new LinearLayout.LayoutParams(dp(160),dp(140));
        icon.setMargins(0,dp(30),0,dp(22));
        box.addView(loaf,icon);
        line(box,store.label(id),30,ink,true);
        TextClock clock = new TextClock(this);
        clock.setTextColor(ink);
        clock.setTextSize(44);
        clock.setLetterSpacing(-.04f);
        clock.setPadding(0,0,0,dp(38));
        box.addView(clock);
        line(box,store.tr("Dremež","Snooze"),15,ink,false);
        LinearLayout snooze = new LinearLayout(this);
        for (int mins:new int[]{5,10,15}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,dp(56),1);
            lp.setMargins(dp(3),dp(6),dp(3),dp(10));
            snooze.addView(action(id,mins,mins+" min",panel,ink),lp);
        }
        box.addView(snooze,new LinearLayout.LayoutParams(-1,-2));
        boolean more = store.round(id)<store.count(id);
        if (more) {
            String title = store.tr("Naslednji pregib čez ","Next fold in ")+store.interval(id)/60000+" min";
            box.addView(action(id,-1,title,gold,0xff3e2723),new LinearLayout.LayoutParams(-1,dp(64)));
        }
        box.addView(action(id,0,more?store.tr("Končaj pregibe","End folds"):store.tr("Ustavi alarm","Stop alarm"),
            more?bg:gold,more?ink:0xff3e2723),new LinearLayout.LayoutParams(-1,dp(64)));
        setContentView(scroll);
    }
}
