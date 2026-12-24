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
            for (String id: store.ids()) if (store.ringing(id)) {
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

    private TextView line(String text,int size,int color,boolean bold) {
        TextView v = new TextView(this);
        v.setText(text);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER);
        v.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));
        v.setLetterSpacing(-0.02f);
        v.setIncludeFontPadding(false);
        return v;
    }

    private Button action(String id,int minutes,String text,int fill,int ink) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setText(text);
        b.setTextColor(ink);
        b.setTextSize(minutes>0?16:18);
        b.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        b.setLetterSpacing(0);
        b.setMinWidth(0);
        b.setMinHeight(dp(minutes>0?54:64));
        b.setPadding(dp(4),dp(10),dp(4),dp(10));
        b.setElevation(0);
        b.setStateListAnimator(null);
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setCornerRadius(dp(minutes>0?18:22));
        shape.setColor(fill);
        b.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x40808080),shape,null));
        Intent task = RingService.action(this,store,id,minutes);
        b.setOnClickListener(v->startService(task));
        return b;
    }

    private View alarmMark(int accent) {
        return new View(this) {
            final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
            @Override protected void onDraw(Canvas c) {
                c.translate(getWidth()/2f,getHeight()/2f);
                float scale = Math.min(getWidth(),getHeight())/180f;
                c.scale(scale,scale);
                pen.setColor(accent);
                for (int r=88;r>=48;r-=20) {
                    pen.setStyle(Paint.Style.FILL);
                    pen.setAlpha(10);
                    c.drawCircle(0,0,r,pen);
                    pen.setStyle(Paint.Style.STROKE);
                    pen.setStrokeWidth(1);
                    pen.setAlpha(110-r);
                    c.drawCircle(0,0,r,pen);
                }
                pen.setAlpha(255);
                pen.setStrokeWidth(3.5f);
                pen.setStrokeCap(Paint.Cap.ROUND);
                c.drawCircle(0,2,27,pen);
                c.drawLine(-17,24,-21,29,pen);
                c.drawLine(17,24,21,29,pen);
                c.drawArc(-36,-34,-10,-8,191,94,false,pen);
                c.drawArc(10,-34,36,-8,255,94,false,pen);
                c.drawLine(0,-13,0,2,pen);
                c.drawLine(0,2,10,8,pen);
            }
        };
    }

    private LinearLayout.LayoutParams row(int top) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1,-2);
        params.topMargin = dp(top);
        return params;
    }

    private void show(String id) {
        displayed = id;
        boolean dark = store.dark();
        boolean more = store.round(id)<store.count(id);
        boolean compact = getResources().getConfiguration().screenHeightDp < (more?770:680);
        int bg = dark?0xff141412:0xffe6e3db, panel = dark?0xff252521:0xfff3f1eb;
        int ink = dark?0xffeceae3:0xff1d1d1b, gold = dark?0xffffd54f:0xffffb300;
        int secondary = dark?0xffbcb9af:0xff635e54, accent = dark?gold:0xff925500;
        getWindow().getDecorView().setSystemUiVisibility(dark?0:8208);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(bg);
        scroll.setOnApplyWindowInsetsListener((v,insets)->{
            int side = dp(20);
            int extra = dp(Math.max(0,(getResources().getConfiguration().screenWidthDp-500)/2));
            v.setPadding(insets.getSystemWindowInsetLeft()+side+extra,
                insets.getSystemWindowInsetTop()+dp(16),
                insets.getSystemWindowInsetRight()+side+extra,
                insets.getSystemWindowInsetBottom()+dp(20));
            return insets;
        });
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        scroll.addView(box);

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        ImageView logo = new ImageView(this);
        logo.setImageDrawable(new android.graphics.drawable.InsetDrawable(getDrawable(R.drawable.bake_loaf),-dp(10)));
        logo.setScaleType(ImageView.ScaleType.CENTER_CROP);
        android.graphics.drawable.GradientDrawable tile = new android.graphics.drawable.GradientDrawable();
        tile.setColor(0xffffd54f);
        tile.setCornerRadius(dp(14));
        logo.setBackground(tile);
        header.addView(logo,dp(42),dp(42));
        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.setPadding(dp(10),0,dp(8),0);
        names.addView(line("Bake",19,ink,true),-2,-2);
        String batch = store.batch(id).trim();
        if (!batch.isEmpty()) {
            TextView recipe = line(batch,15,secondary,false);
            recipe.setGravity(Gravity.START);
            recipe.setMaxLines(2);
            recipe.setEllipsize(android.text.TextUtils.TruncateAt.END);
            names.addView(recipe,row(1));
        }
        header.addView(names,new LinearLayout.LayoutParams(0,-2,1));
        if ("fold:Rest".equals(AlarmStore.phase(id))) {
            header.addView(line(store.tr("Pregib ","Fold ")+store.round(id)+"/"+store.count(id),15,accent,true));
        }
        box.addView(header,row(0));

        // Weighted gaps use spare space on tall screens and collapse before scrolling.
        box.addView(new Space(this),new LinearLayout.LayoutParams(1,dp(12),1));
        int mark = dp(compact?92:more?150:180);
        box.addView(alarmMark(accent),mark,mark);
        TextClock clock = new TextClock(this);
        clock.setGravity(Gravity.CENTER);
        clock.setTypeface(Typeface.create("sans-serif-light",Typeface.NORMAL));
        clock.setTextColor(ink);
        clock.setIncludeFontPadding(false);
        clock.setLetterSpacing(-.05f);
        clock.setSingleLine();
        clock.setHorizontallyScrolling(false);
        int size = compact?72:96;
        clock.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,size);
        clock.setAutoSizeTextTypeUniformWithConfiguration(30,size,1,android.util.TypedValue.COMPLEX_UNIT_DIP);
        box.addView(clock,row(compact?2:12));
        box.addView(line(store.label(id),compact?24:28,ink,true),row(6));
        box.addView(new Space(this),new LinearLayout.LayoutParams(1,dp(24),1.25f));

        box.addView(line(store.tr("Dremež","Snooze"),15,secondary,false),row(0));
        LinearLayout snooze = new LinearLayout(this);
        snooze.setGravity(Gravity.CENTER_VERTICAL);
        for (int mins:new int[]{5,10,15}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,-2,1);
            if (mins>5) lp.setMarginStart(dp(8));
            snooze.addView(action(id,mins,mins+" min",panel,ink),lp);
        }
        box.addView(snooze,row(10));
        if (more) {
            String title = store.tr("Naslednji pregib čez ","Next fold in ")+store.interval(id)/60000+" min";
            box.addView(action(id,-1,title,gold,0xff3e2723),row(16));
        }
        box.addView(action(id,0,more?store.tr("Končaj pregibe","End folds"):store.tr("Ustavi alarm","Stop alarm"),
            more?bg:gold,more?ink:0xff3e2723),row(more?4:16));
        setContentView(scroll);
    }
}
