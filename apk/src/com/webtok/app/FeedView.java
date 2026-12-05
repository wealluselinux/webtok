package com.webtok.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.view.GestureDetector;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Full-screen vertical video feed: swipe up/down, tap to pause, like / comment / follow / share. */
final class FeedView extends FrameLayout implements Screen {
    static final class Vid {
        String id, userId, title, desc, url, username = "user", display = "";
        int likes, comments;
        boolean liked;
    }

    private final Activity act;
    private final List<Vid> vids = new ArrayList<>();
    private final Set<String> following = new HashSet<>();
    private int idx = 0;
    private boolean shown = false, loaded = false;

    private final FrameLayout stage;
    private final VideoView vv;
    private final ProgressBar spin;
    private final TextView status, userT, titleT, likeG, likeC, cmtC, followG;
    private final GestureDetector gd;

    FeedView(Activity a) {
        super(a);
        act = a;
        setBackgroundColor(Color.BLACK);

        stage = new FrameLayout(a);
        addView(stage, new LayoutParams(-1, -1));

        vv = new VideoView(a);
        stage.addView(vv, new LayoutParams(-1, -1, Gravity.CENTER));

        spin = new ProgressBar(a);
        stage.addView(spin, new LayoutParams(Ui.dp(40), Ui.dp(40), Gravity.CENTER));

        status = Ui.text(a, "Loading feed...", 15, Color.WHITE, false);
        status.setGravity(Gravity.CENTER);
        status.setPadding(Ui.dp(32), 0, Ui.dp(32), 0);
        stage.addView(status, new LayoutParams(-1, -2, Gravity.CENTER));

        // bottom scrim + caption
        LinearLayout cap = new LinearLayout(a);
        cap.setOrientation(LinearLayout.VERTICAL);
        cap.setPadding(Ui.dp(16), Ui.dp(60), Ui.dp(84), Ui.dp(20));
        GradientDrawable scrim = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.TRANSPARENT, Color.parseColor("#B3000000")});
        cap.setBackground(scrim);
        userT = Ui.text(a, "", 16, Color.WHITE, true);
        titleT = Ui.text(a, "", 14, Color.parseColor("#E6E0E9"), false);
        titleT.setMaxLines(3);
        cap.addView(userT);
        cap.addView(titleT);
        stage.addView(cap, new LayoutParams(-1, -2, Gravity.BOTTOM));

        // M3 action rail with Material Symbols Rounded icons
        LinearLayout rail = new LinearLayout(a);
        rail.setOrientation(LinearLayout.VERTICAL);
        rail.setGravity(Gravity.CENTER_HORIZONTAL);
        followG = railGlyph("add");
        likeG = railGlyph("favorite");
        likeC = railCount();
        TextView cmtG = railGlyph("chat_bubble");
        cmtC = railCount();
        TextView shareG = railGlyph("share");

        likeG.setOnClickListener(v -> toggleLike());
        cmtG.setOnClickListener(v -> showComments());
        followG.setOnClickListener(v -> toggleFollow());
        shareG.setOnClickListener(v -> share());
        rail.addView(followG);
        rail.addView(likeG); rail.addView(likeC);
        rail.addView(cmtG); rail.addView(cmtC);
        rail.addView(shareG);
        LayoutParams rlp = new LayoutParams(-2, -2, Gravity.END | Gravity.BOTTOM);
        rlp.setMargins(0, 0, Ui.dp(10), Ui.dp(28));
        stage.addView(rail, rlp);

        gd = new GestureDetector(a, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDown(MotionEvent e) { return true; }
            @Override public boolean onSingleTapUp(MotionEvent e) {
                if (vv.isPlaying()) vv.pause(); else vv.start();
                return true;
            }
            @Override public boolean onFling(MotionEvent a1, MotionEvent a2, float vx, float vy) {
                if (Math.abs(vy) > Math.abs(vx) && Math.abs(vy) > 600) { go(vy < 0 ? 1 : -1); return true; }
                return false;
            }
        });

        load();
    }

    private TextView railGlyph(String iconName) {
        TextView t = Ui.icon(act, iconName, 24, Color.WHITE);
        t.setBackground(Ui.ripple(Color.parseColor("#77000000"), Ui.PCONT, 26, false));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Ui.dp(50), Ui.dp(50));
        lp.topMargin = Ui.dp(14);
        t.setLayoutParams(lp);
        return t;
    }

    private TextView railCount() {
        TextView t = Ui.text(act, "0", 12, Color.WHITE, true);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, Ui.dp(3), 0, 0);
        return t;
    }

    @Override public boolean onTouchEvent(MotionEvent e) { gd.onTouchEvent(e); return true; }

    /* ---------------- data ---------------- */
    private void load() {
        Ui.IO.execute(() -> {
            try {
                JSONArray vs = Api.select("videos", "id,user_id,title,description,video_url,created_at", null, "created_at", false, 40);
                final List<Vid> out = new ArrayList<>();
                Set<String> vidIds = new HashSet<>(), userIds = new HashSet<>();
                for (int i = 0; i < vs.length(); i++) {
                    JSONObject o = vs.getJSONObject(i);
                    Vid v = new Vid();
                    v.id = o.optString("id"); v.userId = o.optString("user_id");
                    v.title = o.optString("title"); v.desc = o.optString("description");
                    String u = o.optString("video_url");
                    v.url = u.startsWith("/") ? Api.BASE + u : u;
                    out.add(v); vidIds.add(v.id); userIds.add(v.userId);
                }
                final Set<String> fol = new HashSet<>();
                if (!out.isEmpty()) {
                    Map<String, JSONObject> profs = new HashMap<>();
                    JSONArray ps = Api.select("profiles", "id,username,display_name", Api.filters(Api.f("id", "in", Api.ids(userIds))), null, true, 0);
                    for (int i = 0; i < ps.length(); i++) profs.put(ps.getJSONObject(i).optString("id"), ps.getJSONObject(i));
                    JSONArray ls = Api.select("likes", "video_id,user_id", Api.filters(Api.f("video_id", "in", Api.ids(vidIds))), null, true, 0);
                    JSONArray cs = Api.select("comments", "video_id", Api.filters(Api.f("video_id", "in", Api.ids(vidIds))), null, true, 0);
                    Map<String, Vid> byId = new HashMap<>();
                    for (Vid v : out) {
                        byId.put(v.id, v);
                        JSONObject p = profs.get(v.userId);
                        if (p != null) { v.username = p.optString("username", "user"); v.display = p.optString("display_name", ""); }
                    }
                    for (int i = 0; i < ls.length(); i++) {
                        JSONObject l = ls.getJSONObject(i);
                        Vid v = byId.get(l.optString("video_id"));
                        if (v == null) continue;
                        v.likes++;
                        if (l.optString("user_id").equals(Api.uid())) v.liked = true;
                    }
                    for (int i = 0; i < cs.length(); i++) {
                        Vid v = byId.get(cs.getJSONObject(i).optString("video_id"));
                        if (v != null) v.comments++;
                    }
                    JSONArray fs = Api.select("follows", "following_id", Api.filters(Api.f("follower_id", "eq", Api.uid())), null, true, 0);
                    for (int i = 0; i < fs.length(); i++) fol.add(fs.getJSONObject(i).optString("following_id"));
                }
                post(() -> {
                    vids.clear(); vids.addAll(out); following.clear(); following.addAll(fol);
                    loaded = true; idx = 0;
                    if (vids.isEmpty()) { status.setText("No videos yet. Be the first to upload one on the web!"); spin.setVisibility(GONE); }
                    else { status.setVisibility(GONE); bind(); }
                });
            } catch (Exception e) {
                final String m = e.getMessage();
                post(() -> { spin.setVisibility(GONE); status.setText("Couldn't load the feed.\n" + m); });
            }
        });
    }

    /* ---------------- playback ---------------- */
    private void bind() {
        if (vids.isEmpty()) return;
        Vid v = vids.get(idx);
        userT.setText("@" + v.username);
        titleT.setText(v.title);
        refreshRail(v);
        spin.setVisibility(VISIBLE);
        vv.setOnPreparedListener(mp -> { mp.setLooping(true); spin.setVisibility(GONE); if (shown) vv.start(); });
        vv.setOnErrorListener((mp, w, x) -> { spin.setVisibility(GONE); Ui.toast(act, "This video couldn't be played"); return true; });
        vv.setVideoURI(Uri.parse(v.url));
    }

    private void refreshRail(Vid v) {
        likeG.setTextColor(v.liked ? Ui.PRIMARY : Color.WHITE);
        likeC.setText(String.valueOf(v.likes));
        cmtC.setText(String.valueOf(v.comments));
        boolean mine = v.userId.equals(Api.uid());
        followG.setVisibility(mine ? GONE : VISIBLE);
        boolean f = following.contains(v.userId);
        followG.setText(f ? "check" : "add");
        followG.setTextColor(f ? Ui.PRIMARY : Color.WHITE);
    }

    private void go(int delta) {
        final int ni = idx + delta;
        if (ni < 0 || ni >= vids.size()) return;
        final float h = getHeight();
        final int d = delta;
        vv.stopPlayback();
        stage.animate().translationY(d > 0 ? -h : h).alpha(0f).setDuration(150).withEndAction(() -> {
            idx = ni;
            bind();
            stage.setTranslationY(d > 0 ? h : -h);
            stage.animate().translationY(0).alpha(1f).setDuration(200).start();
        }).start();
    }

    /* ---------------- actions ---------------- */
    private void toggleLike() {
        if (vids.isEmpty()) return;
        final Vid v = vids.get(idx);
        v.liked = !v.liked;
        v.likes += v.liked ? 1 : -1;
        refreshRail(v);
        final boolean now = v.liked;
        Ui.IO.execute(() -> {
            try {
                if (now) Api.insert("likes", new JSONObject().put("video_id", v.id));
                else Api.delete("likes", Api.filters(Api.f("video_id", "eq", v.id), Api.f("user_id", "eq", Api.uid())));
            } catch (Exception e) {
                post(() -> { v.liked = !now; v.likes += now ? -1 : 1; refreshRail(v); Ui.toast(act, e.getMessage()); });
            }
        });
    }

    private void toggleFollow() {
        if (vids.isEmpty()) return;
        final Vid v = vids.get(idx);
        final boolean was = following.contains(v.userId);
        if (was) following.remove(v.userId); else following.add(v.userId);
        refreshRail(v);
        Ui.IO.execute(() -> {
            try {
                if (was) Api.delete("follows", Api.filters(Api.f("follower_id", "eq", Api.uid()), Api.f("following_id", "eq", v.userId)));
                else Api.insert("follows", new JSONObject().put("following_id", v.userId));
            } catch (Exception e) {
                post(() -> { if (was) following.add(v.userId); else following.remove(v.userId); refreshRail(v); Ui.toast(act, e.getMessage()); });
            }
        });
    }

    private void share() {
        if (vids.isEmpty()) return;
        Vid v = vids.get(idx);
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_TEXT, v.title + " - @" + v.username + " on Web Tok\n" + Api.BASE + "/scroll#v=" + v.id);
        act.startActivity(Intent.createChooser(i, "Share video"));
    }

    private void showComments() {
        if (vids.isEmpty()) return;
        final Vid v = vids.get(idx);
        final Dialog dlg = new Dialog(act);
        dlg.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout root = new LinearLayout(act);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(Ui.dp(18), Ui.dp(18), Ui.dp(18), Ui.dp(14));
        root.setBackground(Ui.round(Ui.CONT, 28));

        LinearLayout hdr = new LinearLayout(act);
        hdr.setGravity(Gravity.CENTER_VERTICAL);
        hdr.addView(Ui.text(act, "Comments", 20, Ui.TEXT, true), new LinearLayout.LayoutParams(0, -2, 1f));
        TextView cls = Ui.icon(act, "close", 22, Ui.MUTED);
        cls.setBackground(Ui.ripple(Color.TRANSPARENT, Ui.PCONT, 999, false));
        cls.setPadding(Ui.dp(8), Ui.dp(8), Ui.dp(8), Ui.dp(8));
        cls.setOnClickListener(x -> dlg.dismiss());
        hdr.addView(cls);
        root.addView(hdr);

        final LinearLayout list = new LinearLayout(act);
        list.setOrientation(LinearLayout.VERTICAL);
        ScrollView sv = new ScrollView(act);
        sv.addView(list);
        root.addView(sv, new LinearLayout.LayoutParams(-1, Ui.dp(320)));
        final TextView loading = Ui.text(act, "Loading...", 14, Ui.MUTED, false);
        loading.setPadding(0, Ui.dp(12), 0, Ui.dp(12));
        list.addView(loading);

        LinearLayout row = new LinearLayout(act);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, Ui.dp(10), 0, 0);

        TextView stkBtn = Ui.icon(act, "sentiment_satisfied", 22, Ui.PRIMARY);
        stkBtn.setBackground(Ui.ripple(Ui.PCONT, Ui.PRIMARY, 999, false));
        stkBtn.setPadding(Ui.dp(10), Ui.dp(10), Ui.dp(10), Ui.dp(10));
        LinearLayout.LayoutParams stLp = new LinearLayout.LayoutParams(-2, -2);
        stLp.rightMargin = Ui.dp(8);
        row.addView(stkBtn, stLp);

        final EditText in = Ui.field(act, "Add a comment...", false);
        row.addView(in, new LinearLayout.LayoutParams(0, -2, 1f));
        final View send = Ui.pillButton(act, "send", "Post", 0, null);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(-2, -2);
        slp.leftMargin = Ui.dp(8);
        row.addView(send, slp);
        root.addView(row);

        final Runnable[] reload = new Runnable[1];
        reload[0] = () -> Ui.IO.execute(() -> {
            try {
                JSONArray cs = Api.select("comments", "id,user_id,text,created_at", Api.filters(Api.f("video_id", "eq", v.id)), "created_at", true, 100);
                Set<String> uids = new HashSet<>();
                for (int i = 0; i < cs.length(); i++) uids.add(cs.getJSONObject(i).optString("user_id"));
                Map<String, String> names = new HashMap<>();
                if (!uids.isEmpty()) {
                    JSONArray ps = Api.select("profiles", "id,username", Api.filters(Api.f("id", "in", Api.ids(uids))), null, true, 0);
                    for (int i = 0; i < ps.length(); i++) names.put(ps.getJSONObject(i).optString("id"), ps.getJSONObject(i).optString("username"));
                }
                final JSONArray fcs = cs;
                final Map<String, String> fn = names;
                post(() -> {
                    list.removeAllViews();
                    if (fcs.length() == 0) {
                        TextView t = Ui.text(act, "No comments yet.", 14, Ui.MUTED, false);
                        t.setPadding(0, Ui.dp(12), 0, 0);
                        list.addView(t);
                    }
                    for (int i = 0; i < fcs.length(); i++) {
                        JSONObject c = fcs.optJSONObject(i);
                        if (c == null) continue;
                        LinearLayout item = new LinearLayout(act);
                        item.setOrientation(LinearLayout.VERTICAL);
                        item.setPadding(Ui.dp(4), Ui.dp(8), Ui.dp(4), Ui.dp(8));
                        item.addView(Ui.text(act, "@" + fn.getOrDefault(c.optString("user_id"), "user"), 13, Ui.PRIMARY, true));
                        Ui.renderRichBody(act, item, c.optString("text"), Ui.TEXT, Ui.MUTED);
                        list.addView(item);
                    }
                });
            } catch (Exception e) { post(() -> loading.setText("Couldn't load comments: " + e.getMessage())); }
        });
        reload[0].run();

        stkBtn.setOnClickListener(x -> Ui.showStickerPicker(act, tag -> Ui.IO.execute(() -> {
            try {
                Api.insert("comments", new JSONObject().put("video_id", v.id).put("text", tag));
                v.comments++;
                post(() -> { refreshRail(v); reload[0].run(); });
            } catch (Exception e) { post(() -> Ui.toast(act, e.getMessage())); }
        })));

        send.setOnClickListener(x -> {
            final String t = in.getText().toString().trim();
            if (t.isEmpty()) return;
            in.setText("");
            Ui.IO.execute(() -> {
                try {
                    Api.insert("comments", new JSONObject().put("video_id", v.id).put("text", t));
                    v.comments++;
                    post(() -> { refreshRail(v); reload[0].run(); });
                } catch (Exception e) { post(() -> Ui.toast(act, e.getMessage())); }
            });
        });

        dlg.setContentView(root);
        Window w = dlg.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        }
        dlg.show();
    }

    /* ---------------- Screen ---------------- */
    @Override public View view() { return this; }
    @Override public void onShow() { shown = true; if (loaded && !vids.isEmpty() && !vv.isPlaying()) vv.start(); }
    @Override public void onHide() { shown = false; if (vv.isPlaying()) vv.pause(); }
    @Override public boolean onBack() { return false; }
}
