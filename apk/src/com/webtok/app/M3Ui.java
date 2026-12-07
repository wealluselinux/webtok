package com.webtok.app;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Material Design 3 component builders using the bundled Material Symbols Rounded font,
 * tonal surface cards, pill buttons (9999dp), squircle icon containers, and M3 ripples.
 */
public final class M3Ui {
    private static Typeface msFont;

    public static Typeface materialSymbols(Context ctx) {
        if (msFont == null) {
            try {
                msFont = Typeface.createFromAsset(ctx.getAssets(), "fonts/material-symbols-rounded.ttf");
            } catch (Exception e) {
                msFont = Typeface.DEFAULT;
            }
        }
        return msFont;
    }

    public static TextView icon(Context ctx, String ligature, int sizeSp, int color) {
        TextView tv = new TextView(ctx);
        tv.setTypeface(materialSymbols(ctx));
        tv.setText(ligature);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        tv.setTextColor(color);
        tv.setGravity(Gravity.CENTER);
        tv.setIncludeFontPadding(false);
        return tv;
    }

    public static int dp(Context ctx, int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, ctx.getResources().getDisplayMetrics()
        ));
    }

    public static GradientDrawable roundBg(Context ctx, int color, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(ctx, radiusDp));
        return d;
    }

    public static GradientDrawable strokeRoundBg(Context ctx, int fill, int strokeColor, int strokeDp, int radiusDp) {
        GradientDrawable d = roundBg(ctx, fill, radiusDp);
        d.setStroke(dp(ctx, strokeDp), strokeColor);
        return d;
    }

    public static RippleDrawable rippleBg(Context ctx, int fillColor, int rippleColor, int radiusDp) {
        GradientDrawable shape = roundBg(ctx, fillColor, radiusDp);
        int masked = (rippleColor & 0x00FFFFFF) | 0x26000000;
        return new RippleDrawable(ColorStateList.valueOf(masked), shape, roundBg(ctx, 0xFFFFFFFF, radiusDp));
    }

    public static Button filledButton(Context ctx, M3Theme t, String label) {
        return makePillButton(ctx, label, t.primary, t.onPrimary, 0);
    }

    public static Button tonalButton(Context ctx, M3Theme t, String label) {
        return makePillButton(ctx, label, t.secondaryContainer, t.onSecondaryContainer, 0);
    }

    public static Button outlinedButton(Context ctx, M3Theme t, String label) {
        return makePillButton(ctx, label, 0x00000000, t.primary, t.outline);
    }

    private static Button makePillButton(Context ctx, String label, int bg, int fg, int stroke) {
        Button b = new Button(ctx);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        b.setMinHeight(dp(ctx, 48));
        b.setMinimumHeight(dp(ctx, 48));
        b.setPadding(dp(ctx, 22), dp(ctx, 10), dp(ctx, 22), dp(ctx, 10));
        b.setStateListAnimator(null);
        GradientDrawable shape = roundBg(ctx, bg, 999);
        if (stroke != 0) shape.setStroke(dp(ctx, 1), stroke);
        int masked = (fg & 0x00FFFFFF) | 0x24000000;
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(masked), shape, roundBg(ctx, 0xFFFFFFFF, 999)));
        return b;
    }

    public static LinearLayout railFab(Context ctx, int bg, int fg, String iconName, String subLabel) {
        LinearLayout wrap = new LinearLayout(ctx);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setGravity(Gravity.CENTER_HORIZONTAL);
        wrap.setPadding(0, dp(ctx, 4), 0, dp(ctx, 4));

        TextView ic = icon(ctx, iconName, 24, fg);
        ic.setBackground(rippleBg(ctx, bg, fg, 18));
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(dp(ctx, 48), dp(ctx, 48));
        wrap.addView(ic, ilp);

        if (subLabel != null && !subLabel.isEmpty()) {
            TextView tv = new TextView(ctx);
            tv.setText(subLabel);
            tv.setTextColor(0xFFFFFFFF);
            tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            tv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
            tv.setShadowLayer(4f, 0f, 1f, 0xCC000000);
            tv.setGravity(Gravity.CENTER);
            tv.setPadding(0, dp(ctx, 3), 0, 0);
            wrap.addView(tv);
        }
        return wrap;
    }

    public static EditText textField(Context ctx, M3Theme t, String hint) {
        EditText et = new EditText(ctx);
        et.setHint(hint);
        et.setHintTextColor(t.onSurfaceVariant);
        et.setTextColor(t.onSurface);
        et.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        et.setMinHeight(dp(ctx, 50));
        et.setPadding(dp(ctx, 16), dp(ctx, 12), dp(ctx, 16), dp(ctx, 12));
        et.setBackground(roundBg(ctx, t.surfaceContainerHighest, 16));
        return et;
    }

    public static LinearLayout card(Context ctx, M3Theme t, int radiusDp, int padDp) {
        LinearLayout ll = new LinearLayout(ctx);
        ll.setOrientation(LinearLayout.VERTICAL);
        ll.setBackground(roundBg(ctx, t.surfaceContainer, radiusDp));
        int p = dp(ctx, padDp);
        ll.setPadding(p, p, p, p);
        return ll;
    }

    public static TextView headline(Context ctx, M3Theme t, String text) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextColor(t.onSurface);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        tv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return tv;
    }

    public static TextView title(Context ctx, M3Theme t, String text) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextColor(t.onSurface);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        tv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return tv;
    }

    public static TextView body(Context ctx, M3Theme t, String text, boolean muted) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextColor(muted ? t.onSurfaceVariant : t.onSurface);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        return tv;
    }

    public static TextView pillBadge(Context ctx, M3Theme t, String text) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextColor(t.onSecondaryContainer);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        tv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(dp(ctx, 12), dp(ctx, 5), dp(ctx, 12), dp(ctx, 5));
        tv.setBackground(roundBg(ctx, t.secondaryContainer, 999));
        return tv;
    }
}
