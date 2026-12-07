package com.webtok.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Web Tok Native Material You (M3) Android App (v4.1.0)
 * Uses bundled Material Symbols Rounded icons, Android 12+ Dynamic Color,
 * full-bleed WebTok-style For You feed with vertical action rail & swipe navigation,
 * Servers, Multiplayer Games, Messages, and Profile.
 */
public class MainActivity extends Activity {
    private M3Theme theme;
    private ApiClient api;
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final Handler main = new Handler(Looper.getMainLooper());

    private FrameLayout contentHost;
    private LinearLayout topBar;
    private TextView topBarTitle;
    private TextView topBarIcon;
    private Button topActionBtn;
    private int currentTab = 0;
    private boolean inEmbeddedWeb = false;

    private final List<TextView> navPills = new ArrayList<>();
    private final List<TextView> navLabels = new ArrayList<>();

    // Feed state
    private final List<JSONObject> feedPosts = new ArrayList<>();
    private final Map<String, JSONObject> profileMap = new HashMap<>();
    private final Map<String, Integer> likeCounts = new HashMap<>();
    private final Set<String> likedByMe = new HashSet<>();
    private int feedIndex = 0;
    private boolean feedMuted = false;
    private MediaPlayer activeMediaPlayer = null;
    private float touchStartY = 0f;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        theme = M3Theme.of(this);
        api = new ApiClient(this);

        Window win = getWindow();
        win.setStatusBarColor(theme.surface);
        win.setNavigationBarColor(theme.surfaceContainer);

        if (!api.isSignedIn()) {
            showAuthScreen();
        } else {
            showMainApp();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        activeMediaPlayer = null;
        io.shutdownNow();
    }

    private JSONArray orderDesc(String col) throws Exception {
        return new JSONArray().put(new JSONObject().put("c", col).put("asc", false));
    }

    /* ==================== M3 AUTH SCREEN ==================== */
    private void showAuthScreen() {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(theme.surface);
        sv.setFillViewport(true);

        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setGravity(Gravity.CENTER);
        int p = M3Ui.dp(this, 24);
        wrap.setPadding(p, p, p, p);

        LinearLayout card = M3Ui.card(this, theme, 28, 24);

        LinearLayout brandRow = new LinearLayout(this);
        brandRow.setOrientation(LinearLayout.HORIZONTAL);
        brandRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView logoIc = M3Ui.icon(this, "play_circle", 34, theme.onPrimaryContainer);
        logoIc.setBackground(M3Ui.roundBg(this, theme.primaryContainer, 16));
        brandRow.addView(logoIc, new LinearLayout.LayoutParams(M3Ui.dp(this, 52), M3Ui.dp(this, 52)));
        LinearLayout brandTxt = new LinearLayout(this);
        brandTxt.setOrientation(LinearLayout.VERTICAL);
        brandTxt.setPadding(M3Ui.dp(this, 12), 0, 0, 0);
        brandTxt.addView(M3Ui.headline(this, theme, "Web Tok"));
        brandTxt.addView(M3Ui.body(this, theme, "Short videos. Big vibes.", true));
        brandRow.addView(brandTxt);

        LinearLayout.LayoutParams brlp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        brlp.bottomMargin = M3Ui.dp(this, 20);
        card.addView(brandRow, brlp);

        EditText emailIn = M3Ui.textField(this, theme, "Email");
        emailIn.setInputType(InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        LinearLayout.LayoutParams flp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        flp.bottomMargin = M3Ui.dp(this, 12);
        card.addView(emailIn, flp);

        EditText passIn = M3Ui.textField(this, theme, "Password");
        passIn.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        card.addView(passIn, flp);

        TextView errTv = M3Ui.body(this, theme, "", false);
        errTv.setTextColor(theme.error);
        errTv.setPadding(0, M3Ui.dp(this, 2), 0, M3Ui.dp(this, 10));
        card.addView(errTv);

        Button signInBtn = M3Ui.filledButton(this, theme, "Sign in");
        signInBtn.setOnClickListener(v -> {
            String em = emailIn.getText().toString().trim();
            String pw = passIn.getText().toString();
            if (em.isEmpty() || pw.isEmpty()) { errTv.setText("Enter your email and password."); return; }
            signInBtn.setEnabled(false);
            signInBtn.setText("Signing in…");
            errTv.setText("");
            io.execute(() -> {
                try {
                    JSONObject body = new JSONObject().put("email", em).put("password", pw);
                    JSONObject res = api.request("POST", "/api/auth/login", body);
                    JSONObject data = res.optJSONObject("data");
                    JSONObject sess = data != null ? data.optJSONObject("session") : null;
                    if (sess != null && !sess.optString("access_token", "").isEmpty()) {
                        api.saveSession(sess);
                        main.post(this::showMainApp);
                    } else {
                        JSONObject err = res.optJSONObject("error");
                        String msg = err != null ? err.optString("message", "Sign in failed.") : "Sign in failed.";
                        main.post(() -> {
                            errTv.setText(msg);
                            signInBtn.setEnabled(true);
                            signInBtn.setText("Sign in");
                        });
                    }
                } catch (Exception ex) {
                    main.post(() -> {
                        errTv.setText("Network error: " + ex.getMessage());
                        signInBtn.setEnabled(true);
                        signInBtn.setText("Sign in");
                    });
                }
            });
        });
        card.addView(signInBtn, flp);

        Button webSignUp = M3Ui.tonalButton(this, theme, "Create account on web");
        webSignUp.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(ApiClient.BASE_URL + "/login"))));
        card.addView(webSignUp);

        wrap.addView(card);
        sv.addView(wrap);
        setContentView(sv);
    }

    /* ==================== M3 MAIN SHELL & NAVIGATION BAR ==================== */
    private void showMainApp() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(theme.surface);

        // M3 Top App Bar (64dp)
        topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(theme.surface);
        topBar.setMinimumHeight(M3Ui.dp(this, 60));
        topBar.setPadding(M3Ui.dp(this, 18), M3Ui.dp(this, 8), M3Ui.dp(this, 14), M3Ui.dp(this, 8));

        topBarIcon = M3Ui.icon(this, "auto_awesome", 24, theme.primary);
        topBarIcon.setPadding(0, 0, M3Ui.dp(this, 10), 0);
        topBar.addView(topBarIcon);

        topBarTitle = M3Ui.headline(this, theme, "For You");
        topBarTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        topBar.addView(topBarTitle, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        topActionBtn = M3Ui.tonalButton(this, theme, "Web view");
        topActionBtn.setMinHeight(M3Ui.dp(this, 40));
        topActionBtn.setMinimumHeight(M3Ui.dp(this, 40));
        topActionBtn.setPadding(M3Ui.dp(this, 16), M3Ui.dp(this, 6), M3Ui.dp(this, 16), M3Ui.dp(this, 6));
        topActionBtn.setOnClickListener(v -> {
            if (inEmbeddedWeb) {
                inEmbeddedWeb = false;
                selectTab(currentTab);
            } else {
                openEmbeddedWeb(ApiClient.BASE_URL + "/scroll", "Web Tok");
            }
        });
        topBar.addView(topActionBtn);
        root.addView(topBar);

        contentHost = new FrameLayout(this);
        contentHost.setBackgroundColor(theme.surface);
        root.addView(contentHost, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        // Hairline divider above M3 Navigation Bar
        View div = new View(this);
        div.setBackgroundColor(theme.outlineVariant);
        root.addView(div, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, M3Ui.dp(this, 1)));

        // M3 Navigation Bar with 64dp x 32dp pill active indicator & Material Symbols Rounded
        LinearLayout navBar = new LinearLayout(this);
        navBar.setOrientation(LinearLayout.HORIZONTAL);
        navBar.setBackgroundColor(theme.surfaceContainer);
        navBar.setPadding(M3Ui.dp(this, 4), M3Ui.dp(this, 8), M3Ui.dp(this, 4), M3Ui.dp(this, 10));
        navPills.clear();
        navLabels.clear();

        String[][] tabs = {
            {"auto_awesome", "For You"},
            {"hub", "Servers"},
            {"sports_esports", "Games"},
            {"chat_bubble", "Messages"},
            {"account_circle", "Profile"}
        };
        for (int i = 0; i < tabs.length; i++) {
            final int idx = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setMinimumHeight(M3Ui.dp(this, 56));
            item.setOnClickListener(v -> selectTab(idx));

            TextView pill = M3Ui.icon(this, tabs[i][0], 22, theme.onSurfaceVariant);
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(M3Ui.dp(this, 64), M3Ui.dp(this, 32));
            item.addView(pill, plp);

            TextView lbl = new TextView(this);
            lbl.setText(tabs[i][1]);
            lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            lbl.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
            lbl.setGravity(Gravity.CENTER);
            lbl.setPadding(0, M3Ui.dp(this, 4), 0, 0);
            item.addView(lbl);

            navPills.add(pill);
            navLabels.add(lbl);
            navBar.addView(item, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        }
        root.addView(navBar);
        setContentView(root);
        selectTab(0);
    }

    private void selectTab(int idx) {
        currentTab = idx;
        inEmbeddedWeb = false;
        activeMediaPlayer = null;
        topActionBtn.setText("Web view");
        String[] tabIcons = {"auto_awesome", "hub", "sports_esports", "chat_bubble", "account_circle"};
        String[] tabTitles = {"For You", "Servers", "Multiplayer Games", "Messages", "Profile"};
        topBarIcon.setText(tabIcons[idx]);
        topBarTitle.setText(tabTitles[idx]);

        for (int i = 0; i < navPills.size(); i++) {
            boolean act = (i == idx);
            TextView pill = navPills.get(i);
            pill.setBackground(act ? M3Ui.roundBg(this, theme.secondaryContainer, 999) : null);
            pill.setTextColor(act ? theme.onSecondaryContainer : theme.onSurfaceVariant);
            TextView lbl = navLabels.get(i);
            lbl.setTextColor(act ? theme.onSurface : theme.onSurfaceVariant);
            lbl.setTypeface(Typeface.create("sans-serif-medium", act ? Typeface.BOLD : Typeface.NORMAL));
        }
        if (idx == 0) loadFeedTab();
        else if (idx == 1) loadServersTab();
        else if (idx == 2) loadGamesTab();
        else if (idx == 3) loadMessagesTab();
        else loadProfileTab();
    }

    /* ==================== TAB 0: WEBTOK-STYLE FULL-BLEED FOR YOU FEED ==================== */
    private void loadFeedTab() {
        showLoading("Loading For You feed…");
        io.execute(() -> {
            try {
                JSONObject q = new JSONObject()
                    .put("table", "videos")
                    .put("op", "select")
                    .put("columns", "id,user_id,title,description,video_url,hashtags,media_type,photos,created_at")
                    .put("filters", new JSONArray())
                    .put("ors", new JSONArray())
                    .put("order", orderDesc("created_at"))
                    .put("limit", 30);
                JSONObject res = api.request("POST", "/api/db", q);
                JSONArray arr = res.optJSONArray("data");
                if (arr == null) {
                    JSONObject err = res.optJSONObject("error");
                    throw new Exception(err != null ? err.optString("message", "Server error") : "Empty response");
                }
                feedPosts.clear();
                Set<String> uids = new HashSet<>();
                Set<String> vids = new HashSet<>();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject v = arr.getJSONObject(i);
                    feedPosts.add(v);
                    uids.add(v.optString("user_id"));
                    vids.add(v.optString("id"));
                }

                // Fetch author profiles & likes in parallel-ish sequence
                profileMap.clear();
                if (!uids.isEmpty()) {
                    JSONArray uidArr = new JSONArray();
                    for (String u : uids) uidArr.put(u);
                    JSONObject pq = new JSONObject()
                        .put("table", "profiles")
                        .put("op", "select")
                        .put("columns", "id,username,display_name,avatar_url")
                        .put("filters", new JSONArray().put(new JSONObject().put("c", "id").put("o", "in").put("v", uidArr)));
                    JSONArray pArr = api.request("POST", "/api/db", pq).optJSONArray("data");
                    if (pArr != null) {
                        for (int i = 0; i < pArr.length(); i++) {
                            JSONObject p = pArr.getJSONObject(i);
                            profileMap.put(p.optString("id"), p);
                        }
                    }
                }

                likeCounts.clear();
                likedByMe.clear();
                if (!vids.isEmpty()) {
                    JSONArray vidArr = new JSONArray();
                    for (String vid : vids) vidArr.put(vid);
                    JSONObject lq = new JSONObject()
                        .put("table", "likes")
                        .put("op", "select")
                        .put("columns", "video_id,user_id")
                        .put("filters", new JSONArray().put(new JSONObject().put("c", "video_id").put("o", "in").put("v", vidArr)));
                    JSONArray lArr = api.request("POST", "/api/db", lq).optJSONArray("data");
                    if (lArr != null) {
                        for (int i = 0; i < lArr.length(); i++) {
                            JSONObject l = lArr.getJSONObject(i);
                            String vid = l.optString("video_id");
                            likeCounts.put(vid, (likeCounts.containsKey(vid) ? likeCounts.get(vid) : 0) + 1);
                            if (api.getUserId().equals(l.optString("user_id"))) likedByMe.add(vid);
                        }
                    }
                }

                feedIndex = 0;
                main.post(this::renderFeedSlide);
            } catch (Exception e) {
                main.post(() -> showErrorCard("Could not load feed: " + e.getMessage(), this::loadFeedTab));
            }
        });
    }

    @SuppressLint("ClickableViewAccessibility")
    private void renderFeedSlide() {
        activeMediaPlayer = null;
        contentHost.removeAllViews();
        if (feedPosts.isEmpty()) {
            showErrorCard("No videos posted yet.", this::loadFeedTab);
            return;
        }
        JSONObject post = feedPosts.get(feedIndex % feedPosts.size());
        String vid = post.optString("id");
        String authorId = post.optString("user_id");
        JSONObject prof = profileMap.get(authorId);
        String username = prof != null ? prof.optString("username", "user") : "user";
        String dispName = prof != null ? prof.optString("display_name", username) : username;
        String title = post.optString("title", "Web Tok");
        String desc = post.optString("description", "");
        String url = post.optString("video_url", "");
        if (url.startsWith("/")) url = ApiClient.BASE_URL + url;
        boolean isPhoto = "photo".equals(post.optString("media_type", "video"))
            || url.toLowerCase().matches(".*\\.(jpg|jpeg|png|webp|gif)(\\?.*)?$");

        FrameLayout stage = new FrameLayout(this);
        stage.setBackgroundColor(0xFF0A0810);

        // Vertical swipe gesture to scroll between videos like WebTok / TikTok
        stage.setOnTouchListener((v, ev) -> {
            if (ev.getAction() == MotionEvent.ACTION_DOWN) {
                touchStartY = ev.getY();
            } else if (ev.getAction() == MotionEvent.ACTION_UP) {
                float dy = ev.getY() - touchStartY;
                if (dy < -110) {
                    feedIndex = (feedIndex + 1) % feedPosts.size();
                    renderFeedSlide();
                    return true;
                } else if (dy > 110) {
                    feedIndex = (feedIndex - 1 + feedPosts.size()) % feedPosts.size();
                    renderFeedSlide();
                    return true;
                }
            }
            return false;
        });

        if (isPhoto) {
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            stage.addView(iv, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            final String imgUrl = url;
            io.execute(() -> {
                try (InputStream is = new URL(imgUrl).openStream()) {
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null) main.post(() -> iv.setImageBitmap(bmp));
                } catch (Exception ignored) {}
            });
        } else {
            VideoView vv = new VideoView(this);
            FrameLayout.LayoutParams vlp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT, Gravity.CENTER
            );
            vv.setVideoURI(Uri.parse(url));
            vv.setOnPreparedListener(mp -> {
                activeMediaPlayer = mp;
                mp.setLooping(true);
                float vol = feedMuted ? 0f : 1f;
                mp.setVolume(vol, vol);
                vv.start();
            });
            vv.setOnErrorListener((mp, what, extra) -> {
                Toast.makeText(this, "Could not play this video", Toast.LENGTH_SHORT).show();
                return true;
            });
            vv.setOnClickListener(v -> { if (vv.isPlaying()) vv.pause(); else vv.start(); });
            stage.addView(vv, vlp);
        }

        // Bottom dark scrim gradient (just like WebTok web .cap)
        View scrim = new View(this);
        scrim.setBackground(new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{0x00000000, 0xCC141218}
        ));
        FrameLayout.LayoutParams sclp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, M3Ui.dp(this, 210), Gravity.BOTTOM
        );
        stage.addView(scrim, sclp);

        // Bottom-left caption overlay (@username, title, description, #hashtags)
        LinearLayout cap = new LinearLayout(this);
        cap.setOrientation(LinearLayout.VERTICAL);
        cap.setPadding(M3Ui.dp(this, 16), 0, M3Ui.dp(this, 82), M3Ui.dp(this, 18));

        TextView userTv = new TextView(this);
        userTv.setText("@" + username);
        userTv.setTextColor(0xFFEADDFF);
        userTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        userTv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        cap.addView(userTv);

        TextView titleTv = new TextView(this);
        titleTv.setText(title);
        titleTv.setTextColor(Color.WHITE);
        titleTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        titleTv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        titleTv.setPadding(0, M3Ui.dp(this, 2), 0, 0);
        cap.addView(titleTv);

        if (!desc.isEmpty()) {
            TextView descTv = new TextView(this);
            descTv.setText(desc);
            descTv.setTextColor(0xFFE6E0E9);
            descTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            descTv.setMaxLines(2);
            descTv.setPadding(0, M3Ui.dp(this, 3), 0, 0);
            cap.addView(descTv);
        }

        JSONArray tags = post.optJSONArray("hashtags");
        if (tags != null && tags.length() > 0) {
            StringBuilder tagStr = new StringBuilder();
            for (int i = 0; i < Math.min(4, tags.length()); i++) {
                String t = tags.optString(i, "").replace("#", "");
                if (!t.isEmpty()) tagStr.append("#").append(t).append("  ");
            }
            if (tagStr.length() > 0) {
                TextView tagTv = new TextView(this);
                tagTv.setText(tagStr.toString().trim());
                tagTv.setTextColor(theme.primary);
                tagTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                tagTv.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
                tagTv.setPadding(0, M3Ui.dp(this, 5), 0, 0);
                cap.addView(tagTv);
            }
        }
        stage.addView(cap, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM
        ));

        // Right-side vertical M3 floating Action Rail (just like WebTok web .rail!)
        LinearLayout rail = new LinearLayout(this);
        rail.setOrientation(LinearLayout.VERTICAL);
        rail.setGravity(Gravity.CENTER_HORIZONTAL);
        rail.setPadding(0, 0, M3Ui.dp(this, 12), M3Ui.dp(this, 18));

        // Author initial badge
        TextView av = new TextView(this);
        av.setText(dispName.isEmpty() ? "U" : dispName.substring(0, 1).toUpperCase());
        av.setTextColor(theme.onPrimaryContainer);
        av.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        av.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        av.setGravity(Gravity.CENTER);
        av.setBackground(M3Ui.strokeRoundBg(this, theme.primaryContainer, Color.WHITE, 2, 18));
        LinearLayout.LayoutParams avlp = new LinearLayout.LayoutParams(M3Ui.dp(this, 48), M3Ui.dp(this, 48));
        avlp.bottomMargin = M3Ui.dp(this, 8);
        rail.addView(av, avlp);

        // Like FAB
        boolean isLiked = likedByMe.contains(vid);
        int lCount = likeCounts.containsKey(vid) ? likeCounts.get(vid) : 0;
        LinearLayout likeFab = M3Ui.railFab(this, isLiked ? theme.primary : 0xB8211F26, isLiked ? theme.onPrimary : Color.WHITE, "favorite", String.valueOf(lCount));
        likeFab.setOnClickListener(v -> {
            boolean was = likedByMe.contains(vid);
            if (was) {
                likedByMe.remove(vid);
                likeCounts.put(vid, Math.max(0, (likeCounts.containsKey(vid) ? likeCounts.get(vid) : 1) - 1));
            } else {
                likedByMe.add(vid);
                likeCounts.put(vid, (likeCounts.containsKey(vid) ? likeCounts.get(vid) : 0) + 1);
            }
            renderFeedSlide();
            io.execute(() -> {
                try {
                    if (was) {
                        JSONArray fs = new JSONArray()
                            .put(new JSONObject().put("c", "video_id").put("o", "eq").put("v", vid))
                            .put(new JSONObject().put("c", "user_id").put("o", "eq").put("v", api.getUserId()));
                        api.request("POST", "/api/db", new JSONObject().put("table", "likes").put("op", "delete").put("filters", fs));
                    } else {
                        api.request("POST", "/api/db", new JSONObject().put("table", "likes").put("op", "insert")
                            .put("data", new JSONObject().put("video_id", vid).put("user_id", api.getUserId())));
                    }
                } catch (Exception ignored) {}
            });
        });
        rail.addView(likeFab);

        // Mute / Unmute FAB
        LinearLayout muteFab = M3Ui.railFab(this, 0xB8211F26, Color.WHITE, feedMuted ? "volume_off" : "volume_up", feedMuted ? "Muted" : "Sound");
        muteFab.setOnClickListener(v -> {
            feedMuted = !feedMuted;
            if (activeMediaPlayer != null) {
                try { activeMediaPlayer.setVolume(feedMuted ? 0f : 1f, feedMuted ? 0f : 1f); } catch (Exception ignored) {}
            }
            renderFeedSlide();
        });
        rail.addView(muteFab);

        // Up / Down quick navigation FABs
        LinearLayout prevFab = M3Ui.railFab(this, 0xB8211F26, Color.WHITE, "keyboard_arrow_up", "");
        prevFab.setOnClickListener(v -> { feedIndex = (feedIndex - 1 + feedPosts.size()) % feedPosts.size(); renderFeedSlide(); });
        rail.addView(prevFab);

        LinearLayout nextFab = M3Ui.railFab(this, theme.secondaryContainer, theme.onSecondaryContainer, "keyboard_arrow_down", (feedIndex + 1) + "/" + feedPosts.size());
        nextFab.setOnClickListener(v -> { feedIndex = (feedIndex + 1) % feedPosts.size(); renderFeedSlide(); });
        rail.addView(nextFab);

        stage.addView(rail, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.END
        ));

        contentHost.addView(stage, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT
        ));
    }

    /* ==================== TAB 1: M3 SERVERS ==================== */
    private void loadServersTab() {
        showLoading("Loading servers…");
        io.execute(() -> {
            try {
                JSONObject res = api.request("GET", "/api/servers", null);
                JSONArray list = res.optJSONArray("data");
                main.post(() -> renderServersList(list));
            } catch (Exception e) {
                main.post(() -> showErrorCard("Could not load servers: " + e.getMessage(), this::loadServersTab));
            }
        });
    }

    private void renderServersList(JSONArray list) {
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int p = M3Ui.dp(this, 16);
        col.setPadding(p, M3Ui.dp(this, 8), p, p);

        Button openFull = M3Ui.filledButton(this, theme, "Open Full Servers & Voice Channels");
        openFull.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/servers", "Servers"));
        LinearLayout.LayoutParams trp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        trp.bottomMargin = M3Ui.dp(this, 14);
        col.addView(openFull, trp);

        if (list == null || list.length() == 0) {
            LinearLayout empty = M3Ui.card(this, theme, 28, 22);
            empty.addView(M3Ui.title(this, theme, "No servers yet"));
            empty.addView(M3Ui.body(this, theme, "Tap above to create your first server or join a friend's invite.", true));
            col.addView(empty);
        } else {
            for (int i = 0; i < list.length(); i++) {
                JSONObject s = list.optJSONObject(i);
                if (s == null) continue;
                LinearLayout card = M3Ui.card(this, theme, 24, 14);
                card.setOrientation(LinearLayout.HORIZONTAL);
                card.setGravity(Gravity.CENTER_VERTICAL);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lp.bottomMargin = M3Ui.dp(this, 10);

                String name = s.optString("name", "Server");
                TextView ic = M3Ui.icon(this, "hub", 24, theme.onPrimaryContainer);
                ic.setBackground(M3Ui.roundBg(this, theme.primaryContainer, 16));
                card.addView(ic, new LinearLayout.LayoutParams(M3Ui.dp(this, 48), M3Ui.dp(this, 48)));

                LinearLayout meta = new LinearLayout(this);
                meta.setOrientation(LinearLayout.VERTICAL);
                meta.setPadding(M3Ui.dp(this, 14), 0, 0, 0);
                meta.addView(M3Ui.title(this, theme, name));
                meta.addView(M3Ui.body(this, theme, s.optInt("member_count", 1) + " members · Invite " + s.optString("invite_code", ""), true));
                card.addView(meta, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

                card.addView(M3Ui.icon(this, "chevron_right", 22, theme.onSurfaceVariant));
                card.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/servers#s=" + s.optString("id"), name));
                col.addView(card, lp);
            }
        }
        sv.addView(col);
        contentHost.removeAllViews();
        contentHost.addView(sv);
    }

    /* ==================== TAB 2: M3 MULTIPLAYER GAMES ==================== */
    private void loadGamesTab() {
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int p = M3Ui.dp(this, 16);
        col.setPadding(p, M3Ui.dp(this, 8), p, p);

        String[][] games = {
            {"sports_esports", "Chess", "1v1 · Bot · Friends", "Classic strategy chess with legal moves, matchmaking, AI bot, and friend invites.", "/games"},
            {"directions_car", "Turbo Racing", "Live Race · Bot", "3-lap neon highway race! Dodge traffic and beat your opponent or the AI racer.", "/games"},
            {"grid_view", "Connect 4", "1v1 · Bot · Friends", "Drop discs into the 7×6 board and connect four in a row.", "/games"},
            {"code", "Community Games", "Arcade & Studio", "Explore all Web Tok built-in arcade games and community creations.", "/games"}
        };
        for (String[] g : games) {
            LinearLayout card = M3Ui.card(this, theme, 28, 18);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.bottomMargin = M3Ui.dp(this, 12);

            LinearLayout top = new LinearLayout(this);
            top.setOrientation(LinearLayout.HORIZONTAL);
            top.setGravity(Gravity.CENTER_VERTICAL);
            TextView ic = M3Ui.icon(this, g[0], 26, theme.onPrimaryContainer);
            ic.setBackground(M3Ui.roundBg(this, theme.primaryContainer, 16));
            top.addView(ic, new LinearLayout.LayoutParams(M3Ui.dp(this, 50), M3Ui.dp(this, 50)));

            LinearLayout meta = new LinearLayout(this);
            meta.setOrientation(LinearLayout.VERTICAL);
            meta.setPadding(M3Ui.dp(this, 12), 0, 0, 0);
            meta.addView(M3Ui.title(this, theme, g[1]));
            meta.addView(M3Ui.body(this, theme, "Online Multiplayer", true));
            top.addView(meta);
            card.addView(top);

            TextView desc = M3Ui.body(this, theme, g[3], true);
            desc.setPadding(0, M3Ui.dp(this, 10), 0, M3Ui.dp(this, 12));
            card.addView(desc);

            LinearLayout foot = new LinearLayout(this);
            foot.setOrientation(LinearLayout.HORIZONTAL);
            foot.setGravity(Gravity.CENTER_VERTICAL);
            foot.addView(M3Ui.pillBadge(this, theme, g[2]));
            View spacer = new View(this);
            foot.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));
            Button play = M3Ui.filledButton(this, theme, "Play Lobby");
            play.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + g[4], g[1]));
            foot.addView(play);
            card.addView(foot);

            col.addView(card, lp);
        }
        sv.addView(col);
        contentHost.removeAllViews();
        contentHost.addView(sv);
    }

    /* ==================== TAB 3: M3 MESSAGES ==================== */
    private void loadMessagesTab() {
        showLoading("Loading messages…");
        io.execute(() -> {
            try {
                JSONObject q = new JSONObject()
                    .put("table", "messages")
                    .put("op", "select")
                    .put("columns", "id,sender_id,recipient_id,body,created_at")
                    .put("filters", new JSONArray())
                    .put("ors", new JSONArray())
                    .put("order", orderDesc("created_at"))
                    .put("limit", 30);
                JSONObject res = api.request("POST", "/api/db", q);
                JSONArray msgs = res.optJSONArray("data");

                Set<String> uids = new HashSet<>();
                if (msgs != null) {
                    for (int i = 0; i < msgs.length(); i++) {
                        JSONObject m = msgs.getJSONObject(i);
                        uids.add(m.optString("sender_id"));
                        uids.add(m.optString("recipient_id"));
                    }
                }
                Map<String, JSONObject> pMap = new HashMap<>();
                if (!uids.isEmpty()) {
                    JSONArray arr = new JSONArray();
                    for (String u : uids) arr.put(u);
                    JSONArray pArr = api.request("POST", "/api/db", new JSONObject()
                        .put("table", "profiles").put("op", "select")
                        .put("columns", "id,username,display_name")
                        .put("filters", new JSONArray().put(new JSONObject().put("c", "id").put("o", "in").put("v", arr)))
                    ).optJSONArray("data");
                    if (pArr != null) {
                        for (int i = 0; i < pArr.length(); i++) pMap.put(pArr.getJSONObject(i).optString("id"), pArr.getJSONObject(i));
                    }
                }

                main.post(() -> {
                    ScrollView sv = new ScrollView(this);
                    LinearLayout col = new LinearLayout(this);
                    col.setOrientation(LinearLayout.VERTICAL);
                    int p = M3Ui.dp(this, 16);
                    col.setPadding(p, M3Ui.dp(this, 8), p, p);

                    Button openFull = M3Ui.filledButton(this, theme, "Open Full Messages & Calls");
                    openFull.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/messages", "Messages"));
                    LinearLayout.LayoutParams flp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    flp.bottomMargin = M3Ui.dp(this, 12);
                    col.addView(openFull, flp);

                    if (msgs == null || msgs.length() == 0) {
                        LinearLayout card = M3Ui.card(this, theme, 24, 18);
                        card.addView(M3Ui.body(this, theme, "No direct messages yet.", true));
                        col.addView(card);
                    } else {
                        for (int i = 0; i < msgs.length(); i++) {
                            JSONObject m = msgs.optJSONObject(i);
                            if (m == null) continue;
                            boolean fromMe = api.getUserId().equals(m.optString("sender_id"));
                            String peerId = fromMe ? m.optString("recipient_id") : m.optString("sender_id");
                            JSONObject peer = pMap.get(peerId);
                            String peerName = peer != null ? peer.optString("display_name", peer.optString("username", "Friend")) : "Friend";

                            LinearLayout card = M3Ui.card(this, theme, 22, 14);
                            card.setOrientation(LinearLayout.HORIZONTAL);
                            card.setGravity(Gravity.CENTER_VERTICAL);
                            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                            lp.bottomMargin = M3Ui.dp(this, 8);

                            TextView av = new TextView(this);
                            av.setText(peerName.isEmpty() ? "F" : peerName.substring(0, 1).toUpperCase());
                            av.setTextColor(theme.onSecondaryContainer);
                            av.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
                            av.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
                            av.setGravity(Gravity.CENTER);
                            av.setBackground(M3Ui.roundBg(this, theme.secondaryContainer, 999));
                            card.addView(av, new LinearLayout.LayoutParams(M3Ui.dp(this, 42), M3Ui.dp(this, 42)));

                            LinearLayout txt = new LinearLayout(this);
                            txt.setOrientation(LinearLayout.VERTICAL);
                            txt.setPadding(M3Ui.dp(this, 12), 0, 0, 0);
                            txt.addView(M3Ui.title(this, theme, peerName));
                            TextView preview = M3Ui.body(this, theme, (fromMe ? "You: " : "") + m.optString("body", ""), true);
                            preview.setMaxLines(2);
                            txt.addView(preview);
                            card.addView(txt, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

                            card.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/messages#" + peerId, peerName));
                            col.addView(card, lp);
                        }
                    }
                    sv.addView(col);
                    contentHost.removeAllViews();
                    contentHost.addView(sv);
                });
            } catch (Exception e) {
                main.post(() -> showErrorCard("Could not load messages: " + e.getMessage(), this::loadMessagesTab));
            }
        });
    }

    /* ==================== TAB 4: M3 PROFILE ==================== */
    private void loadProfileTab() {
        showLoading("Loading profile…");
        io.execute(() -> {
            try {
                JSONObject q = new JSONObject()
                    .put("table", "profiles")
                    .put("op", "select")
                    .put("columns", "id,username,display_name,bio")
                    .put("filters", new JSONArray().put(new JSONObject().put("c", "id").put("o", "eq").put("v", api.getUserId())))
                    .put("limit", 1);
                JSONObject res = api.request("POST", "/api/db", q);
                JSONArray arr = res.optJSONArray("data");
                JSONObject prof = (arr != null && arr.length() > 0) ? arr.getJSONObject(0) : new JSONObject();

                JSONArray myVids = api.request("POST", "/api/db", new JSONObject()
                    .put("table", "videos").put("op", "select").put("columns", "id")
                    .put("filters", new JSONArray().put(new JSONObject().put("c", "user_id").put("o", "eq").put("v", api.getUserId())))
                ).optJSONArray("data");
                int vidCount = myVids != null ? myVids.length() : 0;

                main.post(() -> {
                    ScrollView sv = new ScrollView(this);
                    LinearLayout col = new LinearLayout(this);
                    col.setOrientation(LinearLayout.VERTICAL);
                    int p = M3Ui.dp(this, 16);
                    col.setPadding(p, M3Ui.dp(this, 8), p, p);

                    LinearLayout card = M3Ui.card(this, theme, 28, 22);
                    card.setGravity(Gravity.CENTER_HORIZONTAL);

                    String disp = prof.optString("display_name", "Web Tok User");
                    String uname = prof.optString("username", "user");

                    TextView av = new TextView(this);
                    av.setText(disp.isEmpty() ? "U" : disp.substring(0, 1).toUpperCase());
                    av.setTextColor(theme.onPrimaryContainer);
                    av.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30);
                    av.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
                    av.setGravity(Gravity.CENTER);
                    av.setBackground(M3Ui.roundBg(this, theme.primaryContainer, 26));
                    LinearLayout.LayoutParams avlp = new LinearLayout.LayoutParams(M3Ui.dp(this, 76), M3Ui.dp(this, 76));
                    avlp.bottomMargin = M3Ui.dp(this, 12);
                    card.addView(av, avlp);

                    card.addView(M3Ui.headline(this, theme, disp));
                    card.addView(M3Ui.body(this, theme, "@" + uname, true));

                    TextView statPill = M3Ui.pillBadge(this, theme, vidCount + " posts · " + api.getEmail());
                    LinearLayout.LayoutParams stlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    stlp.topMargin = M3Ui.dp(this, 10);
                    card.addView(statPill, stlp);

                    String bio = prof.optString("bio", "");
                    if (!bio.isEmpty()) {
                        TextView b = M3Ui.body(this, theme, bio, false);
                        b.setGravity(Gravity.CENTER);
                        b.setPadding(0, M3Ui.dp(this, 10), 0, 0);
                        card.addView(b);
                    }

                    LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    blp.topMargin = M3Ui.dp(this, 14);

                    Button uploadBtn = M3Ui.filledButton(this, theme, "Upload Videos & Photos");
                    uploadBtn.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/upload", "Upload"));
                    card.addView(uploadBtn, blp);

                    Button editBtn = M3Ui.tonalButton(this, theme, "Edit Profile & Theme");
                    editBtn.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/profile", "Profile"));
                    card.addView(editBtn, blp);

                    Button signOutBtn = M3Ui.outlinedButton(this, theme, "Sign out");
                    signOutBtn.setOnClickListener(v -> {
                        api.signOut();
                        Toast.makeText(this, "Signed out", Toast.LENGTH_SHORT).show();
                        showAuthScreen();
                    });
                    card.addView(signOutBtn, blp);

                    col.addView(card);
                    sv.addView(col);
                    contentHost.removeAllViews();
                    contentHost.addView(sv);
                });
            } catch (Exception e) {
                main.post(() -> showErrorCard("Could not load profile: " + e.getMessage(), this::loadProfileTab));
            }
        });
    }

    /* ==================== EMBEDDED M3 WEBVIEW SHEET ==================== */
    @SuppressLint("SetJavaScriptEnabled")
    private void openEmbeddedWeb(String url, String title) {
        inEmbeddedWeb = true;
        activeMediaPlayer = null;
        topBarTitle.setText(title);
        topActionBtn.setText("Back");
        WebView wv = new WebView(this);
        wv.setBackgroundColor(theme.surface);
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true);
        wv.setWebViewClient(new WebViewClient());
        wv.loadUrl(url);
        contentHost.removeAllViews();
        contentHost.addView(wv, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void showLoading(String text) {
        LinearLayout ll = new LinearLayout(this);
        ll.setGravity(Gravity.CENTER);
        ll.setPadding(M3Ui.dp(this, 24), M3Ui.dp(this, 24), M3Ui.dp(this, 24), M3Ui.dp(this, 24));
        ll.addView(M3Ui.pillBadge(this, theme, text));
        contentHost.removeAllViews();
        contentHost.addView(ll);
    }

    private void showErrorCard(String msg, Runnable retry) {
        LinearLayout ll = new LinearLayout(this);
        ll.setOrientation(LinearLayout.VERTICAL);
        ll.setGravity(Gravity.CENTER);
        int p = M3Ui.dp(this, 24);
        ll.setPadding(p, p, p, p);
        LinearLayout card = M3Ui.card(this, theme, 28, 22);
        card.addView(M3Ui.body(this, theme, msg, false));
        Button b = M3Ui.filledButton(this, theme, "Retry");
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = M3Ui.dp(this, 12);
        b.setOnClickListener(v -> retry.run());
        card.addView(b, lp);
        ll.addView(card);
        contentHost.removeAllViews();
        contentHost.addView(ll);
    }
}
