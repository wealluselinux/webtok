package com.webtok.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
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
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Web Tok Native Material You (M3) Android App (v4.0.0)
 * Rebuilt from scratch with M3 Dynamic Color, tonal surfaces, pill navigation indicator,
 * native Feed, Servers, Multiplayer Games, Messages, and Profile tabs.
 */
public class MainActivity extends Activity {
    private M3Theme theme;
    private ApiClient api;
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final Handler main = new Handler(Looper.getMainLooper());

    private FrameLayout contentHost;
    private LinearLayout navBar;
    private TextView topBarTitle;
    private int currentTab = 0; // 0=Feed, 1=Servers, 2=Games, 3=Messages, 4=Profile
    private final List<LinearLayout> navItems = new ArrayList<>();
    private final List<View> navPills = new ArrayList<>();
    private final List<TextView> navLabels = new ArrayList<>();

    private final List<JSONObject> feedPosts = new ArrayList<>();
    private int feedIndex = 0;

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
        io.shutdownNow();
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
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        card.setLayoutParams(clp);

        TextView badge = M3Ui.pillBadge(this, theme, "Material You · Web Tok");
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        blp.bottomMargin = M3Ui.dp(this, 14);
        card.addView(badge, blp);

        TextView title = M3Ui.headline(this, theme, "Sign in to Web Tok");
        card.addView(title);

        TextView sub = M3Ui.body(this, theme, "Watch videos & photos, join Servers, and play multiplayer Chess & Racing.", true);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        slp.topMargin = M3Ui.dp(this, 6);
        slp.bottomMargin = M3Ui.dp(this, 20);
        card.addView(sub, slp);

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
        errTv.setPadding(0, M3Ui.dp(this, 4), 0, M3Ui.dp(this, 10));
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
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(theme.surface);
        topBar.setMinimumHeight(M3Ui.dp(this, 60));
        topBar.setPadding(M3Ui.dp(this, 20), M3Ui.dp(this, 10), M3Ui.dp(this, 16), M3Ui.dp(this, 10));

        topBarTitle = M3Ui.headline(this, theme, "Web Tok");
        topBarTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        topBar.addView(topBarTitle, tlp);

        Button webBtn = M3Ui.tonalButton(this, theme, "Open Web");
        webBtn.setMinimumHeight(M3Ui.dp(this, 40));
        webBtn.setPadding(M3Ui.dp(this, 14), M3Ui.dp(this, 6), M3Ui.dp(this, 14), M3Ui.dp(this, 6));
        webBtn.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/scroll", "Web Tok"));
        topBar.addView(webBtn);

        root.addView(topBar);

        contentHost = new FrameLayout(this);
        contentHost.setBackgroundColor(theme.surface);
        root.addView(contentHost, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        // M3 Navigation Bar (Bottom Bar with secondaryContainer active pill indicator)
        navBar = new LinearLayout(this);
        navBar.setOrientation(LinearLayout.HORIZONTAL);
        navBar.setBackgroundColor(theme.surfaceContainer);
        navBar.setPadding(M3Ui.dp(this, 6), M3Ui.dp(this, 8), M3Ui.dp(this, 6), M3Ui.dp(this, 10));
        navItems.clear(); navPills.clear(); navLabels.clear();

        String[][] tabs = {
            {"▶", "Feed"},
            {"#", "Servers"},
            {"♟", "Games"},
            {"💬", "Messages"},
            {"☺", "Profile"}
        };
        for (int i = 0; i < tabs.length; i++) {
            final int idx = i;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setMinimumHeight(M3Ui.dp(this, 56));
            item.setOnClickListener(v -> selectTab(idx));

            TextView pill = new TextView(this);
            pill.setText(tabs[i][0]);
            pill.setGravity(Gravity.CENTER);
            pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(M3Ui.dp(this, 56), M3Ui.dp(this, 30));
            item.addView(pill, plp);

            TextView lbl = new TextView(this);
            lbl.setText(tabs[i][1]);
            lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            lbl.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
            lbl.setGravity(Gravity.CENTER);
            lbl.setPadding(0, M3Ui.dp(this, 3), 0, 0);
            item.addView(lbl);

            navItems.add(item);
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
        for (int i = 0; i < navPills.size(); i++) {
            boolean act = (i == idx);
            TextView pill = (TextView) navPills.get(i);
            pill.setBackground(act ? M3Ui.roundBg(this, theme.secondaryContainer, 999) : null);
            pill.setTextColor(act ? theme.onSecondaryContainer : theme.onSurfaceVariant);
            navLabels.get(i).setTextColor(act ? theme.onSurface : theme.onSurfaceVariant);
        }
        if (idx == 0) { topBarTitle.setText("For You"); loadFeedTab(); }
        else if (idx == 1) { topBarTitle.setText("Servers"); loadServersTab(); }
        else if (idx == 2) { topBarTitle.setText("Multiplayer Games"); loadGamesTab(); }
        else if (idx == 3) { topBarTitle.setText("Messages"); loadMessagesTab(); }
        else { topBarTitle.setText("Profile"); loadProfileTab(); }
    }

    /* ==================== TAB 0: NATIVE M3 FEED ==================== */
    private void loadFeedTab() {
        showLoading("Loading feed…");
        io.execute(() -> {
            try {
                JSONObject q = new JSONObject()
                    .put("table", "videos")
                    .put("op", "select")
                    .put("columns", "id,user_id,title,description,video_url,media_type,created_at")
                    .put("order", new JSONObject().put("c", "created_at").put("asc", false))
                    .put("limit", 25);
                JSONObject res = api.request("POST", "/api/db", q);
                JSONArray arr = res.optJSONArray("data");
                feedPosts.clear();
                if (arr != null) for (int i = 0; i < arr.length(); i++) feedPosts.add(arr.getJSONObject(i));
                feedIndex = 0;
                main.post(this::renderFeedCard);
            } catch (Exception e) {
                main.post(() -> showErrorCard("Could not load feed: " + e.getMessage(), this::loadFeedTab));
            }
        });
    }

    private void renderFeedCard() {
        contentHost.removeAllViews();
        if (feedPosts.isEmpty()) {
            showErrorCard("No posts yet.", this::loadFeedTab);
            return;
        }
        JSONObject post = feedPosts.get(feedIndex % feedPosts.size());
        String title = post.optString("title", "Web Tok");
        String desc = post.optString("description", "");
        String url = post.optString("video_url", "");
        if (url.startsWith("/")) url = ApiClient.BASE_URL + url;
        boolean isPhoto = "photo".equals(post.optString("media_type", "video"));

        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setPadding(M3Ui.dp(this, 16), M3Ui.dp(this, 8), M3Ui.dp(this, 16), M3Ui.dp(this, 12));

        LinearLayout mediaCard = M3Ui.card(this, theme, 28, 12);
        LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        mediaCard.setGravity(Gravity.CENTER);

        if (isPhoto) {
            ImageView iv = new ImageView(this);
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            mediaCard.addView(iv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
            final String imgUrl = url;
            io.execute(() -> {
                try (InputStream is = new URL(imgUrl).openStream()) {
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null) main.post(() -> iv.setImageBitmap(bmp));
                } catch (Exception ignored) {}
            });
        } else {
            VideoView vv = new VideoView(this);
            vv.setVideoURI(Uri.parse(url));
            vv.setOnPreparedListener(mp -> { mp.setLooping(true); vv.start(); });
            vv.setOnClickListener(v -> { if (vv.isPlaying()) vv.pause(); else vv.start(); });
            mediaCard.addView(vv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        }
        wrap.addView(mediaCard, mlp);

        LinearLayout info = M3Ui.card(this, theme, 24, 16);
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        ilp.topMargin = M3Ui.dp(this, 12);
        info.addView(M3Ui.title(this, theme, title));
        if (!desc.isEmpty()) {
            TextView d = M3Ui.body(this, theme, desc, true);
            d.setPadding(0, M3Ui.dp(this, 4), 0, 0);
            info.addView(d);
        }

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, M3Ui.dp(this, 12), 0, 0);

        Button prevBtn = M3Ui.tonalButton(this, theme, "Prev");
        prevBtn.setOnClickListener(v -> { feedIndex = (feedIndex - 1 + feedPosts.size()) % feedPosts.size(); renderFeedCard(); });

        Button likeBtn = M3Ui.filledButton(this, theme, "♥ Like");
        likeBtn.setOnClickListener(v -> {
            likeBtn.setEnabled(false);
            io.execute(() -> {
                try {
                    JSONObject q = new JSONObject().put("table", "likes").put("op", "insert")
                        .put("data", new JSONObject().put("video_id", post.optString("id")).put("user_id", api.getUserId()));
                    api.request("POST", "/api/db", q);
                    main.post(() -> { likeBtn.setText("♥ Liked"); });
                } catch (Exception ignored) {}
            });
        });

        Button nextBtn = M3Ui.tonalButton(this, theme, "Next");
        nextBtn.setOnClickListener(v -> { feedIndex = (feedIndex + 1) % feedPosts.size(); renderFeedCard(); });

        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        blp.setMargins(M3Ui.dp(this, 4), 0, M3Ui.dp(this, 4), 0);
        row.addView(prevBtn, blp);
        row.addView(likeBtn, blp);
        row.addView(nextBtn, blp);
        info.addView(row);

        wrap.addView(info, ilp);
        contentHost.addView(wrap);
    }

    /* ==================== TAB 1: NATIVE M3 SERVERS ==================== */
    private void loadServersTab() {
        showLoading("Loading your servers…");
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

        LinearLayout topRow = new LinearLayout(this);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        Button openFull = M3Ui.filledButton(this, theme, "Open Full Servers & Voice");
        openFull.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/servers", "Servers"));
        topRow.addView(openFull, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams trp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        trp.bottomMargin = M3Ui.dp(this, 14);
        col.addView(topRow, trp);

        if (list == null || list.length() == 0) {
            LinearLayout empty = M3Ui.card(this, theme, 28, 20);
            empty.addView(M3Ui.title(this, theme, "No servers yet"));
            empty.addView(M3Ui.body(this, theme, "Tap Open Full Servers & Voice above to create your first server or join a friend's invite.", true));
            col.addView(empty);
        } else {
            for (int i = 0; i < list.length(); i++) {
                JSONObject s = list.optJSONObject(i);
                if (s == null) continue;
                LinearLayout card = M3Ui.card(this, theme, 24, 16);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                lp.bottomMargin = M3Ui.dp(this, 10);
                String emoji = s.optString("icon_emoji", "");
                card.addView(M3Ui.title(this, theme, (emoji.isEmpty() ? "" : emoji + " ") + s.optString("name", "Server")));
                card.addView(M3Ui.body(this, theme, s.optInt("member_count", 1) + " members · Code: " + s.optString("invite_code", ""), true));
                card.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/servers#s=" + s.optString("id"), s.optString("name", "Server")));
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
            {"♟ Chess", "1v1 Matchmaking · AI Bot · Friend Invites", "Classic strategy chess with legal moves and live multiplayer.", "/games"},
            {"🏎 Turbo Racing", "Live 3-Lap Race · AI Racer", "Dodge traffic, hit boost, and race friends or bots.", "/games"},
            {"🔴 Connect 4", "1v1 Matchmaking · AI Bot", "Drop discs and connect four in a row.", "/games"},
            {"🎮 Arcade & Community Games", "Play & Build", "Explore all Web Tok mini games and community creations.", "/games"}
        };
        for (String[] g : games) {
            LinearLayout card = M3Ui.card(this, theme, 28, 18);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.bottomMargin = M3Ui.dp(this, 12);
            card.addView(M3Ui.title(this, theme, g[0]));
            TextView b = M3Ui.pillBadge(this, theme, g[1]);
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            blp.topMargin = M3Ui.dp(this, 6);
            blp.bottomMargin = M3Ui.dp(this, 8);
            card.addView(b, blp);
            card.addView(M3Ui.body(this, theme, g[2], true));
            Button play = M3Ui.filledButton(this, theme, "Open Lobby");
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            plp.topMargin = M3Ui.dp(this, 12);
            play.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + g[3], g[0]));
            card.addView(play, plp);
            col.addView(card, lp);
        }
        sv.addView(col);
        contentHost.removeAllViews();
        contentHost.addView(sv);
    }

    /* ==================== TAB 3: NATIVE M3 MESSAGES ==================== */
    private void loadMessagesTab() {
        showLoading("Loading messages…");
        io.execute(() -> {
            try {
                JSONObject q = new JSONObject()
                    .put("table", "messages")
                    .put("op", "select")
                    .put("columns", "id,sender_id,recipient_id,body,created_at")
                    .put("order", new JSONObject().put("c", "created_at").put("asc", false))
                    .put("limit", 30);
                JSONObject res = api.request("POST", "/api/db", q);
                JSONArray msgs = res.optJSONArray("data");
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
                            LinearLayout card = M3Ui.card(this, theme, 20, 14);
                            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                            lp.bottomMargin = M3Ui.dp(this, 8);
                            boolean fromMe = api.getUserId().equals(m.optString("sender_id"));
                            card.addView(M3Ui.body(this, theme, fromMe ? "You" : "Friend", true));
                            card.addView(M3Ui.body(this, theme, m.optString("body", ""), false));
                            card.setOnClickListener(v -> openEmbeddedWeb(ApiClient.BASE_URL + "/messages", "Messages"));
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

    /* ==================== TAB 4: NATIVE M3 PROFILE ==================== */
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
                main.post(() -> {
                    ScrollView sv = new ScrollView(this);
                    LinearLayout col = new LinearLayout(this);
                    col.setOrientation(LinearLayout.VERTICAL);
                    int p = M3Ui.dp(this, 16);
                    col.setPadding(p, M3Ui.dp(this, 8), p, p);

                    LinearLayout card = M3Ui.card(this, theme, 28, 22);
                    card.addView(M3Ui.headline(this, theme, prof.optString("display_name", "Web Tok User")));
                    card.addView(M3Ui.body(this, theme, "@" + prof.optString("username", "user") + " · " + api.getEmail(), true));
                    String bio = prof.optString("bio", "");
                    if (!bio.isEmpty()) {
                        TextView b = M3Ui.body(this, theme, bio, false);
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
        topBarTitle.setText(title);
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
        LinearLayout card = M3Ui.card(this, theme, 28, 20);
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
