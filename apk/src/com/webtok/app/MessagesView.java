package com.webtok.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Friends list + live DM threads (mutual follows, same rule as the website). */
final class MessagesView implements Screen {
    private static final class Friend { String id, name, username, avatar; }

    private final Activity act;
    private final FrameLayout root;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Friend open;
    private LinearLayout chatList;
    private ScrollView chatScroll;
    private boolean shown = false;
    private String lastSig = "";
    private final Runnable poll = new Runnable() {
        @Override public void run() {
            if (shown && open != null) loadMessages(false);
            handler.postDelayed(this, 3500);
        }
    };

    MessagesView(Activity a) {
        act = a;
        root = new FrameLayout(a);
        root.setBackgroundColor(Ui.BG);
        showList();
        handler.postDelayed(poll, 3500);
    }

    private void showList() {
        open = null;
        root.removeAllViews();
        LinearLayout col = new LinearLayout(act);
        col.setOrientation(LinearLayout.VERTICAL);

        TextView h = Ui.text(act, "Messages", 28, Ui.TEXT, true);
        h.setPadding(Ui.dp(20), Ui.dp(24), Ui.dp(20), Ui.dp(10));
        col.addView(h);

        final LinearLayout list = new LinearLayout(act);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(Ui.dp(12), 0, Ui.dp(12), Ui.dp(16));
        ScrollView sv = new ScrollView(act);
        sv.addView(list);
        col.addView(sv, new LinearLayout.LayoutParams(-1, 0, 1f));
        root.addView(col, new FrameLayout.LayoutParams(-1, -1));
        final TextView loading = Ui.text(act, "Loading friends...", 14, Ui.MUTED, false);
        loading.setPadding(Ui.dp(14), Ui.dp(14), Ui.dp(14), 0);
        list.addView(loading);

        Ui.IO.execute(() -> {
            try {
                JSONArray a = Api.select("follows", "following_id", Api.filters(Api.f("follower_id", "eq", Api.uid())), null, true, 0);
                JSONArray b = Api.select("follows", "follower_id", Api.filters(Api.f("following_id", "eq", Api.uid())), null, true, 0);
                Set<String> mine = new HashSet<>(), mutual = new HashSet<>();
                for (int i = 0; i < a.length(); i++) mine.add(a.getJSONObject(i).optString("following_id"));
                for (int i = 0; i < b.length(); i++) {
                    String id = b.getJSONObject(i).optString("follower_id");
                    if (mine.contains(id)) mutual.add(id);
                }
                final List<Friend> friends = new ArrayList<>();
                if (!mutual.isEmpty()) {
                    JSONArray ps = Api.select("profiles", "id,username,display_name,avatar_url", Api.filters(Api.f("id", "in", Api.ids(mutual))), null, true, 0);
                    for (int i = 0; i < ps.length(); i++) {
                        JSONObject p = ps.getJSONObject(i);
                        Friend f = new Friend();
                        f.id = p.optString("id"); f.username = p.optString("username");
                        f.name = p.optString("display_name", f.username);
                        if (f.name.isEmpty()) f.name = f.username;
                        f.avatar = p.optString("avatar_url", "");
                        friends.add(f);
                    }
                }
                root.post(() -> {
                    list.removeAllViews();
                    if (friends.isEmpty()) {
                        TextView t = Ui.text(act, "No friends yet.\nWhen you and someone follow each other you can chat here.", 15, Ui.MUTED, false);
                        t.setPadding(Ui.dp(14), Ui.dp(14), Ui.dp(14), 0);
                        list.addView(t);
                    }
                    for (final Friend f : friends) list.addView(friendRow(f));
                });
            } catch (Exception e) {
                root.post(() -> loading.setText("Couldn't load friends: " + e.getMessage()));
            }
        });
    }

    private View friendRow(final Friend f) {
        LinearLayout row = new LinearLayout(act);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(Ui.dp(14), Ui.dp(12), Ui.dp(14), Ui.dp(12));
        row.setBackground(Ui.ripple(Ui.CONT, Ui.PCONT, 24, false));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.bottomMargin = Ui.dp(8);
        row.setLayoutParams(lp);
        View av = Ui.avatar(act, f.avatar, f.name, 46);
        row.addView(av, new LinearLayout.LayoutParams(Ui.dp(46), Ui.dp(46)));
        LinearLayout meta = new LinearLayout(act);
        meta.setOrientation(LinearLayout.VERTICAL);
        meta.setPadding(Ui.dp(14), 0, 0, 0);
        meta.addView(Ui.text(act, f.name, 16, Ui.TEXT, true));
        meta.addView(Ui.text(act, "@" + f.username, 13, Ui.MUTED, false));
        row.addView(meta, new LinearLayout.LayoutParams(0, -2, 1f));
        row.addView(Ui.icon(act, "chevron_right", 22, Ui.MUTED));
        row.setOnClickListener(v -> showChat(f));
        return row;
    }

    private void showChat(final Friend f) {
        open = f;
        lastSig = "";
        root.removeAllViews();
        LinearLayout col = new LinearLayout(act);
        col.setOrientation(LinearLayout.VERTICAL);

        LinearLayout head = new LinearLayout(act);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(Ui.dp(8), Ui.dp(14), Ui.dp(16), Ui.dp(12));
        head.setBackgroundColor(Ui.CONT);
        TextView back = Ui.icon(act, "arrow_back", 24, Ui.TEXT);
        back.setBackground(Ui.ripple(Color.TRANSPARENT, Ui.PCONT, 999, false));
        back.setPadding(Ui.dp(10), Ui.dp(10), Ui.dp(10), Ui.dp(10));
        back.setOnClickListener(v -> showList());
        head.addView(back);
        head.addView(Ui.avatar(act, f.avatar, f.name, 38), new LinearLayout.LayoutParams(Ui.dp(38), Ui.dp(38)));
        TextView title = Ui.text(act, f.name, 17, Ui.TEXT, true);
        title.setPadding(Ui.dp(12), 0, 0, 0);
        head.addView(title);
        col.addView(head);

        chatList = new LinearLayout(act);
        chatList.setOrientation(LinearLayout.VERTICAL);
        chatList.setPadding(Ui.dp(12), Ui.dp(8), Ui.dp(12), Ui.dp(8));
        chatScroll = new ScrollView(act);
        chatScroll.addView(chatList);
        col.addView(chatScroll, new LinearLayout.LayoutParams(-1, 0, 1f));

        LinearLayout bar = new LinearLayout(act);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(Ui.dp(10), Ui.dp(8), Ui.dp(10), Ui.dp(10));
        bar.setBackgroundColor(Ui.LOW);

        TextView stk = Ui.icon(act, "sentiment_satisfied", 22, Ui.PRIMARY);
        stk.setBackground(Ui.ripple(Ui.PCONT, Ui.PRIMARY, 999, false));
        stk.setPadding(Ui.dp(10), Ui.dp(10), Ui.dp(10), Ui.dp(10));
        LinearLayout.LayoutParams stLp = new LinearLayout.LayoutParams(-2, -2);
        stLp.rightMargin = Ui.dp(8);
        bar.addView(stk, stLp);

        final EditText in = Ui.field(act, "Message " + f.name + "...", false);
        bar.addView(in, new LinearLayout.LayoutParams(0, -2, 1f));
        View send = Ui.pillButton(act, "send", "Send", 0, null);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(-2, -2);
        slp.leftMargin = Ui.dp(8);
        bar.addView(send, slp);
        col.addView(bar);

        stk.setOnClickListener(v -> Ui.showStickerPicker(act, tag -> sendBody(f, tag)));
        send.setOnClickListener(v -> {
            final String t = in.getText().toString().trim();
            if (t.isEmpty()) return;
            in.setText("");
            sendBody(f, t);
        });

        root.addView(col, new FrameLayout.LayoutParams(-1, -1));
        loadMessages(true);
        Ui.IO.execute(() -> { try { Api.call("POST", "/api/messages/read", new JSONObject().put("from", f.id)); } catch (Exception ignored) { } });
    }

    private void sendBody(final Friend f, final String body) {
        Ui.IO.execute(() -> {
            try {
                Api.insert("messages", new JSONObject().put("recipient_id", f.id).put("body", body));
                root.post(() -> loadMessages(true));
            } catch (Exception e) { root.post(() -> Ui.toast(act, e.getMessage())); }
        });
    }

    private void loadMessages(final boolean forceScroll) {
        final Friend f = open;
        if (f == null) return;
        Ui.IO.execute(() -> {
            try {
                String me = Api.uid();
                JSONArray g1 = new JSONArray().put(Api.f("sender_id", "eq", me)).put(Api.f("recipient_id", "eq", f.id));
                JSONArray g2 = new JSONArray().put(Api.f("sender_id", "eq", f.id)).put(Api.f("recipient_id", "eq", me));
                JSONObject p = new JSONObject().put("table", "messages").put("op", "select")
                        .put("columns", "id,sender_id,body,created_at")
                        .put("order", new JSONArray().put(new JSONObject().put("c", "id").put("asc", false)))
                        .put("limit", 100)
                        .put("ors", new JSONArray().put(new JSONArray().put(g1).put(g2)));
                final JSONArray rows = Api.query(p);
                final String sig = rows.length() == 0 ? "0" : rows.getJSONObject(0).optString("id") + ":" + rows.length();
                root.post(() -> {
                    if (open != f || (!forceScroll && sig.equals(lastSig))) return;
                    lastSig = sig;
                    chatList.removeAllViews();
                    if (rows.length() == 0) {
                        LinearLayout empty = new LinearLayout(act);
                        empty.setGravity(Gravity.CENTER_VERTICAL);
                        empty.setPadding(Ui.dp(8), Ui.dp(14), 0, 0);
                        empty.addView(Ui.icon(act, "waving_hand", 20, Ui.PRIMARY));
                        TextView t = Ui.text(act, "  Say hi to " + f.name, 15, Ui.MUTED, false);
                        empty.addView(t);
                        chatList.addView(empty);
                    }
                    for (int i = rows.length() - 1; i >= 0; i--) {
                        JSONObject m = rows.optJSONObject(i);
                        if (m != null) chatList.addView(bubble(m));
                    }
                    chatScroll.post(() -> chatScroll.fullScroll(View.FOCUS_DOWN));
                });
            } catch (Exception e) {
                root.post(() -> { if (forceScroll) Ui.toast(act, "Couldn't load messages: " + e.getMessage()); });
            }
        });
    }

    private View bubble(JSONObject m) {
        boolean mine = m.optString("sender_id").equals(Api.uid());
        LinearLayout box = new LinearLayout(act);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(Ui.dp(14), Ui.dp(10), Ui.dp(14), Ui.dp(10));
        box.setBackground(Ui.round(mine ? Ui.PRIMARY : Ui.HIGHEST, 20));
        Ui.renderRichBody(act, box, m.optString("body"),
                mine ? Ui.ON_PRIMARY : Ui.TEXT,
                mine ? Ui.ON_PRIMARY : Ui.MUTED);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
        lp.gravity = mine ? Gravity.END : Gravity.START;
        lp.topMargin = Ui.dp(6);
        box.setLayoutParams(lp);
        return box;
    }

    @Override public View view() { return root; }
    @Override public void onShow() { shown = true; }
    @Override public void onHide() { shown = false; }
    @Override public boolean onBack() { if (open != null) { showList(); return true; } return false; }
}
