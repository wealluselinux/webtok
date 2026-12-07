const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { WebSocketServer } = require("ws");

const GAMES = {
  chess: { key: "chess", title: "Chess" },
  racing: { key: "racing", title: "Turbo Racing" },
  connect4: { key: "connect4", title: "Connect 4" }
};

module.exports = function mountMultiplayer({ app, server, db, run, wrap, uidFrom, HttpError, limit, nowIso, SECRET }) {
  // queues: gameKey -> Array<{ ws, user }>
  const queues = new Map();
  // rooms: roomId -> { id, game, hostId, players: [{ uid, user, ws, side }], status: 'waiting'|'playing'|'finished', createdAt }
  const rooms = new Map();

  function sendWs(ws, obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch {}
    }
  }

  function removeFromAllQueues(ws) {
    for (const [g, list] of queues.entries()) {
      const idx = list.findIndex(x => x.ws === ws || x.user.id === ws._uid);
      if (idx !== -1) list.splice(idx, 1);
      if (!list.length) queues.delete(g);
    }
  }

  function roomSummary(room) {
    return {
      id: room.id,
      game: room.game,
      status: room.status,
      players: room.players.map(p => ({
        id: p.uid,
        username: p.user.username,
        display_name: p.user.display_name,
        avatar_url: p.user.avatar_url || null,
        side: p.side
      }))
    };
  }

  function leaveCurrentRoom(ws) {
    const rid = ws._mpRoomId;
    if (!rid) return;
    ws._mpRoomId = null;
    const room = rooms.get(rid);
    if (!room) return;
    const other = room.players.find(p => p.ws !== ws);
    room.players = room.players.filter(p => p.ws !== ws);
    if (other) {
      sendWs(other.ws, { type: "opponent_left", roomId: rid });
    }
    if (!room.players.length) rooms.delete(rid);
  }

  // Cleanup stale waiting rooms every 5 minutes
  setInterval(() => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [rid, room] of rooms.entries()) {
      if (room.createdAt < cutoff && room.status !== "playing") rooms.delete(rid);
    }
  }, 5 * 60 * 1000).unref();

  /* ---------- REST: Online queue counts & Send Friend Game Invite ---------- */
  app.get("/api/games/lobby-stats", wrap(async () => {
    const waiting = {};
    for (const k of Object.keys(GAMES)) {
      waiting[k] = (queues.get(k) || []).length;
    }
    let activeMatches = 0;
    for (const r of rooms.values()) if (r.status === "playing") activeMatches++;
    return { data: { waiting, activeMatches }, error: null };
  }));

  app.post("/api/games/invite", limit(40, 60000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const recipientId = String(req.body?.recipientId || "").trim();
    const roomId = String(req.body?.roomId || "").trim();
    const gameKey = String(req.body?.game || "chess").trim().toLowerCase();
    const gameInfo = GAMES[gameKey];
    if (!gameInfo) throw new HttpError(400, "Unknown multiplayer game.");
    if (!recipientId || recipientId === uid) throw new HttpError(400, "Invalid friend.");
    if (!roomId || !rooms.has(roomId)) throw new HttpError(404, "Match lobby expired. Create a new lobby first.");

    if ((await run("SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)", [uid, recipientId, recipientId, uid])).length) {
      throw new HttpError(403, "Cannot invite this user.");
    }
    const f = await run("SELECT COUNT(*) n FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)", [uid, recipientId, recipientId, uid]);
    if (Number(f[0]?.n || 0) < 2) throw new HttpError(403, "You can only invite mutual friends.");

    const note = String(req.body?.note || "").trim().slice(0, 160);
    const tag = `[game_invite:${roomId}|${gameInfo.key}|${gameInfo.title}]`;
    const body = note ? `${tag}\n${note}` : tag;
    const mid = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO messages (id, sender_id, recipient_id, body, created_at) VALUES (?,?,?,?,?)",
      args: [mid, uid, recipientId, body, ts]
    });
    return { data: { id: mid, roomId, recipient_id: recipientId }, error: null };
  }));

  /* ---------- WebSocket Matchmaking & Game Sync (/ws/games) ---------- */
  if (server) {
    const wss = server._wtWsRoutes ? new WebSocketServer({ noServer: true }) : new WebSocketServer({ server, path: "/ws/games" });
    if (server._wtWsRoutes) server._wtWsRoutes.set("/ws/games", wss);
    wss.on("connection", async (ws, req) => {
      let uid = null;
      try {
        const u = new URL(req.url, "http://localhost");
        const tok = jwt.verify(u.searchParams.get("token") || "", SECRET);
        if (!tok || tok.t !== "a") { ws.close(); return; }
        uid = tok.sub;
      } catch { ws.close(); return; }

      const prof = (await run("SELECT username, display_name, avatar_url FROM profiles WHERE id = ?", [uid]))[0] || {};
      const user = {
        id: uid,
        username: prof.username || "player",
        display_name: prof.display_name || prof.username || "Player",
        avatar_url: prof.avatar_url || null
      };
      ws._uid = uid;
      ws._mpRoomId = null;

      ws.on("message", raw => {
        let msg;
        try { msg = JSON.parse(String(raw || "")); } catch { return; }
        if (!msg || typeof msg.type !== "string") return;

        if (msg.type === "find_match") {
          const g = String(msg.game || "").toLowerCase();
          if (!GAMES[g]) return;
          removeFromAllQueues(ws);
          leaveCurrentRoom(ws);

          const q = queues.get(g) || [];
          // Prune closed sockets
          const alive = q.filter(x => x.ws.readyState === 1 && x.user.id !== uid);
          if (alive.length > 0) {
            const opponent = alive.shift();
            if (alive.length) queues.set(g, alive);
            else queues.delete(g);

            const roomId = crypto.randomBytes(5).toString("hex");
            const room = {
              id: roomId,
              game: g,
              hostId: opponent.user.id,
              status: "playing",
              createdAt: Date.now(),
              rematchVotes: new Set(),
              players: [
                { uid: opponent.user.id, user: opponent.user, ws: opponent.ws, side: 0 },
                { uid, user, ws, side: 1 }
              ]
            };
            rooms.set(roomId, room);
            opponent.ws._mpRoomId = roomId;
            ws._mpRoomId = roomId;
            const summary = roomSummary(room);
            sendWs(opponent.ws, { type: "match_found", room: summary, mySide: 0 });
            sendWs(ws, { type: "match_found", room: summary, mySide: 1 });
          } else {
            alive.push({ ws, user });
            queues.set(g, alive);
            sendWs(ws, { type: "searching", game: g, waiting: alive.length });
          }
          return;
        }

        if (msg.type === "cancel_search") {
          removeFromAllQueues(ws);
          sendWs(ws, { type: "search_cancelled" });
          return;
        }

        if (msg.type === "create_private") {
          const g = String(msg.game || "").toLowerCase();
          if (!GAMES[g]) return;
          removeFromAllQueues(ws);
          leaveCurrentRoom(ws);

          const roomId = crypto.randomBytes(5).toString("hex");
          const room = {
            id: roomId,
            game: g,
            hostId: uid,
            status: "waiting",
            createdAt: Date.now(),
            rematchVotes: new Set(),
            players: [{ uid, user, ws, side: 0 }]
          };
          rooms.set(roomId, room);
          ws._mpRoomId = roomId;
          sendWs(ws, { type: "private_created", room: roomSummary(room), mySide: 0 });
          return;
        }

        if (msg.type === "join_room" && msg.roomId) {
          const rid = String(msg.roomId).trim();
          const room = rooms.get(rid);
          if (!room) {
            sendWs(ws, { type: "room_error", message: "That game lobby expired or no longer exists." });
            return;
          }
          removeFromAllQueues(ws);
          if (ws._mpRoomId && ws._mpRoomId !== rid) leaveCurrentRoom(ws);

          const existing = room.players.find(p => p.uid === uid);
          if (existing) {
            existing.ws = ws;
            ws._mpRoomId = rid;
            sendWs(ws, { type: room.status === "playing" ? "match_found" : "private_created", room: roomSummary(room), mySide: existing.side });
            return;
          }
          if (room.players.length >= 2) {
            sendWs(ws, { type: "room_error", message: "This match is already full." });
            return;
          }
          room.players.push({ uid, user, ws, side: 1 });
          room.status = "playing";
          ws._mpRoomId = rid;
          const summary = roomSummary(room);
          room.players.forEach(p => sendWs(p.ws, { type: "match_found", room: summary, mySide: p.side }));
          return;
        }

        if (msg.type === "game_move" && ws._mpRoomId) {
          const room = rooms.get(ws._mpRoomId);
          if (!room) return;
          room.players.forEach(p => {
            if (p.ws !== ws) sendWs(p.ws, { type: "game_move", roomId: room.id, from: uid, move: msg.move });
          });
          return;
        }

        if (msg.type === "rematch" && ws._mpRoomId) {
          const room = rooms.get(ws._mpRoomId);
          if (!room || room.players.length < 2) return;
          room.rematchVotes.add(uid);
          if (room.rematchVotes.size >= 2) {
            room.rematchVotes.clear();
            // Swap sides for fairness
            room.players.forEach(p => { p.side = p.side === 0 ? 1 : 0; });
            const summary = roomSummary(room);
            room.players.forEach(p => sendWs(p.ws, { type: "rematch_start", room: summary, mySide: p.side }));
          } else {
            room.players.forEach(p => {
              if (p.ws !== ws) sendWs(p.ws, { type: "rematch_requested", from: user.display_name });
            });
          }
          return;
        }

        if (msg.type === "leave_room") {
          leaveCurrentRoom(ws);
          return;
        }
      });

      ws.on("close", () => {
        removeFromAllQueues(ws);
        leaveCurrentRoom(ws);
      });
    });
  }
};
