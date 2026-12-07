package com.webtok.app;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;

/**
 * Material Design 3 / Material You tonal color system.
 * Uses Android 12+ wallpaper Dynamic Color tokens when available,
 * and falls back to the canonical M3 lavender/purple HCT tonal palette in Light & Dark modes.
 */
public final class M3Theme {
    public final boolean dark;
    public final int primary;
    public final int onPrimary;
    public final int primaryContainer;
    public final int onPrimaryContainer;
    public final int secondary;
    public final int secondaryContainer;
    public final int onSecondaryContainer;
    public final int tertiary;
    public final int tertiaryContainer;
    public final int onTertiaryContainer;
    public final int surface;
    public final int surfaceContainerLowest;
    public final int surfaceContainerLow;
    public final int surfaceContainer;
    public final int surfaceContainerHigh;
    public final int surfaceContainerHighest;
    public final int onSurface;
    public final int onSurfaceVariant;
    public final int outline;
    public final int outlineVariant;
    public final int error;
    public final int errorContainer;
    public final int onErrorContainer;

    private M3Theme(Context ctx) {
        int nightMask = ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        this.dark = (nightMask == Configuration.UI_MODE_NIGHT_YES);

        if (Build.VERSION.SDK_INT >= 31) {
            if (dark) {
                primary = sys(ctx, android.R.color.system_accent1_200, 0xFFD0BCFF);
                onPrimary = sys(ctx, android.R.color.system_accent1_800, 0xFF381E72);
                primaryContainer = sys(ctx, android.R.color.system_accent1_700, 0xFF4F378B);
                onPrimaryContainer = sys(ctx, android.R.color.system_accent1_100, 0xFFEADDFF);
                secondary = sys(ctx, android.R.color.system_accent2_200, 0xFFCCC2DC);
                secondaryContainer = sys(ctx, android.R.color.system_accent2_700, 0xFF4A4458);
                onSecondaryContainer = sys(ctx, android.R.color.system_accent2_100, 0xFFE8DEF8);
                tertiary = sys(ctx, android.R.color.system_accent3_200, 0xFFEFB8C8);
                tertiaryContainer = sys(ctx, android.R.color.system_accent3_700, 0xFF633B48);
                onTertiaryContainer = sys(ctx, android.R.color.system_accent3_100, 0xFFFFD8E4);
                surface = sys(ctx, android.R.color.system_neutral1_900, 0xFF141218);
                surfaceContainerLowest = 0xFF0F0D13;
                surfaceContainerLow = blend(surface, 0xFFFFFFFF, 0.05f);
                surfaceContainer = blend(surface, 0xFFFFFFFF, 0.08f);
                surfaceContainerHigh = blend(surface, 0xFFFFFFFF, 0.12f);
                surfaceContainerHighest = blend(surface, 0xFFFFFFFF, 0.16f);
                onSurface = sys(ctx, android.R.color.system_neutral1_100, 0xFFE6E0E9);
                onSurfaceVariant = sys(ctx, android.R.color.system_neutral2_200, 0xFFCAC4D0);
                outline = sys(ctx, android.R.color.system_neutral2_400, 0xFF938F99);
                outlineVariant = sys(ctx, android.R.color.system_neutral2_700, 0xFF49454F);
                error = 0xFFF2B8B5;
                errorContainer = 0xFF8C1D18;
                onErrorContainer = 0xFFF9DEDC;
            } else {
                primary = sys(ctx, android.R.color.system_accent1_600, 0xFF6750A4);
                onPrimary = 0xFFFFFFFF;
                primaryContainer = sys(ctx, android.R.color.system_accent1_100, 0xFFEADDFF);
                onPrimaryContainer = sys(ctx, android.R.color.system_accent1_900, 0xFF21005D);
                secondary = sys(ctx, android.R.color.system_accent2_600, 0xFF625B71);
                secondaryContainer = sys(ctx, android.R.color.system_accent2_100, 0xFFE8DEF8);
                onSecondaryContainer = sys(ctx, android.R.color.system_accent2_900, 0xFF1D192B);
                tertiary = sys(ctx, android.R.color.system_accent3_600, 0xFF7D5260);
                tertiaryContainer = sys(ctx, android.R.color.system_accent3_100, 0xFFFFD8E4);
                onTertiaryContainer = sys(ctx, android.R.color.system_accent3_900, 0xFF31111D);
                surface = sys(ctx, android.R.color.system_neutral1_10, 0xFFFEF7FF);
                surfaceContainerLowest = 0xFFFFFFFF;
                surfaceContainerLow = sys(ctx, android.R.color.system_neutral1_50, 0xFFF7F2FA);
                surfaceContainer = blend(surfaceContainerLow, primary, 0.04f);
                surfaceContainerHigh = blend(surfaceContainerLow, primary, 0.08f);
                surfaceContainerHighest = blend(surfaceContainerLow, primary, 0.12f);
                onSurface = sys(ctx, android.R.color.system_neutral1_900, 0xFF1D1B20);
                onSurfaceVariant = sys(ctx, android.R.color.system_neutral2_700, 0xFF49454F);
                outline = sys(ctx, android.R.color.system_neutral2_500, 0xFF79747E);
                outlineVariant = sys(ctx, android.R.color.system_neutral2_200, 0xFFCAC4D0);
                error = 0xFFB3261E;
                errorContainer = 0xFFF9DEDC;
                onErrorContainer = 0xFF410E0B;
            }
        } else if (dark) {
            primary = 0xFFD0BCFF;
            onPrimary = 0xFF381E72;
            primaryContainer = 0xFF4F378B;
            onPrimaryContainer = 0xFFEADDFF;
            secondary = 0xFFCCC2DC;
            secondaryContainer = 0xFF4A4458;
            onSecondaryContainer = 0xFFE8DEF8;
            tertiary = 0xFFEFB8C8;
            tertiaryContainer = 0xFF633B48;
            onTertiaryContainer = 0xFFFFD8E4;
            surface = 0xFF141218;
            surfaceContainerLowest = 0xFF0F0D13;
            surfaceContainerLow = 0xFF1D1B20;
            surfaceContainer = 0xFF211F26;
            surfaceContainerHigh = 0xFF2B2930;
            surfaceContainerHighest = 0xFF36343B;
            onSurface = 0xFFE6E0E9;
            onSurfaceVariant = 0xFFCAC4D0;
            outline = 0xFF938F99;
            outlineVariant = 0xFF49454F;
            error = 0xFFF2B8B5;
            errorContainer = 0xFF8C1D18;
            onErrorContainer = 0xFFF9DEDC;
        } else {
            primary = 0xFF6750A4;
            onPrimary = 0xFFFFFFFF;
            primaryContainer = 0xFFEADDFF;
            onPrimaryContainer = 0xFF21005D;
            secondary = 0xFF625B71;
            secondaryContainer = 0xFFE8DEF8;
            onSecondaryContainer = 0xFF1D192B;
            tertiary = 0xFF7D5260;
            tertiaryContainer = 0xFFFFD8E4;
            onTertiaryContainer = 0xFF31111D;
            surface = 0xFFFEF7FF;
            surfaceContainerLowest = 0xFFFFFFFF;
            surfaceContainerLow = 0xFFF7F2FA;
            surfaceContainer = 0xFFF3EDF7;
            surfaceContainerHigh = 0xFFECE6F0;
            surfaceContainerHighest = 0xFFE6E0E9;
            onSurface = 0xFF1D1B20;
            onSurfaceVariant = 0xFF49454F;
            outline = 0xFF79747E;
            outlineVariant = 0xFFCAC4D0;
            error = 0xFFB3261E;
            errorContainer = 0xFFF9DEDC;
            onErrorContainer = 0xFF410E0B;
        }
    }

    public static M3Theme of(Context ctx) {
        return new M3Theme(ctx);
    }

    private static int sys(Context ctx, int resId, int fallback) {
        try { return ctx.getColor(resId); } catch (Exception e) { return fallback; }
    }

    private static int blend(int a, int b, float ratio) {
        float inv = 1f - ratio;
        int r = Math.round(Color.red(a) * inv + Color.red(b) * ratio);
        int g = Math.round(Color.green(a) * inv + Color.green(b) * ratio);
        int bl = Math.round(Color.blue(a) * inv + Color.blue(b) * ratio);
        return Color.rgb(r, g, bl);
    }
}
