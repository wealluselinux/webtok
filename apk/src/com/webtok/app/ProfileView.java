package com.webtok.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONObject;

/** Your profile: avatar, stats, Material You theme editor, and your uploaded videos. */
final class ProfileView implements Screen {
    private static final String[] SWATCHES = {
            "#6750A4", "#FE2C55", "#0B57D0", "#006E1C",
            "#B3261E", "#7C5800", "#006874", "#9C27B0"
    };

    private final Activity act;
    private final ScrollView root;
    private final LinearLayout col;
    private boolean loadedOnce = false;

    ProfileView(Activity a) {
        act = a;
        root = new ScrollView(a);
        root.setBackgroundColor(Ui.BG);
        col = new LinearLayout(a);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(Ui.dp(16), Ui.dp(24), Ui.dp(16), Ui.dp(24));
        root.addView(col);
    }

    private void load() {
        col.removeAllViews();
        TextView loading = Ui.text(act, "Loading profile...", 15, Ui.MUTED, false);
        col.addView(loading);
        Ui.IO.execute(() -> {
            try {
                String me = Api.uid();
                JSONArray ps = Api.select("profiles", "id,username,display_name,bio,avatar_url", Api.filters(Api.f("id", "eq", me)), null, true, 1);
                final JSONObject p = ps.length() > 0 ? ps.getJSONObject(0) : new JSONObject();
                final int following = Api.count("follows", Api.filters(Api.f("follower_id", "eq", me)));
                final int followers = Api.count("follows", Api.filters(Api.f("following_id", "eq", me)));
                final JSONArray vids = Api.select("videos", "id,title,video_url", Api.filters(Api.f("user_id", "eq", me)), "created_at", false, 60);
                root.post(() -> render(p, following, followers, vids));
            } catch (Exception e) {
                root.post(() -> { col.removeAllViews(); col.addView(Ui.text(act, "Couldn't load profile: " + e.getMessage(), 15, Ui.ERR, false)); });
            }
        });
    }

    private void render(JSONObject p, int following, int followers, JSONArray vids) {
        loadedOnce = true;
        col.removeAllViews();
        String username = p.optString("username", "user");
        String name = p.optString("display_name", username);
        if (name.isEmpty()) name = username;

        LinearLayout card = new LinearLayout(act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(Ui.dp(20), Ui.dp(24), Ui.dp(20), Ui.dp(20));
        card.setBackground(Ui.card(Ui.CONT, 28));
        card.addView(Ui.avatar(act, p.optString("avatar_url", ""), name, 92), new LinearLayout.LayoutParams(Ui.dp(92), Ui.dp(92)));
        TextView n = Ui.text(act, name, 24, Ui.TEXT, true);
        n.setPadding(0, Ui.dp(12), 0, 0);
        card.addView(n);
        card.addView(Ui.text(act, "@" + username, 14, Ui.MUTED, false));
        String bio = p.optString("bio", "");
        if (!bio.isEmpty()) {
            TextView b = Ui.text(act, bio, 15, Ui.TEXT, false);
            b.setGravity(Gravity.CENTER);
            b.setPadding(0, Ui.dp(10), 0, 0);
            card.addView(b);
        }
        LinearLayout stats = new LinearLayout(act);
        stats.setGravity(Gravity.CENTER);
        stats.setPadding(0, Ui.dp(16), 0, 0);
        stats.addView(stat(String.valueOf(vids.length()), "Videos"));
        stats.addView(stat(String.valueOf(followers), "Followers"));
        stats.addView(stat(String.valueOf(following), "Following"));
        card.addView(stats);
        col.addView(card, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout acts = new LinearLayout(act);
        acts.setPadding(0, Ui.dp(14), 0, Ui.dp(6));
        acts.setGravity(Gravity.CENTER_VERTICAL);
        View up = Ui.pillButton(act, "upload", "Upload", 1, v -> openWeb("/upload"));
        View th = Ui.pillButton(act, "palette", "Theme", 1, v -> showThemeDialog());
        View out = Ui.pillButton(act, "logout", "Sign out", 3, v -> ((MainActivity) act).signOut());
        acts.addView(up);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(-2, -2);
        tlp.leftMargin = Ui.dp(8);
        acts.addView(th, tlp);
        LinearLayout.LayoutParams olp = new LinearLayout.LayoutParams(-2, -2);
        olp.leftMargin = Ui.dp(8);
        acts.addView(out, olp);
        col.addView(acts);

        TextView h = Ui.text(act, "Your videos", 18, Ui.TEXT, true);
        h.setPadding(Ui.dp(4), Ui.dp(14), 0, Ui.dp(10));
        col.addView(h);
        if (vids.length() == 0) {
            col.addView(Ui.text(act, "No videos yet.", 15, Ui.MUTED, false));
            return;
        }
        LinearLayout rowL = null;
        for (int i = 0; i < vids.length(); i++) {
            if (i % 2 == 0) {
                rowL = new LinearLayout(act);
                LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, -2);
                rp.bottomMargin = Ui.dp(10);
                col.addView(rowL, rp);
            }
            final JSONObject v = vids.optJSONObject(i);
            if (v == null) continue;
            LinearLayout tile = new LinearLayout(act);
            tile.setOrientation(LinearLayout.VERTICAL);
            tile.setPadding(Ui.dp(14), Ui.dp(14), Ui.dp(14), Ui.dp(14));
            tile.setMinimumHeight(Ui.dp(130));
            tile.setBackground(Ui.ripple(Ui.PCONT, Ui.PRIMARY, 22, false));

            TextView playIc = Ui.icon(act, "play_arrow", 28, Ui.ON_PCONT);
            playIc.setGravity(Gravity.START);
            tile.addView(playIc);
            View spacer = new View(act);
            tile.addView(spacer, new LinearLayout.LayoutParams(1, 0, 1f));
            TextView ttl = Ui.text(act, v.optString("title"), 14, Ui.ON_PCONT, true);
            ttl.setMaxLines(3);
            tile.addView(ttl);

            LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(0, -2, 1f);
            tp.rightMargin = i % 2 == 0 ? Ui.dp(10) : 0;
            tile.setLayoutParams(tp);
            tile.setOnClickListener(x -> {
                String u = v.optString("video_url");
                play(u.startsWith("/") ? Api.BASE + u : u);
            });
            rowL.addView(tile);
        }
    }

    private void showThemeDialog() {
        final Dialog dlg = new Dialog(act);
        dlg.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout box = new LinearLayout(act);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(Ui.dp(20), Ui.dp(20), Ui.dp(20), Ui.dp(20));
        box.setBackground(Ui.round(Ui.CONT, 28));

        LinearLayout hdr = new LinearLayout(act);
        hdr.setGravity(Gravity.CENTER_VERTICAL);
        hdr.addView(Ui.text(act, "Material You Theme", 20, Ui.TEXT, true), new LinearLayout.LayoutParams(0, -2, 1f));
        TextView cls = Ui.icon(act, "close", 22, Ui.MUTED);
        cls.setBackground(Ui.ripple(Color.TRANSPARENT, Ui.PCONT, 999, false));
        cls.setPadding(Ui.dp(8), Ui.dp(8), Ui.dp(8), Ui.dp(8));
        cls.setOnClickListener(v -> dlg.dismiss());
        hdr.addView(cls);
        box.addView(hdr);

        TextView modeLbl = Ui.text(act, "Appearance", 13, Ui.MUTED, true);
        modeLbl.setPadding(0, Ui.dp(14), 0, Ui.dp(8));
        box.addView(modeLbl);

        LinearLayout modes = new LinearLayout(act);
        modes.setGravity(Gravity.CENTER_VERTICAL);
        String[][] modeOpts = {{"auto", "brightness_auto", "Auto"}, {"light", "light_mode", "Light"}, {"dark", "dark_mode", "Dark"}};
        for (int i = 0; i < modeOpts.length; i++) {
            final String m = modeOpts[i][0];
            boolean on = m.equals(Ui.themeMode);
            View b = Ui.pillButton(act, modeOpts[i][1], modeOpts[i][2], on ? 0 : 1, v -> {
                dlg.dismiss();
                Ui.saveThemeToServer(act, Ui.seedColor, m, () -> ((MainActivity) act).recreateTheme());
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, Ui.dp(42), 1f);
            if (i > 0) lp.leftMargin = Ui.dp(8);
            modes.addView(b, lp);
        }
        box.addView(modes);

        TextView colLbl = Ui.text(act, "Seed color", 13, Ui.MUTED, true);
        colLbl.setPadding(0, Ui.dp(18), 0, Ui.dp(10));
        box.addView(colLbl);

        LinearLayout row1 = new LinearLayout(act);
        LinearLayout row2 = new LinearLayout(act);
        for (int i = 0; i < SWATCHES.length; i++) {
            final String hex = SWATCHES[i];
            boolean selected = hex.equalsIgnoreCase(Ui.seedColor);
            TextView sw = Ui.icon(act, selected ? "check" : "", 22, Color.WHITE);
            sw.setBackground(Ui.ripple(Color.parseColor(hex), Color.WHITE, 999, selected));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Ui.dp(48), Ui.dp(48));
            lp.setMargins(Ui.dp(6), Ui.dp(6), Ui.dp(6), Ui.dp(6));
            sw.setLayoutParams(lp);
            sw.setOnClickListener(v -> {
                dlg.dismiss();
                Ui.saveThemeToServer(act, hex, Ui.themeMode, () -> ((MainActivity) act).recreateTheme());
            });
            (i < 4 ? row1 : row2).addView(sw);
        }
        row1.setGravity(Gravity.CENTER);
        row2.setGravity(Gravity.CENTER);
        box.addView(row1);
        box.addView(row2);

        dlg.setContentView(box);
        Window w = dlg.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
        }
        dlg.show();
    }

    private View stat(String num, String label) {
        LinearLayout c = new LinearLayout(act);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER);
        c.setPadding(Ui.dp(14), 0, Ui.dp(14), 0);
        c.addView(Ui.text(act, num, 20, Ui.TEXT, true));
        c.addView(Ui.text(act, label, 12, Ui.MUTED, false));
        return c;
    }

    private void play(String url) {
        final Dialog d = new Dialog(act, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
        FrameLayout f = new FrameLayout(act);
        f.setBackgroundColor(Color.BLACK);
        VideoView vv = new VideoView(act);
        f.addView(vv, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        MediaController mc = new MediaController(act);
        mc.setAnchorView(vv);
        vv.setMediaController(mc);
        vv.setOnPreparedListener(mp -> vv.start());
        vv.setVideoURI(Uri.parse(url));
        TextView close = Ui.icon(act, "close", 24, Color.WHITE);
        close.setBackground(Ui.ripple(Color.parseColor("#66000000"), Ui.PCONT, 24, false));
        close.setOnClickListener(v -> d.dismiss());
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(Ui.dp(48), Ui.dp(48), Gravity.TOP | Gravity.END);
        clp.setMargins(0, Ui.dp(32), Ui.dp(16), 0);
        f.addView(close, clp);
        d.setContentView(f);
        d.setOnDismissListener(x -> vv.stopPlayback());
        d.show();
    }

    private void openWeb(String path) {
        try { act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Api.BASE + path))); } catch (Exception ignored) { }
    }

    @Override public View view() { return root; }
    @Override public void onShow() { if (!loadedOnce) load(); }
    @Override public void onHide() { }
    @Override public boolean onBack() { return false; }
}
