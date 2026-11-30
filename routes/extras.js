/* Extra server features, mounted from server.js:
   1) Unread messages
   2) Roles, bans, per-user restrictions, forced sign-out, role_since tenure
   3) Admin panel API (/api/admin/*) + /api/admin/announce + owner-only account deletion
   4) Sign-up accepted_terms
   5) Group chats with friend invites, acceptance, owner kick & delete
   6) Custom user stickers, comment deletion, comment polls, & comment replies
   7) Group & DM Voice Calls (WebRTC signaling), Group Watch, Shared Whiteboard
   8) Security hardening: new-device login alerts
   9) Account credentials update & Web Tok AI / Content Safety Checker (routes/ai.js)
   10) Modular mounts: routes/proxy.js, routes/media.js, routes/support.js, routes/mcp.js, routes/tiktok.js */
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { WebSocketServer } = require("ws");

const NOTIF_ID = "00000000-0000-0000-0000-000000000001";
const AI_ID = "00000000-0000-0000-0000-000000000002";

module.exports = function mount({ app, server, db, run, wrap, uidFrom, HttpError, limit, weakPassword, nowIso, removeFromR2 }) {
  const SECRET = process.env.JWT_SECRET;
  const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/$/, "");
  const TOS_VERSION = "2026-11-20";
  const RESTRICTIONS = ["post", "comment", "message"];
  const safeArr = s => { try { const a = JSON.parse(s || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };

  /* ---------- database setup (safe to run every start) ---------- */
  let ready = null;
  const ensure = () => ready || (ready = (async () => {
    const mcols = (await db.execute("PRAGMA table_info(messages)")).rows.map(r => r[1]);
    if (!mcols.includes("read_at")) {
      await db.execute("ALTER TABLE messages ADD COLUMN read_at TEXT");
      await db.execute("UPDATE messages SET read_at = created_at WHERE read_at IS NULL");
    }
    const ccols = (await db.execute("PRAGMA table_info(comments)")).rows.map(r => r[1]);
    if (!ccols.includes("parent_id")) {
      await db.execute("ALTER TABLE comments ADD COLUMN parent_id TEXT");
    }
    const scols = (await db.execute("PRAGMA table_info(tiktok_auto_schedules)")).rows.map(r => r[1]);
    if (scols.length && !scols.includes("cached_videos")) {
      await db.execute("ALTER TABLE tiktok_auto_schedules ADD COLUMN cached_videos TEXT NOT NULL DEFAULT '[]'");
    }
    const vcols = (await db.execute("PRAGMA table_info(videos)")).rows.map(r => r[1]);
    if (!vcols.includes("description")) await db.execute("ALTER TABLE videos ADD COLUMN description TEXT");
    if (!vcols.includes("captions")) await db.execute("ALTER TABLE videos ADD COLUMN captions TEXT");
    const tcols = (await db.execute("PRAGMA table_info(support_tickets)")).rows.map(r => r[1]);
    if (tcols.length && !tcols.includes("contact_email")) {
      await db.execute("ALTER TABLE support_tickets ADD COLUMN contact_email TEXT");
    }
    const ucols = (await db.execute("PRAGMA table_info(users)")).rows.map(r => r[1]);
    for (const [n, d] of [["role", "TEXT NOT NULL DEFAULT 'user'"], ["restrictions", "TEXT NOT NULL DEFAULT '[]'"], ["banned", "INTEGER NOT NULL DEFAULT 0"],
      ["ban_reason", "TEXT"], ["sessions_valid_after", "TEXT"], ["tos_accepted_at", "TEXT"], ["tos_version", "TEXT"], ["last_login_at", "TEXT"], ["role_since", "TEXT"]]) {
      if (!ucols.includes(n)) await db.execute(`ALTER TABLE users ADD COLUMN ${n} ${d}`);
    }
    await db.batch([
      "CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id TEXT NOT NULL, action TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS group_chats (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS group_members (group_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL, invited_by TEXT, created_at TEXT NOT NULL, last_read_id INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (group_id, user_id))",
      "CREATE TABLE IF NOT EXISTS group_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL, sender_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS user_stickers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS known_devices (user_id TEXT NOT NULL, device_id TEXT NOT NULL, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, PRIMARY KEY (user_id, device_id))",
      "CREATE TABLE IF NOT EXISTS login_alerts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, device_id TEXT NOT NULL, user_agent TEXT NOT NULL, ip TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, media_url TEXT NOT NULL, media_type TEXT NOT NULL, caption TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS sounds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, audio_url TEXT NOT NULL, storage_path TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS video_sounds (video_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, sound_id TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS support_tickets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', contact_email TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS support_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id TEXT NOT NULL, user_id TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS email_verifications (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS system_announcements (id TEXT PRIMARY KEY, sent_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS mcp_oauth_clients (client_id TEXT PRIMARY KEY, client_secret TEXT, client_name TEXT, redirect_uris TEXT NOT NULL, token_endpoint_auth_method TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS mcp_oauth_codes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL, redirect_uri TEXT NOT NULL, code_challenge TEXT, code_challenge_method TEXT, scope TEXT, expires_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS mcp_api_keys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, created_at TEXT NOT NULL, last_used_at TEXT)",
      "CREATE TABLE IF NOT EXISTS webify_playlists (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT, is_public INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS webify_playlist_tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, playlist_id TEXT NOT NULL, source TEXT NOT NULL, sound_id TEXT, title TEXT NOT NULL, artist TEXT NOT NULL, audio_url TEXT NOT NULL, cover_url TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS comment_polls (id TEXT PRIMARY KEY, video_id TEXT NOT NULL, user_id TEXT NOT NULL, question TEXT NOT NULL, options_json TEXT NOT NULL, ends_at TEXT NOT NULL, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS comment_poll_votes (poll_id TEXT NOT NULL, user_id TEXT NOT NULL, option_idx INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (poll_id, user_id))",
      "CREATE INDEX IF NOT EXISTS idx_gm_user ON group_members(user_id, status)",
      "CREATE INDEX IF NOT EXISTS idx_gmsg_group ON group_messages(group_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_ustk_created ON user_stickers(created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_alerts_user ON login_alerts(user_id, seen, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_stories_exp ON stories(expires_at, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_sounds_created ON sounds(created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_vsnd_user ON video_sounds(user_id)",
      "CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id, updated_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_ticket_replies ON support_replies(ticket_id, id)",
      "CREATE TABLE IF NOT EXISTS user_e2ee_keys (user_id TEXT PRIMARY KEY, public_jwk TEXT NOT NULL, updated_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS e2ee_group_keys (group_id TEXT NOT NULL, user_id TEXT NOT NULL, sender_id TEXT NOT NULL, wrapped_key TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (group_id, user_id))",
      "CREATE TABLE IF NOT EXISTS tiktok_auto_schedules (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, tiktok_username TEXT NOT NULL, interval_minutes INTEGER NOT NULL DEFAULT 10, night_start_hour INTEGER NOT NULL DEFAULT 22, night_end_hour INTEGER NOT NULL DEFAULT 7, tz_offset_min INTEGER NOT NULL DEFAULT 300, enabled INTEGER NOT NULL DEFAULT 1, posted_urls TEXT NOT NULL DEFAULT '[]', last_run_at TEXT, last_status TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS tiktok_auto_logs (id TEXT PRIMARY KEY, schedule_id TEXT, user_id TEXT NOT NULL, tiktok_username TEXT NOT NULL, status TEXT NOT NULL, details TEXT, video_id TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS video_sound_tracks (video_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, artist TEXT, audio_url TEXT NOT NULL, source TEXT NOT NULL, cover_url TEXT, updated_at TEXT NOT NULL)",
      "CREATE INDEX IF NOT EXISTS idx_cpoll_vid ON comment_polls(video_id, created_at DESC)",
    ], "write");

    const ownerEmail = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
    if (ownerEmail && !(await run("SELECT 1 FROM users WHERE role = 'owner'")).length) {
      await db.execute({ sql: "UPDATE users SET role = 'owner', role_since = COALESCE(role_since, created_at) WHERE email = ?", args: [ownerEmail] });
    }
    await db.execute("UPDATE users SET role_since = COALESCE(role_since, created_at) WHERE role IN ('owner','admin') AND role_since IS NULL");

    if (!(await run("SELECT 1 FROM profiles WHERE id = ?", [NOTIF_ID])).length) {
      const ts = nowIso();
      const lockedHash = "$2a$10$" + crypto.randomBytes(24).toString("hex");
      await db.batch([
        { sql: "INSERT OR IGNORE INTO users (id, email, encrypted_password, raw_user_meta_data, role, created_at) VALUES (?,?,?,?,?,?)", args: [NOTIF_ID, "notifications@webtok.system", lockedHash, JSON.stringify({ username: "notifications", display_name: "Notifications" }), "system", ts] },
        { sql: "INSERT OR IGNORE INTO profiles (id, username, display_name, bio, avatar_url, theme, created_at) VALUES (?,?,?,?,NULL,'{}',?)", args: [NOTIF_ID, "notifications", "Notifications", "Official Web Tok announcements", ts] }
      ], "write");
    }
  })().catch(e => { ready = null; throw e; }));
  ensure().catch(e => console.warn("extras setup:", e.message));

  /* ---------- who is this person right now? (cached for 20 seconds) ---------- */
  const cache = new Map();
  async function stateOf(uid) {
    const c = cache.get(uid);
    if (c && c.t > Date.now()) return c.s;
    const u = (await run("SELECT role, banned, ban_reason, restrictions, sessions_valid_after FROM users WHERE id = ?", [uid]))[0];
    const s = u ? {
      role: u.role, banned: !!u.banned, reason: u.ban_reason, restrictions: safeArr(u.restrictions),
      after: u.sessions_valid_after ? Date.parse(u.sessions_valid_after) : 0
    } : null;
    cache.set(uid, { s, t: Date.now() + 20000 });
    return s;
  }
  const forget = uid => cache.delete(uid);
  app.locals.forgetUser = forget;

  function deviceFingerprint(req) {
    const ua = String(req.headers["user-agent"] || "Unknown device").slice(0, 180);
    const explicit = String(req.headers["x-wt-device"] || req.body?.deviceId || "").trim().slice(0, 64);
    const id = explicit || crypto.createHash("sha256").update(ua + "|" + String(req.ip || "")).digest("hex").slice(0, 24);
    return { id, ua, ip: String(req.ip || "").slice(0, 64) };
  }

  app.locals.recordLoginDevice = async (uid, req, isSignup = false) => {
    try {
      await ensure();
      const { id, ua, ip } = deviceFingerprint(req);
      const ts = nowIso();
      const existing = (await run("SELECT 1 FROM known_devices WHERE user_id = ? AND device_id = ?", [uid, id]))[0];
      let isNewDevice = false;
      if (existing) {
        await db.execute({ sql: "UPDATE known_devices SET last_seen = ? WHERE user_id = ? AND device_id = ?", args: [ts, uid, id] });
      } else {
        const prevCount = (await run("SELECT COUNT(*) n FROM known_devices WHERE user_id = ?", [uid]))[0].n;
        await db.execute({ sql: "INSERT INTO known_devices (user_id, device_id, first_seen, last_seen) VALUES (?,?,?,?)", args: [uid, id, ts, ts] });
        if (!isSignup && prevCount > 0) {
          isNewDevice = true;
          await db.execute({ sql: "INSERT INTO login_alerts (id, user_id, device_id, user_agent, ip, seen, created_at) VALUES (?,?,?,?,?,0,?)", args: [crypto.randomUUID(), uid, id, ua, ip, ts] });
        }
      }
      if (!isSignup && app.locals.sendMail) {
        const uRow = (await run("SELECT u.email, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [uid]))[0];
        if (uRow?.email) {
          const baseUrl = (process.env.RENDER_EXTERNAL_URL || "https://webtok.onrender.com").replace(/\/+$/, "");
          const html = app.locals.buildEmailHtml ? app.locals.buildEmailHtml({
            title: isNewDevice ? "New Device Sign-In" : "New Sign-In",
            bannerBg: "#d0bcff",
            bannerFg: "#1d192b",
            greeting: `Hi @${uRow.username || "user"}!`,
            intro: "Someone just signed into your Web Tok account. Here are the sign-in details:",
            details: [
              ["Time", new Date(ts).toUTCString()],
              ["Device", ua],
              ["IP", ip || "Unknown"]
            ],
            noteText: "If this was you, you can safely ignore this email. If you didn't sign in, sign out all devices and",
            ctaLabel: "Open Web Tok",
            ctaUrl: `${baseUrl}/profile`
          }) : undefined;
          app.locals.sendMail({
            to: uRow.email,
            subject: isNewDevice ? "New device sign-in to your Web Tok account" : "New sign-in to your Web Tok account",
            text: [
              `Hi @${uRow.username || "user"},`,
              ``,
              `Someone just signed into your Web Tok account.`,
              `Time: ${new Date(ts).toUTCString()}`,
              `Device: ${ua}`,
              `IP: ${ip || "Unknown"}`,
              ``,
              `If this was you, you can ignore this email. If not, open Web Tok and sign out all devices or change your password right away.`,
              ``,
              `— Web Tok Security`
            ].join("\n"),
            html
          }).catch(e => console.warn("Login alert email error:", e.message));
        }
      }
    } catch (e) { console.warn("recordLoginDevice:", e.message); }
  };

  /* ---------- Email verification codes (Password Reset & Sensitive Account Changes) ---------- */
  const verifHash = (key, code) => crypto.createHash("sha256").update(`${key}:${code}`).digest("hex");

  async function issueCode(key, toEmail, { title, intro, subjectPrefix }) {
    if (!app.locals.isMailerConfigured || !app.locals.isMailerConfigured() || !app.locals.sendMail) {
      throw new HttpError(503, "Email service is not configured right now. Please submit a support ticket instead.");
    }
    const code = String(crypto.randomInt(100000, 1000000));
    const ts = nowIso();
    const exp = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await db.execute({
      sql: `INSERT INTO email_verifications (email, code_hash, expires_at, attempts, created_at) VALUES (?,?,?,0,?)
            ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, created_at=excluded.created_at`,
      args: [key, verifHash(key, code), exp, ts]
    });
    const html = app.locals.buildEmailHtml ? app.locals.buildEmailHtml({
      title,
      bannerBg: "#d0bcff",
      bannerFg: "#1d192b",
      greeting: "Hi there!",
      intro,
      pillText: code,
      noteText: "For your protection, never share this code with anyone. It expires in 15 minutes. If you didn't request this code, please"
    }) : undefined;
    await app.locals.sendMail({
      to: toEmail,
      subject: `${subjectPrefix} ${code}`,
      text: `${subjectPrefix} ${code}\n\nThis code expires in 15 minutes. For your protection, never share this code with anyone.\n\n— The Web Tok Team`,
      html
    });
  }

  async function verifyCode(key, code) {
    if (!/^\d{6}$/.test(String(code || "").trim())) throw new HttpError(400, "Enter the 6-digit verification code.");
    const row = (await run("SELECT * FROM email_verifications WHERE email = ?", [key]))[0];
    if (!row) throw new HttpError(400, "Please request a verification code first.");
    if (Date.parse(row.expires_at) < Date.now()) {
      await db.execute({ sql: "DELETE FROM email_verifications WHERE email = ?", args: [key] });
      throw new HttpError(400, "Verification code expired. Request a new code.");
    }
    if (row.attempts >= 5) throw new HttpError(429, "Too many wrong codes. Request a new verification code.");
    if (row.code_hash !== verifHash(key, String(code).trim())) {
      await db.execute({ sql: "UPDATE email_verifications SET attempts = attempts + 1 WHERE email = ?", args: [key] });
      throw new HttpError(400, "Incorrect verification code.");
    }
    await db.execute({ sql: "DELETE FROM email_verifications WHERE email = ?", args: [key] });
  }

  /* ---------- Bot Protection & CAPTCHA Verification ---------- */
  const botTracker = new Map();
  function botIp(req) {
    return String(req.headers["x-forwarded-for"] || req.ip || "unknown").split(",")[0].trim().slice(0, 64);
  }
  function hasValidBotPass(req) {
    const pass = String(req.headers["x-wt-bot-pass"] || "").trim();
    if (!pass) return false;
    try {
      const tok = jwt.verify(pass, SECRET);
      return !!(tok && tok.t === "bot_pass");
    } catch { return false; }
  }
  function botGuardAuth(req, res, next) {
    if (req.method !== "POST") return next();
    const ip = botIp(req);
    const now = Date.now();
    if (botTracker.size > 2000) {
      for (const [k, v] of botTracker) {
        if (v.flaggedUntil < now && (!v.hits.length || v.hits[v.hits.length - 1] < now - 180000)) botTracker.delete(k);
      }
    }
    let rec = botTracker.get(ip);
    if (!rec) { rec = { hits: [], flaggedUntil: 0 }; botTracker.set(ip, rec); }
    rec.hits = rec.hits.filter(t => now - t < 120000);
    if (rec.flaggedUntil > now && !hasValidBotPass(req)) {
      return res.status(429).json({
        data: null,
        error: { message: "Bot verification required. Please complete the CAPTCHA.", code: "bot_check_required" },
        bot_check_required: true
      });
    }
    rec.hits.push(now);
    if (rec.hits.length >= 5 && !hasValidBotPass(req)) {
      rec.flaggedUntil = now + 15 * 60 * 1000;
      return res.status(429).json({
        data: null,
        error: { message: "Too many sign-in/sign-up attempts. Please complete the CAPTCHA.", code: "bot_check_required" },
        bot_check_required: true
      });
    }
    next();
  }

  app.get("/api/bot/challenge", limit(40, 600000), (_req, res) => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 5; i++) code += chars[crypto.randomInt(chars.length)];
    const salt = crypto.randomBytes(8).toString("hex");
    const hash = crypto.createHash("sha256").update(`${code}:${salt}`).digest("hex");
    const challengeToken = jwt.sign({ t: "bot_chal", salt, hash }, SECRET, { expiresIn: "5m" });

    const colors = ["#d0bcff", "#f2b8b5", "#a8c7fa", "#c4eed0", "#fde293"];
    let glyphs = "";
    for (let i = 0; i < code.length; i++) {
      const x = 26 + i * 38 + crypto.randomInt(-3, 4);
      const y = 46 + crypto.randomInt(-6, 7);
      const rot = crypto.randomInt(-22, 23);
      const col = colors[crypto.randomInt(colors.length)];
      glyphs += `<text x="${x}" y="${y}" fill="${col}" font-size="30" font-weight="800" font-family="monospace,sans-serif" transform="rotate(${rot} ${x} ${y})">${code[i]}</text>`;
    }
    let noise = "";
    for (let i = 0; i < 6; i++) {
      const x1 = crypto.randomInt(0, 50), y1 = crypto.randomInt(8, 66);
      const cx = crypto.randomInt(60, 160), cy = crypto.randomInt(5, 70);
      const x2 = crypto.randomInt(170, 220), y2 = crypto.randomInt(8, 66);
      noise += `<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" stroke="rgba(255,255,255,0.28)" stroke-width="1.6" fill="none"/>`;
    }
    for (let i = 0; i < 24; i++) {
      noise += `<circle cx="${crypto.randomInt(4, 216)}" cy="${crypto.randomInt(4, 70)}" r="${(crypto.randomInt(8, 18) / 10).toFixed(1)}" fill="rgba(255,255,255,0.22)"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="74" viewBox="0 0 220 74" style="border-radius:14px;background:#141218;display:block">${noise}${glyphs}</svg>`;
    res.json({ data: { challengeToken, svg }, error: null });
  });

  app.post("/api/bot/verify", limit(40, 600000), wrap(async req => {
    const challengeToken = String(req.body?.challengeToken || "");
    const answer = String(req.body?.answer || "").trim().toUpperCase();
    if (!challengeToken || !answer) throw new HttpError(400, "Enter the verification code.");
    let tok = null;
    try { tok = jwt.verify(challengeToken, SECRET); } catch {}
    if (!tok || tok.t !== "bot_chal" || !tok.salt || !tok.hash) {
      throw new HttpError(400, "Challenge expired. Refresh and try again.");
    }
    const expected = crypto.createHash("sha256").update(`${answer}:${tok.salt}`).digest("hex");
    if (expected !== tok.hash) {
      throw new HttpError(400, "Incorrect code. Please try again.");
    }
    botTracker.delete(botIp(req));
    const passToken = jwt.sign({ t: "bot_pass" }, SECRET, { expiresIn: "30m" });
    return { data: { passToken, expiresIn: 1800 }, error: null };
  }));

  app.use(["/api/auth/login", "/api/auth/signup", "/api/auth/forgot/send-code"], botGuardAuth);

  app.post("/api/auth/forgot/send-code", limit(6, 600000), wrap(async req => {
    await ensure();
    const em = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || em.length > 120) throw new HttpError(400, "Enter a valid email.");
    const u = (await run("SELECT id, banned, role FROM users WHERE email = ?", [em]))[0];
    if (!u || u.role === "system") throw new HttpError(404, "No account found with that email. Need help? Submit a support ticket.");
    if (u.banned) throw new HttpError(403, "This account has been suspended.");
    await issueCode(`reset:${em}`, em, {
      title: "Password Reset Code",
      intro: "To reset your Web Tok password, enter the following verification code:",
      subjectPrefix: "Your Web Tok password reset code is"
    });
    return { data: { sent: true }, error: null };
  }));

  app.post("/api/auth/forgot/reset", limit(10, 600000), wrap(async req => {
    await ensure();
    const em = String(req.body?.email || "").trim().toLowerCase();
    const code = String(req.body?.code || "").trim();
    const newPw = String(req.body?.new_password || "");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new HttpError(400, "Enter a valid email.");
    if (weakPassword(newPw)) throw new HttpError(400, "Password needs 10+ characters with upper and lower case, a number and a symbol.");
    const u = (await run("SELECT id, banned, role FROM users WHERE email = ?", [em]))[0];
    if (!u || u.role === "system") throw new HttpError(404, "No account found with that email.");
    if (u.banned) throw new HttpError(403, "This account has been suspended.");
    await verifyCode(`reset:${em}`, code);
    await db.execute({ sql: "UPDATE users SET encrypted_password = ?, sessions_valid_after = ? WHERE id = ?", args: [await bcrypt.hash(newPw, 10), nowIso(), u.id] });
    forget(u.id);
    return { data: true, error: null };
  }));

  const deny = (res, code, message) => res.status(code).json({ data: null, error: { message } });

  /* ---------- checks that run before every /api request ---------- */
  app.use("/api", async (req, res, next) => {
    try {
      await ensure();
      let tok = null;
      const h = req.headers.authorization || "";
      if (h.startsWith("Bearer ")) { try { tok = jwt.verify(h.slice(7), SECRET); } catch { tok = null; } }
      if (!tok && req.path === "/auth/refresh" && req.body && req.body.refresh_token) { try { tok = jwt.verify(String(req.body.refresh_token), SECRET); } catch { tok = null; } }
      if (!tok || !tok.sub) return next();
      const st = await stateOf(tok.sub);
      if (!st) return next();
      if (st.banned) return deny(res, 403, "This account has been suspended." + (st.reason ? " Reason: " + st.reason : ""));
      if (tok.iat < Math.floor(st.after / 1000)) return deny(res, 401, "Session expired. Please sign in again.");
      req.wt = { uid: tok.sub, ...st };
      if (req.path !== "/presence/offline") touchPresence(tok.sub);
      const body = req.body || {};
      let need = null;
      if (req.method === "POST" && req.path === "/db" && (body.op === "insert" || body.op === "upsert")) need = { comments: "comment", messages: "message", videos: "post" }[body.table] || null;
      if (req.method === "POST" && req.path === "/storage/presign" && body.bucket === "videos") need = "post";
      if (need && st.restrictions.includes(need)) return deny(res, 403, `You aren't allowed to ${need === "post" ? "post videos" : need === "comment" ? "comment" : "send messages"} right now.`);
      if (req.method === "POST" && req.path === "/db" && body.table === "videos" && body.op === "insert" && app.locals.checkMediaSafety) {
        const text = `${body.data?.title || ""} ${(Array.isArray(body.data?.hashtags) ? body.data.hashtags.join(" ") : "")}`.trim();
        const chk = await app.locals.checkMediaSafety({ text });
        if (!chk.safe) return deny(res, 403, `Upload blocked by safety filter: ${chk.reason}`);
      }
      if (req.method === "POST" && req.path === "/db" && body.table === "comments" && body.op === "insert" && body.data?.text && app.locals.checkTextSafety) {
        const chk = await app.locals.checkTextSafety(body.data.text, "Comment");
        if (!chk.safe) return deny(res, 403, `Comment blocked by safety filter: ${chk.reason}`);
      }
      if (req.method === "POST" && req.path === "/db" && body.table === "messages" && body.op === "insert" && body.data?.body && !/^e2ee:v1:/i.test(String(body.data.body).trim()) && app.locals.checkTextSafety) {
        const chk = await app.locals.checkTextSafety(body.data.body, "Message");
        if (!chk.safe) return deny(res, 403, `Message blocked by safety filter: ${chk.reason}`);
      }
      if (req.method === "POST" && req.path === "/db" && body.table === "messages" && body.op === "insert" && body.data?.recipient_id && body.data?.body) {
        const senderUid = tok.sub;
        const recUid = String(body.data.recipient_id);
        const msgBody = String(body.data.body);
        res.on("finish", () => {
          if (res.statusCode === 200) {
            notifyNewMessageAndMentions({ senderId: senderUid, recipientId: recUid, body: msgBody }).catch(() => {});
          }
        });
      }
      next();
    } catch (e) { next(e); }
  });


  app.use("/api/auth/login", async (req, res, next) => {
    try {
      if (req.method !== "POST") return next();
      await ensure();
      const u = (await run("SELECT banned, ban_reason FROM users WHERE email = ?", [String(req.body?.email || "").trim().toLowerCase()]))[0];
      if (u && u.banned) return deny(res, 403, "This account has been suspended." + (u.ban_reason ? " Reason: " + u.ban_reason : ""));
      next();
    } catch (e) { next(e); }
  });
  app.use("/api/auth/signup", (req, res, next) => {
    if (req.method !== "POST") return next();
    if (!(req.body && req.body.data && req.body.data.accepted_terms === true)) return deny(res, 400, "You must accept the Terms of Service and Privacy Policy.");
    const email = String(req.body.email || "").trim().toLowerCase();
    res.on("finish", () => {
      if (res.statusCode === 200) db.execute({ sql: "UPDATE users SET tos_accepted_at = ?, tos_version = ? WHERE email = ?", args: [nowIso(), TOS_VERSION, email] }).catch(() => {});
    });
    next();
  });

  require("./ai")({ app, db, run, wrap, uidFrom, HttpError, nowIso, removeFromR2 });

  /* ---------- public profile role badge (no sensitive fields) ---------- */
  app.get("/api/profiles/:id/badge", wrap(async req => {
    const id = String(req.params.id || "");
    const u = (await run("SELECT role, role_since, created_at FROM users WHERE id = ?", [id]))[0];
    if (!u || !["owner", "admin"].includes(u.role)) return { data: { role: "user", role_since: null }, error: null };
    return { data: { role: u.role, role_since: u.role_since || u.created_at || null }, error: null };
  }));

  /* ---------- account credentials & verification ---------- */
  app.post("/api/ai/hashtags", limit(30, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const title = String(req.body?.title || "").trim().slice(0, 120);
    const desc = String(req.body?.description || "").trim().slice(0, 300);
    const stop = new Set(["the","and","for","with","this","that","from","your","you","are","was","were","have","has","had","not","but","out","all","just","like","into","about","video","clip","mp4","mov","webm","new","my","our"]);
    const fallbackTags = () => {
      const words = `${title} ${desc}`.toLowerCase().match(/[a-z0-9_]{3,20}/g) || [];
      const uniq = [...new Set(words.filter(w => !stop.has(w) && !/^\d+$/.test(w)))].slice(0, 4);
      if (!uniq.length) uniq.push("webtok", "fyp");
      else if (uniq.length < 2) uniq.push("webtok");
      return uniq.slice(0, 5);
    };
    const key = process.env.NVIDIA_API_KEY || process.env.AI_ADMINFROM_CHECKER || "";
    if (key && title) {
      try {
        const ac = new AbortController();
        const tm = setTimeout(() => ac.abort(), 5000);
        const r = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
          method: "POST",
          signal: ac.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model: "meta/llama-3.1-8b-instruct",
            max_tokens: 60,
            temperature: 0.3,
            messages: [
              { role: "system", content: "Generate 3 to 4 short lowercase single-word hashtags (no #, comma-separated) for a short video based on its title and description. Output only the comma-separated words." },
              { role: "user", content: `Title: ${title}${desc ? "\nDescription: " + desc : ""}` }
            ]
          })
        });
        clearTimeout(tm);
        if (r.ok) {
          const j = await r.json();
          const raw = String(j?.choices?.[0]?.message?.content || "");
          const tags = [...new Set(raw.toLowerCase().match(/[a-z0-9_]{2,24}/g) || [])].slice(0, 5);
          if (tags.length) return { data: { hashtags: tags, source: "ai" }, error: null };
        }
      } catch {}
    }
    return { data: { hashtags: fallbackTags(), source: "keywords" }, error: null };
  }));

  app.get("/api/account/theme", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const row = (await run("SELECT theme FROM profiles WHERE id = ?", [uid]))[0];
    let theme = {};
    try { theme = JSON.parse(row?.theme || "{}"); } catch {}
    if (!theme || typeof theme !== "object" || Array.isArray(theme)) theme = {};
    return { data: theme, error: null };
  }));

  app.post("/api/account/theme", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const row = (await run("SELECT theme FROM profiles WHERE id = ?", [uid]))[0];
    if (!row) throw new HttpError(404, "Profile not found");
    let cur = {};
    try { cur = JSON.parse(row.theme || "{}"); } catch {}
    if (!cur || typeof cur !== "object" || Array.isArray(cur)) cur = {};
    const patch = (req.body && typeof req.body === "object" && !Array.isArray(req.body)) ? req.body : {};
    const merged = { ...cur, ...patch };
    const serialized = JSON.stringify(merged);
    if (serialized.length > 32000) throw new HttpError(400, "Theme settings payload too large.");
    await db.execute({ sql: "UPDATE profiles SET theme = ? WHERE id = ?", args: [serialized, uid] });
    return { data: merged, error: null };
  }));

  app.get("/api/account/me", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const u = (await run("SELECT u.id, u.email, p.username, p.display_name FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [uid]))[0];
    if (!u) throw new HttpError(404, "Account not found");
    return { data: { id: u.id, email: u.email, username: u.username || "", display_name: u.display_name || "" }, error: null };
  }));

  app.post("/api/account/send-verification", limit(6, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const u = (await run("SELECT id, email FROM users WHERE id = ?", [uid]))[0];
    if (!u || !u.email) throw new HttpError(404, "Account email not found");
    await issueCode(`acct:${uid}:${u.email}`, u.email, {
      title: "Security Verification Code",
      intro: "To verify changes to your Web Tok account settings, enter the following verification code:",
      subjectPrefix: "Your Web Tok security code is"
    });
    return { data: { sent: true }, error: null };
  }));

  app.post("/api/account/credentials", limit(15, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const u = (await run("SELECT id, email, encrypted_password, raw_user_meta_data FROM users WHERE id = ?", [uid]))[0];
    const p = (await run("SELECT username, display_name FROM profiles WHERE id = ?", [uid]))[0];
    if (!u) throw new HttpError(404, "Account not found");

    const nextDisplay = req.body?.display_name !== undefined ? String(req.body.display_name).trim().slice(0, 40) : (p?.display_name || "");
    const nextUser = req.body?.username !== undefined ? String(req.body.username).trim().toLowerCase() : (p?.username || "");
    const nextEmail = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : u.email;
    const newPw = req.body?.new_password ? String(req.body.new_password) : "";
    const curPw = req.body?.current_password ? String(req.body.current_password) : "";
    const vCode = req.body?.verification_code ? String(req.body.verification_code).trim() : "";

    if (!/^[a-z0-9_.]{3,20}$/.test(nextUser)) throw new HttpError(400, "Username must be 3 to 20 characters (letters, numbers, _ or .).");
    if (nextUser !== (p?.username || "").toLowerCase()) {
      const taken = await run("SELECT 1 FROM profiles WHERE lower(username) = ? AND id != ?", [nextUser, uid]);
      if (taken.length) throw new HttpError(409, "That username is already taken.");
    }

    const emailChanged = nextEmail !== u.email;
    const pwChanged = newPw.length > 0;
    if (emailChanged || pwChanged) {
      if (curPw) {
        const ok = await bcrypt.compare(curPw, u.encrypted_password);
        if (!ok) throw new HttpError(403, "Current password is incorrect.");
      } else if (vCode) {
        await verifyCode(`acct:${uid}:${u.email}`, vCode);
      } else {
        throw new HttpError(403, "Enter your current password or a 6-digit verification code sent to your email.");
      }
    }

    if (emailChanged) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nextEmail) || nextEmail.length > 120) throw new HttpError(400, "Enter a valid email.");
      const emailTaken = await run("SELECT 1 FROM users WHERE email = ? AND id != ?", [nextEmail, uid]);
      if (emailTaken.length) throw new HttpError(409, "That email is already registered.");
    }
    if (pwChanged && weakPassword(newPw)) {
      throw new HttpError(400, "Password needs 10+ characters with upper and lower case, a number and a symbol.");
    }

    let meta = {};
    try { meta = JSON.parse(u.raw_user_meta_data || "{}"); } catch {}
    meta.username = nextUser;
    meta.display_name = nextDisplay;

    const stmts = [
      { sql: "UPDATE profiles SET username = ?, display_name = ? WHERE id = ?", args: [nextUser, nextDisplay || null, uid] }
    ];
    if (pwChanged) {
      stmts.push({
        sql: "UPDATE users SET email = ?, encrypted_password = ?, raw_user_meta_data = ? WHERE id = ?",
        args: [nextEmail, await bcrypt.hash(newPw, 10), JSON.stringify(meta), uid]
      });
    } else {
      stmts.push({
        sql: "UPDATE users SET email = ?, raw_user_meta_data = ? WHERE id = ?",
        args: [nextEmail, JSON.stringify(meta), uid]
      });
    }
    await db.batch(stmts, "write");
    forget(uid);
    return { data: { email: nextEmail, username: nextUser, display_name: nextDisplay }, error: null };
  }));

  /* ---------- security alerts API ---------- */
  app.post("/api/security/login-check", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const alerts = await run("SELECT id, user_agent, created_at FROM login_alerts WHERE user_id = ? AND seen = 0 ORDER BY created_at DESC LIMIT 10", [uid]);
    return { data: { ok: true, alerts }, error: null };
  }));
  app.get("/api/security/alerts", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const alerts = await run("SELECT id, user_agent, created_at FROM login_alerts WHERE user_id = ? AND seen = 0 ORDER BY created_at DESC LIMIT 10", [uid]);
    return { data: alerts, error: null };
  }));
  app.post("/api/security/alerts/ack", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await db.execute({ sql: "UPDATE login_alerts SET seen = 1 WHERE user_id = ? AND seen = 0", args: [uid] });
    return { data: true, error: null };
  }));
  app.post("/api/security/logout-all", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await db.execute({ sql: "UPDATE users SET sessions_valid_after = ? WHERE id = ?", args: [nowIso(), uid] });
    await db.execute({ sql: "UPDATE login_alerts SET seen = 1 WHERE user_id = ?", args: [uid] });
    forget(uid);
    return { data: true, error: null };
  }));

  /* ---------- pages ---------- */
  const page = f => (_q, res) => res.sendFile(path.join(__dirname, "..", "public", "pages", f));
  app.get("/admin", page("admin.html"));
  app.get("/terms", page("terms.html"));
  app.get("/privacy", page("privacy.html"));
  app.get("/sounds", page("sounds.html"));
  app.get("/webify", page("webify.html"));
  app.get("/support", page("support.html"));
  app.get("/forgot", page("forgot.html"));

  /* ---------- Delete own/video-owner comments ---------- */
  app.delete("/api/comments/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const cid = String(req.params.id || "").trim();
    const c = (await run(`
      SELECT c.id, c.user_id, c.video_id, v.user_id AS video_owner_id
      FROM comments c LEFT JOIN videos v ON v.id = c.video_id
      WHERE c.id = ?`, [cid]))[0];
    if (!c) throw new HttpError(404, "Comment not found");
    const isAdmin = ["admin", "owner"].includes(req.wt?.role);
    if (c.user_id !== uid && c.video_owner_id !== uid && !isAdmin) {
      throw new HttpError(403, "You can only delete your own comments or comments on your videos.");
    }
    const reps = await run("SELECT id FROM comments WHERE parent_id = ?", [cid]);
    await db.batch([
      { sql: "DELETE FROM comments WHERE parent_id = ?", args: [cid] },
      { sql: "DELETE FROM comments WHERE id = ?", args: [cid] }
    ], "write");
    return { data: { deleted: cid, removedCount: 1 + reps.length }, error: null };
  }));

  /* ---------- Comment Polls (Video Owner creates, viewers vote, shows end date & vote counts) ---------- */
  async function formatPollRow(p, uid) {
    const options = safeArr(p.options_json);
    const votes = await run("SELECT option_idx, COUNT(*) n FROM comment_poll_votes WHERE poll_id = ? GROUP BY option_idx", [p.id]);
    const counts = options.map(() => 0);
    let totalVotes = 0;
    votes.forEach(v => {
      const idx = Number(v.option_idx);
      const n = Number(v.n || 0);
      if (idx >= 0 && idx < counts.length) {
        counts[idx] = n;
        totalVotes += n;
      }
    });
    let myVote = null;
    if (uid) {
      const mv = (await run("SELECT option_idx FROM comment_poll_votes WHERE poll_id = ? AND user_id = ?", [p.id, uid]))[0];
      if (mv !== undefined && mv !== null) myVote = Number(mv.option_idx);
    }
    const ended = Date.parse(p.ends_at) <= Date.now();
    return {
      id: p.id,
      video_id: p.video_id,
      user_id: p.user_id,
      question: p.question,
      options,
      counts,
      totalVotes,
      myVote,
      ends_at: p.ends_at,
      ended,
      created_at: p.created_at
    };
  }

  app.get("/api/videos/:id/polls", wrap(async req => {
    await ensure();
    const vid = String(req.params.id || "").trim();
    const uid = uidFrom(req);
    const rows = await run("SELECT * FROM comment_polls WHERE video_id = ? ORDER BY created_at DESC LIMIT 10", [vid]);
    const out = [];
    for (const p of rows) out.push(await formatPollRow(p, uid));
    return { data: out, error: null };
  }));

  app.post("/api/videos/:id/polls", limit(20, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (req.wt?.restrictions?.includes("comment")) throw new HttpError(403, "You aren't allowed to post right now.");
    const vid = String(req.params.id || "").trim();
    const v = (await run("SELECT id, user_id FROM videos WHERE id = ?", [vid]))[0];
    if (!v) throw new HttpError(404, "Video not found");
    if (v.user_id !== uid) throw new HttpError(403, "Only the owner of the video can create comment polls.");

    const question = String(req.body?.question || "").trim().slice(0, 160);
    if (question.length < 2) throw new HttpError(400, "Enter a poll question (at least 2 characters).");
    const rawOpts = Array.isArray(req.body?.options) ? req.body.options : ["Yes", "No"];
    const options = rawOpts.map(o => String(o || "").trim().slice(0, 60)).filter(Boolean).slice(0, 4);
    if (options.length < 2) throw new HttpError(400, "Provide at least 2 poll options.");

    const endsMs = Date.parse(String(req.body?.ends_at || ""));
    if (!isFinite(endsMs) || endsMs <= Date.now() + 60000) {
      throw new HttpError(400, "Pick an end date/time in the future.");
    }
    if (endsMs > Date.now() + 90 * 24 * 3600 * 1000) {
      throw new HttpError(400, "Poll end date must be within 90 days.");
    }

    if (app.locals.checkTextSafety) {
      const chk = await app.locals.checkTextSafety(`${question} | ${options.join(" / ")}`, "Comment Poll");
      if (!chk.safe) throw new HttpError(403, `Poll blocked by safety filter: ${chk.reason}`);
    }

    const id = crypto.randomUUID(), ts = nowIso(), endsAt = new Date(endsMs).toISOString();
    await db.execute({
      sql: "INSERT INTO comment_polls (id, video_id, user_id, question, options_json, ends_at, created_at) VALUES (?,?,?,?,?,?,?)",
      args: [id, vid, uid, question, JSON.stringify(options), endsAt, ts]
    });
    const row = (await run("SELECT * FROM comment_polls WHERE id = ?", [id]))[0];
    return { data: await formatPollRow(row, uid), error: null };
  }));

  app.post("/api/polls/:id/vote", limit(60, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const pid = String(req.params.id || "").trim();
    const p = (await run("SELECT * FROM comment_polls WHERE id = ?", [pid]))[0];
    if (!p) throw new HttpError(404, "Poll not found");
    if (Date.parse(p.ends_at) <= Date.now()) throw new HttpError(400, "This poll has already ended.");
    const options = safeArr(p.options_json);
    const idx = parseInt(req.body?.optionIndex, 10);
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
      throw new HttpError(400, "Invalid poll option.");
    }
    await db.execute({
      sql: `INSERT INTO comment_poll_votes (poll_id, user_id, option_idx, created_at) VALUES (?,?,?,?)
            ON CONFLICT(poll_id, user_id) DO UPDATE SET option_idx=excluded.option_idx, created_at=excluded.created_at`,
      args: [pid, uid, idx, nowIso()]
    });
    return { data: await formatPollRow(p, uid), error: null };
  }));

  app.delete("/api/polls/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const pid = String(req.params.id || "").trim();
    const p = (await run("SELECT id, user_id FROM comment_polls WHERE id = ?", [pid]))[0];
    if (!p) throw new HttpError(404, "Poll not found");
    const isAdmin = ["admin", "owner"].includes(req.wt?.role);
    if (p.user_id !== uid && !isAdmin) throw new HttpError(403, "Only the video owner can delete this poll.");
    await db.batch([
      { sql: "DELETE FROM comment_poll_votes WHERE poll_id = ?", args: [pid] },
      { sql: "DELETE FROM comment_polls WHERE id = ?", args: [pid] }
    ], "write");
    return { data: true, error: null };
  }));

  /* ---------- custom + built-in stickers (with AI safety check) ---------- */
  app.get("/api/stickers", async (_req, res) => {
    try {
      await ensure();
      const builtIn = await new Promise(resolve => {
        fs.readdir(path.join(__dirname, "..", "public", "stickers"), (err, files) => {
          resolve(err ? [] : files.filter(f => /\.(png|gif|webp|jpe?g|svg|json)$/i.test(f)).sort());
        });
      });
      const custom = await run("SELECT id, user_id, name, url, created_at FROM user_stickers ORDER BY created_at DESC LIMIT 100");
      res.set("Cache-Control", "no-store").json([
        ...custom.map(c => ({ id: c.id, user_id: c.user_id, name: c.name, url: c.url, custom: true })),
        ...builtIn
      ]);
    } catch {
      res.set("Cache-Control", "no-store").json([]);
    }
  });
  app.post("/api/stickers", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const name = String(req.body?.name || "Sticker").trim().slice(0, 30) || "Sticker";
    const url = String(req.body?.url || "").trim();
    if (!url || (R2_PUBLIC_URL && !url.startsWith(R2_PUBLIC_URL + "/avatars/")) || (!R2_PUBLIC_URL && !/^https?:\/\//i.test(url))) {
      throw new HttpError(400, "Invalid sticker URL.");
    }
    if (app.locals.checkMediaSafety) {
      const chk = await app.locals.checkMediaSafety({ text: name, imageUrl: url });
      if (!chk.safe) {
        if (R2_PUBLIC_URL && removeFromR2) {
          const k = url.replace(R2_PUBLIC_URL + "/", "").split("?")[0];
          if (k.startsWith(`avatars/${uid}/`)) await removeFromR2([k]).catch(() => {});
        }
        throw new HttpError(403, `Sticker blocked by safety filter: ${chk.reason}`);
      }
    }
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({ sql: "INSERT INTO user_stickers (id, user_id, name, url, created_at) VALUES (?,?,?,?,?)", args: [id, uid, name, url, ts] });
    return { data: { id, user_id: uid, name, url, custom: true, created_at: ts }, error: null };
  }));
  app.delete("/api/stickers/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const id = String(req.params.id || "");
    await db.execute({ sql: "DELETE FROM user_stickers WHERE id = ? AND user_id = ?", args: [id, uid] });
    return { data: true, error: null };
  }));

  /* ---------- unread messages & clear chat ---------- */
  app.get("/api/messages/unread", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const rows = await run(`SELECT m.id, m.sender_id, m.body, m.created_at, p.username, p.display_name
      FROM messages m LEFT JOIN profiles p ON p.id = m.sender_id
      WHERE m.recipient_id = ? AND m.read_at IS NULL ORDER BY m.id DESC LIMIT 100`, [uid]);
    const bySender = {};
    rows.forEach(r => { bySender[r.sender_id] = (bySender[r.sender_id] || 0) + 1; });
    return { data: { count: rows.length, maxId: rows.length ? rows[0].id : 0, bySender, latest: rows.slice(0, 5) }, error: null };
  }));
  app.post("/api/messages/read", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const from = String(req.body?.from || "");
    if (!from) throw new HttpError(400, "Missing sender");
    const rs = await db.execute({ sql: "UPDATE messages SET read_at = ? WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL", args: [nowIso(), uid, from] });
    if (rs.rowsAffected > 0) {
      const row = (await run("SELECT MAX(id) AS last_read_id FROM messages WHERE sender_id = ? AND recipient_id = ? AND read_at IS NOT NULL", [from, uid]))[0];
      const lastReadId = Number(row?.last_read_id || 0);
      const socks = userSockets.get(from);
      if (socks) {
        for (const sws of socks) sendWs(sws, { type: "dm-read", by: uid, lastReadId });
      }
    }
    return { data: true, error: null };
  }));
  app.get("/api/messages/read-status", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const other = String(req.query.with || "").trim();
    if (!other) throw new HttpError(400, "Missing user");
    const row = (await run("SELECT MAX(id) AS last_read_id FROM messages WHERE sender_id = ? AND recipient_id = ? AND read_at IS NOT NULL", [uid, other]))[0];
    return { data: { lastReadId: Number(row?.last_read_id || 0) }, error: null };
  }));
  app.post("/api/presence/ping", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    touchPresence(uid);
    return { data: { ok: true }, error: null };
  }));
  app.post("/api/presence/offline", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    lastSeenByUid.delete(uid);
    return { data: { ok: true }, error: null };
  }));
  app.get("/api/presence", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const ids = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 100);
    const online = {};
    ids.forEach(id => { online[id] = isUserOnline(id); });
    return { data: { online }, error: null };
  }));
  app.get("/api/stats/users", wrap(async () => {
    const row = (await run("SELECT COUNT(*) n FROM users WHERE role != 'system'"))[0];
    const onlineSet = new Set();
    const now = Date.now();
    for (const [id, socks] of userSockets) {
      if (socks && socks.size > 0 && id !== NOTIF_ID && id !== AI_ID) onlineSet.add(id);
    }
    for (const [id, ts] of lastSeenByUid) {
      if ((now - ts) < PRESENCE_TTL_MS && id !== NOTIF_ID && id !== AI_ID) onlineSet.add(id);
    }
    return { data: { totalUsers: Number(row?.n || 0), onlineUsers: onlineSet.size }, error: null };
  }));
  app.delete("/api/messages/with/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const other = String(req.params.id || "");
    if (!other) throw new HttpError(400, "Missing user");
    await db.execute({ sql: "DELETE FROM messages WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)", args: [uid, other, other, uid] });
    return { data: true, error: null };
  }));

  /* ---------- group chats & friend invites ---------- */
  async function areFriends(a, b) {
    if (!a || !b || a === b) return false;
    const r = await run(`SELECT COUNT(*) n FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)`, [a, b, b, a]);
    return r[0].n >= 2;
  }
  async function requireMember(groupId, uid) {
    const m = (await run(`SELECT status, last_read_id FROM group_members WHERE group_id = ? AND user_id = ?`, [groupId, uid]))[0];
    if (!m || m.status !== "accepted") throw new HttpError(403, "You are not a member of this group");
    return m;
  }
  async function requireCallRoomAccess(roomId, uid) {
    if (roomId.startsWith("dm:")) {
      const parts = roomId.slice(3).split(":");
      if (parts.length !== 2 || !parts.includes(uid)) throw new HttpError(403, "Not part of this DM call");
      const other = parts[0] === uid ? parts[1] : parts[0];
      if (!(await areFriends(uid, other))) throw new HttpError(403, "You can only call mutual friends");
      return true;
    }
    await requireMember(roomId, uid);
    return true;
  }

  /* ---------- Group & DM Call / Watch / Whiteboard rooms (WebSocket) ---------- */
  async function notifyNewMessageAndMentions({ senderId, recipientId = null, groupId = null, body = "" }) {
    try {
      if (!senderId || senderId === NOTIF_ID || senderId === AI_ID) return;
      const sender = (await run("SELECT id, username, display_name FROM profiles WHERE id = ?", [senderId]))[0];
      if (!sender) return;
      const from = { id: sender.id, username: sender.username, display_name: sender.display_name };
      const preview = String(body || "").trim().slice(0, 140);
      let groupName = null;
      const targetIds = [];
      if (groupId) {
        const grp = (await run("SELECT name FROM group_chats WHERE id = ?", [groupId]))[0];
        groupName = grp?.name || "Group";
        const mems = await run("SELECT user_id FROM group_members WHERE group_id = ? AND status = 'accepted' AND user_id != ?", [groupId, senderId]);
        mems.forEach(m => targetIds.push(m.user_id));
      } else if (recipientId && recipientId !== senderId && recipientId !== NOTIF_ID && recipientId !== AI_ID) {
        targetIds.push(recipientId);
      }

      const chatUrl = groupId ? "/messages" : `/messages#${encodeURIComponent(senderId)}`;
      for (const tid of targetIds) {
        const socks = userSockets.get(tid);
        if (socks) {
          for (const sws of socks) {
            sendWs(sws, { type: "new-message", from, preview, groupId, groupName, chatUrl });
          }
        }
      }

      const mentionedNames = [...new Set((String(body || "").match(/@([a-z0-9_.]{3,20})/gi) || []).map(s => s.slice(1).toLowerCase()))];
      for (const uname of mentionedNames.slice(0, 5)) {
        const mu = (await run("SELECT id, username FROM profiles WHERE lower(username) = ?", [uname]))[0];
        if (!mu || mu.id === senderId || mu.id === NOTIF_ID || mu.id === AI_ID) continue;
        const socks = userSockets.get(mu.id);
        let online = false;
        if (socks && socks.size > 0) {
          online = true;
          for (const sws of socks) {
            sendWs(sws, { type: "mention-alert", from, preview, groupId, groupName, chatUrl });
          }
        }
        if (!online) {
          const where = groupName ? `in ${groupName}` : "in a message";
          const note = `@${sender.username} mentioned you ${where}: "${preview}"`;
          await db.execute({
            sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
            args: [NOTIF_ID, mu.id, note, nowIso()]
          }).catch(() => {});
        }
      }
    } catch {}
  }

  const rooms = new Map();
  const userSockets = new Map();
  const lastSeenByUid = new Map();
  const PRESENCE_TTL_MS = 90000;
  function touchPresence(uid) {
    if (uid && uid !== NOTIF_ID && uid !== AI_ID) lastSeenByUid.set(uid, Date.now());
  }
  function isUserOnline(uid) {
    if (!uid || uid === NOTIF_ID || uid === AI_ID) return false;
    const socks = userSockets.get(uid);
    if (socks && socks.size > 0) return true;
    const t = lastSeenByUid.get(uid) || 0;
    return (Date.now() - t) < PRESENCE_TTL_MS;
  }
  function getRoom(gid) {
    let r = rooms.get(gid);
    if (!r) {
      r = { peers: new Map(), activity: "none", watch: { video: null, playing: false, time: 0, updatedAt: Date.now() }, strokes: [] };
      rooms.set(gid, r);
    }
    return r;
  }
  function sendWs(ws, obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function broadcastRoom(gid, obj, exceptUid = null) {
    const r = rooms.get(gid); if (!r) return;
    for (const [puid, p] of r.peers) {
      if (puid !== exceptUid) sendWs(p.ws, obj);
    }
  }
  function roomSnapshot(gid) {
    const r = rooms.get(gid);
    if (!r) return { participants: [], activity: "none", watch: { video: null, playing: false, time: 0 } };
    const participants = [...r.peers.values()].map(p => ({ uid: p.uid, username: p.username, display_name: p.display_name, avatar_url: p.avatar_url, muted: !!p.muted, camOn: !!p.camOn, screenOn: !!p.screenOn }));
    return { participants, activity: r.activity, watch: r.watch };
  }
  async function notifyCallEnded(gid, exceptUid) {
    try {
      if (gid.startsWith("dm:")) {
        const parts = gid.slice(3).split(":");
        const other = parts[0] === exceptUid ? parts[1] : parts[0];
        const socks = userSockets.get(other);
        if (socks) for (const sws of socks) sendWs(sws, { type: "call-ended", groupId: gid });
      } else {
        const members = await run("SELECT user_id FROM group_members WHERE group_id = ? AND status = 'accepted' AND user_id != ?", [gid, exceptUid]);
        for (const m of members) {
          const socks = userSockets.get(m.user_id);
          if (socks) for (const sws of socks) sendWs(sws, { type: "call-ended", groupId: gid });
        }
      }
    } catch {}
  }
  function removeUserFromRoom(gid, uid, extraMsg = null) {
    const r = rooms.get(gid);
    if (!r) return;
    const p = r.peers.get(uid);
    if (p && extraMsg) sendWs(p.ws, extraMsg);
    r.peers.delete(uid);
    broadcastRoom(gid, { type: "call-state", ...roomSnapshot(gid) });
    if (!r.peers.size) {
      rooms.delete(gid);
      notifyCallEnded(gid, uid);
    }
  }

  if (server) {
    const wss = new WebSocketServer({ server, path: "/ws" });
    wss.on("connection", async (ws, req) => {
      let uid = null, currentGroup = null;
      try {
        const u = new URL(req.url, "http://localhost");
        const tok = jwt.verify(u.searchParams.get("token") || "", SECRET);
        if (!tok || tok.t !== "a") { ws.close(); return; }
        const st = await stateOf(tok.sub);
        if (!st || st.banned || tok.iat < Math.floor(st.after / 1000)) { ws.close(); return; }
        uid = tok.sub;
      } catch { ws.close(); return; }

      if (!userSockets.has(uid)) userSockets.set(uid, new Set());
      userSockets.get(uid).add(ws);
      touchPresence(uid);

      const profPromise = run("SELECT id, username, display_name, avatar_url FROM profiles WHERE id = ?", [uid])
        .then(rows => rows[0] || { id: uid, username: "user", display_name: "User", avatar_url: null })
        .catch(() => ({ id: uid, username: "user", display_name: "User", avatar_url: null }));
      let msgChain = Promise.resolve();

      ws.on("message", raw => {
        msgChain = msgChain.then(async () => {
          const prof = await profPromise;
        touchPresence(uid);
        let msg; try { msg = JSON.parse(String(raw)); } catch { return; }
        const type = msg.type;
        if (type === "join-call") {
          const gid = String(msg.groupId || "");
          try { await requireCallRoomAccess(gid, uid); } catch (e) { sendWs(ws, { type: "error", message: e.message || "Access denied" }); return; }
          if (currentGroup && currentGroup !== gid) {
            removeUserFromRoom(currentGroup, uid);
          }
          currentGroup = gid;
          const r = getRoom(gid);
          // Replace any stale socket for same user
          if (r.peers.has(uid)) r.peers.delete(uid);
          const existing = [...r.peers.keys()].filter(k => k !== uid);
          r.peers.set(uid, { ws, uid, username: prof.username, display_name: prof.display_name, avatar_url: prof.avatar_url, muted: false });
          sendWs(ws, { type: "joined", groupId: gid, existingPeers: existing, ...roomSnapshot(gid), strokes: r.strokes });
          broadcastRoom(gid, { type: "call-state", ...roomSnapshot(gid) });
          // Ring the other DM friend or all online group members when starting a call
          if (existing.length === 0) {
            const caller = { id: uid, username: prof.username, display_name: prof.display_name, avatar_url: prof.avatar_url };
            if (gid.startsWith("dm:")) {
              const parts = gid.slice(3).split(":");
              const other = parts[0] === uid ? parts[1] : parts[0];
              const socks = userSockets.get(other);
              if (socks) {
                for (const sws of socks) sendWs(sws, { type: "dm-call-ring", groupId: gid, from: caller });
              }
            } else {
              const grp = (await run("SELECT name FROM group_chats WHERE id = ?", [gid]))[0];
              const members = await run("SELECT user_id FROM group_members WHERE group_id = ? AND status = 'accepted' AND user_id != ?", [gid, uid]);
              for (const m of members) {
                const socks = userSockets.get(m.user_id);
                if (socks) {
                  for (const sws of socks) sendWs(sws, { type: "group-call-ring", groupId: gid, groupName: grp?.name || "Group", from: caller });
                }
              }
            }
          }
          return;
        }
        if (!currentGroup) return;
        const r = rooms.get(currentGroup); if (!r || !r.peers.has(uid)) return;

        if (type === "leave-call") {
          removeUserFromRoom(currentGroup, uid);
          currentGroup = null;
        } else if (type === "mute") {
          const p = r.peers.get(uid); if (p) p.muted = !!msg.muted;
          broadcastRoom(currentGroup, { type: "call-state", ...roomSnapshot(currentGroup) });
        } else if (type === "video-state") {
          const p = r.peers.get(uid);
          if (p) {
            if (msg.camOn !== undefined) p.camOn = !!msg.camOn;
            if (msg.screenOn !== undefined) p.screenOn = !!msg.screenOn;
          }
          broadcastRoom(currentGroup, { type: "call-state", ...roomSnapshot(currentGroup) });
        } else if (type === "rtc-offer" || type === "rtc-answer" || type === "rtc-ice") {
          const target = r.peers.get(String(msg.to || ""));
          if (target) sendWs(target.ws, { ...msg, from: uid });
        } else if (type === "set-activity") {
          r.activity = ["none", "watch", "whiteboard"].includes(msg.activity) ? msg.activity : "none";
          broadcastRoom(currentGroup, { type: "activity", activity: r.activity, by: prof.username });
        } else if (type === "watch-sync") {
          r.activity = "watch";
          r.watch = { video: msg.video || r.watch.video, playing: !!msg.playing, time: Number(msg.time) || 0, updatedAt: Date.now() };
          broadcastRoom(currentGroup, { type: "watch-sync", ...r.watch, by: prof.username }, uid);
        } else if (type === "watch-react") {
          broadcastRoom(currentGroup, { type: "watch-react", icon: String(msg.icon || ""), stickerUrl: msg.stickerUrl || null, by: prof.display_name || prof.username });
        } else if (type === "wb-stroke") {
          r.activity = "whiteboard";
          const st = { x0: Number(msg.x0), y0: Number(msg.y0), x1: Number(msg.x1), y1: Number(msg.y1), color: String(msg.color || "#6750a4").slice(0, 20), size: Math.min(Math.max(Number(msg.size) || 4, 1), 32) };
          r.strokes.push(st);
          if (r.strokes.length > 800) r.strokes.shift();
          broadcastRoom(currentGroup, { type: "wb-stroke", ...st }, uid);
        } else if (type === "wb-clear") {
          r.strokes = [];
          broadcastRoom(currentGroup, { type: "wb-clear" });
        }
        }).catch(() => {});
      });

      ws.on("close", () => {
        const socks = userSockets.get(uid);
        if (socks) {
          socks.delete(ws);
          if (!socks.size) userSockets.delete(uid);
        }
        if (currentGroup) {
          const r = rooms.get(currentGroup);
          if (r && r.peers.get(uid)?.ws === ws) {
            removeUserFromRoom(currentGroup, uid);
          }
        }
      });
    });
  }

  app.get("/api/groups/:id/call", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    await requireCallRoomAccess(gid, uid);
    return { data: roomSnapshot(gid), error: null };
  }));

  app.get("/api/groups", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const groups = await run(`
      SELECT g.id, g.name, g.created_by, g.created_at, gm.last_read_id,
        (SELECT COUNT(*) FROM group_members m2 WHERE m2.group_id = g.id AND m2.status = 'accepted') AS member_count,
        (SELECT COUNT(*) FROM group_messages msg WHERE msg.group_id = g.id AND msg.id > gm.last_read_id AND msg.sender_id != ?) AS unread_count
      FROM group_members gm
      JOIN group_chats g ON g.id = gm.group_id
      WHERE gm.user_id = ? AND gm.status = 'accepted'
      ORDER BY g.created_at DESC LIMIT 100`, [uid, uid]);

    for (const g of groups) {
      g.call_count = rooms.get(g.id)?.peers.size || 0;
      g.members = await run(`
        SELECT p.id, p.username, p.display_name, p.avatar_url
        FROM group_members m JOIN profiles p ON p.id = m.user_id
        WHERE m.group_id = ? AND m.status = 'accepted'
        ORDER BY m.created_at ASC LIMIT 25`, [g.id]);
    }

    const invites = await run(`
      SELECT g.id AS group_id, g.name, gm.invited_by, gm.created_at,
        p.username AS inviter_username, p.display_name AS inviter_display_name, p.avatar_url AS inviter_avatar_url,
        (SELECT COUNT(*) FROM group_members m2 WHERE m2.group_id = g.id AND m2.status = 'accepted') AS member_count
      FROM group_members gm
      JOIN group_chats g ON g.id = gm.group_id
      LEFT JOIN profiles p ON p.id = gm.invited_by
      WHERE gm.user_id = ? AND gm.status = 'pending'
      ORDER BY gm.created_at DESC LIMIT 50`, [uid]);

    return { data: { groups, invites }, error: null };
  }));

  app.post("/api/groups", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (req.wt?.restrictions?.includes("message")) throw new HttpError(403, "You aren't allowed to send messages right now.");
    const name = String(req.body?.name || "").trim();
    if (name.length < 1 || name.length > 40) throw new HttpError(400, "Group name must be 1 to 40 characters.");
    const rawIds = Array.isArray(req.body?.memberIds) ? [...new Set(req.body.memberIds.map(x => String(x || "").trim()).filter(Boolean))] : [];
    const friendIds = rawIds.filter(id => id !== uid).slice(0, 30);
    if (!friendIds.length) throw new HttpError(400, "Pick at least one friend to invite.");
    for (const fid of friendIds) {
      if (!(await areFriends(uid, fid))) throw new HttpError(403, "You can only invite mutual friends to a group.");
    }
    const gid = crypto.randomUUID(), ts = nowIso();
    const stmts = [
      { sql: "INSERT INTO group_chats (id, name, created_by, created_at) VALUES (?,?,?,?)", args: [gid, name, uid, ts] },
      { sql: "INSERT INTO group_members (group_id, user_id, status, invited_by, created_at, last_read_id) VALUES (?,?,?,?,?,0)", args: [gid, uid, "accepted", uid, ts] }
    ];
    for (const fid of friendIds) {
      stmts.push({ sql: "INSERT INTO group_members (group_id, user_id, status, invited_by, created_at, last_read_id) VALUES (?,?,?,?,?,0)", args: [gid, fid, "pending", uid, ts] });
    }
    await db.batch(stmts, "write");
    return { data: { id: gid, name, created_by: uid, created_at: ts, invitedCount: friendIds.length }, error: null };
  }));

  app.post("/api/groups/:id/respond", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    const inv = (await run("SELECT status FROM group_members WHERE group_id = ? AND user_id = ?", [gid, uid]))[0];
    if (!inv || inv.status !== "pending") throw new HttpError(404, "Invite not found");
    const accept = req.body?.accept === true;
    if (accept) {
      await db.execute({ sql: "UPDATE group_members SET status = 'accepted' WHERE group_id = ? AND user_id = ?", args: [gid, uid] });
    } else {
      await db.execute({ sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", args: [gid, uid] });
    }
    return { data: { accepted: accept, group_id: gid }, error: null };
  }));

  app.post("/api/groups/:id/invite", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (req.wt?.restrictions?.includes("message")) throw new HttpError(403, "You aren't allowed to send messages right now.");
    const gid = String(req.params.id || "");
    await requireMember(gid, uid);
    const rawIds = Array.isArray(req.body?.memberIds) ? [...new Set(req.body.memberIds.map(x => String(x || "").trim()).filter(Boolean))] : [];
    const friendIds = rawIds.filter(id => id !== uid).slice(0, 20);
    if (!friendIds.length) throw new HttpError(400, "Pick at least one friend to invite.");
    let added = 0;
    const ts = nowIso();
    for (const fid of friendIds) {
      if (!(await areFriends(uid, fid))) throw new HttpError(403, "You can only invite mutual friends.");
      const ex = (await run("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [gid, fid]))[0];
      if (!ex) {
        await db.execute({ sql: "INSERT INTO group_members (group_id, user_id, status, invited_by, created_at, last_read_id) VALUES (?,?,?,?,?,0)", args: [gid, fid, "pending", uid, ts] });
        added++;
      }
    }
    return { data: { added }, error: null };
  }));

  app.post("/api/groups/:id/leave", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    removeUserFromRoom(gid, uid);
    await db.execute({ sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", args: [gid, uid] });
    return { data: true, error: null };
  }));

  app.post("/api/groups/:id/kick", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    const targetId = String(req.body?.userId || "").trim();
    if (!targetId) throw new HttpError(400, "Missing user to kick");
    const grp = (await run("SELECT id, created_by FROM group_chats WHERE id = ?", [gid]))[0];
    if (!grp) throw new HttpError(404, "Group not found");
    if (grp.created_by !== uid) throw new HttpError(403, "Only the group owner can kick members.");
    if (targetId === uid) throw new HttpError(400, "You can't kick yourself. Use Leave or Delete instead.");
    await db.execute({ sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", args: [gid, targetId] });
    removeUserFromRoom(gid, targetId, { type: "kicked", groupId: gid });
    return { data: { kicked: targetId }, error: null };
  }));

  app.delete("/api/groups/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    const grp = (await run("SELECT id, created_by FROM group_chats WHERE id = ?", [gid]))[0];
    if (!grp) throw new HttpError(404, "Group not found");
    if (grp.created_by !== uid) throw new HttpError(403, "Only the group owner can delete this group.");
    broadcastRoom(gid, { type: "group-deleted", groupId: gid });
    rooms.delete(gid);
    await db.batch([
      { sql: "DELETE FROM group_messages WHERE group_id = ?", args: [gid] },
      { sql: "DELETE FROM group_members WHERE group_id = ?", args: [gid] },
      { sql: "DELETE FROM group_chats WHERE id = ?", args: [gid] }
    ], "write");
    return { data: { deleted: gid }, error: null };
  }));

  app.get("/api/groups/:id/messages", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    await requireMember(gid, uid);
    const after = parseInt(req.query.after, 10) || 0;
    const rows = await run(`
      SELECT m.id, m.group_id, m.sender_id, m.body, m.created_at,
        p.username, p.display_name, p.avatar_url
      FROM group_messages m
      LEFT JOIN profiles p ON p.id = m.sender_id
      WHERE m.group_id = ? ${after > 0 ? "AND m.id > ?" : ""}
      ORDER BY m.id ASC LIMIT 300`, after > 0 ? [gid, after] : [gid]);
    if (rows.length) {
      const maxId = rows[rows.length - 1].id;
      await db.execute({ sql: "UPDATE group_members SET last_read_id = MAX(last_read_id, ?) WHERE group_id = ? AND user_id = ?", args: [maxId, gid, uid] });
    }
    const memberReads = await run("SELECT user_id, last_read_id FROM group_members WHERE group_id = ? AND status = 'accepted'", [gid]);
    for (const r of rows) {
      r.read_count = memberReads.filter(m => m.user_id !== r.sender_id && Number(m.last_read_id || 0) >= Number(r.id)).length;
    }
    return { data: rows, error: null };
  }));

  app.get("/api/groups/:id/reads", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    await requireMember(gid, uid);
    const memberReads = await run("SELECT user_id, last_read_id FROM group_members WHERE group_id = ? AND status = 'accepted'", [gid]);
    return { data: { memberReads }, error: null };
  }));

  app.post("/api/groups/:id/messages", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (req.wt?.restrictions?.includes("message")) throw new HttpError(403, "You aren't allowed to send messages right now.");
    const gid = String(req.params.id || "");
    await requireMember(gid, uid);
    const body = String(req.body?.body || "").trim();
    if (!body || body.length > 1000) throw new HttpError(400, "Message must be 1 to 1000 characters.");
    if (app.locals.checkTextSafety && !/^e2ee:v1:/i.test(body)) {
      const chk = await app.locals.checkTextSafety(body, "Message");
      if (!chk.safe) throw new HttpError(403, `Message blocked by safety filter: ${chk.reason}`);
    }
    const ts = nowIso();
    const rs = await db.execute({ sql: "INSERT INTO group_messages (group_id, sender_id, body, created_at) VALUES (?,?,?,?)", args: [gid, uid, body, ts] });
    const msgId = Number(rs.lastInsertRowid);
    await db.execute({ sql: "UPDATE group_members SET last_read_id = MAX(last_read_id, ?) WHERE group_id = ? AND user_id = ?", args: [msgId, gid, uid] });
    const row = (await run(`
      SELECT m.id, m.group_id, m.sender_id, m.body, m.created_at,
        p.username, p.display_name, p.avatar_url
      FROM group_messages m LEFT JOIN profiles p ON p.id = m.sender_id
      WHERE m.id = ?`, [msgId]))[0];
    const memberReads = await run("SELECT user_id, last_read_id FROM group_members WHERE group_id = ? AND status = 'accepted'", [gid]);
    row.read_count = memberReads.filter(m => m.user_id !== row.sender_id && Number(m.last_read_id || 0) >= Number(row.id)).length;
    notifyNewMessageAndMentions({ senderId: uid, groupId: gid, body }).catch(() => {});
    return { data: row, error: null };
  }));

  /* ---------- admin API ---------- */
  const needAdmin = req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (!["admin", "owner"].includes(req.wt.role)) throw new HttpError(403, "Admins only");
    return req.wt;
  };
  const log = (me, action, detail) => db.execute({ sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)", args: [me.uid, action, String(detail || "").slice(0, 300), nowIso()] });
  async function targetOf(id) {
    const t = (await run("SELECT u.id, u.email, u.role, u.banned, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [String(id || "")]))[0];
    if (!t) throw new HttpError(404, "User not found");
    return t;
  }
  const mayAct = (me, t) => { if (t.role === "owner" || t.role === "system" || t.id === me.uid) throw new HttpError(403, "You can't change this account"); if (me.role !== "owner" && t.role !== "user") throw new HttpError(403, "Only the owner can change admins"); };
  const label = t => `@${t.username || "?"} (${t.email})`;
  const makePassword = () => {
    const pick = s => s[crypto.randomInt(s.length)];
    const sets = ["abcdefghjkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%&*?"], all = sets.join("");
    const c = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
    for (let i = c.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
    return c.join("");
  };

  app.get("/api/admin/me", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    return { data: { role: req.wt.role }, error: null };
  }));
  app.get("/api/admin/users", wrap(async req => {
    needAdmin(req);
    const q = String(req.query.q || "").trim().slice(0, 60), like = `%${q}%`;
    const rows = await run(`SELECT u.id, u.email, u.role, u.banned, u.ban_reason, u.restrictions, u.created_at, u.tos_accepted_at, p.username, p.display_name
      FROM users u LEFT JOIN profiles p ON p.id = u.id
      WHERE u.role != 'system' ${q ? "AND (u.email LIKE ? OR p.username LIKE ? OR p.display_name LIKE ?)" : ""} ORDER BY u.created_at DESC LIMIT 60`, q ? [like, like, like] : []);
    return { data: rows.map(r => ({ ...r, banned: !!r.banned, restrictions: safeArr(r.restrictions) })), error: null };
  }));
  app.post("/api/admin/reset-password", limit(30, 600000), wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const pw = makePassword();
    await db.execute({ sql: "UPDATE users SET encrypted_password = ?, sessions_valid_after = ? WHERE id = ?", args: [await bcrypt.hash(pw, 10), nowIso(), t.id] });
    forget(t.id); await log(me, "reset_password", label(t));
    return { data: { password: pw, username: t.username, email: t.email }, error: null };
  }));
  app.post("/api/admin/set-role", wrap(async req => {
    const me = needAdmin(req); if (me.role !== "owner") throw new HttpError(403, "Only the owner can make or remove admins");
    const t = await targetOf(req.body?.userId); mayAct(me, t);
    const role = req.body?.role === "admin" ? "admin" : "user";
    await db.execute({ sql: "UPDATE users SET role = ?, role_since = ? WHERE id = ?", args: [role, role === "admin" ? nowIso() : null, t.id] });
    forget(t.id); await log(me, role === "admin" ? "make_admin" : "remove_admin", label(t));
    return { data: true, error: null };
  }));
  app.post("/api/admin/restrict", wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const list = [...new Set((Array.isArray(req.body?.restrictions) ? req.body.restrictions : []).filter(x => RESTRICTIONS.includes(x)))];
    await db.execute({ sql: "UPDATE users SET restrictions = ? WHERE id = ?", args: [JSON.stringify(list), t.id] });
    forget(t.id); await log(me, "restrict", `${label(t)}: ${list.join(", ") || "none"}`);
    return { data: true, error: null };
  }));
  app.post("/api/admin/ban", wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const banned = req.body?.banned === true, reason = String(req.body?.reason || "").slice(0, 200);
    await db.execute({ sql: "UPDATE users SET banned = ?, ban_reason = ?, sessions_valid_after = ? WHERE id = ?", args: [banned ? 1 : 0, banned ? reason : null, nowIso(), t.id] });
    forget(t.id); await log(me, banned ? "ban" : "unban", `${label(t)}${banned && reason ? ": " + reason : ""}`);
    return { data: true, error: null };
  }));

  /* ---------- Owner-only account deletion ---------- */
  app.post("/api/admin/delete-user", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can delete user accounts.");
    const t = await targetOf(req.body?.userId);
    mayAct(me, t);
    const uid = t.id;
    const vids = await run("SELECT id, storage_path FROM videos WHERE user_id = ?", [uid]);
    const snds = await run("SELECT storage_path FROM sounds WHERE user_id = ?", [uid]);
    const r2Keys = [
      ...vids.filter(v => v.storage_path).map(v => `videos/${v.storage_path}`),
      ...snds.filter(s => s.storage_path).map(s => `sounds/${s.storage_path}`)
    ];
    for (const v of vids) {
      await db.batch([
        { sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM video_sounds WHERE video_id = ?", args: [v.id] }
      ], "write");
    }
    const userTickets = await run("SELECT id FROM support_tickets WHERE user_id = ?", [uid]);
    for (const tk of userTickets) {
      await db.execute({ sql: "DELETE FROM support_replies WHERE ticket_id = ?", args: [tk.id] });
    }
    await db.batch([
      { sql: "DELETE FROM likes WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM comments WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM video_views WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM videos WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM follows WHERE follower_id = ? OR following_id = ?", args: [uid, uid] },
      { sql: "DELETE FROM messages WHERE sender_id = ? OR recipient_id = ?", args: [uid, uid] },
      { sql: "DELETE FROM group_members WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM group_messages WHERE sender_id = ?", args: [uid] },
      { sql: "DELETE FROM user_stickers WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM known_devices WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM login_alerts WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM stories WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM sounds WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM video_sounds WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM support_replies WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM support_tickets WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM profiles WHERE id = ?", args: [uid] },
      { sql: "DELETE FROM users WHERE id = ?", args: [uid] }
    ], "write");
    if (r2Keys.length && removeFromR2) await removeFromR2(r2Keys).catch(() => {});
    forget(uid);
    await log(me, "delete_user", label(t));
    return { data: { username: t.username, email: t.email }, error: null };
  }));

  app.get("/api/admin/content", wrap(async req => {
    needAdmin(req);
    const videos = await run(`SELECT v.id, v.title, v.video_url, v.created_at, p.username FROM videos v LEFT JOIN profiles p ON p.id = v.user_id ORDER BY v.created_at DESC LIMIT 40`);
    const comments = await run(`SELECT c.id, c.text, c.created_at, c.video_id, p.username FROM comments c LEFT JOIN profiles p ON p.id = c.user_id ORDER BY c.created_at DESC LIMIT 40`);
    return { data: { videos, comments }, error: null };
  }));
  app.post("/api/admin/delete-video", wrap(async req => {
    const me = needAdmin(req);
    const v = (await run("SELECT id, title, storage_path FROM videos WHERE id = ?", [String(req.body?.videoId || "")]))[0];
    if (!v) throw new HttpError(404, "Video not found");
    await db.batch([{ sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] },
      { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM video_sounds WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM videos WHERE id = ?", args: [v.id] }], "write");
    if (v.storage_path && removeFromR2) await removeFromR2([`videos/${v.storage_path}`]);
    await log(me, "delete_video", `"${v.title}"`);
    return { data: true, error: null };
  }));
  app.post("/api/admin/delete-comment", wrap(async req => {
    const me = needAdmin(req);
    const c = (await run("SELECT id, text FROM comments WHERE id = ?", [String(req.body?.commentId || "")]))[0];
    if (!c) throw new HttpError(404, "Comment not found");
    await db.execute({ sql: "DELETE FROM comments WHERE id = ?", args: [c.id] });
    await log(me, "delete_comment", String(c.text).slice(0, 80));
    return { data: true, error: null };
  }));

  app.get("/api/admin/log", wrap(async req => {
    const me = needAdmin(req); if (me.role !== "owner") throw new HttpError(403, "Only the owner can see the log");
    return { data: await run(`SELECT l.action, l.detail, l.created_at, p.username AS admin FROM admin_log l LEFT JOIN profiles p ON p.id = l.admin_id ORDER BY l.id DESC LIMIT 100`), error: null };
  }));

  /* ---------- End-to-End Encryption (E2EE) Public Keys ---------- */
  app.post("/api/e2ee/key", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const pub = typeof req.body?.publicJwk === "string" ? req.body.publicJwk : JSON.stringify(req.body?.publicJwk || {});
    if (!pub || pub.length < 20 || pub.length > 2000) throw new HttpError(400, "Invalid public key");
    await db.execute({
      sql: "INSERT INTO user_e2ee_keys (user_id, public_jwk, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET public_jwk=excluded.public_jwk, updated_at=excluded.updated_at",
      args: [uid, pub, nowIso()]
    });
    return { data: true, error: null };
  }));

  app.get("/api/e2ee/key/:userId", wrap(async req => {
    await ensure();
    const target = String(req.params.userId || "").trim();
    const row = (await run("SELECT public_jwk, updated_at FROM user_e2ee_keys WHERE user_id = ?", [target]))[0];
    return { data: row ? { publicJwk: JSON.parse(row.public_jwk), updated_at: row.updated_at } : null, error: null };
  }));

  app.post("/api/e2ee/group/:groupId/keys", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const gid = String(req.params.groupId || "").trim();
    await requireMember(gid, uid);
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const ts = nowIso();
    const stmts = entries.slice(0, 100).map(e => ({
      sql: "INSERT INTO e2ee_group_keys (group_id, user_id, sender_id, wrapped_key, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(group_id, user_id) DO UPDATE SET sender_id=excluded.sender_id, wrapped_key=excluded.wrapped_key, updated_at=excluded.updated_at",
      args: [gid, String(e.userId), uid, String(e.wrappedKey).slice(0, 1000), ts]
    }));
    if (stmts.length) await db.batch(stmts, "write");
    return { data: true, error: null };
  }));

  app.get("/api/e2ee/group/:groupId/key", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const gid = String(req.params.groupId || "").trim();
    await requireMember(gid, uid);
    const row = (await run(
      `SELECT g.sender_id, g.wrapped_key, k.public_jwk AS sender_pub
       FROM e2ee_group_keys g LEFT JOIN user_e2ee_keys k ON k.user_id = g.sender_id
       WHERE g.group_id = ? AND g.user_id = ?`,
      [gid, uid]
    ))[0];
    if (!row) return { data: null, error: null };
    return { data: { senderId: row.sender_id, wrappedKey: row.wrapped_key, senderPub: row.sender_pub ? JSON.parse(row.sender_pub) : null }, error: null };
  }));

  require("./proxy")({ app, limit });
  require("./media")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, removeFromR2, R2_PUBLIC_URL });
  require("./support")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, log });
  require("./mcp")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, stateOf, safeArr, SECRET, NOTIF_ID });
  require("./tiktok")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, safeArr });
};
