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
 * Material Design 3 component builders:
 * - Tonal surface cards (28dp extra-large / 16dp large)
 * - Pill buttons (9999dp radius, >= 48dp touch targets, Sentence case)
 * - M3 Ripple state layers
 */
public final class M3Ui {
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

    public static RippleDrawable rippleBg(Context ctx, int fillColor, int rippleColor, int radiusDp) {
        GradientDrawable shape = roundBg(ctx, fillColor, radiusDp);
        int masked = (rippleColor & 0x00FFFFFF) | 0x26000000;
        return new RippleDrawable(ColorStateList.valueOf(masked), shape, shape);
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
        b.setAllCaps(false); // M3: Sentence case labels, never ALL CAPS
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        b.setMinHeight(dp(ctx, 48)); // M3: 48dp minimum touch target
        b.setMinimumHeight(dp(ctx, 48));
        b.setPadding(dp(ctx, 20), dp(ctx, 10), dp(ctx, 20), dp(ctx, 10));
        b.setStateListAnimator(null);
        GradientDrawable shape = roundBg(ctx, bg, 999);
        if (stroke != 0) shape.setStroke(dp(ctx, 1), stroke);
        int masked = (fg & 0x00FFFFFF) | 0x22000000;
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(masked), shape, roundBg(ctx, 0xFFFFFFFF, 999)));
        return b;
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
