package com.webtok.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.InputType;
import android.util.LruCache;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Material You (M3 & M3 Expressive) dynamic palette, Material Symbols icons, cookie shapes, and sticker helpers. */
final class Ui {
    static boolean dark;
    static float density = 1f;
    static String seedColor = "#6750A4";
    static String themeMode = "auto";
    static int BG, LOW, CONT, HIGH, HIGHEST, PRIMARY, ON_PRIMARY, PCONT, ON_PCONT, SCONT, ON_SCONT, TCONT, ON_TCONT, TEXT, MUTED, OUTLINE, OUTLINE_VAR, ERR, ON_ERR;

    static Typeface ICON_FONT;
    static final ExecutorService IO = Executors.newFixedThreadPool(4);
    private static final LruCache<String, Bitmap> CACHE = new LruCache<>(64);
    private static SharedPreferences themePrefs;

    private static final Pattern STK_URL = Pattern.compile("\\[sticker_url:(https?://[^\\]]+)\\]", Pattern.CASE_INSENSITIVE);
    private static final Pattern STK_FILE = Pattern.compile("\\[sticker:([^\\]]+)\\]", Pattern.CASE_INSENSITIVE);
    private static final Pattern VID_SHARE = Pattern.compile("\\[video_share:([^|\\]]+)\\|([^\\]]*)\\]", Pattern.CASE_INSENSITIVE);

    static void init(Context c) {
        density = c.getResources().getDisplayMetrics().density;
        themePrefs = c.getApplicationContext().getSharedPreferences("webtok_theme", Context.MODE_PRIVATE);
        if (ICON_FONT == null) {
            try {
                ICON_FONT = Typeface.createFromAsset(c.getAssets(), "fonts/material-symbols-rounded.ttf");
            } catch (Exception ignored) { }
        }
        seedColor = themePrefs.getString("color", "#6750A4");
        themeMode = themePrefs.getString("mode", "auto");
        applyPalette(c, seedColor, themeMode);
    }

    static void applyPalette(Context c, String hex, String mode) {
        if (hex == null || !hex.matches("^#[0-9a-fA-F]{6}$")) hex = "#6750A4";
        if (mode == null || (!mode.equals("light") && !mode.equals("dark") && !mode.equals("auto"))) mode = "auto";
        seedColor = hex;
        themeMode = mode;
        if (themePrefs != null) {
            themePrefs.edit().putString("color", seedColor).putString("mode", themeMode).apply();
        }
        boolean sysDark = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        dark = "dark".equals(mode) || ("auto".equals(mode) && sysDark);

        float[] hsl = hexToHsl(hex);
        float h = hsl[0];
        float sat = Math.min(Math.max(hsl[1], 22f), 58f);

        if (dark) {
            PRIMARY = hslColor(h, Math.min(sat + 18f, 80f), 80f);
            ON_PRIMARY = hslColor(h, sat, 20f);
            PCONT = hslColor(h, sat * 0.85f, 30f);
            ON_PCONT = hslColor(h, 90f, 90f);
            SCONT = hslColor(h, sat * 0.45f, 26f);
            ON_SCONT = hslColor(h, 60f, 90f);
            TCONT = hslColor((h + 45f) % 360f, 40f, 30f);
            ON_TCONT = hslColor((h + 45f) % 360f, 85f, 90f);
            BG = hslColor(h, sat * 0.35f, 7f);
            LOW = hslColor(h, sat * 0.38f, 10f);
            CONT = hslColor(h, sat * 0.40f, 13f);
            HIGH = hslColor(h, sat * 0.40f, 17f);
            HIGHEST = hslColor(h, sat * 0.40f, 22f);
            TEXT = hslColor(h, 24f, 90f);
            MUTED = hslColor(h, 18f, 76f);
            OUTLINE = hslColor(h, 14f, 58f);
            OUTLINE_VAR = hslColor(h, 18f, 28f);
            ERR = Color.parseColor("#FFB4AB");
            ON_ERR = Color.parseColor("#690005");
        } else {
            PRIMARY = hslColor(h, sat, 40f);
            ON_PRIMARY = Color.WHITE;
            PCONT = hslColor(h, 90f, 90f);
            ON_PCONT = hslColor(h, 85f, 18f);
            SCONT = hslColor(h, sat * 0.60f, 90f);
            ON_SCONT = hslColor(h, 45f, 16f);
            TCONT = hslColor((h + 45f) % 360f, 85f, 88f);
            ON_TCONT = hslColor((h + 45f) % 360f, 65f, 18f);
            BG = hslColor(h, sat * 0.50f, 98f);
            LOW = hslColor(h, sat * 0.55f, 96f);
            CONT = hslColor(h, sat * 0.55f, 94f);
            HIGH = hslColor(h, sat * 0.55f, 92f);
            HIGHEST = hslColor(h, sat * 0.52f, 89f);
            TEXT = hslColor(h, 28f, 12f);
            MUTED = hslColor(h, 16f, 32f);
            OUTLINE = hslColor(h, 12f, 48f);
            OUTLINE_VAR = hslColor(h, 20f, 80f);
            ERR = Color.parseColor("#B3261E");
            ON_ERR = Color.WHITE;
        }
    }

    private static float[] hexToHsl(String hex) {
        int col = Color.parseColor(hex);
        float r = Color.red(col) / 255f, g = Color.green(col) / 255f, b = Color.blue(col) / 255f;
        float max = Math.max(r, Math.max(g, b)), min = Math.min(r, Math.min(g, b));
        float h = 0f, s = 0f, l = (max + min) / 2f;
        if (max != min) {
            float d = max - min;
            s = l > 0.5f ? d / (2f - max - min) : d / (max + min);
            if (max == r) h = (g - b) / d + (g < b ? 6f : 0f);
            else if (max == g) h = (b - r) / d + 2f;
            else h = (r - g) / d + 4f;
            h /= 6f;
        }
        return new float[]{h * 360f, s * 100f, l * 100f};
    }

    private static int hslColor(float hDeg, float sPct, float lPct) {
        float h = ((hDeg % 360f) + 360f) % 360f / 360f;
        float s = Math.max(0f, Math.min(1f, sPct / 100f));
        float l = Math.max(0f, Math.min(1f, lPct / 100f));
        if (s == 0f) {
            int v = Math.round(l * 255f);
            return Color.rgb(v, v, v);
        }
        float q = l < 0.5f ? l * (1f + s) : l + s - l * s;
        float p = 2f * l - q;
        return Color.rgb(
                Math.round(hue2rgb(p, q, h + 1f / 3f) * 255f),
                Math.round(hue2rgb(p, q, h) * 255f),
                Math.round(hue2rgb(p, q, h - 1f / 3f) * 255f)
        );
    }

    private static float hue2rgb(float p, float q, float t) {
        if (t < 0f) t += 1f;
        if (t > 1f) t -= 1f;
        if (t < 1f / 6f) return p + (q - p) * 6f * t;
        if (t < 1f / 2f) return q;
        if (t < 2f / 3f) return p + (q - p) * (2f / 3f - t) * 6f;
        return p;
    }

    static void syncThemeFromServer(Context c, Runnable onUpdated) {
        if (!Api.signedIn()) return;
        IO.execute(() -> {
            try {
                JSONArray rows = Api.select("profiles", "theme", Api.filters(Api.f("id", "eq", Api.uid())), null, true, 1);
                if (rows.length() > 0) {
                    Object raw = rows.getJSONObject(0).opt("theme");
                    JSONObject th = raw instanceof JSONObject ? (JSONObject) raw
                            : (raw instanceof String ? new JSONObject((String) raw) : null);
                    if (th != null && (th.has("color") || th.has("mode"))) {
                        String col = th.optString("color", seedColor);
                        String md = th.optString("mode", themeMode);
                        applyPalette(c, col, md);
                        if (onUpdated != null) new android.os.Handler(android.os.Looper.getMainLooper()).post(onUpdated);
                    }
                }
            } catch (Exception ignored) { }
        });
    }

    static void saveThemeToServer(Context c, String col, String mode, Runnable onDone) {
        applyPalette(c, col, mode);
        IO.execute(() -> {
            try {
                JSONObject themeObj = new JSONObject().put("color", seedColor).put("mode", themeMode);
                JSONObject payload = new JSONObject()
                        .put("table", "profiles")
                        .put("op", "update")
                        .put("data", new JSONObject().put("theme", themeObj))
                        .put("filters", Api.filters(Api.f("id", "eq", Api.uid())));
                Api.call("POST", "/api/db", payload);
            } catch (Exception ignored) { }
            if (onDone != null) new android.os.Handler(android.os.Looper.getMainLooper()).post(onDone);
        });
    }

    static int dp(float v) { return Math.round(v * density); }

    static GradientDrawable round(int color, float radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radiusDp));
        return g;
    }

    static GradientDrawable card(int color, float radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radiusDp));
        g.setStroke(Math.max(1, dp(1)), OUTLINE_VAR);
        return g;
    }

    static RippleDrawable ripple(int bgColor, int rippleColor, float radiusDp, boolean border) {
        GradientDrawable content = border ? card(bgColor, radiusDp) : round(bgColor, radiusDp);
        GradientDrawable mask = round(Color.WHITE, radiusDp);
        return new RippleDrawable(ColorStateList.valueOf((rippleColor & 0x00FFFFFF) | 0x24000000), content, mask);
    }

    static TextView text(Context c, String s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    /** Google Material Symbols Rounded ligature icon. */
    static TextView icon(Context c, String ligature, float sp, int color) {
        TextView t = new TextView(c);
        t.setText(ligature);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (ICON_FONT != null) t.setTypeface(ICON_FONT);
        t.setGravity(Gravity.CENTER);
        t.setIncludeFontPadding(false);
        return t;
    }

    /** kind: 0 filled, 1 tonal, 2 text-only, 3 outlined. Pill shaped per M3 with optional Google icon. */
    static View button(Context c, String label, int kind, View.OnClickListener l) {
        return pillButton(c, null, label, kind, l);
    }

    static View pillButton(Context c, String iconName, String label, int kind, View.OnClickListener l) {
        int bg = kind == 0 ? PRIMARY : kind == 1 ? SCONT : Color.TRANSPARENT;
        int fg = kind == 0 ? ON_PRIMARY : kind == 1 ? ON_SCONT : PRIMARY;
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.HORIZONTAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(20), dp(10), dp(20), dp(10));
        box.setMinimumHeight(dp(44));
        if (kind == 3) {
            GradientDrawable g = round(Color.TRANSPARENT, 24);
            g.setStroke(Math.max(1, dp(1)), OUTLINE);
            box.setBackground(new RippleDrawable(ColorStateList.valueOf((PRIMARY & 0x00FFFFFF) | 0x22000000), g, round(Color.WHITE, 24)));
        } else {
            box.setBackground(ripple(bg, fg, 24, false));
        }
        if (iconName != null && !iconName.isEmpty()) {
            TextView ic = icon(c, iconName, 18, fg);
            ic.setPadding(0, 0, dp(6), 0);
            box.addView(ic);
        }
        TextView t = text(c, label, 14, fg, true);
        t.setTag("btn_lbl");
        box.addView(t);
        box.setOnClickListener(l);
        return box;
    }

    static EditText field(Context c, String hint, boolean password) {
        EditText e = new EditText(c);
        e.setHint(hint);
        e.setHintTextColor(MUTED);
        e.setTextColor(TEXT);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        e.setSingleLine(true);
        e.setPadding(dp(18), dp(14), dp(18), dp(14));
        GradientDrawable g = round(HIGHEST, 16);
        g.setStroke(Math.max(1, dp(1)), OUTLINE_VAR);
        e.setBackground(g);
        e.setInputType(password
                ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD
                : InputType.TYPE_CLASS_TEXT);
        return e;
    }

    static void toast(Context c, String s) { Toast.makeText(c, s, Toast.LENGTH_SHORT).show(); }

    /** M3 Expressive 7-lobed cookie-shaped avatar matching Web Tok's --m3-cookie-7. */
    static View avatar(Context c, String url, String name, int sizeDp) {
        FrameLayout f = new FrameLayout(c) {
            private final Path clip = new Path();
            @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
                super.onSizeChanged(w, h, ow, oh);
                clip.reset();
                float cx = w / 2f, cy = h / 2f, baseR = Math.min(w, h) * 0.45f, amp = Math.min(w, h) * 0.05f;
                int steps = 84;
                for (int i = 0; i <= steps; i++) {
                    double a = (2.0 * Math.PI * i) / steps;
                    float r = baseR + amp * (float) Math.cos(7.0 * a);
                    float x = cx + r * (float) Math.cos(a);
                    float y = cy + r * (float) Math.sin(a);
                    if (i == 0) clip.moveTo(x, y); else clip.lineTo(x, y);
                }
                clip.close();
            }
            @Override protected void dispatchDraw(Canvas canvas) {
                int save = canvas.save();
                canvas.clipPath(clip);
                super.dispatchDraw(canvas);
                canvas.restoreToCount(save);
            }
        };
        f.setBackgroundColor(PCONT);
        String initial = (name == null || name.isEmpty()) ? "?" : name.substring(0, 1).toUpperCase();
        TextView t = text(c, initial, sizeDp * 0.4f, ON_PCONT, true);
        t.setGravity(Gravity.CENTER);
        f.addView(t, new FrameLayout.LayoutParams(-1, -1));
        ImageView iv = new ImageView(c);
        iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
        f.addView(iv, new FrameLayout.LayoutParams(-1, -1));
        loadImage(url, iv);
        return f;
    }

    /** Renders text + inline stickers ([sticker_url:...] / [sticker:...]) + video shares into a vertical container. */
    static void renderRichBody(Context c, LinearLayout container, String rawBody, int textColor, int mutedColor) {
        if (rawBody == null) return;
        String clean = rawBody.trim();
        String stickerUrl = null;
        Matcher mu = STK_URL.matcher(clean);
        if (mu.find()) {
            stickerUrl = mu.group(1);
            clean = (clean.substring(0, mu.start()) + clean.substring(mu.end())).trim();
        } else {
            Matcher mf = STK_FILE.matcher(clean);
            if (mf.find()) {
                String fname = mf.group(1).trim();
                if (!fname.toLowerCase().endsWith(".json")) {
                    stickerUrl = Api.BASE + "/stickers/" + android.net.Uri.encode(fname);
                }
                clean = (clean.substring(0, mf.start()) + clean.substring(mf.end())).trim();
            }
        }
        Matcher mv = VID_SHARE.matcher(clean);
        if (mv.find()) {
            String title = mv.group(2).trim();
            clean = (clean.substring(0, mv.start()) + clean.substring(mv.end())).trim();
            LinearLayout chip = new LinearLayout(c);
            chip.setGravity(Gravity.CENTER_VERTICAL);
            chip.setPadding(dp(10), dp(8), dp(12), dp(8));
            chip.setBackground(round(SCONT, 14));
            chip.addView(icon(c, "smart_display", 18, ON_SCONT));
            TextView vt = text(c, "  " + (title.isEmpty() ? "Shared video" : title), 13, ON_SCONT, true);
            chip.addView(vt);
            container.addView(chip);
        }
        if (!clean.isEmpty()) {
            TextView tv = text(c, clean, 15, textColor, false);
            if (stickerUrl != null) tv.setPadding(0, 0, 0, dp(6));
            container.addView(tv);
        }
        if (stickerUrl != null) {
            ImageView iv = new ImageView(c);
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(dp(132), dp(132));
            container.addView(iv, ilp);
            loadImage(stickerUrl, iv);
        } else if (clean.isEmpty()) {
            container.addView(text(c, "Animated sticker", 13, mutedColor, false));
        }
    }

    interface StickerPick { void onPick(String tag); }

    /** Opens an M3 Sticker Picker dialog loading custom & built-in stickers from /api/stickers. */
    static void showStickerPicker(Activity act, StickerPick onPick) {
        final Dialog dlg = new Dialog(act);
        dlg.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout root = new LinearLayout(act);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18), dp(18), dp(18), dp(14));
        root.setBackground(card(HIGH, 28));

        LinearLayout head = new LinearLayout(act);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = text(act, "Stickers", 20, TEXT, true);
        head.addView(title, new LinearLayout.LayoutParams(0, -2, 1f));
        TextView close = icon(act, "close", 22, TEXT);
        close.setPadding(dp(8), dp(8), dp(8), dp(8));
        close.setBackground(ripple(HIGHEST, TEXT, 14, false));
        close.setOnClickListener(v -> dlg.dismiss());
        head.addView(close);
        root.addView(head);

        final LinearLayout grid = new LinearLayout(act);
        grid.setOrientation(LinearLayout.VERTICAL);
        grid.setPadding(0, dp(12), 0, dp(8));
        ScrollView sv = new ScrollView(act);
        sv.addView(grid);
        root.addView(sv, new LinearLayout.LayoutParams(-1, dp(280)));
        final TextView loading = text(act, "Loading stickers…", 14, MUTED, false);
        grid.addView(loading);

        IO.execute(() -> {
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(Api.BASE + "/api/stickers").openConnection();
                String tok = Api.token();
                if (tok != null) conn.setRequestProperty("Authorization", "Bearer " + tok);
                conn.setConnectTimeout(15000);
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                try (InputStream is = conn.getInputStream()) {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
                }
                JSONArray arr = new JSONArray(bo.toString("UTF-8"));
                act.runOnUiThread(() -> {
                    grid.removeAllViews();
                    LinearLayout row = null;
                    int colIdx = 0;
                    for (int i = 0; i < arr.length(); i++) {
                        Object item = arr.opt(i);
                        String imgUrl = null;
                        String tag = null;
                        if (item instanceof JSONObject) {
                            JSONObject o = (JSONObject) item;
                            imgUrl = o.optString("url", "");
                            if (!imgUrl.isEmpty()) tag = "[sticker_url:" + imgUrl + "]";
                        } else if (item instanceof String) {
                            String f = (String) item;
                            if (f.toLowerCase().endsWith(".json")) continue;
                            imgUrl = Api.BASE + "/stickers/" + android.net.Uri.encode(f);
                            tag = "[sticker:" + f + "]";
                        }
                        if (imgUrl == null || tag == null) continue;
                        if (colIdx % 4 == 0) {
                            row = new LinearLayout(act);
                            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(-1, -2);
                            rlp.bottomMargin = dp(8);
                            grid.addView(row, rlp);
                        }
                        final String fTag = tag;
                        ImageView iv = new ImageView(act);
                        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                        iv.setPadding(dp(6), dp(6), dp(6), dp(6));
                        iv.setBackground(ripple(CONT, PRIMARY, 16, true));
                        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(0, dp(72), 1f);
                        ilp.rightMargin = (colIdx % 4 < 3) ? dp(8) : 0;
                        iv.setLayoutParams(ilp);
                        loadImage(imgUrl, iv);
                        iv.setOnClickListener(v -> { dlg.dismiss(); onPick.onPick(fTag); });
                        row.addView(iv);
                        colIdx++;
                    }
                    if (colIdx == 0) grid.addView(text(act, "No image stickers yet.", 14, MUTED, false));
                });
            } catch (Exception e) {
                act.runOnUiThread(() -> loading.setText("Couldn't load stickers: " + e.getMessage()));
            }
        });

        dlg.setContentView(root);
        Window w = dlg.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
        }
        dlg.show();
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
