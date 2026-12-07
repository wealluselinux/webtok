package com.webtok.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public final class ApiClient {
    public static final String BASE_URL = "https://webtok-nqo1.onrender.com";
    private final SharedPreferences prefs;

    public ApiClient(Context ctx) {
        this.prefs = ctx.getSharedPreferences("webtok_m3", Context.MODE_PRIVATE);
    }

    public String getToken() { return prefs.getString("access_token", ""); }
    public String getUserId() { return prefs.getString("user_id", ""); }
    public String getEmail() { return prefs.getString("email", ""); }
    public boolean isSignedIn() { return !getToken().isEmpty() && !getUserId().isEmpty(); }

    public void saveSession(JSONObject session) {
        if (session == null) return;
        JSONObject u = session.optJSONObject("user");
        prefs.edit()
            .putString("access_token", session.optString("access_token", ""))
            .putString("refresh_token", session.optString("refresh_token", ""))
            .putString("user_id", u != null ? u.optString("id", "") : "")
            .putString("email", u != null ? u.optString("email", "") : "")
            .apply();
    }

    public void signOut() {
        prefs.edit().clear().apply();
    }

    public JSONObject request(String method, String path, JSONObject body) throws Exception {
        JSONObject res = rawRequest(method, path, body, getToken());
        if (res.optInt("_status", 200) == 401 && refreshToken()) {
            res = rawRequest(method, path, body, getToken());
        }
        return res;
    }

    private boolean refreshToken() {
        String rt = prefs.getString("refresh_token", "");
        if (rt.isEmpty()) return false;
        try {
            JSONObject payload = new JSONObject().put("refresh_token", rt);
            JSONObject r = rawRequest("POST", "/api/auth/refresh", payload, "");
            JSONObject d = r.optJSONObject("data");
            JSONObject s = d != null ? d.optJSONObject("session") : null;
            if (s != null && !s.optString("access_token", "").isEmpty()) {
                saveSession(s);
                return true;
            }
        } catch (Exception ignored) {}
        return false;
    }

    private JSONObject rawRequest(String method, String path, JSONObject body, String tok) throws Exception {
        URL url = new URL(BASE_URL + path);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod(method);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("Accept", "application/json");
        if (tok != null && !tok.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + tok);
        if (body != null) {
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) { os.write(bytes); }
        }
        int code = conn.getResponseCode();
        InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
        }
        conn.disconnect();
        String raw = sb.toString().trim();
        JSONObject out;
        try {
            if (raw.startsWith("[")) out = new JSONObject().put("data", new JSONArray(raw));
            else if (raw.startsWith("{")) out = new JSONObject(raw);
            else out = new JSONObject().put("raw", raw);
        } catch (Exception e) {
            out = new JSONObject().put("raw", raw);
        }
        out.put("_status", code);
        return out;
    }
}
