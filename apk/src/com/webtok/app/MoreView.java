package com.webtok.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

/** Shortcuts to the parts of Web Tok that still live on the website, plus staff-only Admin panel. */
final class MoreView implements Screen {
    private final Activity act;
    private final ScrollView root;
    private final LinearLayout col;
    private TextView adminRow;
    private boolean checkedStaff = false;

    MoreView(Activity a) {
        act = a;
        root = new ScrollView(a);
        root.setBackgroundColor(Ui.BG);
        col = new LinearLayout(a);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(Ui.dp(16), Ui.dp(24), Ui.dp(16), Ui.dp(24));
        root.addView(col);

        TextView h = Ui.text(a, "More", 28, Ui.TEXT, true);
        h.setPadding(Ui.dp(4), 0, 0, Ui.dp(4));
        col.addView(h);
        TextView sub = Ui.text(a, "Web Tok Native · these open on the website", 13, Ui.MUTED, false);
        sub.setPadding(Ui.dp(4), 0, 0, Ui.dp(14));
        col.addView(sub);

        col.addView(row("⬆", "Upload videos", "/upload"));
        col.addView(row("🎮", "Games", "/games"));
        col.addView(row("🛍", "Tok Shop", "/shop"));
        col.addView(row("🔔", "Activity", "/activity"));
        col.addView(row("🎵", "Sounds & Webify", "/sounds"));
        col.addView(row("⌨", "Developer Studio", "/developer"));
        adminRow = row("🛡", "Admin panel", "/admin");
        adminRow.setVisibility(View.GONE);
        col.addView(adminRow);
        col.addView(row("🔒", "Privacy Policy", "/privacy"));
        col.addView(row("📄", "Terms of Service", "/terms"));
    }

    private TextView row(String glyph, String label, final String path) {
        TextView t = Ui.text(act, glyph + "   " + label, 16, Ui.TEXT, true);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setPadding(Ui.dp(20), Ui.dp(16), Ui.dp(20), Ui.dp(16));
        t.setBackground(Ui.round(Ui.CONT, 24));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.bottomMargin = Ui.dp(8);
        t.setLayoutParams(lp);
        t.setOnClickListener(v -> {
            try { act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Api.BASE + path))); } catch (Exception ignored) { }
        });
        return t;
    }

    private void checkStaff() {
        checkedStaff = true;
        Ui.IO.execute(() -> {
            try {
                JSONObject r = Api.call("GET", "/api/admin/me", null);
                JSONObject d = r.optJSONObject("data");
                String role = d != null ? d.optString("role", "user") : "user";
                if (role.equals("moderator") || role.equals("admin") || role.equals("co_owner") || role.equals("owner")) {
                    root.post(() -> adminRow.setVisibility(View.VISIBLE));
                }
            } catch (Exception ignored) { }
        });
    }

    @Override public View view() { return root; }
    @Override public void onShow() { if (!checkedStaff) checkStaff(); }
    @Override public void onHide() { }
    @Override public boolean onBack() { return false; }
}
