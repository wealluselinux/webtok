package com.webtok.app;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Sign in / create account. */
final class AuthView extends ScrollView {
    interface Done { void ok(); }

    private boolean signup = false;

    AuthView(final Activity act, final Done done) {
        super(act);
        setBackgroundColor(Ui.BG);
        setFillViewport(true);
        final LinearLayout col = new LinearLayout(act);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setPadding(Ui.dp(28), Ui.dp(40), Ui.dp(28), Ui.dp(40));
        addView(col, new LayoutParams(-1, -1));

        ImageView logo = new ImageView(act);
        logo.setImageResource(R.mipmap.ic_launcher);
        col.addView(logo, new LinearLayout.LayoutParams(Ui.dp(84), Ui.dp(84)));
        TextView title = Ui.text(act, "Web Tok", 34, Ui.TEXT, true);
        title.setPadding(0, Ui.dp(14), 0, 0);
        col.addView(title);
        final TextView sub = Ui.text(act, "Sign in to keep scrolling", 15, Ui.MUTED, false);
        sub.setPadding(0, Ui.dp(2), 0, Ui.dp(24));
        col.addView(sub);

        final EditText email = Ui.field(act, "Email", false);
        email.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        final EditText user = Ui.field(act, "Username (3-20 letters, numbers, _ .)", false);
        final EditText pass = Ui.field(act, "Password", true);
        user.setVisibility(View.GONE);
        for (EditText e : new EditText[]{email, user, pass}) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
            lp.bottomMargin = Ui.dp(10);
            col.addView(e, lp);
        }
        final TextView err = Ui.text(act, "", 13, Ui.ERR, false);
        err.setPadding(Ui.dp(4), 0, Ui.dp(4), Ui.dp(8));
        col.addView(err);

        final TextView go = Ui.button(act, "Sign in", 0, null);
        final TextView toggle = Ui.button(act, "New here? Create an account", 2, null);
        col.addView(go, new LinearLayout.LayoutParams(-1, -2));
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(-1, -2);
        tlp.topMargin = Ui.dp(8);
        col.addView(toggle, tlp);

        toggle.setOnClickListener(v -> {
            signup = !signup;
            user.setVisibility(signup ? View.VISIBLE : View.GONE);
            go.setText(signup ? "Create account" : "Sign in");
            sub.setText(signup ? "Join Web Tok" : "Sign in to keep scrolling");
            toggle.setText(signup ? "Have an account? Sign in" : "New here? Create an account");
            err.setText(signup ? "Password needs 10+ characters with upper & lower case, a number and a symbol." : "");
        });
        go.setOnClickListener(v -> {
            final String em = email.getText().toString().trim(), pw = pass.getText().toString(), un = user.getText().toString().trim().toLowerCase();
            if (em.isEmpty() || pw.isEmpty() || (signup && un.isEmpty())) { err.setText("Fill in every field."); return; }
            go.setEnabled(false);
            go.setText("Please wait…");
            Ui.IO.execute(() -> {
                try {
                    if (signup) Api.signup(em, pw, un); else Api.login(em, pw);
                    post(done::ok);
                } catch (Exception e) {
                    final String m = e.getMessage();
                    post(() -> { err.setText(m); go.setEnabled(true); go.setText(signup ? "Create account" : "Sign in"); });
                }
            });
        });
    }
}
