/* Free Cloudflare Worker: Streams WebTok's Google Drive media directly from Cloudflare's edge (0 bytes on Render!).
   Required Worker Secrets (Settings -> Variables and Secrets):
     - GDRIVE_CLIENT_ID
     - GDRIVE_CLIENT_SECRET
     - GDRIVE_REFRESH_TOKEN
   Route: GET/HEAD https://<your-worker>.workers.dev/<fileId> (or /media/<fileId>) */

const GDRIVE_ID_RE = /^[A-Za-z0-9_-]{10,120}$/;
const VIDEO_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB chunks for open-ended Range requests

let tokenCache = { token: "", exp: 0 };

async function getAccessToken(env, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && tokenCache.token && tokenCache.exp - 60000 > now) {
    return tokenCache.token;
  }
  const body = new URLSearchParams({
    client_id: String(env.GDRIVE_CLIENT_ID || "").trim(),
    client_secret: String(env.GDRIVE_CLIENT_SECRET || "").trim(),
    refresh_token: String(env.GDRIVE_REFRESH_TOKEN || "").trim(),
    grant_type: "refresh_token"
  });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(`OAuth refresh failed (${r.status}): ${j.error_description || j.error || "unknown"}`);
  }
  tokenCache = {
    token: j.access_token,
    exp: Date.now() + (Number(j.expires_in) || 3500) * 1000
  };
  return tokenCache.token;
}

function clampOpenRange(rawRange) {
  const m = /^bytes=(\d+)-$/.exec(rawRange);
  if (!m) return rawRange;
  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0) return rawRange;
  return `bytes=${start}-${start + VIDEO_CHUNK_BYTES - 1}`;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Allow-Headers": "Range, If-None-Match",
          "Access-Control-Max-Age": "86400"
        }
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const url = new URL(request.url);
    const seg = url.pathname.replace(/^\/(?:media\/)?/, "").replace(/\/+$/, "");
    if (!seg) return new Response("WebTok Media Worker OK", { status: 200 });
    if (!GDRIVE_ID_RE.test(seg)) return new Response("Invalid file ID", { status: 400 });

    const rawRange = request.headers.get("Range");
    const validRange = rawRange && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(rawRange.trim())
      ? rawRange.trim()
      : null;

    // Use Cloudflare edge cache for non-range requests (avatars, photos, stickers, small audio)
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    if (!validRange && request.method === "GET") {
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
    }

    try {
      const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(seg)}?alt=media`;
      const reqHeaders = {};
      if (validRange) reqHeaders.Range = clampOpenRange(validRange);

      let tok = await getAccessToken(env, false);
      let up = await fetch(driveUrl, {
        method: request.method,
        headers: { ...reqHeaders, Authorization: "Bearer " + tok }
      });
      if (up.status === 401) {
        tok = await getAccessToken(env, true);
        up = await fetch(driveUrl, {
          method: request.method,
          headers: { ...reqHeaders, Authorization: "Bearer " + tok }
        });
      }

      if (up.status !== 200 && up.status !== 206) {
        const st = (up.status === 404 || up.status === 416) ? up.status : 502;
        const errHeaders = new Headers({ "Access-Control-Allow-Origin": "*" });
        if (up.headers.get("content-range")) errHeaders.set("Content-Range", up.headers.get("content-range"));
        return new Response(null, { status: st, headers: errHeaders });
      }

      const outHeaders = new Headers();
      outHeaders.set("Access-Control-Allow-Origin", "*");
      outHeaders.set("Accept-Ranges", "bytes");
      outHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
      outHeaders.set("Content-Type", up.headers.get("content-type") || "video/mp4");
      if (up.headers.get("content-length")) outHeaders.set("Content-Length", up.headers.get("content-length"));
      if (up.headers.get("content-range")) outHeaders.set("Content-Range", up.headers.get("content-range"));
      outHeaders.set("ETag", up.headers.get("etag") || `"gd-${seg}"`);

      const resp = new Response(request.method === "HEAD" ? null : up.body, {
        status: up.status,
        headers: outHeaders
      });

      const clNum = Number(up.headers.get("content-length") || 0);
      if (!validRange && request.method === "GET" && up.status === 200 && clNum > 0 && clNum <= 25 * 1024 * 1024) {
        ctx.waitUntil(cache.put(cacheKey, resp.clone()));
      }
      return resp;
    } catch (e) {
      return new Response("Could not stream media", { status: 502, headers: { "Access-Control-Allow-Origin": "*" } });
    }
  }
};
