package com.webtok.app;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;

public class AuthView extends ScrollView {
    private boolean signupMode = false;
    private boolean showPass = false;
    private EditText userField, emailField, passField;
    private TextView eyeBtn, statusTxt, titleTxt, subTxt;
    private View userWrap;
    private View tabLogin, tabSignup, submitBtn;
    private final Runnable onAuthed;

    public AuthView(Context c, Runnable onAuthed) {
        super(c);
        this.onAuthed = onAuthed;
        setFillViewport(true);
        setBackgroundColor(Ui.BG);

        LinearLayout root = new LinearLayout(c);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(Ui.dp(20), Ui.dp(32), Ui.dp(20), Ui.dp(32));

        // M3 Expressive Card
        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(Ui.card(Ui.CONT, 28));
        card.setPadding(Ui.dp(24), Ui.dp(28), Ui.dp(24), Ui.dp(24));

        // Header badge + title
        LinearLayout hdr = new LinearLayout(c);
        hdr.setOrientation(LinearLayout.HORIZONTAL);
        hdr.setGravity(Gravity.CENTER_VERTICAL);
        TextView badge = Ui.icon(c, "play_circle", 28, Ui.ON_PCONT);
        badge.setBackground(Ui.round(Ui.PCONT, 16));
        badge.setPadding(Ui.dp(10), Ui.dp(10), Ui.dp(10), Ui.dp(10));
        hdr.addView(badge);

        LinearLayout titles = new LinearLayout(c);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.setPadding(Ui.dp(14), 0, 0, 0);
        titleTxt = Ui.text(c, "Web Tok", 24, Ui.TEXT, true);
        subTxt = Ui.text(c, "Sign in to watch, create, and connect", 13, Ui.MUTED, false);
        titles.addView(titleTxt);
        titles.addView(subTxt);
        hdr.addView(titles);
        card.addView(hdr);

        View sp1 = new View(c);
        card.addView(sp1, new LinearLayout.LayoutParams(1, Ui.dp(20)));

        // Segmented mode toggle
        LinearLayout seg = new LinearLayout(c);
        seg.setOrientation(LinearLayout.HORIZONTAL);
        seg.setBackground(Ui.round(Ui.HIGH, 999));
        seg.setPadding(Ui.dp(4), Ui.dp(4), Ui.dp(4), Ui.dp(4));
        tabLogin = Ui.pillButton(c, "login", "Sign In", 1, v -> setMode(false));
        tabSignup = Ui.pillButton(c, "person_add", "Create Account", 2, v -> setMode(true));
        LinearLayout.LayoutParams lpSeg = new LinearLayout.LayoutParams(0, Ui.dp(42), 1);
        seg.addView(tabLogin, lpSeg);
        seg.addView(tabSignup, new LinearLayout.LayoutParams(0, Ui.dp(42), 1));
        card.addView(seg);

        // Username field (signup only)
        LinearLayout uWrap = new LinearLayout(c);
        uWrap.setOrientation(LinearLayout.VERTICAL);
        uWrap.setPadding(0, Ui.dp(16), 0, 0);
        userField = Ui.field(c, "Username (e.g. alex)", false);
        uWrap.addView(userField);
        uWrap.setVisibility(View.GONE);
        userWrap = uWrap;
        card.addView(uWrap);

        // Email field
        View sp2 = new View(c);
        card.addView(sp2, new LinearLayout.LayoutParams(1, Ui.dp(14)));
        emailField = Ui.field(c, "Email address", false);
        emailField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        card.addView(emailField);

        // Password field + Show/Hide toggle
        View sp3 = new View(c);
        card.addView(sp3, new LinearLayout.LayoutParams(1, Ui.dp(14)));
        FrameLayout passWrap = new FrameLayout(c);
        passField = Ui.field(c, "Password", true);
        passField.setPadding(Ui.dp(16), Ui.dp(12), Ui.dp(50), Ui.dp(12));
        passWrap.addView(passField, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT));

        eyeBtn = Ui.icon(c, "visibility", 22, Ui.MUTED);
        eyeBtn.setBackground(Ui.ripple(Color.TRANSPARENT, Ui.PCONT, 999, false));
        eyeBtn.setPadding(Ui.dp(10), Ui.dp(10), Ui.dp(10), Ui.dp(10));
        eyeBtn.setContentDescription("Show password");
        eyeBtn.setOnClickListener(v -> togglePassword());
        FrameLayout.LayoutParams lpEye = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.END | Gravity.CENTER_VERTICAL);
        lpEye.rightMargin = Ui.dp(4);
        passWrap.addView(eyeBtn, lpEye);
        card.addView(passWrap);

        statusTxt = Ui.text(c, "", 13, Ui.ERR, false);
        statusTxt.setPadding(Ui.dp(4), Ui.dp(10), Ui.dp(4), 0);
        statusTxt.setVisibility(View.GONE);
        card.addView(statusTxt);

        View sp4 = new View(c);
        card.addView(sp4, new LinearLayout.LayoutParams(1, Ui.dp(20)));
        submitBtn = Ui.pillButton(c, "arrow_forward", "Sign In", 0, v -> submit());
        card.addView(submitBtn, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, Ui.dp(48)));

        LinearLayout.LayoutParams lpCard = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        root.addView(card, lpCard);
        addView(root);
        updateTabs();
    }

    private void togglePassword() {
        showPass = !showPass;
        int sel = passField.getSelectionEnd();
        Typeface tf = passField.getTypeface();
        passField.setInputType(InputType.TYPE_CLASS_TEXT |
            (showPass ? InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                      : InputType.TYPE_TEXT_VARIATION_PASSWORD));
        passField.setTypeface(tf);
        if (sel >= 0) passField.setSelection(Math.min(sel, passField.getText().length()));
        eyeBtn.setText(showPass ? "visibility_off" : "visibility");
        eyeBtn.setTextColor(showPass ? Ui.PRIMARY : Ui.MUTED);
        eyeBtn.setContentDescription(showPass ? "Hide password" : "Show password");
    }

    private void setMode(boolean signup) {
        signupMode = signup;
        userWrap.setVisibility(signup ? View.VISIBLE : View.GONE);
        statusTxt.setVisibility(View.GONE);
        subTxt.setText(signup ? "Create your Web Tok profile" : "Sign in to watch, create, and connect");
        setPillText(submitBtn, signup ? "Create Account" : "Sign In");
        updateTabs();
    }

    private void setPillText(View pill, String text) {
        if (pill instanceof LinearLayout) {
            LinearLayout ll = (LinearLayout) pill;
            if (ll.getChildCount() > 1 && ll.getChildAt(1) instanceof TextView) {
                ((TextView) ll.getChildAt(1)).setText(text);
            }
        }
    }

    private void setPillColors(View pill, int bg, int fg) {
        pill.setBackground(Ui.ripple(bg, Ui.PRIMARY, 999, false));
        if (pill instanceof LinearLayout) {
            LinearLayout ll = (LinearLayout) pill;
            for (int i = 0; i < ll.getChildCount(); i++) {
                if (ll.getChildAt(i) instanceof TextView) ((TextView) ll.getChildAt(i)).setTextColor(fg);
            }
        }
    }

    private void updateTabs() {
        setPillColors(tabLogin, !signupMode ? Ui.PCONT : Color.TRANSPARENT, !signupMode ? Ui.ON_PCONT : Ui.MUTED);
        setPillColors(tabSignup, signupMode ? Ui.PCONT : Color.TRANSPARENT, signupMode ? Ui.ON_PCONT : Ui.MUTED);
    }

    private void submit() {
        String email = emailField.getText().toString().trim();
        String pass = passField.getText().toString();
        String user = userField.getText().toString().trim();
        if (email.isEmpty() || pass.isEmpty() || (signupMode && user.isEmpty())) {
            showErr("Please fill in all fields.");
            return;
        }
        statusTxt.setVisibility(View.GONE);
        submitBtn.setEnabled(false);
        setPillText(submitBtn, signupMode ? "Creating account..." : "Signing in...");
        new Thread(() -> {
            try {
                if (signupMode) Api.signup(email, pass, user); else Api.login(email, pass);
                Ui.syncThemeFromServer(getContext(), () -> ((Activity) getContext()).runOnUiThread(onAuthed));
            } catch (Exception e) {
                postErr("Connection failed: " + e.getMessage());
            }
        }).start();
    }

    private void showErr(String msg) {
        statusTxt.setText(msg);
        statusTxt.setVisibility(View.VISIBLE);
    }

    private void postErr(String msg) {
        post(() -> {
            submitBtn.setEnabled(true);
            setPillText(submitBtn, signupMode ? "Create Account" : "Sign In");
            showErr(msg);
        });
    }
}
