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
    private Button quiet;
    private int dp(int size) { return Math.round(size*getResources().getDisplayMetrics().density); }
    private final Runnable refresh = new Runnable() {
        public void run() {
            java.util.List<String> active = store.ids();
            active.removeIf(id -> !store.ringing(id));
            String id = TimerPlan.foreground(active,store::muted);
            if (id!=null) {
                if (!displayed.equals(id)) show(id);
                if (quiet.isEnabled() && store.muted(id)) {
                    quiet.setText(store.tr("Utišano","Silenced"));
                    quiet.setEnabled(false);
                }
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


    private LinearLayout.LayoutParams row(int top) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1,-2);
        params.topMargin = dp(top);
        return params;
    }

    private void show(String id) {
        displayed = id;
        RingStep step = store.step(id);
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
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bg);
        root.setOnApplyWindowInsetsListener((v,insets)->{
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
        LinearLayout controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.VERTICAL);
        controls.setPadding(0,dp(8),0,0);
        // Keep dismiss within reach. In very short windows let the entire page scroll.
        boolean pin = getResources().getConfiguration().screenHeightDp >=
            470 * Math.max(1f,getResources().getConfiguration().fontScale);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        if (pin) root.addView(controls,row(0));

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
        boolean demo = step.clip!=null;
        int mark = dp(demo ? 68 : compact ? 96 : 146);
        ImageView dough = new ImageView(this);
        dough.setImageResource(R.drawable.waiting_dough);
        LinearLayout heading = new LinearLayout(this);
        heading.setGravity(Gravity.CENTER);
        heading.setOrientation(demo ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        heading.addView(dough,mark,mark);
        heading.addView(line(step.title,compact?26:30,ink,true),-2,-2);
        box.addView(heading,row(0));
        if (demo) {
            MethodVideo video = new MethodVideo(this,step.clip);
            int width = dp(Math.min(compact?288:380,
                Math.max(1,getResources().getConfiguration().screenWidthDp-40)));
            LinearLayout.LayoutParams videoParams = row(10);
            videoParams.width = width;
            videoParams.height = Math.round(width*240f/576);
            video.setOutlineProvider(new ViewOutlineProvider() {
                @Override public void getOutline(View view, Outline outline) {
                    outline.setRoundRect(0,0,view.getWidth(),view.getHeight(),dp(18));
                }
            });
            video.setClipToOutline(true);
            box.addView(video,videoParams);
        }
        if (!step.instruction.isEmpty()) {
            TextView detail = line(step.instruction,17,ink,false);
            detail.setLineSpacing(dp(2),1);
            box.addView(detail,row(12));
        }
        if (!step.next.isEmpty()) {
            box.addView(line(store.tr("Sledi","Next"),15,accent,true),row(compact?14:22));
            box.addView(line(step.next,16,secondary,false),row(4));
        }
        box.addView(new Space(this),new LinearLayout.LayoutParams(1,dp(10),1));
        if (!pin) box.addView(controls,row(0));

        LinearLayout options = new LinearLayout(this);
        options.setGravity(Gravity.CENTER_VERTICAL);
        TextView snoozeLabel = line(store.tr("Ponovno me opomni čez","Remind me in"),15,secondary,false);
        snoozeLabel.setGravity(Gravity.START);
        options.addView(snoozeLabel,new LinearLayout.LayoutParams(0,-2,1));
        quiet = new Button(this);
        quiet.setAllCaps(false);
        quiet.setText(store.tr("Utišaj","Silence"));
        quiet.setTextColor(accent);
        quiet.setTextSize(15);
        quiet.setBackgroundResource(android.R.drawable.list_selector_background);
        quiet.setMinHeight(dp(48));
        Intent mute = RingService.quiet(this,store,id);
        quiet.setOnClickListener(v->startService(mute));
        options.addView(quiet,-2,-2);
        controls.addView(options,row(0));
        LinearLayout snooze = new LinearLayout(this);
        snooze.setGravity(Gravity.CENTER_VERTICAL);
        for (int mins:new int[]{5,10,15}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,-2,1);
            if (mins>5) lp.setMarginStart(dp(8));
            snooze.addView(action(id,mins,mins+" min",panel,ink),lp);
        }
        controls.addView(snooze,row(0));
        if (more) {
            String title = store.tr("Naslednji pregib čez ","Next fold in ")+store.interval(id)/60000+" min";
            controls.addView(action(id,-1,title,gold,0xff3e2723),row(16));
        }
        controls.addView(action(id,0,more?store.tr("Končaj pregibe","End folds"):store.tr("V redu","OK"),
            more?bg:gold,more?ink:0xff3e2723),row(more?4:16));
        setContentView(root);
    }
}
