package com.webtok.app;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.util.LruCache;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Material You (M3) palette, shapes, and small view factories. */
final class Ui {
    static boolean dark;
    static float density = 1f;
    static int BG, CONT, HIGH, HIGHEST, PRIMARY, ON_PRIMARY, PCONT, ON_PCONT, SCONT, ON_SCONT, TEXT, MUTED, OUTLINE, ERR;

    static final ExecutorService IO = Executors.newFixedThreadPool(4);
    private static final LruCache<String, Bitmap> CACHE = new LruCache<>(48);

    static void init(Context c) {
        density = c.getResources().getDisplayMetrics().density;
        dark = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (dark) {
            BG = Color.parseColor("#141218"); CONT = Color.parseColor("#211F26");
            HIGH = Color.parseColor("#2B2930"); HIGHEST = Color.parseColor("#36343B");
            PRIMARY = Color.parseColor("#D0BCFF"); ON_PRIMARY = Color.parseColor("#381E72");
            PCONT = Color.parseColor("#4F378B"); ON_PCONT = Color.parseColor("#EADDFF");
            SCONT = Color.parseColor("#4A4458"); ON_SCONT = Color.parseColor("#E8DEF8");
            TEXT = Color.parseColor("#E6E0E9"); MUTED = Color.parseColor("#CAC4D0");
            OUTLINE = Color.parseColor("#49454F"); ERR = Color.parseColor("#FFB4AB");
        } else {
            BG = Color.parseColor("#FEF7FF"); CONT = Color.parseColor("#F3EDF7");
            HIGH = Color.parseColor("#ECE6F0"); HIGHEST = Color.parseColor("#E6E0E9");
            PRIMARY = Color.parseColor("#6750A4"); ON_PRIMARY = Color.WHITE;
            PCONT = Color.parseColor("#EADDFF"); ON_PCONT = Color.parseColor("#21005D");
            SCONT = Color.parseColor("#E8DEF8"); ON_SCONT = Color.parseColor("#1D192B");
            TEXT = Color.parseColor("#1D1B20"); MUTED = Color.parseColor("#49454F");
            OUTLINE = Color.parseColor("#CAC4D0"); ERR = Color.parseColor("#B3261E");
        }
    }

    static int dp(float v) { return Math.round(v * density); }

    static GradientDrawable round(int color, float radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radiusDp));
        return g;
    }

    static TextView text(Context c, String s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    /** kind: 0 filled, 1 tonal, 2 text-only. Pill shaped per M3. */
    static TextView button(Context c, String label, int kind, View.OnClickListener l) {
        int bg = kind == 0 ? PRIMARY : kind == 1 ? SCONT : Color.TRANSPARENT;
        int fg = kind == 0 ? ON_PRIMARY : kind == 1 ? ON_SCONT : PRIMARY;
        TextView t = text(c, label, 14, fg, true);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(22), dp(12), dp(22), dp(12));
        t.setMinHeight(dp(44));
        t.setBackground(round(bg, 24));
        t.setOnClickListener(l);
        return t;
    }

    static EditText field(Context c, String hint, boolean password) {
        EditText e = new EditText(c);
        e.setHint(hint);
        e.setHintTextColor(MUTED);
        e.setTextColor(TEXT);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        e.setSingleLine(true);
        e.setPadding(dp(18), dp(14), dp(18), dp(14));
        e.setBackground(round(HIGHEST, 16));
        e.setInputType(password
                ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD
                : InputType.TYPE_CLASS_TEXT);
        return e;
    }

    static void toast(Context c, String s) { Toast.makeText(c, s, Toast.LENGTH_SHORT).show(); }

    static View avatar(Context c, String url, String name, int sizeDp) {
        FrameLayout f = new FrameLayout(c);
        String initial = (name == null || name.isEmpty()) ? "?" : name.substring(0, 1).toUpperCase();
        TextView t = text(c, initial, sizeDp * 0.4f, ON_PCONT, true);
        t.setGravity(Gravity.CENTER);
        f.addView(t, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        ImageView iv = new ImageView(c);
        iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
        f.addView(iv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        f.setBackground(round(PCONT, sizeDp / 2f));
        f.setClipToOutline(true);
        f.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline o) { o.setOval(0, 0, v.getWidth(), v.getHeight()); }
        });
        loadImage(url, iv);
        return f;
    }

    static void loadImage(String url, final ImageView iv) {
        if (url == null || url.isEmpty()) return;
        final String full = url.startsWith("/") ? Api.BASE + url : url;
        iv.setTag(full);
        Bitmap hit = CACHE.get(full);
        if (hit != null) { iv.setImageBitmap(hit); return; }
        IO.execute(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(full).openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(20000);
                try (InputStream is = c.getInputStream()) {
                    final Bitmap bm = BitmapFactory.decodeStream(is);
                    if (bm != null) {
                        CACHE.put(full, bm);
                        iv.post(() -> { if (full.equals(iv.getTag())) iv.setImageBitmap(bm); });
                    }
                }
            } catch (Exception ignored) { }
        });
    }
}
