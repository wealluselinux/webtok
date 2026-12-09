/* Web Tok server: static site + JSON API on Turso (libSQL) with our own login, and Cloudflare R2 / Google Drive for video/avatar/sound files.
   Environment (set in Render): TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, JWT_SECRET, R2_ACCOUNT_ID, R2_BUCKET,
   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL, STORAGE_PROVIDER, GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN, GDRIVE_FOLDER_ID */
const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createClient } = require("@libsql/client");
const {
  isGDriveEnabled,
  uploadToGDrive,
  deleteFromGDrive,
  deleteUserGDriveFolder,
  isRecentGDriveUploadOwner,
  mountGDriveRoutes
} = require("./routes/gdrive-storage");

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 24) { console.error("Set JWT_SECRET (24+ characters) in the environment."); process.exit(1); }
const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/$/, "");
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || "").trim();
const db = createClient({ url: process.env.TURSO_DATABASE_URL || "file:local.db", authToken: process.env.TURSO_AUTH_TOKEN });

class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const nowIso = () => new Date().toISOString();
const rowsOf = rs => rs.rows.map(r => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]])));
const run = async (sql, args = []) => rowsOf(await db.execute({ sql, args }));

/* ---------------- tables, and who may do what (replaces Supabase row-level security) ---------------- */
const TABLES = {
  profiles:    { cols: ["id", "username", "display_name", "bio", "avatar_url", "theme", "created_at", "verified", "verified_at"], pk: ["id"], json: ["theme"], bool: ["verified"] },
  videos:      { cols: ["id", "user_id", "title", "description", "captions", "video_url", "storage_path", "orientation", "created_at", "hashtags", "media_type", "photos"], pk: ["id"], json: ["hashtags", "photos"] },
  likes:       { cols: ["video_id", "user_id", "created_at"], pk: ["video_id", "user_id"] },
  comments:    { cols: ["id", "video_id", "user_id", "text", "parent_id", "created_at"], pk: ["id"] },
  follows:     { cols: ["follower_id", "following_id", "created_at"], pk: ["follower_id", "following_id"] },
  messages:    { cols: ["id", "sender_id", "recipient_id", "body", "created_at"], pk: ["id"] },
  video_views: { cols: ["user_id", "video_id", "liked", "created_at"], pk: ["user_id", "video_id"], bool: ["liked"] },
};
const POLICY = {
  profiles:    { read: "public", owner: "id", write: ["update", "upsert"], upd: ["username", "display_name", "bio", "avatar_url", "theme"] },
  videos:      { read: "public", owner: "user_id", write: ["insert", "delete"] },
  likes:       { read: "public", owner: "user_id", write: ["insert", "delete"] },
  comments:    { read: "public", owner: "user_id", write: ["insert", "delete"] },
  follows:     { read: "public", owner: "follower_id", write: ["insert", "delete"] },
  messages:    { read: "party", owner: "sender_id", write: ["insert"] },
  video_views: { read: "own", owner: "user_id", write: ["insert", "update", "upsert"], upd: ["liked"] },
};
const TEXT_ID = new Set(["videos", "comments"]);

async function migrate() {
  const cols = (await db.execute("PRAGMA table_info(videos)")).rows.map(r => r[1]);
  if (!cols.includes("hashtags")) await db.execute("ALTER TABLE videos ADD COLUMN hashtags TEXT NOT NULL DEFAULT '[]'");
  if (!cols.includes("description")) await db.execute("ALTER TABLE videos ADD COLUMN description TEXT");
  if (!cols.includes("captions")) await db.execute("ALTER TABLE videos ADD COLUMN captions TEXT");
  if (!cols.includes("media_type")) await db.execute("ALTER TABLE videos ADD COLUMN media_type TEXT NOT NULL DEFAULT 'video'");
  if (!cols.includes("photos")) await db.execute("ALTER TABLE videos ADD COLUMN photos TEXT NOT NULL DEFAULT '[]'");
  const ccols = (await db.execute("PRAGMA table_info(comments)")).rows.map(r => r[1]);
  if (!ccols.includes("parent_id")) await db.execute("ALTER TABLE comments ADD COLUMN parent_id TEXT");
  const pcols = (await db.execute("PRAGMA table_info(profiles)")).rows.map(r => r[1]);
  if (!pcols.includes("verified")) await db.execute("ALTER TABLE profiles ADD COLUMN verified INTEGER NOT NULL DEFAULT 0");
  if (!pcols.includes("verified_at")) await db.execute("ALTER TABLE profiles ADD COLUMN verified_at TEXT");
  await db.batch([
    "CREATE TABLE IF NOT EXISTS video_views (user_id TEXT NOT NULL, video_id TEXT NOT NULL, liked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, PRIMARY KEY (user_id, video_id))",
    "CREATE INDEX IF NOT EXISTS idx_videos_user ON videos(user_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_comments_video ON comments(video_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_likes_video ON likes(video_id)",
    "CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id)",
    "CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, recipient_id)",
    "CREATE TABLE IF NOT EXISTS user_blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (blocker_id, blocked_id))",
    "CREATE INDEX IF NOT EXISTS idx_ublock_blocked ON user_blocks(blocked_id)",
    "CREATE TABLE IF NOT EXISTS google_links (user_id TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, google_email TEXT NOT NULL, google_name TEXT, linked_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS tiktok_links (user_id TEXT PRIMARY KEY, tiktok_handle TEXT NOT NULL UNIQUE, tiktok_nickname TEXT, linked_at TEXT NOT NULL)",
    `CREATE TABLE IF NOT EXISTS verification_applications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      extra TEXT,
      stats_json TEXT NOT NULL DEFAULT '{}',
      ai_verdict TEXT NOT NULL DEFAULT 'PENDING',
      ai_score INTEGER,
      ai_reason TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT,
      reviewed_at TEXT,
      decision_note TEXT,
      created_at TEXT NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_verif_apps_user ON verification_applications(user_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_verif_apps_status ON verification_applications(status, created_at DESC)",
  ], "write");
}

/* ---------------- login (our own, replaces Supabase Auth) ---------------- */
const publicUser = u => ({ id: u.id, email: u.email, user_metadata: safeJson(u.raw_user_meta_data, {}) });
function safeJson(s, d) { try { return typeof s === "string" ? JSON.parse(s) : (s ?? d); } catch { return d; } }
function makeSession(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: jwt.sign({ sub: u.id, email: u.email, t: "a" }, JWT_SECRET, { expiresIn: "1h" }),
    refresh_token: jwt.sign({ sub: u.id, t: "r" }, JWT_SECRET, { expiresIn: "60d" }),
    token_type: "bearer", expires_in: 3600, expires_at: exp, user: publicUser(u),
  };
}
function uidFrom(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  try { const p = jwt.verify(h.slice(7), JWT_SECRET); return p.t === "a" ? p.sub : null; } catch { return null; }
}
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const k = req.ip + req.path, n = Date.now(), h = hits.get(k);
    if (!h || h.reset < n) { hits.set(k, { c: 1, reset: n + windowMs }); return next(); }
    if (++h.c > max) return res.status(429).json({ error: { message: "Too many attempts. Try again in a few minutes." } });
    next();
  };
}
setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (v.reset < n) hits.delete(k); }, 600000).unref();
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const weakPassword = p => typeof p !== "string" || p.length < 10 || p.length > 128 || !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p) || !/[^A-Za-z0-9]/.test(p);

/* ---------------- query engine ---------------- */
const norm = v => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : (v !== null && typeof v === "object") ? JSON.stringify(v) : v);
function cond(t, f, args) {
  if (!f || !TABLES[t].cols.includes(f.c)) throw new HttpError(400, "Unknown column");
  const c = `"${f.c}"`;
  switch (f.o) {
    case "eq": args.push(norm(f.v)); return `${c} = ?`;
    case "neq": args.push(norm(f.v)); return `${c} IS NOT ?`;
    case "gt": args.push(norm(f.v)); return `${c} > ?`;
    case "gte": args.push(norm(f.v)); return `${c} >= ?`;
    case "lt": args.push(norm(f.v)); return `${c} < ?`;
    case "lte": args.push(norm(f.v)); return `${c} <= ?`;
    case "like": case "ilike": args.push(String(f.v).slice(0, 100)); return `${c} LIKE ?`;
    case "is": return (f.v === null || f.v === "null") ? `${c} IS NULL` : `${c} = ${(f.v === true || f.v === "true") ? 1 : 0}`;
    case "in": {
      if (!Array.isArray(f.v) || f.v.length > 500) throw new HttpError(400, "Bad filter");
      if (!f.v.length) return "0";
      f.v.forEach(x => args.push(norm(x))); return `${c} IN (${f.v.map(() => "?").join(",")})`;
    }
    default: throw new HttpError(400, "Unknown filter");
  }
}
function where(t, p, scopeCol, uid, party) {
  const parts = [], args = [];
  (p.filters || []).slice(0, 20).forEach(f => parts.push(cond(t, f, args)));
  (p.ors || []).slice(0, 3).forEach(groups => {
    if (!Array.isArray(groups) || groups.length > 10) throw new HttpError(400, "Bad filter");
    parts.push("(" + groups.map(g => "(" + g.slice(0, 10).map(f => cond(t, f, args)).join(" AND ") + ")").join(" OR ") + ")");
  });
  if (scopeCol) { parts.push(`"${scopeCol}" = ?`); args.push(uid); }
  if (party) { parts.push(`("sender_id" = ? OR "recipient_id" = ?)`); args.push(uid, uid); }
  return { sql: parts.length ? " WHERE " + parts.join(" AND ") : "", args };
}
function outRow(t, r) {
  const T = TABLES[t];
  (T.json || []).forEach(c => { if (c in r) r[c] = safeJson(r[c], (c === "hashtags" || c === "photos") ? [] : {}); });
  (T.bool || []).forEach(c => { if (c in r) r[c] = !!r[c]; });
  return r;
}
const TAG = /^[a-z0-9_]{1,30}$/;
function cleanTags(v) {
  const a = Array.isArray(v) ? [...new Set(v.map(x => String(x).toLowerCase().replace(/^#/, "")))] : [];
  if (a.length < 1 || a.length > 5 || !a.every(x => TAG.test(x))) throw new HttpError(400, "Add 1 to 5 hashtags (letters, numbers, _).");
  return a;
}
const str = (v, min, max, what) => { if (typeof v !== "string" || v.trim().length < min || v.length > max) throw new HttpError(400, `Invalid ${what}`); return v; };

function cleanTheme(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  if (typeof raw.color === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.color)) out.color = raw.color;
  if (["auto", "light", "dark"].includes(raw.mode)) out.mode = raw.mode;
  if (typeof raw.wallpaper === "string") {
    const wp = raw.wallpaper.trim();
    if (!wp) out.wallpaper = "";
    else if (/^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}$/.test(wp)) out.wallpaper = wp;
    else if (R2_PUBLIC_URL && wp.startsWith(R2_PUBLIC_URL + "/avatars/")) out.wallpaper = wp.slice(0, 500);
    else if (/^(radial-gradient|linear-gradient)\([a-zA-Z0-9#%,.\s()-]+\)$/.test(wp) && wp.length <= 500) out.wallpaper = wp;
  }
  return out;
}

function gdriveKeyFromUrl(u) {
  const m = /^\/api\/media\/gdrive\/([A-Za-z0-9_-]{10,120})/.exec(String(u || "").trim());
  return m ? `gdrive:${m[1]}` : null;
}
const GDRIVE_STORAGE_RE = /^gdrive:([A-Za-z0-9_-]{10,120})$/;

async function prepareRow(t, raw, uid, op) {
  const T = TABLES[t], P = POLICY[t], row = {};
  for (const c of T.cols) if (raw && raw[c] !== undefined) row[c] = raw[c];
  row[P.owner] = uid;
  if (TEXT_ID.has(t)) row.id = crypto.randomUUID();
  if (T.cols.includes("created_at")) row.created_at = nowIso();
  if (t === "videos") {
    str(row.title, 1, 100, "title");
    if (typeof row.storage_path === "string" && row.storage_path.startsWith("gdrive:")) {
      const m = GDRIVE_STORAGE_RE.exec(row.storage_path);
      if (!m) throw new HttpError(400, "Invalid Google Drive file path");
      row.video_url = `/api/media/gdrive/${m[1]}`;
    } else {
      if (typeof row.storage_path !== "string" || !row.storage_path.startsWith(uid + "/") || /\.\./.test(row.storage_path)) throw new HttpError(400, "Invalid file path");
      row.video_url = `${R2_PUBLIC_URL}/videos/${row.storage_path}`;
    }
    row.orientation = ["portrait", "landscape", "square"].includes(row.orientation) ? row.orientation : "portrait";
    row.hashtags = cleanTags(row.hashtags);
    row.description = row.description != null ? String(row.description).trim().slice(0, 300) || null : null;
    row.captions = row.captions != null ? String(row.captions).trim().slice(0, 500) || null : null;
    row.media_type = row.media_type === "photo" ? "photo" : "video";
    if (row.media_type === "photo") {
      const rawPhotos = Array.isArray(row.photos) ? row.photos : [];
      const cleanPhotos = rawPhotos
        .map(u => String(u || "").trim())
        .filter(u => /^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}$/.test(u) || (R2_PUBLIC_URL && u.startsWith(R2_PUBLIC_URL + "/")))
        .slice(0, 35);
      row.photos = cleanPhotos.length ? cleanPhotos : [row.video_url];
      row.video_url = row.photos[0];
    } else {
      row.photos = [];
    }
  }
  if (t === "comments") {
    str(row.text, 1, 500, "comment");
    if (!(await run("SELECT 1 FROM videos WHERE id = ?", [row.video_id])).length) throw new HttpError(404, "Video not found");
    row.parent_id = row.parent_id ? String(row.parent_id) : null;
  }
  if (t === "likes" && !(await run("SELECT 1 FROM videos WHERE id = ?", [row.video_id])).length) throw new HttpError(404, "Video not found");
  if (t === "follows") {
    if (row.following_id === uid) throw new HttpError(400, "You can't follow yourself");
    if (!(await run("SELECT 1 FROM profiles WHERE id = ?", [row.following_id])).length) throw new HttpError(404, "User not found");
    if ((await run("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [uid, row.following_id])).length) {
      throw new HttpError(403, "Unblock this user before following them");
    }
    if ((await run("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [row.following_id, uid])).length) {
      throw new HttpError(404, "User not found");
    }
  }
  if (t === "messages") {
    str(row.body, 1, 1000, "message");
    if ((await run("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [uid, row.recipient_id])).length) {
      throw new HttpError(403, "You blocked this user.");
    }
    if ((await run("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [row.recipient_id, uid])).length) {
      throw new HttpError(403, "You can only message friends");
    }
    const f = await run(`SELECT COUNT(*) n FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)`, [uid, row.recipient_id, row.recipient_id, uid]);
    if (f[0].n < 2) throw new HttpError(403, "You can only message friends");
  }
  if (t === "profiles") {
    if (row.username !== undefined && !/^[a-z0-9_.]{3,20}$/.test(row.username = String(row.username).toLowerCase())) throw new HttpError(400, "Invalid username");
    if (row.display_name != null && String(row.display_name).length > 40) throw new HttpError(400, "Display name too long");
    if (row.bio != null && String(row.bio).length > 160) throw new HttpError(400, "Bio too long");
    const isGDriveAv = /^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}(?:\?[a-zA-Z0-9_=&-]+)?$/.test(String(row.avatar_url || ""));
    if (row.avatar_url && !isGDriveAv && (!R2_PUBLIC_URL || !String(row.avatar_url).startsWith(R2_PUBLIC_URL + "/avatars/"))) throw new HttpError(400, "Invalid avatar");
    if (row.theme !== undefined) row.theme = cleanTheme(row.theme);
  }
  if (t === "video_views") { row.liked = !!row.liked; }
  for (const c of (T.json || [])) if (row[c] !== undefined) row[c] = JSON.stringify(row[c]);
  for (const c of Object.keys(row)) row[c] = norm(row[c]);
  return row;
}

async function runQuery(p, uid) {
  const t = p.table, T = TABLES[t], P = POLICY[t];
  if (!T) throw new HttpError(400, "Unknown table");
  const op = p.op;
  if (op === "select") {
    if (P.read !== "public" && !uid) throw new HttpError(401, "Sign in required");
    if (t === "likes") {
      const asksUser = (p.filters || []).some(f => f && f.c === "user_id" && f.v !== uid);
      if (asksUser) throw new HttpError(403, "Liked videos are private");
    }
    const cols = (p.columns || "*") === "*" ? T.cols : String(p.columns).split(",").map(s => s.trim()).filter(Boolean);
    if (!cols.length || !cols.every(c => T.cols.includes(c))) throw new HttpError(400, "Unknown column");
    const w = where(t, p, P.read === "own" ? P.owner : null, uid, P.read === "party");
    const appendCond = (sqlFrag, extraArgs) => {
      w.sql = w.sql ? `${w.sql} AND (${sqlFrag})` : ` WHERE (${sqlFrag})`;
      w.args.push(...extraArgs);
    };
    if (uid) {
      if (t === "videos") {
        appendCond(
          `"user_id" NOT IN (SELECT blocked_id FROM user_blocks WHERE blocker_id = ? UNION SELECT blocker_id FROM user_blocks WHERE blocked_id = ?)`,
          [uid, uid]
        );
      } else if (t === "profiles") {
        appendCond(
          `"id" NOT IN (SELECT blocker_id FROM user_blocks WHERE blocked_id = ?)`,
          [uid]
        );
      } else if (t === "comments") {
        appendCond(
          `"user_id" NOT IN (SELECT blocked_id FROM user_blocks WHERE blocker_id = ? UNION SELECT blocker_id FROM user_blocks WHERE blocked_id = ?)`,
          [uid, uid]
        );
      }
    }
    let count = null;
    if (p.count || p.head) count = (await run(`SELECT COUNT(*) n FROM ${t}${w.sql}`, w.args))[0].n;
    if (p.head) return { data: null, count };
    const order = (p.order || []).slice(0, 3).map(o => { if (!T.cols.includes(o.c)) throw new HttpError(400, "Unknown column"); return `"${o.c}" ${o.asc === false ? "DESC" : "ASC"}`; });
    const lim = Math.min(Math.max(parseInt(p.limit) || 1000, 1), 1000);
    let rows = (await run(`SELECT ${cols.map(c => `"${c}"`).join(",")} FROM ${t}${w.sql}${order.length ? " ORDER BY " + order.join(",") : ""} LIMIT ${lim}`, w.args)).map(r => outRow(t, r));
    if (p.single) {
      if (rows.length > 1 || (!rows.length && p.single === "one")) throw new HttpError(406, "Expected one row");
      return { data: rows[0] || null, count };
    }
    return { data: rows, count };
  }
  if (!uid) throw new HttpError(401, "Sign in required");
  if (!P.write.includes(op)) throw new HttpError(403, "Not allowed");
  const ret = async rows => {
    if (!p.returning) return { data: null };
    const out = [];
    for (const r of rows) {
      const w = r.__rowid ? ["id = ?", [r.__rowid]] : [T.pk.map(k => `"${k}" = ?`).join(" AND "), T.pk.map(k => r[k])];
      out.push(...(await run(`SELECT ${T.cols.map(c => `"${c}"`).join(",")} FROM ${t} WHERE ${w[0]}`, w[1])).map(x => outRow(t, x)));
    }
    return { data: p.single ? (out[0] || null) : out };
  };
  if (op === "insert" || op === "upsert") {
    const list = (Array.isArray(p.data) ? p.data : [p.data]).slice(0, 50);
    const done = [];
    for (const raw of list) {
      const row = await prepareRow(t, raw, uid, op);
      const names = Object.keys(row);
      let sql = `INSERT INTO ${t} (${names.map(c => `"${c}"`).join(",")}) VALUES (${names.map(() => "?").join(",")})`;
      if (op === "upsert") {
        const target = (p.onConflict ? String(p.onConflict).split(",").map(s => s.trim()) : T.pk).filter(c => T.cols.includes(c));
        const upd = names.filter(c => (P.upd || []).includes(c) && !target.includes(c));
        sql += p.ignoreDuplicates || !upd.length ? ` ON CONFLICT(${target.map(c => `"${c}"`).join(",")}) DO NOTHING`
          : ` ON CONFLICT(${target.map(c => `"${c}"`).join(",")}) DO UPDATE SET ${upd.map(c => `"${c}" = excluded."${c}"`).join(",")}`;
      }
      let oldAvatarKey = null;
      if (t === "profiles" && op === "upsert" && row.avatar_url) {
        const prev = (await run("SELECT avatar_url FROM profiles WHERE id = ?", [uid]))[0];
        if (prev?.avatar_url && prev.avatar_url !== row.avatar_url) oldAvatarKey = gdriveKeyFromUrl(prev.avatar_url);
      }
      const rs = await db.execute({ sql, args: names.map(c => row[c]) });
      if (oldAvatarKey) removeFromR2([oldAvatarKey]).catch(() => {});
      done.push(t === "messages" ? { ...row, __rowid: Number(rs.lastInsertRowid) } : row);
    }
    return ret(done);
  }
  if (op === "update") {
    const sets = Object.keys(p.data || {}).filter(c => (P.upd || []).includes(c));
    if (!sets.length) throw new HttpError(400, "Nothing to update");
    const probe = await prepareRow(t, { ...p.data }, uid, "update");
    let oldAvatarKey = null;
    if (t === "profiles" && sets.includes("avatar_url")) {
      const prev = (await run("SELECT avatar_url FROM profiles WHERE id = ?", [uid]))[0];
      if (prev?.avatar_url && prev.avatar_url !== probe.avatar_url) oldAvatarKey = gdriveKeyFromUrl(prev.avatar_url);
    }
    const w = where(t, p, P.owner, uid, false);
    await db.execute({ sql: `UPDATE ${t} SET ${sets.map(c => `"${c}" = ?`).join(",")}${w.sql}`, args: [...sets.map(c => probe[c]), ...w.args] });
    if (oldAvatarKey) removeFromR2([oldAvatarKey]).catch(() => {});
    if (!p.returning) return { data: null };
    const w2 = where(t, p, P.owner, uid, false);
    return { data: (await run(`SELECT ${T.cols.map(c => `"${c}"`).join(",")} FROM ${t}${w2.sql}`, w2.args)).map(r => outRow(t, r)) };
  }
  if (op === "delete") {
    if (!(p.filters || []).length && !(p.ors || []).length) throw new HttpError(400, "Delete needs a filter");
    const w = where(t, p, P.owner, uid, false);
    if (t === "videos") {
      const ids = (await run(`SELECT id FROM videos${w.sql}`, w.args)).map(r => r.id);
      for (const id of ids) await db.batch([{ sql: "DELETE FROM likes WHERE video_id = ?", args: [id] }, { sql: "DELETE FROM comments WHERE video_id = ?", args: [id] }, { sql: "DELETE FROM video_views WHERE video_id = ?", args: [id] }], "write");
    }
    await db.execute({ sql: `DELETE FROM ${t}${w.sql}`, args: w.args });
    return { data: null };
  }
  throw new HttpError(400, "Unknown operation");
}

/* ---------------- Cloudflare R2 + Google Drive storage ---------------- */
let s3 = null, S3 = null;
function r2() {
  if (!s3) {
    S3 = require("@aws-sdk/client-s3");
    s3 = new S3.S3Client({ region: "auto", endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } });
  }
  return { s3, S3 };
}
const BUCKETS = {
  videos: /^(?:video\/(mp4|webm|quicktime|x-m4v)|image\/(jpeg|png|webp|gif))$/,
  avatars: /^image\/(jpeg|png|webp|gif)$/,
  sounds: /^audio\/(mpeg|mp3|wav|x-wav|ogg|aac|mp4|webm|x-m4a)$/
};
const SAFE_PATH = /^[A-Za-z0-9-]{8,64}\/[A-Za-z0-9._-]{1,120}$/;
async function removeFromR2(keys) {
  if (!Array.isArray(keys) || !keys.length) return;
  const gdriveKeys = [];
  const r2Keys = [];
  for (const raw of keys) {
    const k = String(raw || "").trim();
    if (!k) continue;
    if (k.startsWith("gdrive:") || k.startsWith("videos/gdrive:")) {
      gdriveKeys.push(k);
    } else {
      r2Keys.push(k);
    }
  }
  if (gdriveKeys.length) {
    await deleteFromGDrive(gdriveKeys).catch(e => console.warn("GDrive delete failed:", e.message));
  }
  if (r2Keys.length && process.env.R2_ACCESS_KEY_ID) {
    try { const { s3, S3 } = r2(); await s3.send(new S3.DeleteObjectsCommand({ Bucket: process.env.R2_BUCKET, Delete: { Objects: r2Keys.map(Key => ({ Key })) } })); }
    catch (e) { console.warn("R2 delete failed:", e.message); }
  }
}

/* ---------------- routes ---------------- */
const app = express();
const server = http.createServer(app);
app.set("trust proxy", 1);
app.use(express.json({ limit: "200kb" }));
app.use((_q, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), geolocation=()"
  });
  next();
});
const wrap = fn => async (req, res) => {
  try { res.json(await fn(req, res)); }
  catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ data: null, error: { message: e.message, code: e.code } });
    if (/UNIQUE|constraint/i.test(String(e.message))) return res.status(409).json({ data: null, error: { message: /username/i.test(e.message) ? "That username is already taken" : "Already exists", code: "23505" } });
    console.error(e); res.status(500).json({ data: null, error: { message: "Server error" } });
  }
};

app.get("/privacy", (_q, res) => {
  try {
    let html = fs.readFileSync(path.join(__dirname, "public", "pages", "privacy.html"), "utf8");
    const extra = `
<h2>Sign in with Web Tok &amp; Cookies</h2>
<p>When you sign in to Web Tok or use <b>Sign in with Web Tok</b> on a third-party website, Web Tok stores a secure session cookie (<code>wt_sso</code>, set with <code>HttpOnly</code>, <code>Secure</code>, and <code>SameSite=None</code>) so the purple Web Tok account chooser can recognize your signed-in account across websites without making you re-enter your password every time.</p>
<p>When you approve signing in to a third-party website, Web Tok shares only your basic profile details (username, display name, profile picture, and email) with that app, and logs the authorization for security and abuse prevention. Approved Developer accounts and MCP API keys are also audit-logged.</p>
`;
    if (!html.includes("Sign in with Web Tok") && html.includes("</main>")) {
      html = html.replace("</main>", extra + "</main>");
    }
    res.type("html").send(html);
  } catch {
    res.sendFile(path.join(__dirname, "public", "pages", "privacy.html"));
  }
});

app.get(["/apk/webtok.apk", "/api/webtok.apk"], (_q, res) => {
  const apkPath = path.join(__dirname, "apk", "webtok.apk");
  if (!fs.existsSync(apkPath)) return res.status(404).json({ error: { message: "APK not found" } });
  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader("Content-Disposition", 'attachment; filename="WebTok.apk"');
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(apkPath);
});

require("./routes/extras")({ app, server, db, run, wrap, uidFrom, HttpError, limit, weakPassword, nowIso, removeFromR2 });
mountGDriveRoutes({ app, uidFrom, HttpError, limit });
require("./routes/dev-oauth")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, JWT_SECRET });

app.get("/config.js", (_q, res) => res.set("Cache-Control", "no-store").type("js")
  .send("window.WT_CONFIG=" + JSON.stringify({
    SUPABASE_URL: "local",
    SUPABASE_ANON_KEY: "local",
    R2_PUBLIC_URL,
    STORAGE_PROVIDER: isGDriveEnabled() ? "gdrive" : "r2",
    GOOGLE_CLIENT_ID
  }) + ";"));
app.get("/health", (_q, res) => res.json({ ok: true }));

app.post("/api/auth/signup", limit(8, 600000), wrap(async req => {
  const { email, password, data = {} } = req.body || {};
  const em = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || em.length > 120) throw new HttpError(400, "Enter a valid email.");
  if (weakPassword(password)) throw new HttpError(400, "Password needs 10+ characters with upper and lower case, a number and a symbol.");
  const username = String(data.username || "").toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(username)) throw new HttpError(400, "Invalid username");
  if ((await run("SELECT 1 FROM users WHERE email = ?", [em])).length) throw new HttpError(422, "User already registered");
  if ((await run("SELECT 1 FROM profiles WHERE lower(username) = ?", [username])).length) throw new HttpError(422, "That username is already taken");
  const id = crypto.randomUUID(), ts = nowIso();
  const meta = { username, display_name: String(data.display_name || "").slice(0, 40), bio: String(data.bio || "").slice(0, 160) };
  await db.batch([
    { sql: "INSERT INTO users (id, email, encrypted_password, raw_user_meta_data, created_at) VALUES (?,?,?,?,?)", args: [id, em, await bcrypt.hash(password, 10), JSON.stringify(meta), ts] },
    { sql: "INSERT INTO profiles (id, username, display_name, bio, avatar_url, theme, created_at) VALUES (?,?,?,?,NULL,'{}',?)", args: [id, username, meta.display_name || null, meta.bio, ts] },
  ], "write");
  if (app.locals.recordLoginDevice) await app.locals.recordLoginDevice(id, req, true);
  const u = { id, email: em, raw_user_meta_data: JSON.stringify(meta) };
  const session = makeSession(u);
  return { data: { user: session.user, session }, error: null };
}));
app.post("/api/auth/login", limit(20, 600000), wrap(async req => {
  const em = String(req.body?.email || "").trim().toLowerCase(), pw = String(req.body?.password || "");
  const u = (await run("SELECT * FROM users WHERE email = ?", [em]))[0];
  const ok = await bcrypt.compare(pw, u ? u.encrypted_password : DUMMY_HASH);
  if (!u || !ok) throw new HttpError(400, "Invalid login credentials");
  if (app.locals.forgetUser) app.locals.forgetUser(u.id);
  if (app.locals.recordLoginDevice) await app.locals.recordLoginDevice(u.id, req, false);
  const session = makeSession(u);
  return { data: { user: session.user, session }, error: null };
}));
app.post("/api/auth/refresh", limit(60, 600000), wrap(async req => {
  let p; try { p = jwt.verify(String(req.body?.refresh_token || ""), JWT_SECRET); } catch { throw new HttpError(401, "Session expired. Please sign in again."); }
  if (p.t !== "r") throw new HttpError(401, "Session expired. Please sign in again.");
  const u = (await run("SELECT * FROM users WHERE id = ?", [p.sub]))[0];
  if (!u) throw new HttpError(401, "Session expired. Please sign in again.");
  const session = makeSession(u);
  return { data: { user: session.user, session }, error: null, session };
}));

async function verifyGoogleIdToken(idToken) {
  if (!GOOGLE_CLIENT_ID) throw new HttpError(503, "Google sign-in is not configured yet.");
  const tok = String(idToken || "").trim();
  if (!tok || tok.length > 4096) throw new HttpError(400, "Missing Google sign-in token.");
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(tok), {
    signal: AbortSignal.timeout(10000)
  });
  const info = await r.json().catch(() => ({}));
  if (!r.ok || !info.sub || !info.email) throw new HttpError(401, "Invalid Google sign-in token.");
  if (info.aud !== GOOGLE_CLIENT_ID) throw new HttpError(401, "Google sign-in client mismatch.");
  if (!(info.email_verified === true || info.email_verified === "true")) throw new HttpError(401, "Your Google email is not verified.");
  if (Number(info.exp) && Number(info.exp) * 1000 <= Date.now()) throw new HttpError(401, "Google sign-in expired. Try again.");
  return {
    email: String(info.email).trim().toLowerCase(),
    name: String(info.name || "").trim().slice(0, 40),
    sub: String(info.sub)
  };
}

app.post("/api/auth/google", limit(20, 600000), wrap(async req => {
  const { credential, username, display_name } = req.body || {};
  const g = await verifyGoogleIdToken(credential);
  let existing = null;
  const linkedRow = (await run("SELECT user_id FROM google_links WHERE google_sub = ?", [g.sub]))[0];
  if (linkedRow) {
    existing = (await run("SELECT * FROM users WHERE id = ?", [linkedRow.user_id]))[0] || null;
  }
  if (!existing) {
    existing = (await run("SELECT * FROM users WHERE email = ?", [g.email]))[0] || null;
  }
  if (existing) {
    await db.execute({
      sql: "INSERT INTO google_links (user_id, google_sub, google_email, google_name, linked_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET google_sub = excluded.google_sub, google_email = excluded.google_email, google_name = excluded.google_name, linked_at = excluded.linked_at",
      args: [existing.id, g.sub, g.email, g.name || null, nowIso()]
    }).catch(() => {});
    if (app.locals.forgetUser) app.locals.forgetUser(existing.id);
    if (app.locals.recordLoginDevice) await app.locals.recordLoginDevice(existing.id, req, false);
    const prof = (await run("SELECT username, display_name, avatar_url FROM profiles WHERE id = ?", [existing.id]))[0] || null;
    const session = makeSession(existing);
    return { data: { user: session.user, session, profile: prof, isNew: false }, error: null };
  }
  if (!username) {
    let base = (g.name || g.email.split("@")[0] || "user").toLowerCase().replace(/[^a-z0-9_.]/g, "");
    if (base.length < 3) base = (base + "user").slice(0, 12);
    base = base.slice(0, 16);
    let suggested = base;
    if ((await run("SELECT 1 FROM profiles WHERE lower(username) = ?", [suggested])).length) {
      suggested = `${base.slice(0, 15)}${Math.floor(100 + Math.random() * 900)}`;
    }
    return { data: { needsUsername: true, email: g.email, display_name: g.name, suggestedUsername: suggested }, error: null };
  }
  const uname = String(username).trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(uname)) throw new HttpError(400, "Invalid username");
  if ((await run("SELECT 1 FROM profiles WHERE lower(username) = ?", [uname])).length) throw new HttpError(422, "That username is already taken");
  const dname = String(display_name != null ? display_name : g.name).trim().slice(0, 40);
  const id = crypto.randomUUID(), ts = nowIso();
  const meta = { username: uname, display_name: dname, bio: "", google_sub: g.sub };
  const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
  await db.batch([
    { sql: "INSERT INTO users (id, email, encrypted_password, raw_user_meta_data, created_at) VALUES (?,?,?,?,?)", args: [id, g.email, randomHash, JSON.stringify(meta), ts] },
    { sql: "INSERT INTO profiles (id, username, display_name, bio, avatar_url, theme, created_at) VALUES (?,?,?,?,NULL,'{}',?)", args: [id, uname, dname || null, "", ts] },
    { sql: "INSERT INTO google_links (user_id, google_sub, google_email, google_name, linked_at) VALUES (?,?,?,?,?)", args: [id, g.sub, g.email, g.name || null, ts] },
  ], "write");
  if (app.locals.recordLoginDevice) await app.locals.recordLoginDevice(id, req, true);
  const u = { id, email: g.email, raw_user_meta_data: JSON.stringify(meta) };
  const session = makeSession(u);
  return { data: { user: session.user, session, profile: { username: uname, display_name: dname || null, avatar_url: null }, isNew: true }, error: null };
}));

app.get("/api/account/google", wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  let row = (await run("SELECT google_email, google_name, linked_at FROM google_links WHERE user_id = ?", [uid]))[0];
  if (!row) {
    const u = (await run("SELECT email, raw_user_meta_data, created_at FROM users WHERE id = ?", [uid]))[0];
    const meta = safeJson(u?.raw_user_meta_data, {});
    if (meta && meta.google_sub && u?.email) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO google_links (user_id, google_sub, google_email, google_name, linked_at) VALUES (?,?,?,?,?)",
        args: [uid, String(meta.google_sub), u.email, meta.display_name || null, u.created_at || nowIso()]
      }).catch(() => {});
      row = { google_email: u.email, google_name: meta.display_name || null, linked_at: u.created_at || null };
    }
  }
  if (!row) return { data: { linked: false, email: null, name: null, linked_at: null }, error: null };
  return { data: { linked: true, email: row.google_email, name: row.google_name || null, linked_at: row.linked_at || null }, error: null };
}));

app.post("/api/account/google/link", limit(15, 600000), wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  const g = await verifyGoogleIdToken(req.body?.credential);
  const other = (await run("SELECT user_id FROM google_links WHERE google_sub = ? AND user_id != ?", [g.sub, uid]))[0];
  if (other) throw new HttpError(409, "That Google account is already linked to another Web Tok account.");
  const ts = nowIso();
  await db.execute({
    sql: "INSERT INTO google_links (user_id, google_sub, google_email, google_name, linked_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET google_sub = excluded.google_sub, google_email = excluded.google_email, google_name = excluded.google_name, linked_at = excluded.linked_at",
    args: [uid, g.sub, g.email, g.name || null, ts]
  });
  return { data: { linked: true, email: g.email, name: g.name || null, linked_at: ts }, error: null };
}));

app.post("/api/account/google/unlink", limit(15, 600000), wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  await db.execute({ sql: "DELETE FROM google_links WHERE user_id = ?", args: [uid] });
  const u = (await run("SELECT raw_user_meta_data FROM users WHERE id = ?", [uid]))[0];
  if (u) {
    const meta = safeJson(u.raw_user_meta_data, {});
    if (meta && meta.google_sub) {
      delete meta.google_sub;
      await db.execute({ sql: "UPDATE users SET raw_user_meta_data = ? WHERE id = ?", args: [JSON.stringify(meta), uid] }).catch(() => {});
    }
  }
  return { data: { linked: false }, error: null };
}));

/* ---------------- TikTok Transfer, Login & Account Linking ---------------- */
const TT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const ttVerifications = new Map(); // token -> { purpose, handle, code, verified, exp, bio, display_name, avatarUrl, linkedUserId, targetUid }
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of ttVerifications) if (v.exp <= now) ttVerifications.delete(k);
}, 300000).unref();

function cleanTikTokHandle(raw) {
  let s = String(raw || "").trim();
  const m = /tiktok\.com\/@([A-Za-z0-9._-]{1,40})/i.exec(s);
  if (m) s = m[1];
  s = s.replace(/^@+/, "").split(/[/?#\s]/)[0].trim();
  return s;
}

async function scrapeTikTokProfileDirect(handle) {
  try {
    const r = await fetch(`https://www.tiktok.com/@${encodeURIComponent(handle)}?_=${Date.now()}`, {
      headers: { "User-Agent": TT_UA, "Accept-Language": "en-US,en;q=0.9", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(10000)
    });
    const html = await r.text();
    const m = /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    if (m) {
      const json = JSON.parse(m[1]);
      const userDetail = json?.__DEFAULT_SCOPE__?.["webapp.user-detail"]?.userInfo?.user;
      if (userDetail && (userDetail.uniqueId || userDetail.nickname)) {
        return {
          uniqueId: String(userDetail.uniqueId || handle),
          nickname: String(userDetail.nickname || "").trim().slice(0, 40),
          bio: String(userDetail.signature || "").trim().slice(0, 160),
          avatarUrl: String(userDetail.avatarLarger || userDetail.avatarMedium || userDetail.avatarThumb || "").trim()
        };
      }
    }
  } catch {}
  return null;
}

async function scrapeTikTokProfileTikwm(handle) {
  try {
    const r = await fetch(`https://www.tikwm.com/api/user/info?unique_id=${encodeURIComponent(handle)}`, {
      headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" },
      signal: AbortSignal.timeout(10000)
    });
    const j = await r.json().catch(() => null);
    const u = j?.data?.user;
    if (u && (u.uniqueId || u.nickname)) {
      return {
        uniqueId: String(u.uniqueId || handle),
        nickname: String(u.nickname || "").trim().slice(0, 40),
        bio: String(u.signature || "").trim().slice(0, 160),
        avatarUrl: String(u.avatarLarger || u.avatarMedium || u.avatarThumb || "").trim()
      };
    }
  } catch {}
  return null;
}

async function fetchTikTokTransferData(rawHandle) {
  const handle = cleanTikTokHandle(rawHandle);
  if (!handle || !/^[A-Za-z0-9._-]{1,40}$/.test(handle)) {
    throw new HttpError(400, "Enter a valid TikTok username (e.g. @username).");
  }
  const profile = (await scrapeTikTokProfileDirect(handle)) || (await scrapeTikTokProfileTikwm(handle));
  if (!profile) {
    throw new HttpError(404, `Couldn't find public TikTok account @${handle}. Make sure the username is spelled right and the account is public.`);
  }

  let avatarDataUrl = "";
  if (profile.avatarUrl && /^https?:\/\//i.test(profile.avatarUrl)) {
    try {
      const ar = await fetch(profile.avatarUrl, { headers: { "User-Agent": TT_UA }, signal: AbortSignal.timeout(8000) });
      if (ar.ok) {
        const ct = String(ar.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
        if (/^image\/(jpeg|png|webp|gif)$/i.test(ct)) {
          const buf = Buffer.from(await ar.arrayBuffer());
          if (buf.length > 0 && buf.length <= 2 * 1024 * 1024) {
            avatarDataUrl = `data:${ct};base64,${buf.toString("base64")}`;
          }
        }
      }
    } catch {}
  }

  const lowerHandle = String(profile.uniqueId || handle).toLowerCase();
  const linkedRow = (await run("SELECT user_id FROM tiktok_links WHERE lower(tiktok_handle) = ?", [lowerHandle]))[0];
  let linkedUserId = null;
  let linkedUsername = null;
  if (linkedRow) {
    const existingU = (await run("SELECT u.id, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [linkedRow.user_id]))[0];
    if (existingU) {
      linkedUserId = existingU.id;
      linkedUsername = existingU.username || null;
    }
  }

  let base = lowerHandle.replace(/[^a-z0-9_.]/g, "");
  if (base.length < 3) base = (base + "user").slice(0, 12);
  base = base.slice(0, 20);
  let suggestedUsername = base;
  if (!linkedUserId && (await run("SELECT 1 FROM profiles WHERE lower(username) = ?", [suggestedUsername])).length) {
    suggestedUsername = `${base.slice(0, 15)}${Math.floor(100 + Math.random() * 900)}`;
  }

  const verifyToken = crypto.randomBytes(20).toString("hex");
  const verifyCode = "WT-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  const mode = linkedUserId ? "login" : "transfer";
  ttVerifications.set(verifyToken, {
    purpose: mode,
    handle: lowerHandle,
    code: verifyCode,
    verified: false,
    exp: Date.now() + 15 * 60 * 1000,
    display_name: profile.nickname || profile.uniqueId || handle,
    bio: profile.bio || "",
    avatarUrl: profile.avatarUrl || "",
    linkedUserId
  });

  return {
    mode,
    linkedUsername,
    handle: profile.uniqueId || handle,
    suggestedUsername,
    display_name: profile.nickname || profile.uniqueId || handle,
    bio: profile.bio || "",
    avatarUrl: profile.avatarUrl || "",
    avatarDataUrl,
    verifyToken,
    verifyCode
  };
}

app.post("/api/auth/tiktok-preview", limit(15, 600000), wrap(async req => {
  const data = await fetchTikTokTransferData(req.body?.handle);
  return { data, error: null };
}));

app.post("/api/auth/tiktok-verify", limit(25, 600000), wrap(async req => {
  const token = String(req.body?.verifyToken || "").trim();
  const rec = ttVerifications.get(token);
  if (!rec || rec.exp <= Date.now() || !["login", "transfer"].includes(rec.purpose)) {
    ttVerifications.delete(token);
    throw new HttpError(400, "Verification code expired. Click Find again to get a new code.");
  }
  const direct = await scrapeTikTokProfileDirect(rec.handle);
  const fallback = (!direct || !direct.bio.toUpperCase().includes(rec.code)) ? await scrapeTikTokProfileTikwm(rec.handle) : null;
  const fresh = (direct && direct.bio.toUpperCase().includes(rec.code)) ? direct : (fallback || direct);
  const liveBio = String(fresh?.bio || "");
  if (!liveBio.toUpperCase().includes(rec.code)) {
    throw new HttpError(400, `Couldn't find "${rec.code}" in @${rec.handle}'s TikTok bio yet. Save your bio on TikTok, wait a few seconds, and try again.`);
  }
  rec.verified = true;
  rec.exp = Date.now() + 20 * 60 * 1000;

  if (rec.purpose === "login" && rec.linkedUserId) {
    const u = (await run("SELECT * FROM users WHERE id = ?", [rec.linkedUserId]))[0];
    if (!u) {
      ttVerifications.delete(token);
      throw new HttpError(404, "Linked Web Tok account no longer exists.");
    }
    ttVerifications.delete(token);
    if (app.locals.forgetUser) app.locals.forgetUser(u.id);
    if (app.locals.recordLoginDevice) await app.locals.recordLoginDevice(u.id, req, false);
    const prof = (await run("SELECT username, display_name, avatar_url FROM profiles WHERE id = ?", [u.id]))[0] || null;
    const session = makeSession(u);
    return { data: { verified: true, mode: "login", user: session.user, session, profile: prof }, error: null };
  }

  const cleanBio = liveBio.replace(new RegExp(rec.code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "").replace(/\s{2,}/g, " ").trim().slice(0, 160);
  rec.bio = cleanBio;
  if (fresh?.nickname) rec.display_name = fresh.nickname;
  if (fresh?.avatarUrl) rec.avatarUrl = fresh.avatarUrl;
  return { data: { verified: true, mode: "transfer", cleanBio }, error: null };
}));

app.post("/api/auth/tiktok-transfer", limit(8, 600000), wrap(async req => {
  const { email, password, username, verifyToken } = req.body || {};
  const tok = String(verifyToken || "").trim();
  const rec = ttVerifications.get(tok);
  if (!rec || rec.exp <= Date.now() || !rec.verified || rec.purpose !== "transfer") {
    throw new HttpError(403, "Please verify your TikTok bio code first so we know this account is yours.");
  }
  const em = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || em.length > 120) throw new HttpError(400, "Enter a valid email.");
  if (weakPassword(password)) throw new HttpError(400, "Password needs 10+ characters with upper and lower case, a number and a symbol.");
  const uname = String(username || "").trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(uname)) throw new HttpError(400, "Invalid username");
  if ((await run("SELECT 1 FROM users WHERE email = ?", [em])).length) throw new HttpError(422, "User already registered");
  if ((await run("SELECT 1 FROM profiles WHERE lower(username) = ?", [uname])).length) throw new HttpError(422, "That username is already taken");

  const id = crypto.randomUUID(), ts = nowIso();
  const dname = String(rec.display_name || uname).trim().slice(0, 40);
  const cleanBio = String(rec.bio || "").trim().slice(0, 160);

  let finalAvatarUrl = null;
  if (rec.avatarUrl && /^https?:\/\//i.test(String(rec.avatarUrl)) && isGDriveEnabled()) {
    try {
      const ar = await fetch(String(rec.avatarUrl), { headers: { "User-Agent": TT_UA }, signal: AbortSignal.timeout(10000) });
      if (ar.ok) {
        const ct = String(ar.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
        if (/^image\/(jpeg|png|webp|gif)$/i.test(ct)) {
          const buf = Buffer.from(await ar.arrayBuffer());
          if (buf.length > 0 && buf.length <= 5 * 1024 * 1024) {
            const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
            const fileId = await uploadToGDrive(buf, `avatar.${ext}`, ct, buf.length, id);
            finalAvatarUrl = `/api/media/gdrive/${fileId}`;
          }
        }
      }
    } catch (e) { console.warn("TikTok avatar mirror failed:", e.message); }
  }

  const meta = { username: uname, display_name: dname, bio: cleanBio, tiktok_handle: rec.handle };
  await db.batch([
    { sql: "INSERT INTO users (id, email, encrypted_password, raw_user_meta_data, created_at) VALUES (?,?,?,?,?)", args: [id, em, await bcrypt.hash(password, 10), JSON.stringify(meta), ts] },
    { sql: "INSERT INTO profiles (id, username, display_name, bio, avatar_url, theme, created_at) VALUES (?,?,?,?,?,'{}',?)", args: [id, uname, dname || null, cleanBio, finalAvatarUrl, ts] },
    { sql: "INSERT OR IGNORE INTO tiktok_links (user_id, tiktok_handle, tiktok_nickname, linked_at) VALUES (?,?,?,?)", args: [id, rec.handle, dname || null, ts] },
  ], "write");

  ttVerifications.delete(tok);
  // Automatically import recent public TikTok videos into the newly transferred account (non-blocking)
  if (app.locals.importTikTokVideosForUser && rec.handle) {
    app.locals.importTikTokVideosForUser(id, rec.handle, 12).catch(e => console.warn("TikTok transfer video import:", e.message));
  }
  if (app.locals.recordLoginDevice) await app.locals.recordLoginDevice(id, req, true);
  const u = { id, email: em, raw_user_meta_data: JSON.stringify(meta) };
  const session = makeSession(u);
  return {
    data: {
      user: session.user,
      session,
      profile: { username: uname, display_name: dname || null, avatar_url: finalAvatarUrl }
    },
    error: null
  };
}));

/* ---------------- Settings: Link / View / Unlink TikTok ---------------- */
app.get("/api/account/tiktok", wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  let row = (await run("SELECT tiktok_handle, tiktok_nickname, linked_at FROM tiktok_links WHERE user_id = ?", [uid]))[0];
  if (!row) {
    const u = (await run("SELECT raw_user_meta_data, created_at FROM users WHERE id = ?", [uid]))[0];
    const meta = safeJson(u?.raw_user_meta_data, {});
    if (meta && meta.tiktok_handle) {
      const h = String(meta.tiktok_handle).toLowerCase();
      await db.execute({
        sql: "INSERT OR IGNORE INTO tiktok_links (user_id, tiktok_handle, tiktok_nickname, linked_at) VALUES (?,?,?,?)",
        args: [uid, h, meta.display_name || null, u.created_at || nowIso()]
      }).catch(() => {});
      row = { tiktok_handle: h, tiktok_nickname: meta.display_name || null, linked_at: u.created_at || null };
    }
  }
  if (!row) return { data: { linked: false, handle: null, nickname: null, linked_at: null }, error: null };
  return { data: { linked: true, handle: row.tiktok_handle, nickname: row.tiktok_nickname || null, linked_at: row.linked_at || null }, error: null };
}));

app.post("/api/account/tiktok/start", limit(15, 600000), wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  const handle = cleanTikTokHandle(req.body?.handle);
  if (!handle || !/^[A-Za-z0-9._-]{1,40}$/.test(handle)) {
    throw new HttpError(400, "Enter a valid TikTok username (e.g. @username).");
  }
  const profile = (await scrapeTikTokProfileDirect(handle)) || (await scrapeTikTokProfileTikwm(handle));
  if (!profile) {
    throw new HttpError(404, `Couldn't find public TikTok account @${handle}. Make sure it's spelled right and public.`);
  }
  const lowerHandle = String(profile.uniqueId || handle).toLowerCase();
  const other = (await run("SELECT user_id FROM tiktok_links WHERE lower(tiktok_handle) = ? AND user_id != ?", [lowerHandle, uid]))[0];
  if (other) throw new HttpError(409, "That TikTok account is already linked to another Web Tok account.");

  const verifyToken = crypto.randomBytes(20).toString("hex");
  const verifyCode = "WT-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  ttVerifications.set(verifyToken, {
    purpose: "link",
    targetUid: uid,
    handle: lowerHandle,
    code: verifyCode,
    verified: false,
    exp: Date.now() + 15 * 60 * 1000,
    display_name: profile.nickname || profile.uniqueId || handle
  });
  return {
    data: {
      handle: profile.uniqueId || handle,
      nickname: profile.nickname || null,
      verifyToken,
      verifyCode
    },
    error: null
  };
}));

app.post("/api/account/tiktok/verify", limit(25, 600000), wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  const token = String(req.body?.verifyToken || "").trim();
  const rec = ttVerifications.get(token);
  if (!rec || rec.exp <= Date.now() || rec.purpose !== "link" || rec.targetUid !== uid) {
    ttVerifications.delete(token);
    throw new HttpError(400, "Verification code expired. Start again to get a new code.");
  }
  const direct = await scrapeTikTokProfileDirect(rec.handle);
  const fallback = (!direct || !direct.bio.toUpperCase().includes(rec.code)) ? await scrapeTikTokProfileTikwm(rec.handle) : null;
  const fresh = (direct && direct.bio.toUpperCase().includes(rec.code)) ? direct : (fallback || direct);
  const liveBio = String(fresh?.bio || "");
  if (!liveBio.toUpperCase().includes(rec.code)) {
    throw new HttpError(400, `Couldn't find "${rec.code}" in @${rec.handle}'s TikTok bio yet. Save your bio on TikTok, wait a few seconds, and try again.`);
  }
  const other = (await run("SELECT user_id FROM tiktok_links WHERE lower(tiktok_handle) = ? AND user_id != ?", [rec.handle, uid]))[0];
  if (other) throw new HttpError(409, "That TikTok account is already linked to another Web Tok account.");

  const ts = nowIso();
  const nick = (fresh?.nickname || rec.display_name || null);
  await db.execute({
    sql: "INSERT INTO tiktok_links (user_id, tiktok_handle, tiktok_nickname, linked_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET tiktok_handle = excluded.tiktok_handle, tiktok_nickname = excluded.tiktok_nickname, linked_at = excluded.linked_at",
    args: [uid, rec.handle, nick, ts]
  });
  ttVerifications.delete(token);
  return { data: { linked: true, handle: rec.handle, nickname: nick, linked_at: ts }, error: null };
}));

app.post("/api/account/tiktok/unlink", limit(15, 600000), wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  await db.execute({ sql: "DELETE FROM tiktok_links WHERE user_id = ?", args: [uid] });
  const u = (await run("SELECT raw_user_meta_data FROM users WHERE id = ?", [uid]))[0];
  if (u) {
    const meta = safeJson(u.raw_user_meta_data, {});
    if (meta && meta.tiktok_handle) {
      delete meta.tiktok_handle;
      await db.execute({ sql: "UPDATE users SET raw_user_meta_data = ? WHERE id = ?", args: [JSON.stringify(meta), uid] }).catch(() => {});
    }
  }
  return { data: { linked: false }, error: null };
}));

app.post("/api/db", wrap(async req => { const r = await runQuery(req.body || {}, uidFrom(req)); return { error: null, count: null, ...r }; }));

app.post("/api/rpc/:fn", wrap(async req => {
  const uid = uidFrom(req);
  if (req.params.fn === "username_available") {
    const n = String(req.body?.name || "").toLowerCase();
    return { data: /^[a-z0-9_.]{3,20}$/.test(n) && !(await run("SELECT 1 FROM profiles WHERE lower(username) = ?", [n])).length, error: null };
  }
  if (req.params.fn === "delete_my_account") {
    if (!uid) throw new HttpError(401, "Sign in required");
    const vids = await run("SELECT id, storage_path FROM videos WHERE user_id = ?", [uid]);
    const prof = (await run("SELECT avatar_url, theme FROM profiles WHERE id = ?", [uid]))[0];
    const keys = vids.filter(v => v.storage_path).map(v => v.storage_path.startsWith("gdrive:") ? v.storage_path : `videos/${v.storage_path}`);
    const addMediaUrl = u => {
      const gk = gdriveKeyFromUrl(u);
      if (gk) keys.push(gk);
      else if (u && R2_PUBLIC_URL && String(u).startsWith(R2_PUBLIC_URL + "/")) keys.push(String(u).replace(R2_PUBLIC_URL + "/", "").split("?")[0]);
    };
    if (prof?.avatar_url) addMediaUrl(prof.avatar_url);
    try { const th = safeJson(prof?.theme, {}); if (th?.wallpaper) addMediaUrl(th.wallpaper); } catch {}
    for (const [tbl, col] of [["stories", "media_url"], ["user_stickers", "url"], ["sounds", "storage_path"]]) {
      try {
        const rows = await run(`SELECT ${col} AS val FROM ${tbl} WHERE user_id = ?`, [uid]);
        rows.forEach(r => {
          if (!r.val) return;
          if (String(r.val).startsWith("gdrive:")) keys.push(r.val);
          else if (tbl === "sounds" && !String(r.val).startsWith("/")) keys.push(`sounds/${r.val}`);
          else addMediaUrl(r.val);
        });
      } catch {}
    }
    const stmts = [];
    for (const v of vids) stmts.push({ sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] });
    stmts.push(...[["likes", "user_id"], ["comments", "user_id"], ["video_views", "user_id"], ["videos", "user_id"], ["follows", "follower_id"], ["follows", "following_id"], ["messages", "sender_id"], ["messages", "recipient_id"], ["profiles", "id"], ["users", "id"]]
      .map(([t, c]) => ({ sql: `DELETE FROM ${t} WHERE ${c} = ?`, args: [uid] })));
    await db.batch(stmts, "write");
    for (const [t, c] of [["stories", "user_id"], ["sounds", "user_id"], ["video_sounds", "user_id"], ["user_stickers", "user_id"], ["known_devices", "user_id"], ["login_alerts", "user_id"], ["user_blocks", "blocker_id"], ["user_blocks", "blocked_id"], ["group_members", "user_id"], ["webify_playlists", "user_id"], ["comment_poll_votes", "user_id"], ["group_poll_votes", "user_id"], ["google_links", "user_id"], ["tiktok_links", "user_id"], ["developer_accounts", "user_id"], ["oauth_apps", "owner_id"]]) {
      await db.execute({ sql: `DELETE FROM ${t} WHERE ${c} = ?`, args: [uid] }).catch(() => {});
    }
    await removeFromR2(keys);
    if (isGDriveEnabled()) await deleteUserGDriveFolder(uid).catch(e => console.warn("GDrive folder delete failed:", e.message));
    return { data: true, error: null };
  }
  throw new HttpError(404, "Unknown function");
}));

app.post("/api/storage/presign", wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  const { bucket, path: p, contentType } = req.body || {};
  if (!BUCKETS[bucket] || !BUCKETS[bucket].test(String(contentType))) throw new HttpError(400, "File type not allowed");
  if (!SAFE_PATH.test(String(p)) || !p.startsWith(uid + "/")) throw new HttpError(400, "Invalid path");
  if (isGDriveEnabled()) {
    const baseName = path.basename(String(p));
    return {
      provider: "gdrive",
      uploadUrl: `/api/media/gdrive/upload?bucket=${encodeURIComponent(bucket)}&name=${encodeURIComponent(baseName)}`,
      publicUrl: null,
      error: null
    };
  }
  const { s3, S3 } = r2();
  const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
  const uploadUrl = await getSignedUrl(s3, new S3.PutObjectCommand({ Bucket: process.env.R2_BUCKET, Key: `${bucket}/${p}`, ContentType: contentType }), { expiresIn: 900 });
  return { uploadUrl, publicUrl: `${R2_PUBLIC_URL}/${bucket}/${p}`, error: null };
}));
app.post("/api/storage/remove", wrap(async req => {
  const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
  const { bucket, paths } = req.body || {};
  if (!BUCKETS[bucket] || !Array.isArray(paths)) throw new HttpError(400, "Bad request");
  const toDelete = [];
  for (const raw of paths.slice(0, 50)) {
    const x = String(raw || "").trim();
    if (GDRIVE_STORAGE_RE.test(x)) {
      const fileId = x.slice(7);
      if (isRecentGDriveUploadOwner(fileId, uid)) {
        toDelete.push(x);
      } else {
        const owned = await run("SELECT 1 FROM videos WHERE user_id = ? AND storage_path = ? LIMIT 1", [uid, x]);
        if (owned.length) toDelete.push(x);
      }
    } else if (SAFE_PATH.test(x) && x.startsWith(uid + "/")) {
      toDelete.push(`${bucket}/${x}`);
    }
  }
  await removeFromR2(toDelete);
  return { data: true, error: null };
}));

const page = f => (_q, res) => res.sendFile(path.join(__dirname, "public", "pages", f));
app.get(["/webtok", "/webtok.html"], page("webtok.html"));
app.get(["/scroll", "/feed"], page("scroll.html"));
app.get("/upload", page("upload.html"));
app.get("/messages", page("messages.html"));
app.get("/servers", page("servers.html"));
app.get("/live", page("live.html"));
app.get("/activity", page("activity.html"));
app.get(["/login", "/sign-in", "/signin"], page("login.html"));
app.get(["/profile", "/account"], page("profile.html"));
app.get(["/dev", "/developers", "/developer-portal"], page("dev-portal.html"));
app.get(["/oauth/webtok", "/auth/webtok"], page("webtok-signin.html"));
app.get("/sdk/webtok-signin.js", (_q, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("application/javascript").sendFile(path.join(__dirname, "public", "js", "webtok-signin.js"));
});
app.use(express.static(path.join(__dirname, "public")));

if (require.main === module) {
  migrate().then(() => server.listen(PORT, () => {
    console.log("Web Tok running on port " + PORT);
    const self = process.env.RENDER_EXTERNAL_URL;
    if (self) setInterval(() => fetch(self + "/health").catch(() => {}), 10 * 60 * 1000).unref();
    require("./tools/backup_db").startDailyBackupScheduler(db);
  })).catch(e => { console.error("Startup failed:", e); process.exit(1); });
}
module.exports = { app, server, migrate, db };
