/* Extra server features, mounted from server.js:
   1) Unread messages
   2) Roles, bans, per-user restrictions, forced sign-out, role_since tenure
   3) Admin panel API (/api/admin/*) + /api/admin/announce + owner-only account deletion
   4) Sign-up accepted_terms
   5) Group chats with friend invites, acceptance, owner kick & delete
   6) Custom user stickers, comment deletion, comment polls, & comment replies
   7) Group & DM Voice Calls (WebRTC signaling), Group Watch, Shared Whiteboard
   8) Security hardening: new-device login alerts
   9) 24-hour Stories (/api/stories) & User-uploaded Sounds (/api/sounds, /sounds)
   10) Account credentials update & Web Tok AI / Content Safety Checker (routes/ai.js)
   11) Support Ticket System (/support, /api/support/*, /api/admin/support/*) */
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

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
      ["ban_reason", "TEXT"], ["sessions_valid_after", "TEXT"], ["tos_accepted_at", "TEXT"], ["tos_version", "TEXT"], ["last_login_at", "TEXT"], ["role_since", "TEXT"], ["role_expires_at", "TEXT"]]) {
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
      "CREATE TABLE IF NOT EXISTS tiktok_auto_schedules (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, tiktok_username TEXT NOT NULL, interval_minutes INTEGER NOT NULL DEFAULT 10, night_start_hour INTEGER NOT NULL DEFAULT 22, night_end_hour INTEGER NOT NULL DEFAULT 7, tz_offset_min INTEGER NOT NULL DEFAULT 300, enabled INTEGER NOT NULL DEFAULT 1, posted_urls TEXT NOT NULL DEFAULT '[]', last_run_at TEXT, last_status TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS tiktok_auto_logs (id TEXT PRIMARY KEY, schedule_id TEXT, user_id TEXT NOT NULL, tiktok_username TEXT NOT NULL, status TEXT NOT NULL, details TEXT, video_id TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS video_sound_tracks (video_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, artist TEXT, audio_url TEXT NOT NULL, source TEXT NOT NULL, cover_url TEXT, updated_at TEXT NOT NULL)",
      "CREATE INDEX IF NOT EXISTS idx_cpoll_vid ON comment_polls(video_id, created_at DESC)",
      "CREATE TABLE IF NOT EXISTS user_blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (blocker_id, blocked_id))",
      "CREATE TABLE IF NOT EXISTS user_reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_id TEXT NOT NULL, reason TEXT NOT NULL, details TEXT, ai_score INTEGER NOT NULL, ai_summary TEXT, status TEXT NOT NULL DEFAULT 'auto_dismissed', escalated_by TEXT, escalated_reason TEXT, reviewed_by TEXT, resolution_note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS ban_requests (id TEXT PRIMARY KEY, requested_by TEXT NOT NULL, target_id TEXT NOT NULL, report_id TEXT, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewed_by TEXT, resolution_note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS group_polls (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, user_id TEXT NOT NULL, question TEXT NOT NULL, options_json TEXT NOT NULL, ends_at TEXT, created_at TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS group_poll_votes (poll_id TEXT NOT NULL, user_id TEXT NOT NULL, option_idx INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (poll_id, user_id))",
      "CREATE INDEX IF NOT EXISTS idx_ublock_blocked ON user_blocks(blocked_id)",
      "CREATE INDEX IF NOT EXISTS idx_ureport_status ON user_reports(status, ai_score, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_banreq_status ON ban_requests(status, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_gpoll_grp ON group_polls(group_id, created_at DESC)",
    ], "write");

    const ownerEmail = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
    if (ownerEmail && !(await run("SELECT 1 FROM users WHERE role = 'owner'")).length) {
      await db.execute({ sql: "UPDATE users SET role = 'owner', role_since = COALESCE(role_since, created_at) WHERE email = ?", args: [ownerEmail] });
    }
    await db.execute("UPDATE users SET role_since = COALESCE(role_since, created_at) WHERE role IN ('owner','co_owner','admin','moderator') AND role_since IS NULL");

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
  async function expireUserRoleIfDue(uid, u) {
    if (!u || !u.role_expires_at || !["moderator", "admin", "co_owner"].includes(u.role)) return u;
    const expMs = Date.parse(u.role_expires_at);
    if (!Number.isFinite(expMs) || expMs > Date.now()) return u;
    const prevRole = u.role;
    const ts = nowIso();
    await db.execute({ sql: "UPDATE users SET role = 'user', role_since = NULL, role_expires_at = NULL WHERE id = ?", args: [uid] });
    cache.delete(uid);
    const labelRole = prevRole === "co_owner" ? "Co-Owner" : prevRole === "admin" ? "Admin" : "Moderator";
    await db.execute({
      sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
      args: [NOTIF_ID, uid, `Your temporary Web Tok ${labelRole} role has expired, and your account has returned to a regular user.`, ts]
    }).catch(() => {});
    await db.execute({
      sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)",
      args: [NOTIF_ID, "temp_role_expired", `User ${uid} temporary ${prevRole} role expired`, ts]
    }).catch(() => {});
    return { ...u, role: "user", role_since: null, role_expires_at: null };
  }

  async function stateOf(uid) {
    const c = cache.get(uid);
    if (c && c.t > Date.now()) return c.s;
    let u = (await run("SELECT role, role_expires_at, banned, ban_reason, restrictions, sessions_valid_after FROM users WHERE id = ?", [uid]))[0];
    if (u) u = await expireUserRoleIfDue(uid, u);
    const s = u ? {
      role: u.role, role_expires_at: u.role_expires_at || null, banned: !!u.banned, reason: u.ban_reason, restrictions: safeArr(u.restrictions),
      after: u.sessions_valid_after ? Date.parse(u.sessions_valid_after) : 0
    } : null;
    let ttl = Date.now() + 20000;
    if (s && s.role_expires_at) {
      const expMs = Date.parse(s.role_expires_at);
      if (Number.isFinite(expMs) && expMs < ttl) ttl = Math.max(Date.now() + 1000, expMs);
    }
    cache.set(uid, { s, t: ttl });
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
      if (req.method === "PUT" && req.path === "/media/gdrive/upload" && (!req.query?.bucket || req.query.bucket === "videos")) need = "post";
      if (need && st.restrictions.includes(need)) return deny(res, 403, `You aren't allowed to ${need === "post" ? "post videos" : need === "comment" ? "comment" : "send messages"} right now.`);
      if (req.method === "POST" && req.path === "/db" && body.table === "videos" && body.op === "insert") {
        if (app.locals.checkMediaSafety) {
          const text = `${body.data?.title || ""} ${(Array.isArray(body.data?.hashtags) ? body.data.hashtags.join(" ") : "")}`.trim();
          const chk = await app.locals.checkMediaSafety({ text });
          if (!chk.safe) return deny(res, 403, `Upload blocked by safety filter: ${chk.reason}`);
        }
      }
      if (req.method === "POST" && req.path === "/db" && body.table === "comments" && body.op === "insert" && body.data?.text && app.locals.checkTextSafety) {
        const chk = await app.locals.checkTextSafety(body.data.text, "Comment");
        if (!chk.safe) return deny(res, 403, `Comment blocked by safety filter: ${chk.reason}`);
      }
      if (req.method === "POST" && req.path === "/db" && body.table === "messages" && body.op === "insert" && body.data?.body && app.locals.checkTextSafety) {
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

  /* ---------- public profile role & verified badge (no sensitive fields) ---------- */
  app.get("/api/profiles/:id/badge", wrap(async req => {
    const id = String(req.params.id || "");
    const viewerId = uidFrom(req);
    if (viewerId && (await run("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [id, viewerId])).length) {
      return { data: { role: "user", role_since: null, role_expires_at: null, verified: false, verified_at: null }, error: null };
    }
    let [uRows, pRows] = await Promise.all([
      run("SELECT role, role_since, role_expires_at, created_at FROM users WHERE id = ?", [id]),
      run("SELECT verified, verified_at FROM profiles WHERE id = ?", [id])
    ]);
    let u = uRows[0];
    const p = pRows[0];
    if (u) u = await expireUserRoleIfDue(id, u);
    const isStaff = u && ["owner", "co_owner", "admin", "moderator"].includes(u.role);
    return {
      data: {
        role: isStaff ? u.role : "user",
        role_since: isStaff ? (u.role_since || u.created_at || null) : null,
        role_expires_at: isStaff ? (u.role_expires_at || null) : null,
        verified: Boolean(p?.verified),
        verified_at: p?.verified_at || null
      },
      error: null
    };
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
    const isAdmin = ["moderator", "admin", "co_owner", "owner"].includes(req.wt?.role);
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
    const isAdmin = ["moderator", "admin", "co_owner", "owner"].includes(req.wt?.role);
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
    const isGDriveStk = /^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}$/.test(url);
    if (!url || (!isGDriveStk && ((R2_PUBLIC_URL && !url.startsWith(R2_PUBLIC_URL + "/avatars/")) || (!R2_PUBLIC_URL && !/^https?:\/\//i.test(url))))) {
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

  /* ---------- user block & AI-triaged reporting ---------- */
  app.get("/api/users/:id/block-status", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const targetId = String(req.params.id || "").trim();
    if (!targetId) throw new HttpError(400, "Missing user");
    const a = await run("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [uid, targetId]);
    return { data: { blocked: a.length > 0 }, error: null };
  }));

  app.post("/api/users/:id/block", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const targetId = String(req.params.id || "").trim();
    if (!targetId || targetId === uid) throw new HttpError(400, "Invalid user");
    if (targetId === NOTIF_ID || targetId === AI_ID) throw new HttpError(403, "Cannot block system accounts");
    const target = (await run("SELECT id FROM users WHERE id = ?", [targetId]))[0];
    if (!target) throw new HttpError(404, "User not found");
    const blocked = req.body?.blocked !== false;
    if (blocked) {
      await db.batch([
        { sql: "INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?,?,?)", args: [uid, targetId, nowIso()] },
        { sql: "DELETE FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)", args: [uid, targetId, targetId, uid] }
      ], "write");
    } else {
      await db.execute({ sql: "DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", args: [uid, targetId] });
    }
    return { data: { blocked }, error: null };
  }));

  app.post("/api/users/:id/report", limit(10, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const targetId = String(req.params.id || "").trim();
    if (!targetId || targetId === uid) throw new HttpError(400, "You cannot report yourself");
    if (targetId === NOTIF_ID || targetId === AI_ID) throw new HttpError(403, "Cannot report system accounts");
    const target = (await run("SELECT u.id, u.role, p.username, p.bio FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [targetId]))[0];
    if (!target) throw new HttpError(404, "User not found");
    const reason = String(req.body?.reason || "").trim().slice(0, 120);
    const details = String(req.body?.details || "").trim().slice(0, 1000);
    if (!reason) throw new HttpError(400, "Please select a reason for your report.");
    const scored = app.locals.scoreUserReport
      ? await app.locals.scoreUserReport({ targetUsername: target.username, targetBio: target.bio, reason, details })
      : { score: 3, summary: "Submitted for staff review." };
    const aiScore = Math.min(5, Math.max(1, Number(scored.score) || 1));
    const aiSummary = String(scored.summary || "").slice(0, 240);
    const sentToStaff = aiScore >= 3;
    const status = sentToStaff ? "pending_staff" : "auto_dismissed";
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO user_reports (id, reporter_id, target_id, reason, details, ai_score, ai_summary, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      args: [id, uid, targetId, reason, details || null, aiScore, aiSummary, status, ts, ts]
    });
    if (sentToStaff) {
      const staff = await run("SELECT id FROM users WHERE role IN ('moderator', 'admin', 'co_owner', 'owner') AND banned = 0 AND id != ?", [uid]);
      const note = `New user report on @${target.username || "user"} (AI Score: ${aiScore}/5 — ${reason}). Review in /admin under Reports.`;
      for (const s of staff) {
        await db.execute({ sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)", args: [NOTIF_ID, s.id, note, ts] }).catch(() => {});
      }
    }
    return { data: { id, score: aiScore, sentToStaff, summary: aiSummary }, error: null };
  }));

  if (server && !server._wtWsRoutes) {
    const routes = new Map();
    server._wtWsRoutes = routes;
    server.on("upgrade", (req, socket, head) => {
      let pathname = "";
      try { pathname = new URL(req.url || "", "http://localhost").pathname; } catch {}
      const target = routes.get(pathname);
      if (!target) { socket.destroy(); return; }
      target.handleUpgrade(req, socket, head, ws => target.emit("connection", ws, req));
    });
  }

  const { touchPresence, notifyNewMessageAndMentions, requireMember } = require("./groups")({ app, server, db, run, wrap, uidFrom, HttpError, nowIso, stateOf, SECRET, NOTIF_ID, AI_ID });
  const { needAdmin, log } = require("./admin")({ app, db, run, wrap, HttpError, limit, nowIso, forget, safeArr, removeFromR2, RESTRICTIONS, NOTIF_ID });

  require("./proxy")({ app, limit });

  require("./media")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, removeFromR2, R2_PUBLIC_URL });
  require("./support")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, log });
  require("./mcp")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, stateOf, safeArr, SECRET, NOTIF_ID });
  require("./tiktok")({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, safeArr });
  require("./servers")({ app, server, db, run, wrap, uidFrom, HttpError, limit, nowIso, SECRET, R2_PUBLIC_URL });
  require("./multiplayer")({ app, server, db, run, wrap, uidFrom, HttpError, limit, nowIso, SECRET });
  require("./live")({ app, server, run, wrap, SECRET });

};
