const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { WebSocketServer } = require("ws");

module.exports = function mountGroups({ app, server, db, run, wrap, uidFrom, HttpError, nowIso, stateOf, SECRET, NOTIF_ID, AI_ID }) {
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
  const STAFF_GROUP_ID = "00000000-0000-0000-0000-staffgroup01";
  async function ensureStaffGroupChat() {
    const ts = nowIso();
    await db.execute({
      sql: "INSERT OR IGNORE INTO group_chats (id, name, created_by, created_at) VALUES (?,?,?,?)",
      args: [STAFF_GROUP_ID, "Staff Chat", NOTIF_ID, ts]
    });
    const staff = await run("SELECT id FROM users WHERE role IN ('moderator', 'admin', 'co_owner', 'owner') AND banned = 0");
    const staffIds = staff.map(s => s.id);
    for (const sid of staffIds) {
      await db.execute({
        sql: "INSERT OR IGNORE INTO group_members (group_id, user_id, status, invited_by, created_at, last_read_id) VALUES (?,?,?,?,?,0)",
        args: [STAFF_GROUP_ID, sid, "accepted", NOTIF_ID, ts]
      });
    }
    if (staffIds.length) {
      const ph = staffIds.map(() => "?").join(",");
      await db.execute({
        sql: `DELETE FROM group_members WHERE group_id = ? AND user_id NOT IN (${ph})`,
        args: [STAFF_GROUP_ID, ...staffIds]
      });
    } else {
      await db.execute({ sql: "DELETE FROM group_members WHERE group_id = ?", args: [STAFF_GROUP_ID] });
    }
  }

  async function buildPollMap(pollIds, uid) {
    const map = new Map();
    if (!pollIds.length) return map;
    const ph = pollIds.map(() => "?").join(",");
    const polls = await run(`
      SELECT p.*, pr.username AS creator_username, pr.display_name AS creator_display_name
      FROM group_polls p
      LEFT JOIN profiles pr ON pr.id = p.user_id
      WHERE p.id IN (${ph})`, pollIds);
    if (!polls.length) return map;
    const votes = await run(`SELECT poll_id, user_id, option_idx FROM group_poll_votes WHERE poll_id IN (${ph})`, pollIds);
    const now = Date.now();
    for (const p of polls) {
      let options = [];
      try { options = JSON.parse(p.options_json || "[]"); } catch {}
      const counts = options.map(() => 0);
      let myVote = null;
      let totalVotes = 0;
      for (const v of votes) {
        if (v.poll_id !== p.id) continue;
        const idx = Number(v.option_idx);
        if (idx >= 0 && idx < counts.length) {
          counts[idx]++;
          totalVotes++;
          if (v.user_id === uid) myVote = idx;
        }
      }
      const ended = p.ends_at ? Date.parse(p.ends_at) <= now : false;
      map.set(p.id, {
        id: p.id,
        group_id: p.group_id,
        user_id: p.user_id,
        question: p.question,
        options,
        counts,
        totalVotes,
        myVote,
        ends_at: p.ends_at || null,
        ended,
        created_at: p.created_at,
        creator_username: p.creator_username,
        creator_display_name: p.creator_display_name
      });
    }
    return map;
  }

  async function attachPollsToMessages(rows, uid) {
    const ids = [];
    for (const r of rows) {
      const m = /^\[poll:([a-zA-Z0-9-]+)\]$/.exec(String(r.body || "").trim());
      if (m) ids.push(m[1]);
    }
    if (!ids.length) return rows;
    const map = await buildPollMap([...new Set(ids)], uid);
    for (const r of rows) {
      const m = /^\[poll:([a-zA-Z0-9-]+)\]$/.exec(String(r.body || "").trim());
      if (m && map.has(m[1])) r.poll = map.get(m[1]);
    }
    return rows;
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
    const wss = server._wtWsRoutes ? new WebSocketServer({ noServer: true }) : new WebSocketServer({ server, path: "/ws" });
    if (server._wtWsRoutes) server._wtWsRoutes.set("/ws", wss);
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
    await ensureStaffGroupChat();
    const groups = await run(`
      SELECT g.id, g.name, g.created_by, g.created_at, gm.last_read_id,
        (SELECT COUNT(*) FROM group_members m2 WHERE m2.group_id = g.id AND m2.status = 'accepted') AS member_count,
        (SELECT COUNT(*) FROM group_messages msg WHERE msg.group_id = g.id AND msg.id > gm.last_read_id AND msg.sender_id != ?) AS unread_count
      FROM group_members gm
      JOIN group_chats g ON g.id = gm.group_id
      WHERE gm.user_id = ? AND gm.status = 'accepted'
      ORDER BY CASE WHEN g.id = ? THEN 0 ELSE 1 END, g.created_at DESC LIMIT 100`, [uid, uid, STAFF_GROUP_ID]);

    for (const g of groups) {
      g.is_staff = g.id === STAFF_GROUP_ID;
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
    if (gid === STAFF_GROUP_ID) throw new HttpError(403, "Staff Chat membership is managed automatically by staff roles.");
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
    if (gid === STAFF_GROUP_ID) throw new HttpError(403, "Staff Chat membership is managed automatically by staff roles.");
    removeUserFromRoom(gid, uid);
    await db.execute({ sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", args: [gid, uid] });
    return { data: true, error: null };
  }));

  app.post("/api/groups/:id/kick", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    if (gid === STAFF_GROUP_ID) throw new HttpError(403, "Staff Chat membership is managed automatically by staff roles.");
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
    if (gid === STAFF_GROUP_ID) throw new HttpError(403, "Staff Chat cannot be deleted.");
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
    await attachPollsToMessages(rows, uid);
    return { data: rows, error: null };
  }));

  app.get("/api/groups/:id/polls", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    await requireMember(gid, uid);
    const ids = (await run("SELECT id FROM group_polls WHERE group_id = ? ORDER BY created_at DESC LIMIT 50", [gid])).map(r => r.id);
    const map = await buildPollMap(ids, uid);
    return { data: ids.map(id => map.get(id)).filter(Boolean), error: null };
  }));

  app.post("/api/groups/:id/polls", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (req.wt?.restrictions?.includes("message")) throw new HttpError(403, "You aren't allowed to send messages right now.");
    const gid = String(req.params.id || "");
    await requireMember(gid, uid);
    const question = String(req.body?.question || "").trim();
    if (!question || question.length > 200) throw new HttpError(400, "Poll question must be 1 to 200 characters.");
    const rawOpts = Array.isArray(req.body?.options) ? req.body.options.map(o => String(o || "").trim()).filter(Boolean) : [];
    const options = [...new Set(rawOpts)].slice(0, 6);
    if (options.length < 2) throw new HttpError(400, "Provide at least 2 distinct poll options.");
    if (options.some(o => o.length > 60)) throw new HttpError(400, "Each option must be 60 characters or fewer.");
    if (app.locals.checkTextSafety) {
      const chk = await app.locals.checkTextSafety(`${question} ${options.join(" ")}`, "Poll");
      if (!chk.safe) throw new HttpError(403, `Poll blocked by safety filter: ${chk.reason}`);
    }
    const mins = parseInt(req.body?.durationMinutes, 10);
    const ts = nowIso();
    const endsAt = Number.isFinite(mins) && mins > 0 ? new Date(Date.now() + Math.min(mins, 43200) * 60000).toISOString() : null;
    const pollId = crypto.randomUUID();
    await db.execute({
      sql: "INSERT INTO group_polls (id, group_id, user_id, question, options_json, ends_at, created_at) VALUES (?,?,?,?,?,?,?)",
      args: [pollId, gid, uid, question, JSON.stringify(options), endsAt, ts]
    });
    const body = `[poll:${pollId}]`;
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
    await attachPollsToMessages([row], uid);
    notifyNewMessageAndMentions({ senderId: uid, groupId: gid, body: `Poll: ${question}` }).catch(() => {});
    return { data: row, error: null };
  }));

  app.post("/api/groups/:id/polls/:pollId/vote", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const gid = String(req.params.id || "");
    const pollId = String(req.params.pollId || "");
    await requireMember(gid, uid);
    const poll = (await run("SELECT * FROM group_polls WHERE id = ? AND group_id = ?", [pollId, gid]))[0];
    if (!poll) throw new HttpError(404, "Poll not found");
    if (poll.ends_at && Date.parse(poll.ends_at) <= Date.now()) throw new HttpError(400, "This poll has ended.");
    let options = [];
    try { options = JSON.parse(poll.options_json || "[]"); } catch {}
    const optionIdx = Number(req.body?.optionIdx);
    if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx >= options.length) throw new HttpError(400, "Invalid poll option");
    await db.execute({
      sql: "INSERT INTO group_poll_votes (poll_id, user_id, option_idx, created_at) VALUES (?,?,?,?) ON CONFLICT(poll_id, user_id) DO UPDATE SET option_idx = excluded.option_idx, created_at = excluded.created_at",
      args: [pollId, uid, optionIdx, nowIso()]
    });
    const map = await buildPollMap([pollId], uid);
    return { data: map.get(pollId), error: null };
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
    if (app.locals.checkTextSafety) {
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


  return { touchPresence, notifyNewMessageAndMentions, requireMember };
};
