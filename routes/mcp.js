const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

module.exports = function mountMcp({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, stateOf, safeArr, SECRET, NOTIF_ID }) {
  /* ---------- Homemade MCP & Auto-Update Announcements ---------- */
  const MCP_FOOTER = "\n\n--this was provided by the gemini webtok MCP";
  function withMcpFooter(text, maxLen = 2000) {
    const clean = String(text || "").trim();
    if (!clean) return "";
    if (clean.endsWith("--this was provided by the gemini webtok MCP")) return clean.slice(0, maxLen);
    const keep = Math.max(1, maxLen - MCP_FOOTER.length);
    return `${clean.slice(0, keep)}${MCP_FOOTER}`;
  }

  async function sendSystemAnnouncement(message, title = "", actorUid = NOTIF_ID, appendMcpFooter = false) {
    const cleanMsg = String(message || "").trim().slice(0, 1000);
    if (!cleanMsg) throw new HttpError(400, "Announcement message is required.");
    const titlePart = title ? `${String(title).trim().slice(0, 80)}\n\n` : "";
    const baseBody = `${titlePart}${cleanMsg}`;
    const fullBody = appendMcpFooter ? withMcpFooter(baseBody, 1000) : baseBody.slice(0, 1000);
    const recipients = await run(
      "SELECT id FROM users WHERE id != ? AND COALESCE(banned, 0) = 0 AND COALESCE(role, 'user') != 'system'",
      [NOTIF_ID]
    );
    const ts = nowIso();
    const stmts = recipients.map(r => ({
      sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
      args: [NOTIF_ID, r.id, fullBody, ts]
    }));
    for (let i = 0; i < stmts.length; i += 50) {
      await db.batch(stmts.slice(i, i + 50), "write");
    }
    await db.execute({
      sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)",
      args: [actorUid, "mcp_announce", `Sent to ${recipients.length} user(s): ${fullBody.slice(0, 80)}`, ts]
    }).catch(() => {});
    return { sentCount: recipients.length, body: fullBody, sentAt: ts };
  }

  async function runAutoUpdateAnnouncements() {
    try {
      await ensure();
      const annFile = path.join(__dirname, "..", "announcements.json");
      if (!fs.existsSync(annFile)) return;
      const list = JSON.parse(fs.readFileSync(annFile, "utf8"));
      if (!Array.isArray(list)) return;
      for (const item of list) {
        const id = String(item?.id || "").trim().slice(0, 80);
        const msg = String(item?.message || "").trim();
        if (!id || !msg) continue;
        const already = (await run("SELECT 1 FROM system_announcements WHERE id = ?", [id]))[0];
        if (already) continue;
        await sendSystemAnnouncement(msg, item?.title || "", NOTIF_ID);
        await db.execute({ sql: "INSERT OR IGNORE INTO system_announcements (id, sent_at) VALUES (?,?)", args: [id, nowIso()] });
      }
    } catch (e) { console.warn("auto-announce:", e.message); }
  }
  setTimeout(runAutoUpdateAnnouncements, 2500);

  const mcpBaseUrl = req => {
    const envUrl = (process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");
    if (envUrl) return envUrl;
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "webtok-nqo1.onrender.com").split(",")[0].trim();
    return `${proto}://${host}`;
  };

  /* ---------- Standard OAuth 2.1 + PKCE + Dynamic Client Registration for Gemini MCP ---------- */
  app.get(["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/api/mcp"], (req, res) => {
    const base = mcpBaseUrl(req);
    res.json({
      resource: `${base}/api/mcp`,
      authorization_servers: [base],
      scopes_supported: ["mcp:tools"],
      bearer_methods_supported: ["header"]
    });
  });

  app.get(["/.well-known/oauth-authorization-server", "/.well-known/openid-configuration"], (req, res) => {
    const base = mcpBaseUrl(req);
    res.json({
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      scopes_supported: ["mcp:tools"],
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
      code_challenge_methods_supported: ["S256", "plain"]
    });
  });

  app.post("/oauth/register", wrap(async (req, res) => {
    await ensure();
    const b = req.body || {};
    const redirectUris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(u => String(u || "").trim()).filter(Boolean) : [];
    if (!redirectUris.length) throw new HttpError(400, "redirect_uris is required");
    const authMethod = ["none", "client_secret_post", "client_secret_basic"].includes(b.token_endpoint_auth_method) ? b.token_endpoint_auth_method : "none";
    const clientId = "wt_mcp_" + crypto.randomBytes(12).toString("hex");
    const clientSecret = authMethod === "none" ? null : crypto.randomBytes(24).toString("hex");
    const clientName = String(b.client_name || "Gemini MCP Client").slice(0, 80);
    await db.execute({
      sql: "INSERT INTO mcp_oauth_clients (client_id, client_secret, client_name, redirect_uris, token_endpoint_auth_method, created_at) VALUES (?,?,?,?,?,?)",
      args: [clientId, clientSecret, clientName, JSON.stringify(redirectUris), authMethod, nowIso()]
    });
    const out = {
      client_id: clientId,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: authMethod
    };
    if (clientSecret) out.client_secret = clientSecret;
    res.status(201).json(out);
    return undefined;
  }));

  app.get("/oauth/authorize", async (req, res) => {
    try {
      await ensure();
      const clientId = String(req.query.client_id || "");
      const redirectUri = String(req.query.redirect_uri || "");
      const state = String(req.query.state || "");
      const codeChallenge = String(req.query.code_challenge || "");
      const codeChallengeMethod = String(req.query.code_challenge_method || "S256");
      const scope = String(req.query.scope || "mcp:tools");

      const client = (await run("SELECT client_name, redirect_uris FROM mcp_oauth_clients WHERE client_id = ?", [clientId]))[0];
      const allowed = client ? safeArr(client.redirect_uris) : [];
      if (!client || !redirectUri || !allowed.includes(redirectUri)) {
        return res.status(400).send("Invalid OAuth client_id or redirect_uri.");
      }
      const escH = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      res.type("html").send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Authorize ${escH(client.client_name)} — Web Tok</title>
<style>
  body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#141218;color:#e6e0e9;font-family:system-ui,-apple-system,sans-serif;padding:18px}
  .card{width:min(100%,420px);background:#211f26;border-radius:28px;padding:28px;box-shadow:0 16px 48px rgba(0,0,0,.45)}
  h1{margin:0 0 8px;font-size:22px} p{margin:0 0 18px;font-size:14px;color:#cac4d0;line-height:1.45}
  label{display:block;font-size:12px;font-weight:700;color:#cac4d0;margin:12px 0 6px}
  input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:14px;border:1px solid #49454f;background:#141218;color:#e6e0e9;font:inherit}
  .btn{width:100%;margin-top:18px;padding:13px;border-radius:999px;border:0;background:#d0bcff;color:#381e72;font:inherit;font-size:15px;font-weight:700;cursor:pointer}
  .btn:disabled{opacity:.6;cursor:default}
  .err{color:#f2b8b5;font-size:13px;margin-top:12px;min-height:18px}
  .scope{background:#2b2930;border-radius:14px;padding:12px 14px;font-size:13px;margin-bottom:14px}
</style></head><body>
  <div class="card">
    <h1>Connect ${escH(client.client_name)}</h1>
    <p>Sign in with your Web Tok <strong>Admin</strong> or <strong>Owner</strong> account to allow Gemini to send announcements and view site stats.</p>
    <div class="scope"><strong>Permissions requested:</strong><br>• Send @notifications announcements<br>• View recent announcements &amp; site stats</div>
    <form id="authForm">
      <label>Admin / Owner Email</label><input type="email" id="em" required autocomplete="email">
      <label>Password</label><input type="password" id="pw" required autocomplete="current-password">
      <button class="btn" id="sub" type="submit">Authorize &amp; Connect</button>
      <div class="err" id="err"></div>
    </form>
  </div>
  <script>
    document.getElementById("authForm").onsubmit = async e => {
      e.preventDefault();
      const btn = document.getElementById("sub"), err = document.getElementById("err");
      btn.disabled = true; err.textContent = "";
      try {
        const r = await fetch("/oauth/authorize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: document.getElementById("em").value.trim(),
            password: document.getElementById("pw").value,
            client_id: ${JSON.stringify(clientId)},
            redirect_uri: ${JSON.stringify(redirectUri)},
            state: ${JSON.stringify(state)},
            code_challenge: ${JSON.stringify(codeChallenge)},
            code_challenge_method: ${JSON.stringify(codeChallengeMethod)},
            scope: ${JSON.stringify(scope)}
          })
        });
        const j = await r.json();
        if (!r.ok || !j.redirectTo) throw new Error(j.error || "Authorization failed");
        location.href = j.redirectTo;
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    };
  </script>
</body></html>`);
    } catch (e) {
      res.status(500).send("Server error: " + (e?.message || "unable to load authorization page"));
    }
  });

  app.post("/oauth/authorize", limit(20, 600000), async (req, res) => {
    try {
      await ensure();
      const b = req.body || {};
      const email = String(b.email || "").trim().toLowerCase();
      const password = String(b.password || "");
      const clientId = String(b.client_id || "");
      const redirectUri = String(b.redirect_uri || "");
      const state = String(b.state || "");
      const codeChallenge = String(b.code_challenge || "");
      const codeChallengeMethod = String(b.code_challenge_method || "S256");
      const scope = String(b.scope || "mcp:tools");

      const client = (await run("SELECT redirect_uris FROM mcp_oauth_clients WHERE client_id = ?", [clientId]))[0];
      if (!client || !safeArr(client.redirect_uris).includes(redirectUri)) {
        return res.status(400).json({ error: "Invalid OAuth client or redirect_uri." });
      }
      const u = (await run("SELECT id, encrypted_password, role, banned FROM users WHERE email = ?", [email]))[0];
      if (!u || !(await bcrypt.compare(password, u.encrypted_password))) {
        return res.status(401).json({ error: "Incorrect email or password." });
      }
      if (u.banned) return res.status(403).json({ error: "Account suspended." });
      if (!["admin", "owner"].includes(u.role)) {
        return res.status(403).json({ error: "Only Web Tok Admins or the Owner can authorize MCP access." });
      }
      const code = crypto.randomBytes(24).toString("hex");
      const exp = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      await db.execute({
        sql: "INSERT INTO mcp_oauth_codes (code, client_id, user_id, redirect_uri, code_challenge, code_challenge_method, scope, expires_at) VALUES (?,?,?,?,?,?,?,?)",
        args: [code, clientId, u.id, redirectUri, codeChallenge || null, codeChallengeMethod, scope, exp]
      });
      const dest = new URL(redirectUri);
      dest.searchParams.set("code", code);
      if (state) dest.searchParams.set("state", state);
      return res.json({ redirectTo: dest.toString() });
    } catch (e) {
      return res.status(500).json({ error: e.message || "Server error" });
    }
  });

  app.post("/oauth/token", require("express").urlencoded({ extended: false }), async (req, res) => {
    try {
      await ensure();
      const b = req.body || {};
      const grantType = String(b.grant_type || "");

      if (grantType === "authorization_code") {
        const code = String(b.code || "");
        const redirectUri = String(b.redirect_uri || "");
        const codeVerifier = String(b.code_verifier || "");
        const row = (await run("SELECT * FROM mcp_oauth_codes WHERE code = ?", [code]))[0];
        if (!row) return res.status(400).json({ error: "invalid_grant", error_description: "Invalid authorization code" });
        await db.execute({ sql: "DELETE FROM mcp_oauth_codes WHERE code = ?", args: [code] });
        if (Date.parse(row.expires_at) < Date.now()) {
          return res.status(400).json({ error: "invalid_grant", error_description: "Authorization code expired" });
        }
        if (redirectUri && row.redirect_uri !== redirectUri) {
          return res.status(400).json({ error: "invalid_grant", error_description: "redirect_uri mismatch" });
        }
        if (row.code_challenge) {
          if (!codeVerifier) return res.status(400).json({ error: "invalid_grant", error_description: "code_verifier required" });
          const computed = row.code_challenge_method === "plain"
            ? codeVerifier
            : crypto.createHash("sha256").update(codeVerifier).digest("base64url");
          if (computed !== row.code_challenge) {
            return res.status(400).json({ error: "invalid_grant", error_description: "Invalid PKCE code_verifier" });
          }
        }
        const accessToken = jwt.sign({ sub: row.user_id, t: "mcp", scope: row.scope || "mcp:tools" }, SECRET, { expiresIn: "30d" });
        const refreshToken = jwt.sign({ sub: row.user_id, t: "mcp_r", scope: row.scope || "mcp:tools" }, SECRET, { expiresIn: "90d" });
        return res.json({ access_token: accessToken, token_type: "Bearer", expires_in: 30 * 86400, refresh_token: refreshToken, scope: row.scope || "mcp:tools" });
      }

      if (grantType === "refresh_token") {
        const rt = String(b.refresh_token || "");
        let tok = null;
        try { tok = jwt.verify(rt, SECRET); } catch {}
        if (!tok || tok.t !== "mcp_r" || !tok.sub) {
          return res.status(400).json({ error: "invalid_grant", error_description: "Invalid refresh token" });
        }
        const st = await stateOf(tok.sub);
        if (!st || st.banned || !["admin", "owner"].includes(st.role)) {
          return res.status(403).json({ error: "access_denied" });
        }
        const accessToken = jwt.sign({ sub: tok.sub, t: "mcp", scope: tok.scope || "mcp:tools" }, SECRET, { expiresIn: "30d" });
        return res.json({ access_token: accessToken, token_type: "Bearer", expires_in: 30 * 86400, refresh_token: rt, scope: tok.scope || "mcp:tools" });
      }

      return res.status(400).json({ error: "unsupported_grant_type" });
    } catch (e) {
      return res.status(500).json({ error: "server_error", error_description: e.message });
    }
  });

  async function isMcpAuthorized(req) {
    const auth = String(req.headers.authorization || "");
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : String(req.headers["x-mcp-key"] || "").trim();
    const mcpKey = (process.env.MCP_API_KEY || "").trim();
    if (mcpKey && bearer) {
      const bA = Buffer.from(bearer), bB = Buffer.from(mcpKey);
      if (bA.length === bB.length && crypto.timingSafeEqual(bA, bB)) {
        return { ok: true, uid: NOTIF_ID };
      }
    }
    if (bearer) {
      try {
        const tok = jwt.verify(bearer, SECRET);
        if (tok && tok.sub && (tok.t === "mcp" || tok.t === "a")) {
          const st = await stateOf(tok.sub);
          if (st && !st.banned && ["admin", "owner"].includes(st.role)) {
            return { ok: true, uid: tok.sub };
          }
        }
      } catch {}
    }
    if (bearer && bearer.startsWith("wt_mcp_")) {
      try {
        const kh = crypto.createHash("sha256").update(bearer).digest("hex");
        const krow = (await run("SELECT id, user_id FROM mcp_api_keys WHERE key_hash = ?", [kh]))[0];
        if (krow) {
          const st = await stateOf(krow.user_id);
          if (st && !st.banned && ["admin", "owner"].includes(st.role)) {
            db.execute({ sql: "UPDATE mcp_api_keys SET last_used_at = ? WHERE id = ?", args: [nowIso(), krow.id] }).catch(() => {});
            return { ok: true, uid: krow.user_id };
          }
        }
      } catch {}
    }
    if (req.wt && ["admin", "owner"].includes(req.wt.role)) {
      return { ok: true, uid: req.wt.uid };
    }
    return { ok: false };
  }

  app.get("/api/mcp/keys", wrap(async req => {
    const me = needAdmin(req);
    const rows = await run("SELECT id, name, prefix, created_at, last_used_at FROM mcp_api_keys WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [me.uid]);
    return { data: rows, error: null };
  }));

  app.post("/api/mcp/keys", limit(15, 600000), wrap(async req => {
    const me = needAdmin(req);
    const name = String(req.body?.name || "My MCP Key").trim().slice(0, 50) || "My MCP Key";
    const existing = await run("SELECT COUNT(*) n FROM mcp_api_keys WHERE user_id = ?", [me.uid]);
    if (Number(existing[0]?.n || 0) >= 10) throw new HttpError(400, "Maximum of 10 MCP API keys reached. Delete an old key first.");
    const rawKey = "wt_mcp_" + crypto.randomBytes(24).toString("hex");
    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
    const prefix = rawKey.slice(0, 14) + "…";
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO mcp_api_keys (id, user_id, name, key_hash, prefix, created_at) VALUES (?,?,?,?,?,?)",
      args: [id, me.uid, name, keyHash, prefix, ts]
    });
    return { data: { id, name, prefix, apiKey: rawKey, created_at: ts }, error: null };
  }));

  app.delete("/api/mcp/keys/:id", wrap(async req => {
    const me = needAdmin(req);
    const id = String(req.params.id || "");
    await db.execute({ sql: "DELETE FROM mcp_api_keys WHERE id = ? AND user_id = ?", args: [id, me.uid] });
    return { data: true, error: null };
  }));

  app.get("/api/mcp", async (req, res) => {
    try {
      const base = mcpBaseUrl(req);
      const auth = await isMcpAuthorized(req);
      if (!auth.ok) {
        res.set("WWW-Authenticate", `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`);
        return res.status(401).json({
          error: "unauthorized",
          oauth_protected_resource: `${base}/.well-known/oauth-protected-resource`
        });
      }
      res.json({
        name: "webtok-homemade-mcp",
        version: "1.0.0",
        protocol: "2024-11-05",
        endpoint: `${base}/api/mcp`,
        tools: [
          "send_announcement",
          "list_announcements",
          "get_site_stats",
          "get_domain",
          "get_user_info",
          "list_staff",
          "list_reports",
          "list_ban_requests",
          "get_admin_log",
          "list_user_emails",
          "list_support_tickets",
          "reply_support_ticket",
          "update_support_ticket_status"
        ]
      });
    } catch (e) {
      res.status(500).json({ error: "server_error", error_description: e?.message || "Internal MCP error" });
    }
  });

  app.post("/api/mcp", async (req, res) => {
    const base = mcpBaseUrl(req);
    const rpc = req.body || {};
    const id = rpc.id !== undefined ? rpc.id : null;
    const reply = (result) => res.json({ jsonrpc: "2.0", id, result });
    const fail = (code, message) => {
      if (code === -32001) {
        res.set("WWW-Authenticate", `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`);
        return res.status(401).json({ jsonrpc: "2.0", id, error: { code, message } });
      }
      return res.json({ jsonrpc: "2.0", id, error: { code, message } });
    };

    try {
      await ensure();
      const auth = await isMcpAuthorized(req);
      if (!auth.ok) return fail(-32001, "Unauthorized: OAuth Bearer token required.");

      const method = String(rpc.method || "");
      if (method === "initialize") {
        return reply({
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "webtok-homemade-mcp", version: "1.0.0" }
        });
      }
      if (method === "notifications/initialized") {
        return res.status(202).end();
      }
      if (method === "tools/list") {
        return reply({
          tools: [
            {
              name: "send_announcement",
              description: "Send an official @notifications announcement to all active Web Tok users.",
              inputSchema: {
                type: "object",
                properties: {
                  title: { type: "string", description: "Optional short title for the announcement" },
                  message: { type: "string", description: "Announcement message (1-1000 chars)" }
                },
                required: ["message"]
              }
            },
            {
              name: "list_announcements",
              description: "List recent official announcements sent via @notifications or auto-update.",
              inputSchema: {
                type: "object",
                properties: { limit: { type: "number", description: "Max items to return (default 10)" } }
              }
            },
            {
              name: "get_site_stats",
              description: "Get Web Tok user count, online users, total videos, and open support tickets.",
              inputSchema: { type: "object", properties: {} }
            },
            {
              name: "list_support_tickets",
              description: "List Web Tok support tickets and their replies.",
              inputSchema: {
                type: "object",
                properties: {
                  status: { type: "string", description: "Filter by status: open, resolved, closed, or all (default: open)" },
                  limit: { type: "number", description: "Max tickets to return (default 20)" }
                }
              }
            },
            {
              name: "reply_support_ticket",
              description: "Reply to a Web Tok support ticket and update its status (also emails guest tickets if configured).",
              inputSchema: {
                type: "object",
                properties: {
                  ticketId: { type: "string", description: "The support ticket ID" },
                  message: { type: "string", description: "Reply text (1-2000 chars)" },
                  status: { type: "string", description: "New status: resolved, open, or closed (default: resolved)" }
                },
                required: ["ticketId", "message"]
              }
            },
            {
              name: "update_support_ticket_status",
              description: "Update the status of a support ticket (open, resolved, or closed).",
              inputSchema: {
                type: "object",
                properties: {
                  ticketId: { type: "string", description: "The support ticket ID" },
                  status: { type: "string", description: "New status: open, resolved, or closed" }
                },
                required: ["ticketId", "status"]
              }
            },
            {
              name: "get_domain",
              description: "Get the active Web Tok base URL, hostname, MCP endpoint, server uptime, and Node.js version.",
              inputSchema: { type: "object", properties: {} }
            },
            {
              name: "get_user_info",
              description: "Look up non-sensitive moderation info for a Web Tok user by username (role, ban status, restrictions, bio, video count).",
              inputSchema: {
                type: "object",
                properties: {
                  username: { type: "string", description: "The username to look up (with or without leading @)" }
                },
                required: ["username"]
              }
            },
            {
              name: "list_staff",
              description: "List active Web Tok staff members (owner, co_owner, admin, moderator).",
              inputSchema: { type: "object", properties: {} }
            },
            {
              name: "list_reports",
              description: "List AI-triaged user reports (AI score >= 3).",
              inputSchema: {
                type: "object",
                properties: {
                  status: { type: "string", description: "Filter by status: pending_staff, escalated, resolved, dismissed, or all (default: pending_staff)" },
                  limit: { type: "number", description: "Max reports to return (default 20, max 50)" }
                }
              }
            },
            {
              name: "list_ban_requests",
              description: "List moderator ban escalation requests.",
              inputSchema: {
                type: "object",
                properties: {
                  status: { type: "string", description: "Filter by status: pending, approved, denied, or all (default: pending)" },
                  limit: { type: "number", description: "Max requests to return (default 20, max 50)" }
                }
              }
            },
            {
              name: "get_admin_log",
              description: "Get recent entries from the Web Tok admin audit log.",
              inputSchema: {
                type: "object",
                properties: {
                  limit: { type: "number", description: "Max log entries to return (default 25, max 100)" }
                }
              }
            },
            {
              name: "list_user_emails",
              description: "Owner-only: list active Web Tok users' email addresses for outage notifications and service alerts.",
              inputSchema: {
                type: "object",
                properties: {
                  includeBanned: { type: "boolean", description: "Include suspended accounts (default: false)" }
                }
              }
            }
          ]
        });
      }
      if (method === "tools/call") {
        const name = String(rpc.params?.name || "");
        const args = rpc.params?.arguments || {};
        if (name === "send_announcement") {
          const out = await sendSystemAnnouncement(args.message, args.title || "", auth.uid, true);
          return reply({ content: [{ type: "text", text: `Announcement sent to ${out.sentCount} user(s) at ${out.sentAt}.` }] });
        }
        if (name === "list_announcements") {
          const lim = Math.min(Math.max(parseInt(args.limit, 10) || 10, 1), 30);
          const logs = await run("SELECT action, detail, created_at FROM admin_log WHERE action IN ('announce','mcp_announce') ORDER BY id DESC LIMIT ?", [lim]);
          const auto = await run("SELECT id, sent_at FROM system_announcements ORDER BY sent_at DESC LIMIT ?", [lim]);
          return reply({ content: [{ type: "text", text: JSON.stringify({ manual: logs, autoUpdates: auto }, null, 2) }] });
        }
        if (name === "get_site_stats") {
          const users = (await run("SELECT COUNT(*) n FROM users WHERE role != 'system'"))[0]?.n || 0;
          const videos = (await run("SELECT COUNT(*) n FROM videos"))[0]?.n || 0;
          const tickets = (await run("SELECT COUNT(*) n FROM support_tickets WHERE status = 'open'"))[0]?.n || 0;
          return reply({ content: [{ type: "text", text: JSON.stringify({ totalUsers: Number(users), totalVideos: Number(videos), openSupportTickets: Number(tickets) }, null, 2) }] });
        }
        if (name === "list_support_tickets") {
          const st = ["open", "resolved", "closed", "all"].includes(String(args.status || "open")) ? String(args.status || "open") : "open";
          const lim = Math.min(Math.max(parseInt(args.limit, 10) || 20, 1), 50);
          const tickets = await run(`
            SELECT t.id, t.user_id, t.subject, t.message, t.status, t.contact_email, t.created_at, t.updated_at,
              COALESCE(p.username, 'guest') AS username, COALESCE(p.display_name, 'Guest') AS display_name, COALESCE(u.email, t.contact_email) AS email
            FROM support_tickets t
            LEFT JOIN profiles p ON p.id = t.user_id
            LEFT JOIN users u ON u.id = t.user_id
            ${st !== "all" ? "WHERE t.status = ?" : ""}
            ORDER BY CASE WHEN t.status = 'open' THEN 0 ELSE 1 END, t.updated_at DESC LIMIT ?`,
            st !== "all" ? [st, lim] : [lim]
          );
          for (const t of tickets) {
            t.replies = await run(`
              SELECT r.id, r.is_admin, r.body, r.created_at, p.username
              FROM support_replies r LEFT JOIN profiles p ON p.id = r.user_id
              WHERE r.ticket_id = ? ORDER BY r.id ASC LIMIT 50`, [t.id]);
          }
          return reply({ content: [{ type: "text", text: JSON.stringify(tickets, null, 2) }] });
        }
        if (name === "reply_support_ticket") {
          const tid = String(args.ticketId || "").trim();
          const body = withMcpFooter(args.message, 2000);
          if (!tid || !body) return fail(-32602, "ticketId and message are required.");
          const t = (await run("SELECT id, user_id, subject, contact_email FROM support_tickets WHERE id = ?", [tid]))[0];
          if (!t) return fail(-32602, `Support ticket not found: ${tid}`);
          const status = ["open", "resolved", "closed"].includes(String(args.status || "resolved")) ? String(args.status || "resolved") : "resolved";
          const ts = nowIso();
          await db.batch([
            { sql: "INSERT INTO support_replies (ticket_id, user_id, is_admin, body, created_at) VALUES (?,?,1,?,?)", args: [tid, auth.uid, body, ts] },
            { sql: "UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?", args: [status, ts, tid] }
          ], "write");
          let emailed = false;
          if (t.contact_email && app.locals.sendMail) {
            const baseUrl = (process.env.RENDER_EXTERNAL_URL || "https://webtok-nqo1.onrender.com").replace(/\/+$/, "");
            const html = app.locals.buildEmailHtml ? app.locals.buildEmailHtml({
              title: "Support Ticket Reply",
              bannerBg: "#d0bcff",
              bannerFg: "#1d192b",
              greeting: "Hi there!",
              intro: `Web Tok Support replied to your ticket "${t.subject}":`,
              details: [["Reply", body], ["Status", status]],
              ctaLabel: "Open Web Tok",
              ctaUrl: `${baseUrl}/support`
            }) : undefined;
            await app.locals.sendMail({
              to: t.contact_email,
              subject: `Re: ${t.subject} — Web Tok Support`,
              text: `Web Tok Support replied to your ticket "${t.subject}":\n\n${body}\n\nStatus: ${status}\n\n— The Web Tok Team`,
              html
            }).then(() => { emailed = true; }).catch(e => console.warn("MCP ticket email error:", e.message));
          }
          await db.execute({ sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)", args: [auth.uid, "mcp_support_reply", `${t.subject.slice(0, 60)} (${status})`, ts] }).catch(() => {});
          return reply({ content: [{ type: "text", text: `Replied to ticket "${t.subject}" (${tid}), status set to "${status}"${emailed ? ", and emailed guest" : ""}.` }] });
        }
        if (name === "update_support_ticket_status") {
          const tid = String(args.ticketId || "").trim();
          const status = ["open", "resolved", "closed"].includes(String(args.status || "")) ? String(args.status) : null;
          if (!tid || !status) return fail(-32602, "Valid ticketId and status (open, resolved, closed) are required.");
          await db.execute({ sql: "UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?", args: [status, nowIso(), tid] });
          await db.execute({ sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)", args: [auth.uid, "mcp_support_status", `${tid}: ${status}`, nowIso()] }).catch(() => {});
          return reply({ content: [{ type: "text", text: `Ticket ${tid} status updated to "${status}".` }] });
        }
        if (name === "get_domain") {
          let domain = "webtok-nqo1.onrender.com";
          try { domain = new URL(base).hostname; } catch {}
          return reply({
            content: [{
              type: "text",
              text: JSON.stringify({
                baseUrl: base,
                domain,
                mcpEndpoint: `${base}/api/mcp`,
                uptimeSeconds: Math.round(process.uptime()),
                nodeVersion: process.version
              }, null, 2)
            }]
          });
        }
        if (name === "get_user_info") {
          const uname = String(args.username || "").trim().replace(/^@+/, "").toLowerCase();
          if (!uname) return fail(-32602, "username is required.");
          const u = (await run(`
            SELECT u.id, p.username, p.display_name, p.bio, u.role, u.role_since, u.role_expires_at,
              u.banned, u.ban_reason, u.restrictions, u.created_at,
              (SELECT COUNT(*) FROM videos v WHERE v.user_id = u.id) AS video_count
            FROM users u
            JOIN profiles p ON p.id = u.id
            WHERE LOWER(p.username) = ? AND u.role != 'system'`, [uname]))[0];
          if (!u) return fail(-32602, `User not found: @${uname}`);
          return reply({
            content: [{
              type: "text",
              text: JSON.stringify({
                id: u.id,
                username: u.username,
                display_name: u.display_name,
                bio: u.bio || "",
                role: u.role,
                role_since: u.role_since || null,
                role_expires_at: u.role_expires_at || null,
                banned: !!u.banned,
                ban_reason: u.ban_reason || null,
                restrictions: safeArr(u.restrictions),
                videoCount: Number(u.video_count || 0),
                created_at: u.created_at
              }, null, 2)
            }]
          });
        }
        if (name === "list_staff") {
          const staff = await run(`
            SELECT u.id, p.username, p.display_name, u.role, u.role_since, u.role_expires_at
            FROM users u
            LEFT JOIN profiles p ON p.id = u.id
            WHERE u.role IN ('owner', 'co_owner', 'admin', 'moderator') AND COALESCE(u.banned, 0) = 0
            ORDER BY CASE u.role WHEN 'owner' THEN 1 WHEN 'co_owner' THEN 2 WHEN 'admin' THEN 3 ELSE 4 END, u.role_since ASC`);
          return reply({ content: [{ type: "text", text: JSON.stringify(staff, null, 2) }] });
        }
        if (name === "list_reports") {
          const st = ["pending_staff", "escalated", "resolved", "dismissed", "all"].includes(String(args.status || "pending_staff")) ? String(args.status || "pending_staff") : "pending_staff";
          const lim = Math.min(Math.max(parseInt(args.limit, 10) || 20, 1), 50);
          const rows = await run(`
            SELECT r.id, r.reason, r.details, r.ai_score, r.ai_summary, r.status, r.escalated_reason, r.resolution_note, r.created_at, r.updated_at,
              rp.username AS reporter_username, tp.username AS target_username, ep.username AS escalated_by_username
            FROM user_reports r
            LEFT JOIN profiles rp ON rp.id = r.reporter_id
            LEFT JOIN profiles tp ON tp.id = r.target_id
            LEFT JOIN profiles ep ON ep.id = r.escalated_by
            WHERE r.ai_score >= 3 ${st !== "all" ? "AND r.status = ?" : ""}
            ORDER BY r.ai_score DESC, r.created_at DESC LIMIT ?`,
            st !== "all" ? [st, lim] : [lim]
          );
          return reply({ content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
        }
        if (name === "list_ban_requests") {
          const st = ["pending", "approved", "denied", "all"].includes(String(args.status || "pending")) ? String(args.status || "pending") : "pending";
          const lim = Math.min(Math.max(parseInt(args.limit, 10) || 20, 1), 50);
          const rows = await run(`
            SELECT b.id, b.report_id, b.reason, b.status, b.resolution_note, b.created_at, b.updated_at,
              qp.username AS requester_username, tp.username AS target_username, rp.username AS reviewed_by_username
            FROM ban_requests b
            LEFT JOIN profiles qp ON qp.id = b.requested_by
            LEFT JOIN profiles tp ON tp.id = b.target_id
            LEFT JOIN profiles rp ON rp.id = b.reviewed_by
            ${st !== "all" ? "WHERE b.status = ?" : ""}
            ORDER BY b.created_at DESC LIMIT ?`,
            st !== "all" ? [st, lim] : [lim]
          );
          return reply({ content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
        }
        if (name === "get_admin_log") {
          const lim = Math.min(Math.max(parseInt(args.limit, 10) || 25, 1), 100);
          const rows = await run(`
            SELECT l.id, l.action, l.detail, l.created_at, p.username AS admin_username
            FROM admin_log l
            LEFT JOIN profiles p ON p.id = l.admin_id
            ORDER BY l.id DESC LIMIT ?`, [lim]);
          return reply({ content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] });
        }
        if (name === "list_user_emails") {
          const actor = await stateOf(auth.uid);
          if (!actor || actor.role !== "owner") {
            return fail(-32001, "Only the site owner can list user emails.");
          }
          const includeBanned = args.includeBanned === true;
          const rows = await run(`
            SELECT p.username, p.display_name, u.email
            FROM users u
            LEFT JOIN profiles p ON p.id = u.id
            WHERE COALESCE(u.role, 'user') != 'system'
              AND u.email IS NOT NULL
              AND u.email NOT LIKE '%.system'
              ${includeBanned ? "" : "AND COALESCE(u.banned, 0) = 0"}
            ORDER BY u.created_at DESC
            LIMIT 1000`);
          await db.execute({
            sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)",
            args: [auth.uid, "mcp_list_emails", `Exported ${rows.length} user email(s)`, nowIso()]
          }).catch(() => {});
          return reply({
            content: [{
              type: "text",
              text: JSON.stringify({
                count: rows.length,
                emails: rows.map(r => r.email),
                users: rows
              }, null, 2)
            }]
          });
        }
        return fail(-32601, `Unknown tool: ${name}`);
      }
      return fail(-32601, `Unknown MCP method: ${method}`);
    } catch (e) {
      return fail(-32603, e?.message || "Internal MCP error");
    }
  });
};