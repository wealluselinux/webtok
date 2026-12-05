package com.webtok.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collection;

/** Talks to the public Web Tok JSON API (same endpoints the website uses). No server secrets live in the app. */
final class Api {
    static final String BASE = "https://webtok-nqo1.onrender.com";
    private static SharedPreferences sp;

    static void init(Context c) {
        sp = c.getApplicationContext().getSharedPreferences("webtok", Context.MODE_PRIVATE);
    }

    static boolean signedIn() { return !sp.getString("refresh", "").isEmpty(); }
    static String uid() { return sp.getString("uid", ""); }
    static void signOut() { sp.edit().clear().apply(); }

    private static void save(JSONObject session) throws Exception {
        JSONObject user = session.optJSONObject("user");
        sp.edit()
                .putString("access", session.getString("access_token"))
                .putString("refresh", session.getString("refresh_token"))
                .putLong("exp", session.optLong("expires_at", System.currentTimeMillis() / 1000 + 3600))
                .putString("uid", user != null ? user.optString("id") : uid())
                .apply();
    }

    static synchronized String token() {
        if (!signedIn()) return null;
        long exp = sp.getLong("exp", 0);
        if (exp - 60 > System.currentTimeMillis() / 1000) return sp.getString("access", null);
        try {
            JSONObject b = new JSONObject().put("refresh_token", sp.getString("refresh", ""));
            JSONObject r = raw("POST", "/api/auth/refresh", b, null);
            save(r.getJSONObject("data").getJSONObject("session"));
        } catch (Exception ignored) { /* keep the old token; the next call will report the error */ }
        return sp.getString("access", null);
    }

    private static JSONObject raw(String method, String path, JSONObject body, String token) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + path).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(20000);
        c.setReadTimeout(40000);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Accept", "application/json");
        if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) {
            c.setDoOutput(true);
            try (OutputStream os = c.getOutputStream()) {
                os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
        }
        int code = c.getResponseCode();
        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String text = "";
        if (is != null) {
            try (InputStream in = is) {
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                text = bo.toString("UTF-8");
            }
        }
        JSONObject j;
        try { j = new JSONObject(text); } catch (Exception e) { j = new JSONObject(); }
        Object err = j.opt("error");
        if (code >= 400 || (err != null && err != JSONObject.NULL)) {
            String msg = "Request failed (" + code + ")";
            if (err instanceof JSONObject) msg = ((JSONObject) err).optString("message", msg);
            else if (err instanceof String) msg = (String) err;
            throw new Exception(msg);
        }
        return j;
    }

    static JSONObject call(String method, String path, JSONObject body) throws Exception {
        return raw(method, path, body, token());
    }

    static void login(String email, String password) throws Exception {
        JSONObject r = raw("POST", "/api/auth/login",
                new JSONObject().put("email", email).put("password", password), null);
        save(r.getJSONObject("data").getJSONObject("session"));
    }

    static void signup(String email, String password, String username) throws Exception {
        JSONObject data = new JSONObject().put("username", username).put("display_name", username);
        JSONObject r = raw("POST", "/api/auth/signup",
                new JSONObject().put("email", email).put("password", password).put("data", data), null);
        save(r.getJSONObject("data").getJSONObject("session"));
    }

    /* ---------- tiny query builder for POST /api/db ---------- */
    static JSONObject f(String col, String op, Object val) throws Exception {
        return new JSONObject().put("c", col).put("o", op).put("v", val);
    }

    static JSONArray filters(JSONObject... fs) {
        JSONArray a = new JSONArray();
        for (JSONObject f : fs) a.put(f);
        return a;
    }

    static JSONArray ids(Collection<String> c) {
        JSONArray a = new JSONArray();
        for (String s : c) a.put(s);
        return a;
    }

    static JSONArray query(JSONObject p) throws Exception {
        JSONArray d = call("POST", "/api/db", p).optJSONArray("data");
        return d != null ? d : new JSONArray();
    }

    static JSONArray select(String table, String cols, JSONArray filters, String orderCol, boolean asc, int limit) throws Exception {
        JSONObject p = new JSONObject().put("table", table).put("op", "select").put("columns", cols);
        if (filters != null) p.put("filters", filters);
        if (orderCol != null) p.put("order", new JSONArray().put(new JSONObject().put("c", orderCol).put("asc", asc)));
        if (limit > 0) p.put("limit", limit);
        return query(p);
    }

    static int count(String table, JSONArray filters) throws Exception {
        JSONObject p = new JSONObject().put("table", table).put("op", "select").put("head", true).put("count", true);
        if (filters != null) p.put("filters", filters);
        return call("POST", "/api/db", p).optInt("count", 0);
    }

    static void insert(String table, JSONObject data) throws Exception {
        call("POST", "/api/db", new JSONObject().put("table", table).put("op", "insert").put("data", data));
    }

    static void delete(String table, JSONArray filters) throws Exception {
        call("POST", "/api/db", new JSONObject().put("table", table).put("op", "delete").put("filters", filters));
    }
}
