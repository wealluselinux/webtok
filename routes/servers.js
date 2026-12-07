const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { WebSocketServer } = require("ws");

const PERM_KEYS = [
  "co_owner",
  "manage_channels",
  "manage_roles",
  "moderate",
  "manage_emojis",
  "send_messages",
  "connect_voice",
  "muted"
];

function parseJson(raw, fallback) {
  if (raw && typeof raw === "object") return raw;
  try { return JSON.parse(String(raw || "")); } catch { return fallback; }
}

function cleanPerms(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const k of PERM_KEYS) out[k] = !!src[k];
  return out;
}

function makeInviteCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function isValidMediaUrl(u, r2Base) {
  const s = String(u || "").trim();
  if (!s) return true;
  if (/^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}$/.test(s)) return true;
  if (r2Base && s.startsWith(r2Base + "/")) return true;
  return false;
}

module.exports = function mountServers({ app, server, db, run, wrap, uidFrom, HttpError, limit, nowIso, SECRET, R2_PUBLIC_URL }) {
  let ready = null;
  async function ensure() {
    if (!ready) {
      ready = db.batch([
        "CREATE TABLE IF NOT EXISTS wt_servers (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL, icon_url TEXT, icon_emoji TEXT, description TEXT, invite_code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS wt_server_channels (id TEXT PRIMARY KEY, server_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'text', topic TEXT, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)",
        "CREATE INDEX IF NOT EXISTS idx_srv_ch ON wt_server_channels(server_id, position)",
        "CREATE TABLE IF NOT EXISTS wt_server_roles (id TEXT PRIMARY KEY, server_id TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#b4a5ff', permissions TEXT NOT NULL DEFAULT '{}', position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)",
        "CREATE INDEX IF NOT EXISTS idx_srv_roles ON wt_server_roles(server_id, position)",
        "CREATE TABLE IF NOT EXISTS wt_server_members (server_id TEXT NOT NULL, user_id TEXT NOT NULL, joined_at TEXT NOT NULL, PRIMARY KEY (server_id, user_id))",
        "CREATE INDEX IF NOT EXISTS idx_srv_mem_user ON wt_server_members(user_id)",
        "CREATE TABLE IF NOT EXISTS wt_server_member_roles (server_id TEXT NOT NULL, user_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY (server_id, user_id, role_id))",
        "CREATE TABLE IF NOT EXISTS wt_server_messages (id TEXT PRIMARY KEY, server_id TEXT NOT NULL, channel_id TEXT NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL)",
        "CREATE INDEX IF NOT EXISTS idx_srv_msg_ch ON wt_server_messages(channel_id, created_at)",
        "CREATE TABLE IF NOT EXISTS wt_server_emojis (id TEXT PRIMARY KEY, server_id TEXT NOT NULL, name TEXT NOT NULL, image_url TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL)",
        "CREATE INDEX IF NOT EXISTS idx_srv_emoji ON wt_server_emojis(server_id)"
      ], "write").catch(e => { ready = null; throw e; });
    }
    return ready;
  }

  /* ---------- Live WebSocket rooms & Voice channels ---------- */
  // serverSubs: serverId -> Set<ws>
  const serverSubs = new Map();
  // voiceRooms: channelId -> Map<userId, { ws, user, muted, serverId }>
  const voiceRooms = new Map();

  function sendWs(ws, obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch {}
    }
  }

  function broadcastServer(serverId, obj, exceptWs = null) {
    const subs = serverSubs.get(serverId);
    if (!subs) return;
    const raw = JSON.stringify(obj);
    for (const s of subs) {
      if (s !== exceptWs && s.readyState === 1) {
        try { s.send(raw); } catch {}
      }
    }
  }

  function voiceStateForServer(serverId) {
    const out = {};
    for (const [cid, peers] of voiceRooms.entries()) {
      const list = [];
      for (const [uid, info] of peers.entries()) {
        if (info.serverId === serverId) {
          list.push({
            user_id: uid,
            username: info.user?.username || "user",
            display_name: info.user?.display_name || info.user?.username || "User",
            avatar_url: info.user?.avatar_url || null,
            muted: !!info.muted
          });
        }
      }
      if (list.length) out[cid] = list;
    }
    return out;
  }

  function leaveVoice(ws) {
    const cid = ws._voiceChannelId;
    const sid = ws._voiceServerId;
    const uid = ws._uid;
    if (!cid) return;
    ws._voiceChannelId = null;
    ws._voiceServerId = null;
    const room = voiceRooms.get(cid);
    if (room) {
      room.delete(uid);
      for (const peer of room.values()) {
        sendWs(peer.ws, { type: "voice_peer_left", channelId: cid, userId: uid });
      }
      if (!room.size) voiceRooms.delete(cid);
    }
    if (sid) broadcastServer(sid, { type: "voice_state", serverId: sid, voice: voiceStateForServer(sid) });
  }

  async function requireServerMember(serverId, uid) {
    await ensure();
    const srv = (await run("SELECT * FROM wt_servers WHERE id = ?", [serverId]))[0];
    if (!srv) throw new HttpError(404, "Server not found.");
    const mem = (await run("SELECT 1 FROM wt_server_members WHERE server_id = ? AND user_id = ?", [serverId, uid]))[0];
    if (!mem && srv.owner_id !== uid) throw new HttpError(403, "You are not a member of this server.");
    return srv;
  }

  async function getMemberPerms(serverId, uid, srvOpt = null) {
    const srv = srvOpt || (await requireServerMember(serverId, uid));
    if (srv.owner_id === uid) {
      return {
        isOwner: true,
        co_owner: true,
        manage_channels: true,
        manage_roles: true,
        moderate: true,
        manage_emojis: true,
        send_messages: true,
        connect_voice: true,
        muted: false
      };
    }
    const roles = await run(`
      SELECT r.permissions FROM wt_server_member_roles mr
      JOIN wt_server_roles r ON r.id = mr.role_id
      WHERE mr.server_id = ? AND mr.user_id = ?`, [serverId, uid]);

    const eff = {
      isOwner: false,
      co_owner: false,
      manage_channels: false,
      manage_roles: false,
      moderate: false,
      manage_emojis: false,
      send_messages: true,
      connect_voice: true,
      muted: false
    };
    for (const r of roles) {
      const p = cleanPerms(parseJson(r.permissions, {}));
      if (p.co_owner) eff.co_owner = true;
      if (p.manage_channels) eff.manage_channels = true;
      if (p.manage_roles) eff.manage_roles = true;
      if (p.moderate) eff.moderate = true;
      if (p.manage_emojis) eff.manage_emojis = true;
      if (p.muted) eff.muted = true;
    }
    if (eff.co_owner) {
      eff.manage_channels = true;
      eff.manage_roles = true;
      eff.moderate = true;
      eff.manage_emojis = true;
      eff.muted = false;
    }
    if (eff.muted) {
      eff.send_messages = false;
    }
    return eff;
  }

  /* ---------- Server CRUD & Invite ---------- */
  app.get("/api/servers", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const rows = await run(`
      SELECT s.id, s.owner_id, s.name, s.icon_url, s.icon_emoji, s.description, s.invite_code, s.created_at,
        (SELECT COUNT(*) FROM wt_server_members m2 WHERE m2.server_id = s.id) AS member_count
      FROM wt_servers s
      JOIN wt_server_members m ON m.server_id = s.id
      WHERE m.user_id = ?
      ORDER BY m.joined_at ASC`, [uid]);
    return { data: rows, error: null };
  }));

  app.post("/api/servers", limit(15, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const name = String(req.body?.name || "").trim().slice(0, 50);
    if (name.length < 2) throw new HttpError(400, "Server name must be at least 2 characters.");
    const icon_url = String(req.body?.icon_url || "").trim().slice(0, 500) || null;
    if (icon_url && !isValidMediaUrl(icon_url, R2_PUBLIC_URL)) throw new HttpError(400, "Invalid server icon URL.");
    const icon_emoji = String(req.body?.icon_emoji || "").trim().slice(0, 12) || null;
    const description = String(req.body?.description || "").trim().slice(0, 200) || null;

    const id = crypto.randomUUID();
    const ts = nowIso();
    const inviteCode = makeInviteCode();
    const chGen = crypto.randomUUID();
    const chAnn = crypto.randomUUID();
    const chMemes = crypto.randomUUID();
    const chVoice = crypto.randomUUID();
    const chHangout = crypto.randomUUID();
    const roleMod = crypto.randomUUID();
    const roleMuted = crypto.randomUUID();

    await db.batch([
      {
        sql: "INSERT INTO wt_servers (id, owner_id, name, icon_url, icon_emoji, description, invite_code, created_at) VALUES (?,?,?,?,?,?,?,?)",
        args: [id, uid, name, icon_url, icon_emoji, description, inviteCode, ts]
      },
      {
        sql: "INSERT INTO wt_server_members (server_id, user_id, joined_at) VALUES (?,?,?)",
        args: [id, uid, ts]
      },
      {
        sql: "INSERT INTO wt_server_channels (id, server_id, name, type, topic, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [chGen, id, "general", "text", "Welcome to " + name + "!", 0, ts]
      },
      {
        sql: "INSERT INTO wt_server_channels (id, server_id, name, type, topic, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [chAnn, id, "announcements", "text", "Server news and updates", 1, ts]
      },
      {
        sql: "INSERT INTO wt_server_channels (id, server_id, name, type, topic, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [chMemes, id, "memes", "text", "Drop memes, stickers, and custom emojis", 2, ts]
      },
      {
        sql: "INSERT INTO wt_server_channels (id, server_id, name, type, topic, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [chVoice, id, "General Voice", "voice", null, 3, ts]
      },
      {
        sql: "INSERT INTO wt_server_channels (id, server_id, name, type, topic, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [chHangout, id, "Hangout Voice", "voice", null, 4, ts]
      },
      {
        sql: "INSERT INTO wt_server_roles (id, server_id, name, color, permissions, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [roleMod, id, "Moderator", "#4ade80", JSON.stringify(cleanPerms({ moderate: true, manage_channels: true, manage_emojis: true, send_messages: true, connect_voice: true })), 10, ts]
      },
      {
        sql: "INSERT INTO wt_server_roles (id, server_id, name, color, permissions, position, created_at) VALUES (?,?,?,?,?,?,?)",
        args: [roleMuted, id, "Muted", "#9ca3af", JSON.stringify(cleanPerms({ muted: true })), 1, ts]
      }
    ], "write");

    return {
      data: { id, owner_id: uid, name, icon_url, icon_emoji, description, invite_code: inviteCode, created_at: ts, member_count: 1 },
      error: null
    };
  }));

  app.post("/api/servers/join", limit(30, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!code) throw new HttpError(400, "Enter an invite code.");
    const srv = (await run("SELECT * FROM wt_servers WHERE UPPER(invite_code) = ?", [code]))[0];
    if (!srv) throw new HttpError(404, "Invite code not found.");
    await db.execute({
      sql: "INSERT OR IGNORE INTO wt_server_members (server_id, user_id, joined_at) VALUES (?,?,?)",
      args: [srv.id, uid, nowIso()]
    });
    broadcastServer(srv.id, { type: "server_update", serverId: srv.id });
    return { data: srv, error: null };
  }));

  app.get("/api/servers/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const [channels, rolesRaw, membersRaw, memberRoles, emojis, myPerms] = await Promise.all([
      run("SELECT id, server_id, name, type, topic, position, created_at FROM wt_server_channels WHERE server_id = ? ORDER BY position ASC, created_at ASC", [sid]),
      run("SELECT id, server_id, name, color, permissions, position, created_at FROM wt_server_roles WHERE server_id = ? ORDER BY position DESC, created_at ASC", [sid]),
      run(`
        SELECT m.user_id, m.joined_at, p.username, p.display_name, p.avatar_url, p.bio, p.theme
        FROM wt_server_members m
        LEFT JOIN profiles p ON p.id = m.user_id
        WHERE m.server_id = ?
        ORDER BY m.joined_at ASC`, [sid]),
      run("SELECT user_id, role_id FROM wt_server_member_roles WHERE server_id = ?", [sid]),
      run("SELECT id, server_id, name, image_url, created_by, created_at FROM wt_server_emojis WHERE server_id = ? ORDER BY created_at ASC", [sid]),
      getMemberPerms(sid, uid, srv)
    ]);

    const roles = rolesRaw.map(r => ({ ...r, permissions: cleanPerms(parseJson(r.permissions, {})) }));
    const roleMap = Object.fromEntries(roles.map(r => [r.id, r]));
    const rolesByUser = {};
    for (const mr of memberRoles) {
      if (!rolesByUser[mr.user_id]) rolesByUser[mr.user_id] = [];
      if (roleMap[mr.role_id]) rolesByUser[mr.user_id].push(mr.role_id);
    }

    const members = membersRaw.map(m => {
      const rids = rolesByUser[m.user_id] || [];
      const sortedRoles = rids.map(id => roleMap[id]).filter(Boolean).sort((a, b) => (b.position || 0) - (a.position || 0));
      const topRole = sortedRoles[0] || null;
      return {
        user_id: m.user_id,
        username: m.username || "user",
        display_name: m.display_name || m.username || "Web Tok User",
        avatar_url: m.avatar_url || null,
        bio: m.bio || "",
        theme: parseJson(m.theme, {}),
        joined_at: m.joined_at,
        is_owner: m.user_id === srv.owner_id,
        role_ids: rids,
        top_role: topRole ? { id: topRole.id, name: topRole.name, color: topRole.color } : null
      };
    });

    return {
      data: {
        server: srv,
        channels,
        roles,
        members,
        emojis,
        myPerms,
        voice: voiceStateForServer(sid)
      },
      error: null
    };
  }));

  app.patch("/api/servers/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.isOwner && !perms.co_owner) throw new HttpError(403, "Only the server owner or co-owner can edit server settings.");

    const name = req.body?.name !== undefined ? String(req.body.name || "").trim().slice(0, 50) : srv.name;
    if (name.length < 2) throw new HttpError(400, "Server name must be at least 2 characters.");
    const icon_url = req.body?.icon_url !== undefined ? (String(req.body.icon_url || "").trim().slice(0, 500) || null) : srv.icon_url;
    if (icon_url && !isValidMediaUrl(icon_url, R2_PUBLIC_URL)) throw new HttpError(400, "Invalid server icon URL.");
    const icon_emoji = req.body?.icon_emoji !== undefined ? (String(req.body.icon_emoji || "").trim().slice(0, 12) || null) : srv.icon_emoji;
    const description = req.body?.description !== undefined ? (String(req.body.description || "").trim().slice(0, 200) || null) : srv.description;

    await db.execute({
      sql: "UPDATE wt_servers SET name = ?, icon_url = ?, icon_emoji = ?, description = ? WHERE id = ?",
      args: [name, icon_url, icon_emoji, description, sid]
    });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { ...srv, name, icon_url, icon_emoji, description }, error: null };
  }));

  app.post("/api/servers/:id/invite", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.isOwner && !perms.co_owner && !perms.moderate) throw new HttpError(403, "Not allowed to reset invite code.");
    const code = makeInviteCode();
    await db.execute({ sql: "UPDATE wt_servers SET invite_code = ? WHERE id = ?", args: [code, sid] });
    return { data: { invite_code: code }, error: null };
  }));

  app.post("/api/servers/:id/leave", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    if (srv.owner_id === uid) throw new HttpError(400, "Server owners cannot leave — delete the server instead.");
    await db.batch([
      { sql: "DELETE FROM wt_server_member_roles WHERE server_id = ? AND user_id = ?", args: [sid, uid] },
      { sql: "DELETE FROM wt_server_members WHERE server_id = ? AND user_id = ?", args: [sid, uid] }
    ], "write");
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: true, error: null };
  }));

  app.delete("/api/servers/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    if (srv.owner_id !== uid) throw new HttpError(403, "Only the server owner can delete this server.");
    await db.batch([
      { sql: "DELETE FROM wt_server_messages WHERE server_id = ?", args: [sid] },
      { sql: "DELETE FROM wt_server_emojis WHERE server_id = ?", args: [sid] },
      { sql: "DELETE FROM wt_server_member_roles WHERE server_id = ?", args: [sid] },
      { sql: "DELETE FROM wt_server_roles WHERE server_id = ?", args: [sid] },
      { sql: "DELETE FROM wt_server_channels WHERE server_id = ?", args: [sid] },
      { sql: "DELETE FROM wt_server_members WHERE server_id = ?", args: [sid] },
      { sql: "DELETE FROM wt_servers WHERE id = ?", args: [sid] }
    ], "write");
    broadcastServer(sid, { type: "server_deleted", serverId: sid });
    return { data: true, error: null };
  }));

  /* ---------- Channels ---------- */
  app.post("/api/servers/:id/channels", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_channels) throw new HttpError(403, "You need Manage Channels permission.");
    const type = req.body?.type === "voice" ? "voice" : "text";
    let name = String(req.body?.name || "").trim().slice(0, 40);
    if (type === "text") name = name.toLowerCase().replace(/[^a-z0-9-_ ]/g, "").replace(/\s+/g, "-").slice(0, 40);
    if (name.length < 1) throw new HttpError(400, "Enter a channel name.");
    const topic = String(req.body?.topic || "").trim().slice(0, 140) || null;
    const countRow = (await run("SELECT COUNT(*) AS c FROM wt_server_channels WHERE server_id = ?", [sid]))[0];
    if (Number(countRow?.c || 0) >= 100) throw new HttpError(400, "Channel limit (100) reached.");
    const cid = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO wt_server_channels (id, server_id, name, type, topic, position, created_at) VALUES (?,?,?,?,?,?,?)",
      args: [cid, sid, name, type, topic, Number(countRow?.c || 0), ts]
    });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { id: cid, server_id: sid, name, type, topic, position: Number(countRow?.c || 0), created_at: ts }, error: null };
  }));

  app.patch("/api/servers/:id/channels/:cid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), cid = String(req.params.cid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_channels) throw new HttpError(403, "You need Manage Channels permission.");
    const ch = (await run("SELECT * FROM wt_server_channels WHERE id = ? AND server_id = ?", [cid, sid]))[0];
    if (!ch) throw new HttpError(404, "Channel not found.");
    let name = req.body?.name !== undefined ? String(req.body.name || "").trim().slice(0, 40) : ch.name;
    if (ch.type === "text") name = name.toLowerCase().replace(/[^a-z0-9-_ ]/g, "").replace(/\s+/g, "-").slice(0, 40);
    if (name.length < 1) throw new HttpError(400, "Enter a channel name.");
    const topic = req.body?.topic !== undefined ? (String(req.body.topic || "").trim().slice(0, 140) || null) : ch.topic;
    await db.execute({ sql: "UPDATE wt_server_channels SET name = ?, topic = ? WHERE id = ? AND server_id = ?", args: [name, topic, cid, sid] });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { ...ch, name, topic }, error: null };
  }));

  app.post("/api/servers/:id/send-invite", limit(60, 60000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const recipientId = String(req.body?.recipientId || "").trim();
    if (!recipientId || recipientId === uid) throw new HttpError(400, "Invalid recipient.");
    if ((await run("SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)", [uid, recipientId, recipientId, uid])).length) {
      throw new HttpError(403, "Cannot message this user.");
    }
    const f = await run("SELECT COUNT(*) n FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)", [uid, recipientId, recipientId, uid]);
    if (Number(f[0]?.n || 0) < 2) throw new HttpError(403, "You can only send invites to mutual friends.");
    const note = String(req.body?.note || "").trim().slice(0, 180);
    const safeName = String(srv.name || "Web Tok Server").replace(/[\r\n\]|]/g, " ").slice(0, 60);
    const tag = `[server_invite:${srv.invite_code}|${safeName}]`;
    const body = note ? `${tag}\n${note}` : tag;
    const mid = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO messages (id, sender_id, recipient_id, body, created_at) VALUES (?,?,?,?,?)",
      args: [mid, uid, recipientId, body, ts]
    });
    return { data: { id: mid, recipient_id: recipientId }, error: null };
  }));

  app.delete("/api/servers/:id/channels/:cid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), cid = String(req.params.cid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_channels) throw new HttpError(403, "You need Manage Channels permission.");
    await db.batch([
      { sql: "DELETE FROM wt_server_messages WHERE server_id = ? AND channel_id = ?", args: [sid, cid] },
      { sql: "DELETE FROM wt_server_channels WHERE server_id = ? AND id = ?", args: [sid, cid] }
    ], "write");
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: true, error: null };
  }));

  /* ---------- Messages ---------- */
  app.get("/api/servers/:id/channels/:cid/messages", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), cid = String(req.params.cid || "");
    await requireServerMember(sid, uid);
    const rows = await run(`
      SELECT m.id, m.server_id, m.channel_id, m.user_id, m.body, m.created_at,
        p.username, p.display_name, p.avatar_url
      FROM wt_server_messages m
      LEFT JOIN profiles p ON p.id = m.user_id
      WHERE m.server_id = ? AND m.channel_id = ?
      ORDER BY m.created_at ASC LIMIT 120`, [sid, cid]);
    return { data: rows, error: null };
  }));

  app.post("/api/servers/:id/channels/:cid/messages", limit(60, 60000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), cid = String(req.params.cid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (perms.muted || !perms.send_messages) throw new HttpError(403, "You are muted in this server.");
    const ch = (await run("SELECT id, type FROM wt_server_channels WHERE id = ? AND server_id = ?", [cid, sid]))[0];
    if (!ch || ch.type !== "text") throw new HttpError(404, "Text channel not found.");
    const body = String(req.body?.body || "").trim().slice(0, 1500);
    if (!body) throw new HttpError(400, "Message cannot be empty.");

    const mid = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO wt_server_messages (id, server_id, channel_id, user_id, body, created_at) VALUES (?,?,?,?,?,?)",
      args: [mid, sid, cid, uid, body, ts]
    });
    const prof = (await run("SELECT username, display_name, avatar_url FROM profiles WHERE id = ?", [uid]))[0] || {};
    const msg = {
      id: mid, server_id: sid, channel_id: cid, user_id: uid, body, created_at: ts,
      username: prof.username || "user",
      display_name: prof.display_name || prof.username || "Web Tok User",
      avatar_url: prof.avatar_url || null
    };
    broadcastServer(sid, { type: "message", serverId: sid, channelId: cid, message: msg });
    return { data: msg, error: null };
  }));

  app.delete("/api/servers/:id/messages/:mid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), mid = String(req.params.mid || "");
    const srv = await requireServerMember(sid, uid);
    const msg = (await run("SELECT id, user_id, channel_id FROM wt_server_messages WHERE id = ? AND server_id = ?", [mid, sid]))[0];
    if (!msg) throw new HttpError(404, "Message not found.");
    const perms = await getMemberPerms(sid, uid, srv);
    if (msg.user_id !== uid && !perms.moderate) throw new HttpError(403, "You don't have permission to delete this message.");
    await db.execute({ sql: "DELETE FROM wt_server_messages WHERE id = ? AND server_id = ?", args: [mid, sid] });
    broadcastServer(sid, { type: "message_delete", serverId: sid, channelId: msg.channel_id, messageId: mid });
    return { data: true, error: null };
  }));

  /* ---------- Roles & Permissions ---------- */
  app.post("/api/servers/:id/roles", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_roles) throw new HttpError(403, "You need Manage Roles permission.");
    const name = String(req.body?.name || "").trim().slice(0, 32);
    if (!name) throw new HttpError(400, "Enter a role name.");
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || "")) ? String(req.body.color) : "#b4a5ff";
    const rolePerms = cleanPerms(req.body?.permissions);
    if (rolePerms.co_owner && !perms.isOwner) rolePerms.co_owner = false;
    const position = Math.max(0, Math.min(100, Number(req.body?.position) || 5));
    const rid = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO wt_server_roles (id, server_id, name, color, permissions, position, created_at) VALUES (?,?,?,?,?,?,?)",
      args: [rid, sid, name, color, JSON.stringify(rolePerms), position, ts]
    });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { id: rid, server_id: sid, name, color, permissions: rolePerms, position, created_at: ts }, error: null };
  }));

  app.patch("/api/servers/:id/roles/:rid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), rid = String(req.params.rid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_roles) throw new HttpError(403, "You need Manage Roles permission.");
    const cur = (await run("SELECT * FROM wt_server_roles WHERE id = ? AND server_id = ?", [rid, sid]))[0];
    if (!cur) throw new HttpError(404, "Role not found.");
    const name = req.body?.name !== undefined ? String(req.body.name || "").trim().slice(0, 32) : cur.name;
    if (!name) throw new HttpError(400, "Role name cannot be empty.");
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || "")) ? String(req.body.color) : cur.color;
    const rolePerms = req.body?.permissions !== undefined ? cleanPerms(req.body.permissions) : cleanPerms(parseJson(cur.permissions, {}));
    if (rolePerms.co_owner && !perms.isOwner) rolePerms.co_owner = false;
    const position = req.body?.position !== undefined ? Math.max(0, Math.min(100, Number(req.body.position) || 0)) : cur.position;
    await db.execute({
      sql: "UPDATE wt_server_roles SET name = ?, color = ?, permissions = ?, position = ? WHERE id = ? AND server_id = ?",
      args: [name, color, JSON.stringify(rolePerms), position, rid, sid]
    });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { id: rid, server_id: sid, name, color, permissions: rolePerms, position }, error: null };
  }));

  app.delete("/api/servers/:id/roles/:rid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), rid = String(req.params.rid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_roles) throw new HttpError(403, "You need Manage Roles permission.");
    await db.batch([
      { sql: "DELETE FROM wt_server_member_roles WHERE server_id = ? AND role_id = ?", args: [sid, rid] },
      { sql: "DELETE FROM wt_server_roles WHERE server_id = ? AND id = ?", args: [sid, rid] }
    ], "write");
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: true, error: null };
  }));

  app.put("/api/servers/:id/members/:targetUid/roles", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), targetUid = String(req.params.targetUid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_roles && !perms.moderate) throw new HttpError(403, "You need Manage Roles or Moderator permission.");
    if (targetUid === srv.owner_id && !perms.isOwner) throw new HttpError(403, "Cannot modify the server owner's roles.");

    const validRoles = await run("SELECT id, permissions FROM wt_server_roles WHERE server_id = ?", [sid]);
    const roleById = Object.fromEntries(validRoles.map(r => [r.id, cleanPerms(parseJson(r.permissions, {}))]));
    const requested = [...new Set((Array.isArray(req.body?.roleIds) ? req.body.roleIds : []).map(String))].filter(id => roleById[id]);

    // Moderators without manage_roles can only toggle the Muted role
    if (!perms.manage_roles) {
      const existing = (await run("SELECT role_id FROM wt_server_member_roles WHERE server_id = ? AND user_id = ?", [sid, targetUid])).map(r => r.role_id);
      const nonMutedExisting = existing.filter(id => !roleById[id]?.muted);
      const mutedRequested = requested.filter(id => roleById[id]?.muted);
      const finalIds = [...new Set([...nonMutedExisting, ...mutedRequested])];
      const stmts = [{ sql: "DELETE FROM wt_server_member_roles WHERE server_id = ? AND user_id = ?", args: [sid, targetUid] }];
      for (const rid of finalIds) stmts.push({ sql: "INSERT INTO wt_server_member_roles (server_id, user_id, role_id) VALUES (?,?,?)", args: [sid, targetUid, rid] });
      await db.batch(stmts, "write");
      broadcastServer(sid, { type: "server_update", serverId: sid });
      return { data: { roleIds: finalIds }, error: null };
    }

    const filtered = perms.isOwner ? requested : requested.filter(id => !roleById[id]?.co_owner);
    const stmts = [{ sql: "DELETE FROM wt_server_member_roles WHERE server_id = ? AND user_id = ?", args: [sid, targetUid] }];
    for (const rid of filtered) stmts.push({ sql: "INSERT INTO wt_server_member_roles (server_id, user_id, role_id) VALUES (?,?,?)", args: [sid, targetUid, rid] });
    await db.batch(stmts, "write");
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { roleIds: filtered }, error: null };
  }));

  app.delete("/api/servers/:id/members/:targetUid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), targetUid = String(req.params.targetUid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.moderate) throw new HttpError(403, "You need Moderator permission to kick members.");
    if (targetUid === srv.owner_id) throw new HttpError(403, "Cannot kick the server owner.");
    const targetPerms = await getMemberPerms(sid, targetUid, srv);
    if (targetPerms.co_owner && !perms.isOwner) throw new HttpError(403, "Only the server owner can kick a co-owner.");
    await db.batch([
      { sql: "DELETE FROM wt_server_member_roles WHERE server_id = ? AND user_id = ?", args: [sid, targetUid] },
      { sql: "DELETE FROM wt_server_members WHERE server_id = ? AND user_id = ?", args: [sid, targetUid] }
    ], "write");
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: true, error: null };
  }));

  /* ---------- Custom Server Emojis ---------- */
  app.post("/api/servers/:id/emojis", limit(30, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_emojis) throw new HttpError(403, "You need the Manage Emojis permission to add custom emojis.");
    const name = String(req.body?.name || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 28);
    if (name.length < 2) throw new HttpError(400, "Emoji name must be 2–28 letters, numbers, or underscores.");
    const image_url = String(req.body?.image_url || "").trim().slice(0, 500);
    if (!image_url || !isValidMediaUrl(image_url, R2_PUBLIC_URL)) throw new HttpError(400, "Invalid emoji image URL.");
    const existing = await run("SELECT id FROM wt_server_emojis WHERE server_id = ? AND name = ?", [sid, name]);
    if (existing.length) throw new HttpError(400, `An emoji named :${name}: already exists in this server.`);
    const countRow = (await run("SELECT COUNT(*) AS c FROM wt_server_emojis WHERE server_id = ?", [sid]))[0];
    if (Number(countRow?.c || 0) >= 60) throw new HttpError(400, "Server emoji limit (60) reached.");
    const eid = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO wt_server_emojis (id, server_id, name, image_url, created_by, created_at) VALUES (?,?,?,?,?,?)",
      args: [eid, sid, name, image_url, uid, ts]
    });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: { id: eid, server_id: sid, name, image_url, created_by: uid, created_at: ts }, error: null };
  }));

  app.delete("/api/servers/:id/emojis/:eid", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || ""), eid = String(req.params.eid || "");
    const srv = await requireServerMember(sid, uid);
    const perms = await getMemberPerms(sid, uid, srv);
    if (!perms.manage_emojis) throw new HttpError(403, "You need Manage Emojis permission.");
    await db.execute({ sql: "DELETE FROM wt_server_emojis WHERE id = ? AND server_id = ?", args: [eid, sid] });
    broadcastServer(sid, { type: "server_update", serverId: sid });
    return { data: true, error: null };
  }));

  /* ---------- WebSocket Server (/ws/servers) ---------- */
  if (server) {
    const wss = server._wtWsRoutes ? new WebSocketServer({ noServer: true }) : new WebSocketServer({ server, path: "/ws/servers" });
    if (server._wtWsRoutes) server._wtWsRoutes.set("/ws/servers", wss);
    wss.on("connection", async (ws, req) => {
      let uid = null;
      try {
        const u = new URL(req.url, "http://localhost");
        const tok = jwt.verify(u.searchParams.get("token") || "", SECRET);
        if (!tok || tok.t !== "a") { ws.close(); return; }
        uid = tok.sub;
      } catch { ws.close(); return; }
      ws._uid = uid;
      ws._subServerId = null;
      ws._voiceChannelId = null;
      ws._voiceServerId = null;

      ws.on("message", async raw => {
        let msg;
        try { msg = JSON.parse(String(raw || "")); } catch { return; }
        if (!msg || typeof msg.type !== "string") return;

        if (msg.type === "subscribe" && msg.serverId) {
          const sid = String(msg.serverId);
          try { await requireServerMember(sid, uid); } catch { return; }
          if (ws._subServerId && serverSubs.has(ws._subServerId)) {
            serverSubs.get(ws._subServerId).delete(ws);
          }
          ws._subServerId = sid;
          if (!serverSubs.has(sid)) serverSubs.set(sid, new Set());
          serverSubs.get(sid).add(ws);
          sendWs(ws, { type: "voice_state", serverId: sid, voice: voiceStateForServer(sid) });
          return;
        }

        if (msg.type === "voice_join" && msg.serverId && msg.channelId) {
          const sid = String(msg.serverId), cid = String(msg.channelId);
          try {
            const srv = await requireServerMember(sid, uid);
            const perms = await getMemberPerms(sid, uid, srv);
            if (!perms.connect_voice) { sendWs(ws, { type: "voice_error", message: "You don't have permission to join voice channels." }); return; }
            const ch = (await run("SELECT id, type FROM wt_server_channels WHERE id = ? AND server_id = ?", [cid, sid]))[0];
            if (!ch || ch.type !== "voice") return;
            leaveVoice(ws);
            const prof = (await run("SELECT username, display_name, avatar_url FROM profiles WHERE id = ?", [uid]))[0] || {};
            if (!voiceRooms.has(cid)) voiceRooms.set(cid, new Map());
            const room = voiceRooms.get(cid);
            const existingPeers = [...room.keys()];
            room.set(uid, { ws, user: prof, muted: !!perms.muted, serverId: sid });
            ws._voiceChannelId = cid;
            ws._voiceServerId = sid;
            sendWs(ws, { type: "voice_joined", serverId: sid, channelId: cid, peers: existingPeers, forcedMute: !!perms.muted });
            for (const [peerUid, peer] of room.entries()) {
              if (peerUid !== uid) {
                sendWs(peer.ws, { type: "voice_peer_joined", channelId: cid, userId: uid, user: prof });
              }
            }
            broadcastServer(sid, { type: "voice_state", serverId: sid, voice: voiceStateForServer(sid) });
          } catch {}
          return;
        }

        if (msg.type === "voice_leave") {
          leaveVoice(ws);
          return;
        }

        if (msg.type === "voice_mute" && ws._voiceChannelId) {
          const room = voiceRooms.get(ws._voiceChannelId);
          const rec = room && room.get(uid);
          if (rec) {
            rec.muted = !!msg.muted;
            broadcastServer(ws._voiceServerId, { type: "voice_state", serverId: ws._voiceServerId, voice: voiceStateForServer(ws._voiceServerId) });
          }
          return;
        }

        if (msg.type === "rtc_signal" && ws._voiceChannelId && msg.to && msg.data) {
          const room = voiceRooms.get(ws._voiceChannelId);
          const target = room && room.get(String(msg.to));
          if (target) {
            sendWs(target.ws, { type: "rtc_signal", from: uid, channelId: ws._voiceChannelId, data: msg.data });
          }
        }
      });

      ws.on("close", () => {
        leaveVoice(ws);
        if (ws._subServerId && serverSubs.has(ws._subServerId)) {
          serverSubs.get(ws._subServerId).delete(ws);
          if (!serverSubs.get(ws._subServerId).size) serverSubs.delete(ws._subServerId);
        }
      });
    });
  }
};
