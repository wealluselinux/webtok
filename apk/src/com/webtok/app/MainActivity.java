package com.webtok.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Web Tok Native: Material You shell with bottom navigation (Feed, Messages, Profile, More). */
public class MainActivity extends Activity {
    private static final String[] ICON = {"play_circle", "chat_bubble", "account_circle", "menu"};
    private static final String[] LABEL = {"Feed", "Messages", "Profile", "More"};

    private FrameLayout content;
    private LinearLayout nav;
    private final Screen[] screens = new Screen[4];
    private final TextView[] pills = new TextView[4];
    private int current = -1;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Api.init(this);
        Ui.init(this);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        applySystemBars();
        if (Api.signedIn()) {
            showMain();
            Ui.syncThemeFromServer(this, this::recreateTheme);
        } else {
            showAuth();
        }
    }

    private void applySystemBars() {
        getWindow().setStatusBarColor(Ui.BG);
        getWindow().setNavigationBarColor(Ui.CONT);
        int flags = 0;
        if (!Ui.dark) {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    void recreateTheme() {
        applySystemBars();
        if (Api.signedIn()) {
            int keep = current >= 0 ? current : 0;
            showMain();
            select(keep);
        } else {
            showAuth();
        }
    }

    private void showAuth() {
        setContentView(new AuthView(this, this::showMain));
    }

    private void showMain() {
        for (int i = 0; i < screens.length; i++) screens[i] = null;
        current = -1;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.BG);
        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1f));

        nav = new LinearLayout(this);
        nav.setBackgroundColor(Ui.CONT);
        nav.setPadding(Ui.dp(8), Ui.dp(10), Ui.dp(8), Ui.dp(12));
        for (int i = 0; i < 4; i++) {
            final int idx = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            TextView pill = Ui.icon(this, ICON[i], 22, Ui.MUTED);
            pill.setWidth(Ui.dp(64));
            pill.setHeight(Ui.dp(32));
            pills[i] = pill;
            TextView lbl = Ui.text(this, LABEL[i], 12, Ui.MUTED, true);
            lbl.setPadding(0, Ui.dp(4), 0, 0);
            lbl.setTag("lbl");
            item.addView(pill);
            item.addView(lbl);
            item.setOnClickListener(v -> select(idx));
            nav.addView(item, new LinearLayout.LayoutParams(0, -2, 1f));
        }
        root.addView(nav, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
        select(0);
    }

    private Screen make(int i) {
        switch (i) {
            case 0: return new FeedView(this);
            case 1: return new MessagesView(this);
            case 2: return new ProfileView(this);
            default: return new MoreView(this);
        }
    }

    private void select(int i) {
        if (current == i) return;
        if (current >= 0 && screens[current] != null) screens[current].onHide();
        if (screens[i] == null) screens[i] = make(i);
        content.removeAllViews();
        content.addView(screens[i].view(), new FrameLayout.LayoutParams(-1, -1));
        current = i;
        screens[i].onShow();
        for (int k = 0; k < 4; k++) {
            boolean on = k == i;
            pills[k].setBackground(Ui.round(on ? Ui.SCONT : Color.TRANSPARENT, 16));
            pills[k].setTextColor(on ? Ui.ON_SCONT : Ui.MUTED);
            View parent = (View) pills[k].getParent();
            ((TextView) parent.findViewWithTag("lbl")).setTextColor(on ? Ui.TEXT : Ui.MUTED);
        }
    }

    void signOut() {
        Api.signOut();
        showAuth();
    }

    @Override
    public void onBackPressed() {
        if (current >= 0 && screens[current] != null && screens[current].onBack()) return;
        if (current > 0) { select(0); return; }
        super.onBackPressed();
    }

    @Override protected void onPause() { super.onPause(); if (current >= 0 && screens[current] != null) screens[current].onHide(); }
    @Override protected void onResume() { super.onResume(); if (current >= 0 && screens[current] != null) screens[current].onShow(); }
}
