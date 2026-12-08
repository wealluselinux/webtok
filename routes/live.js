const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { WebSocketServer } = require("ws");

module.exports = function mountLive({ app, server, run, wrap, SECRET }) {
  // streams: streamId -> { id, hostId, host, hostWs, title, startedAt, viewers: Map<viewerId, { ws, user }>, chat: [] }
  const streams = new Map();

  function sendWs(ws, obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch {}
    }
  }

  function publicStream(st) {
    return {
      id: st.id,
      host_id: st.hostId,
      username: st.host.username,
      display_name: st.host.display_name,
      avatar_url: st.host.avatar_url || null,
      title: st.title,
      viewer_count: st.viewers.size,
      started_at: st.startedAt
    };
  }

  function broadcastStream(st, obj) {
    const raw = JSON.stringify(obj);
    if (st.hostWs && st.hostWs.readyState === 1) {
      try { st.hostWs.send(raw); } catch {}
    }
    for (const v of st.viewers.values()) {
      if (v.ws && v.ws.readyState === 1) {
        try { v.ws.send(raw); } catch {}
      }
    }
  }

  function endStream(streamId) {
    const st = streams.get(streamId);
    if (!st) return;
    streams.delete(streamId);
    for (const v of st.viewers.values()) {
      sendWs(v.ws, { type: "live_ended", streamId });
      if (v.ws) v.ws._watchStreamId = null;
    }
    if (st.hostWs) st.hostWs._hostStreamId = null;
  }

  function leaveWatch(ws) {
    const sid = ws._watchStreamId;
    if (!sid) return;
    ws._watchStreamId = null;
    const st = streams.get(sid);
    if (!st) return;
    st.viewers.delete(ws._clientId);
    sendWs(st.hostWs, { type: "viewer_left", streamId: sid, viewerId: ws._clientId });
    broadcastStream(st, { type: "viewer_count", streamId: sid, count: st.viewers.size });
  }

  app.get("/api/live", wrap(async () => {
    const list = [];
    for (const st of streams.values()) {
      if (st.hostWs && st.hostWs.readyState === 1) list.push(publicStream(st));
    }
    list.sort((a, b) => b.viewer_count - a.viewer_count);
    return { data: list, error: null };
  }));

  if (server) {
    const wss = server._wtWsRoutes ? new WebSocketServer({ noServer: true }) : new WebSocketServer({ server, path: "/ws/live" });
    if (server._wtWsRoutes) server._wtWsRoutes.set("/ws/live", wss);

    wss.on("connection", async (ws, req) => {
      let uid = null;
      let user = { id: null, username: "guest", display_name: "Guest", avatar_url: null };
      try {
        const u = new URL(req.url, "http://localhost");
        const rawTok = u.searchParams.get("token") || "";
        if (rawTok) {
          const tok = jwt.verify(rawTok, SECRET);
          if (tok && tok.t === "a") {
            uid = tok.sub;
            const prof = (await run("SELECT username, display_name, avatar_url FROM profiles WHERE id = ?", [uid]))[0] || {};
            user = {
              id: uid,
              username: prof.username || "user",
              display_name: prof.display_name || prof.username || "Web Tok User",
              avatar_url: prof.avatar_url || null
            };
          }
        }
      } catch {}

      ws._uid = uid;
      ws._clientId = uid || ("guest_" + crypto.randomBytes(5).toString("hex"));
      ws._hostStreamId = null;
      ws._watchStreamId = null;

      ws.on("message", raw => {
        let msg;
        try { msg = JSON.parse(String(raw || "")); } catch { return; }
        if (!msg || typeof msg.type !== "string") return;

        if (msg.type === "go_live") {
          if (!uid) { sendWs(ws, { type: "live_error", message: "Sign in to start a live stream." }); return; }
          // End any existing live stream by this host
          for (const [id, st] of streams.entries()) {
            if (st.hostId === uid) endStream(id);
          }
          leaveWatch(ws);
          const sid = crypto.randomBytes(5).toString("hex");
          const title = String(msg.title || `${user.display_name}'s Live`).trim().slice(0, 80) || `${user.display_name}'s Live`;
          const st = {
            id: sid,
            hostId: uid,
            host: user,
            hostWs: ws,
            title,
            startedAt: new Date().toISOString(),
            viewers: new Map(),
            chat: []
          };
          streams.set(sid, st);
          ws._hostStreamId = sid;
          sendWs(ws, { type: "live_started", stream: publicStream(st) });
          return;
        }

        if (msg.type === "end_live") {
          if (ws._hostStreamId) endStream(ws._hostStreamId);
          return;
        }

        if (msg.type === "watch_live" && msg.streamId) {
          const sid = String(msg.streamId).trim();
          const st = streams.get(sid);
          if (!st || !st.hostWs || st.hostWs.readyState !== 1) {
            sendWs(ws, { type: "live_ended", streamId: sid });
            return;
          }
          leaveWatch(ws);
          st.viewers.set(ws._clientId, { ws, user });
          ws._watchStreamId = sid;
          sendWs(ws, {
            type: "watch_ready",
            stream: publicStream(st),
            viewerId: ws._clientId,
            chat: st.chat.slice(-50)
          });
          sendWs(st.hostWs, { type: "viewer_joined", streamId: sid, viewerId: ws._clientId, user });
          broadcastStream(st, { type: "viewer_count", streamId: sid, count: st.viewers.size });
          return;
        }

        if (msg.type === "rtc_signal" && msg.streamId && msg.data) {
          const st = streams.get(String(msg.streamId));
          if (!st) return;
          if (ws === st.hostWs && msg.to) {
            const target = st.viewers.get(String(msg.to));
            if (target) sendWs(target.ws, { type: "rtc_signal", streamId: st.id, from: "host", data: msg.data });
          } else if (ws._watchStreamId === st.id) {
            sendWs(st.hostWs, { type: "rtc_signal", streamId: st.id, from: ws._clientId, data: msg.data });
          }
          return;
        }

        if (msg.type === "live_chat" && msg.streamId) {
          if (!uid) { sendWs(ws, { type: "live_error", message: "Sign in to chat in live streams." }); return; }
          const st = streams.get(String(msg.streamId));
          if (!st) return;
          const body = String(msg.body || "").trim().slice(0, 400);
          if (!body) return;
          const item = {
            id: crypto.randomUUID(),
            user_id: uid,
            username: user.username,
            display_name: user.display_name,
            avatar_url: user.avatar_url || null,
            is_host: uid === st.hostId,
            body,
            created_at: new Date().toISOString()
          };
          st.chat.push(item);
          if (st.chat.length > 100) st.chat.shift();
          broadcastStream(st, { type: "live_chat", streamId: st.id, message: item });
        }
      });

      ws.on("close", () => {
        if (ws._hostStreamId) endStream(ws._hostStreamId);
        leaveWatch(ws);
      });
    });
  }
};
