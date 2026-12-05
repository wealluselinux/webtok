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

/** Shortcuts to the parts of Web Tok that live on the website, plus staff-only Admin panel. */
final class MoreView implements Screen {
    private final Activity act;
    private final ScrollView root;
    private final LinearLayout col;
    private View adminRow;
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
        TextView sub = Ui.text(a, "Web Tok Native · opens on the website", 13, Ui.MUTED, false);
        sub.setPadding(Ui.dp(4), 0, 0, Ui.dp(14));
        col.addView(sub);

        col.addView(row("upload", "Upload videos", "/upload"));
        col.addView(row("sports_esports", "Games", "/games"));
        col.addView(row("storefront", "Tok Shop", "/shop"));
        col.addView(row("notifications", "Activity", "/activity"));
        col.addView(row("music_note", "Sounds & Webify", "/sounds"));
        col.addView(row("code", "Developer Studio", "/developer"));
        adminRow = row("admin_panel_settings", "Admin panel", "/admin");
        adminRow.setVisibility(View.GONE);
        col.addView(adminRow);
        col.addView(row("privacy_tip", "Privacy Policy", "/privacy"));
        col.addView(row("description", "Terms of Service", "/terms"));
    }

    private View row(String iconName, String label, final String path) {
        LinearLayout r = new LinearLayout(act);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(Ui.dp(14), Ui.dp(12), Ui.dp(16), Ui.dp(12));
        r.setBackground(Ui.ripple(Ui.CONT, Ui.PCONT, 24, false));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.bottomMargin = Ui.dp(8);
        r.setLayoutParams(lp);

        TextView badge = Ui.icon(act, iconName, 22, Ui.ON_PCONT);
        badge.setBackground(Ui.round(Ui.PCONT, 14));
        badge.setPadding(Ui.dp(10), Ui.dp(10), Ui.dp(10), Ui.dp(10));
        r.addView(badge);

        TextView t = Ui.text(act, label, 16, Ui.TEXT, true);
        t.setPadding(Ui.dp(14), 0, 0, 0);
        r.addView(t, new LinearLayout.LayoutParams(0, -2, 1f));

        r.addView(Ui.icon(act, "chevron_right", 22, Ui.MUTED));
        r.setOnClickListener(v -> {
            try { act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Api.BASE + path))); } catch (Exception ignored) { }
        });
        return r;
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
