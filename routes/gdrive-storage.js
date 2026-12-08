/* Lightweight Google Drive v3 streaming storage for Web Tok (pure fetch + Node https, zero heavy SDKs) */
const https = require("https");
const http = require("http");
const mountBandwidthOptimizer = require("./bandwidth");

const GDRIVE_ID_RE = /^[A-Za-z0-9_-]{10,120}$/;
const VIDEO_MIME_RE = /^(?:video\/(mp4|webm|quicktime|x-m4v)|image\/(jpeg|png|webp|gif)|audio\/(mpeg|mp3|wav|x-wav|ogg|aac|mp4|webm|x-m4a))$/i;
const MAX_UPLOAD_BYTES = 105 * 1024 * 1024; // 105 MB hard cap
const VIDEO_CHUNK_BYTES = 2 * 1024 * 1024; // Clamp open-ended Range requests to 2 MB chunks to save Render bandwidth
const OWNER_TTL_MS = 30 * 60 * 1000;

let tokenCache = { token: "", exp: 0 };
let inflightRefresh = null;
const userFolderCache = new Map();
const recentOwners = new Map();
const etagCache = new Map(); // fileId -> etag

function cfg() {
  return {
    provider: String(process.env.STORAGE_PROVIDER || "").trim().toLowerCase(),
    clientId: String(process.env.GDRIVE_CLIENT_ID || "").trim(),
    clientSecret: String(process.env.GDRIVE_CLIENT_SECRET || "").trim(),
    refreshToken: String(process.env.GDRIVE_REFRESH_TOKEN || "").trim(),
    folderId: String(process.env.GDRIVE_FOLDER_ID || "").trim()
  };
}

function isGDriveConfigured() {
  const c = cfg();
  return !!(c.clientId && c.clientSecret && c.refreshToken && c.folderId);
}

function isGDriveEnabled() {
  return cfg().provider === "gdrive" && isGDriveConfigured();
}

function stripGDrivePrefix(raw) {
  let s = String(raw || "").trim();
  if (s.startsWith("videos/")) s = s.slice(7);
  if (s.startsWith("gdrive:")) s = s.slice(7);
  return s;
}

function registerGDriveUploadOwner(fileId, uid) {
  if (!GDRIVE_ID_RE.test(String(fileId || "")) || !uid) return;
  const now = Date.now();
  recentOwners.set(String(fileId), { uid: String(uid), exp: now + OWNER_TTL_MS });
  if (recentOwners.size > 500) {
    for (const [k, v] of recentOwners) if (v.exp <= now) recentOwners.delete(k);
  }
}

function isRecentGDriveUploadOwner(fileId, uid) {
  const id = stripGDrivePrefix(fileId);
  const rec = recentOwners.get(id);
  if (!rec) return false;
  if (rec.exp <= Date.now()) { recentOwners.delete(id); return false; }
  return rec.uid === String(uid || "");
}

async function getAccessToken(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && tokenCache.token && tokenCache.exp - 60000 > now) {
    return tokenCache.token;
  }
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    const c = cfg();
    if (!c.clientId || !c.clientSecret || !c.refreshToken) {
      throw new Error("Google Drive credentials not configured.");
    }
    const body = new URLSearchParams({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      refresh_token: c.refreshToken,
      grant_type: "refresh_token"
    });
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(15000)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      throw new Error(`Google OAuth refresh failed (${r.status}): ${j.error_description || j.error || "unknown"}`);
    }
    tokenCache = {
      token: j.access_token,
      exp: Date.now() + (Number(j.expires_in) || 3500) * 1000
    };
    return tokenCache.token;
  })().finally(() => { inflightRefresh = null; });

  return inflightRefresh;
}

async function gdriveFetch(url, opts = {}, retryOn401 = true) {
  const tok = await getAccessToken(false);
  const headers = { ...(opts.headers || {}), Authorization: "Bearer " + tok };
  let r = await fetch(url, { ...opts, headers });
  if (r.status === 401 && retryOn401) {
    const tok2 = await getAccessToken(true);
    r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: "Bearer " + tok2 } });
  }
  return r;
}

async function getOrCreateUserFolder(uid, parentFolderId) {
  const parent = String(parentFolderId || cfg().folderId || "").trim();
  const safeUid = String(uid || "").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 80);
  if (!parent || !safeUid) return parent;
  const cacheKey = `${parent}:${safeUid}`;
  if (userFolderCache.has(cacheKey)) return userFolderCache.get(cacheKey);

  const q = `name='${safeUid}' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`;
  const sr = await gdriveFetch(searchUrl, { method: "GET", signal: AbortSignal.timeout(15000) });
  if (sr.ok) {
    const sj = await sr.json().catch(() => ({}));
    const existing = sj.files && sj.files[0] && sj.files[0].id;
    if (existing) {
      userFolderCache.set(cacheKey, existing);
      return existing;
    }
  }

  const cr = await gdriveFetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: safeUid,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parent]
    }),
    signal: AbortSignal.timeout(15000)
  });
  const cj = await cr.json().catch(() => ({}));
  if (!cr.ok || !cj.id) {
    throw new Error(`Could not create user Drive folder (${cr.status}): ${cj?.error?.message || "unknown"}`);
  }
  userFolderCache.set(cacheKey, cj.id);
  return cj.id;
}

async function uploadToGDrive(bufferOrStream, filename, mimeType, contentLength, uid, overrideFolderId) {
  const cleanName = String(filename || `video_${Date.now()}.mp4`).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "video.mp4";
  const ct = String(mimeType || "video/mp4").split(";")[0].trim();
  const cLen = Number(contentLength);
  if (Number.isFinite(cLen) && cLen > MAX_UPLOAD_BYTES) {
    throw new Error("Video exceeds maximum upload size (105 MB).");
  }

  const folderId = overrideFolderId
    ? String(overrideFolderId).trim()
    : (uid ? await getOrCreateUserFolder(uid, cfg().folderId) : cfg().folderId);
  const initHeaders = {
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": ct
  };
  if (Number.isFinite(cLen) && cLen > 0) initHeaders["X-Upload-Content-Length"] = String(Math.floor(cLen));

  const initRes = await gdriveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size",
    {
      method: "POST",
      headers: initHeaders,
      body: JSON.stringify({ name: cleanName, parents: [folderId] }),
      signal: AbortSignal.timeout(15000)
    }
  );
  if (!initRes.ok) {
    const errTxt = await initRes.text().catch(() => "");
    throw new Error(`Drive resumable init failed (${initRes.status}): ${errTxt.slice(0, 200)}`);
  }
  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) throw new Error("Drive resumable upload did not return a Location URL.");

  const target = new URL(uploadUrl);
  const transport = target.protocol === "http:" ? http : https;

  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, val) => { if (!settled) { settled = true; err ? reject(err) : resolve(val); } };

    const putHeaders = { "Content-Type": ct };
    if (Number.isFinite(cLen) && cLen > 0) putHeaders["Content-Length"] = String(Math.floor(cLen));

    const upReq = transport.request(target, { method: "PUT", headers: putHeaders }, upRes => {
      let raw = "";
      upRes.setEncoding("utf8");
      upRes.on("data", ch => { if (raw.length < 32768) raw += ch; });
      upRes.on("end", () => {
        let j = {};
        try { j = JSON.parse(raw); } catch {}
        if (upRes.statusCode >= 200 && upRes.statusCode < 300 && j.id) {
          return done(null, j.id);
        }
        done(new Error(`Drive upload failed (${upRes.statusCode}): ${(j.error && j.error.message) || raw.slice(0, 200)}`));
      });
    });
    upReq.setTimeout(300000, () => { upReq.destroy(new Error("Drive upload timed out.")); });
    upReq.on("error", err => done(err));

    if (Buffer.isBuffer(bufferOrStream) || typeof bufferOrStream === "string") {
      const buf = Buffer.isBuffer(bufferOrStream) ? bufferOrStream : Buffer.from(bufferOrStream);
      if (buf.length > MAX_UPLOAD_BYTES) {
        upReq.destroy();
        return done(new Error("Video exceeds maximum upload size (105 MB)."));
      }
      upReq.end(buf);
      return;
    }

    let seen = 0;
    bufferOrStream.on("data", chunk => {
      seen += chunk.length;
      if (seen > MAX_UPLOAD_BYTES) {
        const err = new Error("Video exceeds maximum upload size (105 MB).");
        bufferOrStream.destroy(err);
        upReq.destroy(err);
        done(err);
      }
    });
    bufferOrStream.on("error", err => { upReq.destroy(err); done(err); });
    bufferOrStream.on("aborted", () => { const err = new Error("Client aborted upload."); upReq.destroy(err); done(err); });
    bufferOrStream.pipe(upReq);
  });
}

async function deleteFromGDrive(fileIds) {
  const list = (Array.isArray(fileIds) ? fileIds : [fileIds])
    .map(stripGDrivePrefix)
    .filter(id => GDRIVE_ID_RE.test(id));
  if (!list.length || !isGDriveConfigured()) return;

  for (const id of list) {
    etagCache.delete(id);
    try {
      const r = await gdriveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
        method: "DELETE",
        signal: AbortSignal.timeout(15000)
      });
      if (![200, 204, 404].includes(r.status)) {
        console.warn(`GDrive delete ${id} returned HTTP ${r.status}`);
      }
    } catch (e) {
      console.warn(`GDrive delete ${id} failed:`, e.message);
    }
  }
}

async function deleteUserGDriveFolder(uid) {
  const parent = String(cfg().folderId || "").trim();
  const safeUid = String(uid || "").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 80);
  if (!parent || !safeUid || !isGDriveConfigured()) return;
  const cacheKey = `${parent}:${safeUid}`;
  let folderId = userFolderCache.get(cacheKey);
  if (!folderId) {
    const q = `name='${safeUid}' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=5`;
    const sr = await gdriveFetch(searchUrl, { method: "GET", signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (sr && sr.ok) {
      const sj = await sr.json().catch(() => ({}));
      const ids = (sj.files || []).map(f => f.id).filter(Boolean);
      if (ids.length) {
        await deleteFromGDrive(ids);
        userFolderCache.delete(cacheKey);
        return;
      }
    }
    return;
  }
  await deleteFromGDrive([folderId]);
  userFolderCache.delete(cacheKey);
}

function clampOpenRange(rawRange) {
  const m = /^bytes=(\d+)-$/.exec(rawRange);
  if (!m) return rawRange;
  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0) return rawRange;
  return `bytes=${start}-${start + VIDEO_CHUNK_BYTES - 1}`;
}

function mountGDriveRoutes({ app, uidFrom, HttpError, limit }) {
  // Mount HTML minifier, ETag/304, and long-term static asset caching before HTML/static routes
  mountBandwidthOptimizer(app);

  const uploadGuard = typeof limit === "function" ? limit(40, 600000) : (_req, _res, next) => next();

  app.put("/api/media/gdrive/upload", uploadGuard, async (req, res) => {
    try {
      const uid = uidFrom(req);
      if (!uid) return res.status(401).json({ data: null, error: { message: "Sign in required" } });
      const bucket = String(req.query.bucket || "videos");
      if (bucket === "videos" && req.wt && Array.isArray(req.wt.restrictions) && req.wt.restrictions.includes("post")) {
        return res.status(403).json({ data: null, error: { message: "You aren't allowed to post videos right now." } });
      }
      if (!isGDriveEnabled()) {
        return res.status(503).json({ data: null, error: { message: "Google Drive storage is not enabled." } });
      }
      const contentType = String(req.headers["content-type"] || "video/mp4").split(";")[0].trim();
      if (!VIDEO_MIME_RE.test(contentType)) {
        return res.status(400).json({ data: null, error: { message: "File type not allowed" } });
      }
      const contentLength = Number(req.headers["content-length"] || 0);
      if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ data: null, error: { message: "Video exceeds maximum upload size (105 MB)." } });
      }
      const rawName = String(req.query.name || `video_${Date.now()}.mp4`);
      const cleanName = rawName.split("/").pop().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || `video_${Date.now()}.mp4`;

      const fileId = await uploadToGDrive(req, cleanName, contentType, contentLength || undefined, uid);
      registerGDriveUploadOwner(fileId, uid);
      return res.json({
        data: {
          fileId,
          storagePath: `gdrive:${fileId}`,
          publicUrl: `/api/media/gdrive/${fileId}`
        },
        error: null
      });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : (/exceeds maximum/i.test(String(e.message)) ? 413 : 500);
      console.error("GDrive upload error:", e.message);
      if (!res.headersSent) {
        res.status(status).json({ data: null, error: { message: e.message || "Upload failed" } });
      }
    }
  });

  async function streamMedia(req, res, isHead) {
    const fileId = String(req.params.fileId || "").trim();
    if (!GDRIVE_ID_RE.test(fileId)) return res.status(400).end("Invalid file ID");

    // Offload media streaming to Cloudflare Worker when configured (saves ~95% Render bandwidth!)
    const proxyBase = String(process.env.GDRIVE_MEDIA_PROXY_URL || "").trim().replace(/\/+$/, "");
    if (proxyBase) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return res.redirect(302, `${proxyBase}/${encodeURIComponent(fileId)}`);
    }

    if (!isGDriveConfigured()) return res.status(503).end("Google Drive storage not configured");

    const rawRange = typeof req.headers.range === "string" && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(req.headers.range.trim())
      ? req.headers.range.trim()
      : null;

    // Instant 0-byte 304 Not Modified for cached immutable media
    const inm = String(req.headers["if-none-match"] || "").trim();
    const cachedEtag = etagCache.get(fileId);
    if (!rawRange && inm && cachedEtag && (inm === cachedEtag || inm === "W/" + cachedEtag)) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("ETag", cachedEtag);
      return res.status(304).end();
    }

    const range = rawRange ? clampOpenRange(rawRange) : null;

    const ac = new AbortController();
    const onClose = () => { if (!res.writableEnded) ac.abort(); };
    req.on("close", onClose);

    try {
      const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
      const reqHeaders = range ? { Range: range } : {};
      let tok = await getAccessToken(false);
      let up = await fetch(driveUrl, {
        method: isHead ? "HEAD" : "GET",
        headers: { ...reqHeaders, Authorization: "Bearer " + tok },
        signal: ac.signal
      });
      if (up.status === 401) {
        tok = await getAccessToken(true);
        up = await fetch(driveUrl, {
          method: isHead ? "HEAD" : "GET",
          headers: { ...reqHeaders, Authorization: "Bearer " + tok },
          signal: ac.signal
        });
      }

      if (![200, 206].includes(up.status)) {
        const st = [404, 416].includes(up.status) ? up.status : 502;
        if (up.headers.get("content-range")) res.setHeader("Content-Range", up.headers.get("content-range"));
        return res.status(st).end();
      }

      res.status(up.status);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      const ct = up.headers.get("content-type") || "video/mp4";
      res.setHeader("Content-Type", ct);
      const cl = up.headers.get("content-length");
      if (cl) res.setHeader("Content-Length", cl);
      const cr = up.headers.get("content-range");
      if (cr) res.setHeader("Content-Range", cr);
      const etag = up.headers.get("etag") || `"gd-${fileId}"`;
      res.setHeader("ETag", etag);
      if (etagCache.size >= 2000) etagCache.delete(etagCache.keys().next().value);
      etagCache.set(fileId, etag);

      if (isHead || !up.body) return res.end();

      const { Readable } = require("stream");
      const nodeStream = typeof up.body.pipe === "function" ? up.body : Readable.fromWeb(up.body);
      nodeStream.on("error", () => { if (!res.writableEnded) res.end(); });
      nodeStream.pipe(res);
    } catch (e) {
      if (e && e.name === "AbortError") return;
      if (!res.headersSent) res.status(502).end("Could not stream video");
    } finally {
      req.off("close", onClose);
    }
  }

  app.get("/api/media/gdrive/:fileId", (req, res) => streamMedia(req, res, false));
  app.head("/api/media/gdrive/:fileId", (req, res) => streamMedia(req, res, true));
}

module.exports = {
  isGDriveConfigured,
  isGDriveEnabled,
  getAccessToken,
  gdriveFetch,
  getOrCreateUserFolder,
  uploadToGDrive,
  deleteFromGDrive,
  deleteUserGDriveFolder,
  registerGDriveUploadOwner,
  isRecentGDriveUploadOwner,
  mountGDriveRoutes,
  _resetForTests: () => { tokenCache = { token: "", exp: 0 }; userFolderCache.clear(); recentOwners.clear(); etagCache.clear(); }
};
