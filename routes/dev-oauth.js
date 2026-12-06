/* Web Tok Developer Portal, Developer ToS Applications, MCP API Keys, and "Sign in with Web Tok" OAuth/SSO */
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const DEV_TOS_VERSION = "2026-12-05";

module.exports = function mountDevOAuth({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, JWT_SECRET }) {
  let ready = false;
  async function ensureDevTables() {
    if (ready) return;
    await db.batch([
      `CREATE TABLE IF NOT EXISTS developer_accounts (
        user_id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'pending',
        app_purpose TEXT NOT NULL DEFAULT '',
        website_url TEXT NOT NULL DEFAULT '',
        tos_accepted_at TEXT NOT NULL,
        tos_version TEXT NOT NULL DEFAULT '${DEV_TOS_VERSION}',
        mcp_api_key TEXT,
        reviewed_by TEXT,
        reviewed_at TEXT,
        review_note TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS oauth_apps (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL,
        logo_url TEXT,
        origins_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_oauth_apps_owner ON oauth_apps(owner_id)`,
      `CREATE TABLE IF NOT EXISTS oauth_audit_log (
        id TEXT PRIMARY KEY,
        actor_id TEXT,
        app_id TEXT,
        action TEXT NOT NULL,
        details TEXT,
        created_at TEXT NOT NULL
      )`
    ], "write");
    ready = true;
  }

  async function logAudit(actorId, appId, action, details) {
    try {
      await ensureDevTables();
      await db.execute({
        sql: "INSERT INTO oauth_audit_log (id, actor_id, app_id, action, details, created_at) VALUES (?,?,?,?,?,?)",
        args: [crypto.randomUUID(), actorId || null, appId || null, String(action), String(details || "").slice(0, 400), nowIso()]
      });
    } catch {}
  }

  async function getUserRole(uid) {
    if (!uid) return "user";
    const u = (await run("SELECT role FROM users WHERE id = ?", [uid]))[0];
    return String(u?.role || "user").toLowerCase();
  }

  async function isOwnerUser(uid) {
    const r = await getUserRole(uid);
    return r === "owner" || r === "co_owner";
  }

  function parseCookies(req) {
    const out = {};
    const raw = String(req.headers.cookie || "");
    raw.split(";").forEach(part => {
      const i = part.indexOf("=");
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    });
    return out;
  }

  function normalizeOrigin(u) {
    try {
      const parsed = new URL(String(u || "").trim());
      if (!["http:", "https:"].includes(parsed.protocol)) return null;
      return parsed.origin.toLowerCase();
    } catch { return null; }
  }

  function parseOrigins(raw) {
    const arr = Array.isArray(raw) ? raw : String(raw || "").split(/[\n,]+/);
    const clean = [];
    for (const item of arr) {
      const o = normalizeOrigin(item);
      if (o && !clean.includes(o)) clean.push(o);
    }
    return clean.slice(0, 15);
  }

  function safeJson(s, d) {
    try { return typeof s === "string" ? JSON.parse(s) : (s ?? d); } catch { return d; }
  }

  function getBaseUrl(req) {
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    return host ? `${proto}://${host}` : (process.env.RENDER_EXTERNAL_URL || "https://www.webtok.work.gd");
  }

  /* ---------------- Cross-site SSO Cookie for Sign in with Web Tok ---------------- */
  app.post("/api/oauth/cookie", wrap(async (req, res) => {
    const uid = uidFrom(req);
    if (!uid) throw new HttpError(401, "Sign in required");
    const ssoJwt = jwt.sign({ sub: uid, t: "sso" }, JWT_SECRET, { expiresIn: "60d" });
    const isHttps = String(req.headers["x-forwarded-proto"] || req.protocol) === "https";
    const attrs = [
      `wt_sso=${encodeURIComponent(ssoJwt)}`,
      "Path=/",
      "HttpOnly",
      "Max-Age=5184000",
      isHttps ? "SameSite=None; Secure" : "SameSite=Lax"
    ];
    res.setHeader("Set-Cookie", attrs.join("; "));
    return { data: { ok: true }, error: null };
  }));

  app.get("/api/oauth/session", wrap(async req => {
    let uid = uidFrom(req);
    if (!uid) {
      const cookies = parseCookies(req);
      if (cookies.wt_sso) {
        try {
          const p = jwt.verify(cookies.wt_sso, JWT_SECRET);
          if (p.t === "sso" && p.sub) uid = p.sub;
        } catch {}
      }
    }
    if (!uid) return { data: null, error: null };
    const u = (await run("SELECT u.id, u.email, p.username, p.display_name, p.avatar_url FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [uid]))[0];
    if (!u) return { data: null, error: null };
    return {
      data: {
        id: u.id,
        email: u.email,
        username: u.username || "",
        display_name: u.display_name || u.username || "Web Tok User",
        avatar_url: u.avatar_url || null
      },
      error: null
    };
  }));

  /* ---------------- Developer Portal: Status & Application ---------------- */
  app.get("/api/dev/me", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureDevTables();
    const owner = await isOwnerUser(uid);
    let dev = (await run("SELECT * FROM developer_accounts WHERE user_id = ?", [uid]))[0] || null;
    if (owner && !dev) {
      const ts = nowIso();
      const key = "wt_mcp_" + crypto.randomBytes(20).toString("hex");
      await db.execute({
        sql: "INSERT INTO developer_accounts (user_id, status, app_purpose, website_url, tos_accepted_at, tos_version, mcp_api_key, reviewed_by, reviewed_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        args: [uid, "approved", "Web Tok Owner", getBaseUrl(req), ts, DEV_TOS_VERSION, key, uid, ts, ts]
      });
      dev = (await run("SELECT * FROM developer_accounts WHERE user_id = ?", [uid]))[0];
    }
    const apps = (dev && dev.status === "approved")
      ? (await run("SELECT id, name, logo_url, origins_json, created_at FROM oauth_apps WHERE owner_id = ? ORDER BY created_at DESC", [uid]))
          .map(a => ({ id: a.id, name: a.name, logo_url: a.logo_url || "", origins: safeJson(a.origins_json, []), created_at: a.created_at }))
      : [];
    return {
      data: {
        isOwner: owner,
        status: dev ? dev.status : "none",
        app_purpose: dev?.app_purpose || "",
        website_url: dev?.website_url || "",
        review_note: dev?.review_note || "",
        mcp_api_key: (dev && dev.status === "approved") ? (dev.mcp_api_key || null) : null,
        base_url: getBaseUrl(req),
        apps
      },
      error: null
    };
  }));

  app.post("/api/dev/apply", limit(10, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureDevTables();
    const { app_purpose, website_url, accept_tos } = req.body || {};
    if (!accept_tos) throw new HttpError(400, "You must accept the Web Tok Developer Terms of Service.");
    const purpose = String(app_purpose || "").trim().slice(0, 500);
    if (purpose.length < 10) throw new HttpError(400, "Please describe what you're building (at least 10 characters).");
    const site = String(website_url || "").trim().slice(0, 200);
    const existing = (await run("SELECT status FROM developer_accounts WHERE user_id = ?", [uid]))[0];
    if (existing?.status === "approved") throw new HttpError(400, "Your account is already an approved developer.");
    if (existing?.status === "revoked") throw new HttpError(403, "Your developer access was revoked.");
    const ts = nowIso();
    await db.execute({
      sql: `INSERT INTO developer_accounts (user_id, status, app_purpose, website_url, tos_accepted_at, tos_version, created_at)
            VALUES (?,?,?,?,?,?,?)
            ON CONFLICT(user_id) DO UPDATE SET status='pending', app_purpose=excluded.app_purpose, website_url=excluded.website_url, tos_accepted_at=excluded.tos_accepted_at, tos_version=excluded.tos_version, review_note=NULL`,
      args: [uid, "pending", purpose, site, ts, DEV_TOS_VERSION, ts]
    });
    await logAudit(uid, null, "dev_apply", `Applied for developer account: ${purpose.slice(0, 120)}`);
    return { data: { status: "pending" }, error: null };
  }));

  app.post("/api/dev/mcp-key/rotate", limit(10, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureDevTables();
    const dev = (await run("SELECT status FROM developer_accounts WHERE user_id = ?", [uid]))[0];
    if (!dev || dev.status !== "approved") throw new HttpError(403, "Approved developer account required.");
    const key = "wt_mcp_" + crypto.randomBytes(20).toString("hex");
    await db.execute({ sql: "UPDATE developer_accounts SET mcp_api_key = ? WHERE user_id = ?", args: [key, uid] });
    await logAudit(uid, null, "mcp_key_rotate", "Rotated MCP API key");
    return { data: { mcp_api_key: key }, error: null };
  }));

  /* ---------------- Developer Portal: Manage OAuth Apps ---------------- */
  app.post("/api/dev/apps", limit(15, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureDevTables();
    const dev = (await run("SELECT status FROM developer_accounts WHERE user_id = ?", [uid]))[0];
    if (!dev || dev.status !== "approved") throw new HttpError(403, "Approved developer account required.");
    const count = (await run("SELECT COUNT(*) n FROM oauth_apps WHERE owner_id = ?", [uid]))[0]?.n || 0;
    if (count >= 10) throw new HttpError(400, "Maximum of 10 apps per developer account.");
    const name = String(req.body?.name || "").trim().slice(0, 50);
    if (name.length < 2) throw new HttpError(400, "Enter an app name (at least 2 characters).");
    const origins = parseOrigins(req.body?.origins);
    if (!origins.length) throw new HttpError(400, "Add at least one valid website origin (e.g. https://mysite.com).");
    const id = "wt_app_" + crypto.randomBytes(12).toString("hex");
    const ts = nowIso();
    await db.execute({
      sql: "INSERT INTO oauth_apps (id, owner_id, name, logo_url, origins_json, created_at) VALUES (?,?,?,?,?,?)",
      args: [id, uid, name, null, JSON.stringify(origins), ts]
    });
    await logAudit(uid, id, "oauth_app_create", `Created app "${name}" (${origins.join(", ")})`);
    return { data: { id, name, origins, created_at: ts }, error: null };
  }));

  app.delete("/api/dev/apps/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureDevTables();
    const id = String(req.params.id || "").trim();
    await db.execute({ sql: "DELETE FROM oauth_apps WHERE id = ? AND owner_id = ?", args: [id, uid] });
    await logAudit(uid, id, "oauth_app_delete", `Deleted app ${id}`);
    return { data: true, error: null };
  }));

  /* ---------------- Owner Review Queue for Developer Applications ---------------- */
  app.get("/api/dev/admin/applications", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (!(await isOwnerUser(uid))) throw new HttpError(403, "Owner access required.");
    await ensureDevTables();
    const rows = await run(`
      SELECT d.user_id, d.status, d.app_purpose, d.website_url, d.tos_accepted_at, d.reviewed_at, d.review_note, d.created_at,
             u.email, p.username, p.display_name
      FROM developer_accounts d
      LEFT JOIN users u ON u.id = d.user_id
      LEFT JOIN profiles p ON p.id = d.user_id
      ORDER BY CASE d.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, d.created_at DESC
      LIMIT 100
    `);
    return { data: rows, error: null };
  }));

  app.post("/api/dev/admin/applications/:userId/decision", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (!(await isOwnerUser(uid))) throw new HttpError(403, "Owner access required.");
    await ensureDevTables();
    const targetId = String(req.params.userId || "").trim();
    const decision = String(req.body?.decision || "").trim().toLowerCase();
    const note = String(req.body?.note || "").trim().slice(0, 300);
    if (!["approved", "declined", "revoked"].includes(decision)) throw new HttpError(400, "Invalid decision.");
    const existing = (await run("SELECT * FROM developer_accounts WHERE user_id = ?", [targetId]))[0];
    if (!existing) throw new HttpError(404, "Application not found.");
    const ts = nowIso();
    const mcpKey = decision === "approved"
      ? (existing.mcp_api_key || ("wt_mcp_" + crypto.randomBytes(20).toString("hex")))
      : null;
    await db.execute({
      sql: "UPDATE developer_accounts SET status = ?, mcp_api_key = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE user_id = ?",
      args: [decision, mcpKey, uid, ts, note || null, targetId]
    });
    await logAudit(uid, null, `dev_${decision}`, `Target ${targetId}: ${note || decision}`);
    return { data: { user_id: targetId, status: decision }, error: null };
  }));

  /* ---------------- Sign in with Web Tok: OAuth App Info, Authorize & Verify ---------------- */
  app.get("/api/oauth/app/:clientId", wrap(async req => {
    await ensureDevTables();
    const cid = String(req.params.clientId || "").trim();
    const appRow = (await run(`
      SELECT a.id, a.name, a.origins_json, p.username AS owner_username
      FROM oauth_apps a
      LEFT JOIN profiles p ON p.id = a.owner_id
      WHERE a.id = ?
    `, [cid]))[0];
    if (!appRow) throw new HttpError(404, "Unknown Web Tok app.");
    return {
      data: {
        id: appRow.id,
        name: appRow.name,
        origins: safeJson(appRow.origins_json, []),
        owner_username: appRow.owner_username || "developer"
      },
      error: null
    };
  }));

  app.post("/api/oauth/authorize", limit(40, 600000), wrap(async (req, res) => {
    await ensureDevTables();
    let uid = uidFrom(req);
    if (!uid) {
      const cookies = parseCookies(req);
      if (cookies.wt_sso) {
        try {
          const p = jwt.verify(cookies.wt_sso, JWT_SECRET);
          if (p.t === "sso" && p.sub) uid = p.sub;
        } catch {}
      }
    }
    if (!uid) throw new HttpError(401, "Sign in required");

    const clientId = String(req.body?.client_id || "").trim();
    const reqOrigin = normalizeOrigin(req.body?.origin);
    const appRow = (await run("SELECT id, name, origins_json FROM oauth_apps WHERE id = ?", [clientId]))[0];
    if (!appRow) throw new HttpError(404, "Unknown Web Tok app.");
    const allowed = safeJson(appRow.origins_json, []);
    const selfOrigin = normalizeOrigin(getBaseUrl(req));
    if (!reqOrigin || (!allowed.includes(reqOrigin) && reqOrigin !== selfOrigin)) {
      throw new HttpError(403, `Origin "${reqOrigin || "unknown"}" is not authorized for ${appRow.name}.`);
    }

    const u = (await run("SELECT u.id, u.email, p.username, p.display_name, p.avatar_url FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [uid]))[0];
    if (!u) throw new HttpError(404, "Account not found.");

    const baseUrl = getBaseUrl(req);
    const avatarFull = u.avatar_url ? (u.avatar_url.startsWith("http") ? u.avatar_url : `${baseUrl}${u.avatar_url}`) : null;
    const userPayload = {
      id: u.id,
      username: u.username || "",
      display_name: u.display_name || u.username || "Web Tok User",
      email: u.email,
      avatar_url: avatarFull
    };
    const idToken = jwt.sign(
      { iss: baseUrl, aud: appRow.id, sub: u.id, ...userPayload, t: "wt_id" },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    // Refresh cross-site SSO cookie too
    const ssoJwt = jwt.sign({ sub: uid, t: "sso" }, JWT_SECRET, { expiresIn: "60d" });
    const isHttps = String(req.headers["x-forwarded-proto"] || req.protocol) === "https";
    res.setHeader("Set-Cookie", `wt_sso=${encodeURIComponent(ssoJwt)}; Path=/; HttpOnly; Max-Age=5184000; ${isHttps ? "SameSite=None; Secure" : "SameSite=Lax"}`);

    await logAudit(uid, appRow.id, "oauth_authorize", `Authorized ${appRow.name} (${reqOrigin})`);
    return { data: { token: idToken, user: userPayload, origin: reqOrigin }, error: null };
  }));

  app.get("/api/oauth/verify", (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    const tok = String(req.query.token || "").trim();
    if (!tok) return res.status(400).json({ valid: false, error: "Missing token" });
    try {
      const p = jwt.verify(tok, JWT_SECRET);
      if (p.t !== "wt_id") return res.status(401).json({ valid: false, error: "Invalid token type" });
      return res.json({
        valid: true,
        client_id: p.aud,
        user: {
          id: p.sub,
          username: p.username,
          display_name: p.display_name,
          email: p.email,
          avatar_url: p.avatar_url || null
        }
      });
    } catch {
      return res.status(401).json({ valid: false, error: "Invalid or expired token" });
    }
  });
};
