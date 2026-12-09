/* Web Tok Live Streams: Reliable WebRTC Screen Share, Heartbeat + Auto-Reconnect, Live Preview Snapshots, Working Document PiP Chat, & Fullscreen Corner Chat */
(function () {
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let token = "", me = null, ws = null, wsConnectP = null;
  let mode = "dir"; // "dir" | "host" | "viewer"
  let activeStream = null;
  let localStream = null;
  let viewerPc = null;
  let viewerMediaStream = null;
  let viewerPendingIce = [];
  let viewerVideoCheckTimer = null;
  const hostPeers = new Map(); // viewerId -> { pc, pendingIce: [] }
  let pipWindow = null;
  let stickersCache = null, lottieP = null;
  let pingTimer = null, previewTimer = null, reconnectTimer = null;
  let intentionalClose = false;
  const seenChatIds = new Set();

  // Smart element lookup that ALSO finds elements moved into Document Picture-in-Picture!
  function $id(id) {
    return document.getElementById(id) || (pipWindow && !pipWindow.closed ? pipWindow.document.getElementById(id) : null);
  }

  // Direct DOM refs for chat elements (remain valid even while moved into PiP window!)
  const chatBoxEl = document.getElementById("lvChatBox");
  const chatSlotEl = document.getElementById("lvChatSlot");
  const chatMsgsEl = document.getElementById("lvChatMsgs");
  const pipCountEl = document.getElementById("lvPipCount");
  const stkPopEl = document.getElementById("lvStkPop");
  const chatInEl = document.getElementById("lvChatIn");
  const chatFormEl = document.getElementById("lvChatForm");
  const stkBtnEl = document.getElementById("lvStkBtn");
  const emojiBarEl = document.getElementById("lvEmojiBar");
  const fsChatEl = document.getElementById("lvFsChat");
  const fsChatMsgsEl = document.getElementById("lvFsChatMsgs");
  const fsViewersEl = document.getElementById("lvFsViewers");
  const fsChatInEl = document.getElementById("lvFsChatIn");
  const fsChatFormEl = document.getElementById("lvFsChatForm");
  const stageWrapEl = document.getElementById("lvStageWrap");

  const ICE_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" }
    ]
  };

  function ensureLottie() {
    if (window.lottie) return Promise.resolve(window.lottie);
    return lottieP || (lottieP = new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/lottie-web@5.12.2/build/player/lottie.min.js";
      s.onload = () => ok(window.lottie);
      s.onerror = no;
      document.head.appendChild(s);
    }));
  }

  /* ---------- FYP Live Streams Toggle Preference ---------- */
  function getShowLiveOnFyp() {
    try { return JSON.parse(localStorage.getItem("wt_theme") || "{}").showLiveOnFyp !== false; } catch { return true; }
  }
  function setShowLiveOnFyp(on) {
    try {
      const t = JSON.parse(localStorage.getItem("wt_theme") || "{}");
      t.showLiveOnFyp = !!on;
      localStorage.setItem("wt_theme", JSON.stringify(t));
      if (typeof window.saveTheme === "function") window.saveTheme({ showLiveOnFyp: !!on }).catch(() => {});
    } catch {}
  }

  const fypToggle = $id("lvFypToggle");
  if (fypToggle) {
    fypToggle.checked = getShowLiveOnFyp();
    fypToggle.onchange = e => setShowLiveOnFyp(e.target.checked);
  }

  function setConnStatus(text, isBad = false) {
    const pill = $id("lvConnPill");
    if (!pill) return;
    pill.textContent = text;
    pill.style.color = isBad ? "#f87171" : "var(--muted)";
  }

  function updateViewerCount(count) {
    const n = Number(count) || 0;
    if (activeStream) activeStream.viewer_count = n;
    const v1 = $id("lvViewers");
    if (v1) v1.textContent = String(n);
    if (pipCountEl) pipCountEl.textContent = `${n} watching`;
    if (fsViewersEl) fsViewersEl.textContent = String(n);
  }

  function showWaitingOverlay(show, text = "Connecting to live stream…") {
    const el = $id("lvStageWait");
    const txt = $id("lvStageWaitTxt");
    if (txt && text) txt.textContent = text;
    if (el) el.classList.toggle("hidden", !show);
  }

  /* ---------- WebSocket with Heartbeat & Auto-Reconnect ---------- */
  function startHeartbeat() {
    clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (ws && ws.readyState === 1) {
        try { ws.send(JSON.stringify({ type: "ping" })); } catch {}
      }
    }, 20000);
  }

  function connectWs() {
    if (ws && ws.readyState === 1) return Promise.resolve(ws);
    if (wsConnectP) return wsConnectP;
    wsConnectP = new Promise((resolve, reject) => {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const q = token ? `?token=${encodeURIComponent(token)}` : "";
      const sock = new WebSocket(`${proto}//${location.host}/ws/live${q}`);
      ws = sock;
      intentionalClose = false;

      sock.onopen = () => {
        wsConnectP = null;
        setConnStatus("Connected", false);
        startHeartbeat();
        resolve(sock);
      };
      sock.onerror = () => {
        wsConnectP = null;
        reject(new Error("Could not connect to Live server."));
      };
      sock.onmessage = ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        handleWs(msg);
      };
      sock.onclose = () => {
        if (ws === sock) ws = null;
        wsConnectP = null;
        clearInterval(pingTimer);
        if (!intentionalClose && activeStream && (mode === "host" || mode === "viewer")) {
          setConnStatus("Reconnecting…", true);
          scheduleReconnect();
        }
      };
    });
    return wsConnectP;
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(async () => {
      reconnectTimer = null;
      if (!activeStream || (mode !== "host" && mode !== "viewer")) return;
      try {
        await connectWs();
        if (mode === "host" && activeStream) {
          wsSend({ type: "reclaim_live", streamId: activeStream.id });
        } else if (mode === "viewer" && activeStream) {
          wsSend({ type: "watch_live", streamId: activeStream.id });
        }
      } catch {
        scheduleReconnect();
      }
    }, 2000);
  }

  function wsSend(obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); return true; } catch {}
    }
    if (activeStream && (mode === "host" || mode === "viewer")) {
      connectWs().then(() => {
        if (ws && ws.readyState === 1) {
          try { ws.send(JSON.stringify(obj)); } catch {}
        }
      }).catch(() => {});
    }
    return false;
  }

  function handleWs(msg) {
    if (msg.type === "pong") return;

    if (msg.type === "live_started") {
      activeStream = msg.stream;
      mode = "host";
      seenChatIds.clear();
      if (chatMsgsEl) chatMsgsEl.innerHTML = "";
      if (fsChatMsgsEl) fsChatMsgsEl.innerHTML = "";
      showRoomUI();
      startPreviewCapture();
    } else if (msg.type === "live_reclaimed") {
      activeStream = msg.stream;
      mode = "host";
      setConnStatus("Connected", false);
      updateViewerCount(msg.stream?.viewer_count || 0);
      (msg.chat || []).forEach(appendChat);
    } else if (msg.type === "watch_ready") {
      activeStream = msg.stream;
      mode = "viewer";
      showRoomUI();
      showWaitingOverlay(true, "Connecting to live video…");
      (msg.chat || []).forEach(appendChat);
      scheduleViewerVideoCheck();
    } else if (msg.type === "viewer_joined" && mode === "host" && activeStream && localStream) {
      startHostPeer(msg.viewerId);
    } else if (msg.type === "viewer_left" && mode === "host") {
      const entry = hostPeers.get(msg.viewerId);
      if (entry) { try { entry.pc.close(); } catch {} hostPeers.delete(msg.viewerId); }
    } else if (msg.type === "viewer_count" && activeStream && msg.streamId === activeStream.id) {
      updateViewerCount(msg.count);
    } else if (msg.type === "rtc_signal" && activeStream && msg.streamId === activeStream.id) {
      handleRtc(msg.from, msg.data);
    } else if (msg.type === "live_chat" && activeStream && msg.streamId === activeStream.id) {
      appendChat(msg.message);
    } else if (msg.type === "live_ended") {
      if (mode === "viewer") {
        if (window.wtAlert) wtAlert({ title: "Live Ended", message: "The streamer ended this live stream." });
      }
      leaveStream();
    } else if (msg.type === "live_error") {
      if (window.wtAlert) wtAlert({ title: "Live Stream", message: msg.message });
      else alert(msg.message);
    }
  }

  /* ---------- Host Live Preview Snapshots (for FYP & Directory) ---------- */
  function captureAndSendPreview() {
    if (mode !== "host" || !activeStream) return;
    const vid = $id("lvVideo");
    if (!vid || vid.readyState < 2 || !vid.videoWidth || !vid.videoHeight) return;
    try {
      const maxW = 480;
      const scale = Math.min(1, maxW / vid.videoWidth);
      const w = Math.max(16, Math.round(vid.videoWidth * scale));
      const h = Math.max(16, Math.round(vid.videoHeight * scale));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(vid, 0, 0, w, h);
      const frame = c.toDataURL("image/jpeg", 0.58);
      if (frame && frame.length <= 68000) {
        wsSend({ type: "live_preview", streamId: activeStream.id, frame });
      }
    } catch {}
  }

  function startPreviewCapture() {
    clearInterval(previewTimer);
    setTimeout(captureAndSendPreview, 1200);
    previewTimer = setInterval(captureAndSendPreview, 5000);
  }

  /* ---------- WebRTC Screen Share (Host <-> Viewers with ICE Queue + Recovery) ---------- */
  function startHostPeer(viewerId) {
    const old = hostPeers.get(viewerId);
    if (old) { try { old.pc.close(); } catch {} }
    const pc = new RTCPeerConnection(ICE_CONFIG);
    const entry = { pc, pendingIce: [] };
    hostPeers.set(viewerId, entry);

    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    pc.onicecandidate = ev => {
      if (ev.candidate && activeStream) {
        wsSend({ type: "rtc_signal", streamId: activeStream.id, to: viewerId, data: { candidate: ev.candidate } });
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === "failed" && activeStream && localStream) {
        pc.createOffer({ iceRestart: true }).then(o => pc.setLocalDescription(o).then(() => {
          wsSend({ type: "rtc_signal", streamId: activeStream.id, to: viewerId, data: { sdp: pc.localDescription } });
        })).catch(() => {});
      }
    };
    pc.createOffer().then(o => pc.setLocalDescription(o).then(() => {
      if (activeStream) {
        wsSend({ type: "rtc_signal", streamId: activeStream.id, to: viewerId, data: { sdp: pc.localDescription } });
      }
    })).catch(() => {});
  }

  function resetViewerPeer() {
    if (viewerPc) { try { viewerPc.close(); } catch {} viewerPc = null; }
    viewerMediaStream = new MediaStream();
    viewerPendingIce = [];
  }

  function scheduleViewerVideoCheck() {
    clearTimeout(viewerVideoCheckTimer);
    viewerVideoCheckTimer = setTimeout(() => {
      if (mode !== "viewer" || !activeStream) return;
      const vid = $id("lvVideo");
      if (!vid || vid.readyState < 2 || !vid.videoWidth) {
        resetViewerPeer();
        wsSend({ type: "request_offer", streamId: activeStream.id });
      }
    }, 4500);
  }

  function ensureViewerPeer() {
    if (viewerPc) return viewerPc;
    viewerMediaStream = new MediaStream();
    viewerPendingIce = [];
    viewerPc = new RTCPeerConnection(ICE_CONFIG);
    viewerPc.ontrack = ev => {
      const vid = $id("lvVideo");
      if (ev.streams && ev.streams[0]) {
        vid.srcObject = ev.streams[0];
      } else if (ev.track) {
        viewerMediaStream.addTrack(ev.track);
        vid.srcObject = viewerMediaStream;
      }
      vid.play().catch(() => {});
      vid.onloadeddata = () => showWaitingOverlay(false);
      vid.onplaying = () => showWaitingOverlay(false);
      if (vid.readyState >= 2) showWaitingOverlay(false);
    };
    viewerPc.onicecandidate = ev => {
      if (ev.candidate && activeStream) {
        wsSend({ type: "rtc_signal", streamId: activeStream.id, data: { candidate: ev.candidate } });
      }
    };
    viewerPc.oniceconnectionstatechange = () => {
      if (!viewerPc || mode !== "viewer" || !activeStream) return;
      const st = viewerPc.iceConnectionState;
      if (st === "connected" || st === "completed") {
        showWaitingOverlay(false);
      } else if (st === "failed" || st === "disconnected") {
        showWaitingOverlay(true, "Reconnecting video…");
        setTimeout(() => {
          if (viewerPc && (viewerPc.iceConnectionState === "failed" || viewerPc.iceConnectionState === "disconnected") && activeStream) {
            resetViewerPeer();
            wsSend({ type: "request_offer", streamId: activeStream.id });
          }
        }, 1800);
      }
    };
    return viewerPc;
  }

  async function handleRtc(from, data) {
    try {
      if (mode === "host") {
        const entry = hostPeers.get(from);
        if (!entry) return;
        const { pc } = entry;
        if (data.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          for (const c of entry.pendingIce) {
            try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {}
          }
          entry.pendingIce = [];
        } else if (data.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
          } else {
            entry.pendingIce.push(data.candidate);
          }
        }
      } else if (mode === "viewer") {
        if (data.sdp && data.sdp.type === "offer") {
          // Fresh offer from host — ensure clean peer if previous failed
          if (viewerPc && (viewerPc.signalingState === "closed" || viewerPc.iceConnectionState === "failed")) {
            resetViewerPeer();
          }
        }
        const pc = ensureViewerPeer();
        if (data.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          for (const c of viewerPendingIce) {
            try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {}
          }
          viewerPendingIce = [];
          if (data.sdp.type === "offer") {
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            wsSend({ type: "rtc_signal", streamId: activeStream.id, data: { sdp: pc.localDescription } });
          }
        } else if (data.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
          } else {
            viewerPendingIce.push(data.candidate);
          }
        }
      }
    } catch (e) {
      console.warn("WebRTC signal error:", e);
    }
  }

  /* ---------- Start / Watch / Leave ---------- */
  async function startHosting() {
    if (!token) { location.href = "/login"; return; }
    const title = ($id("lvTitleIn").value || "").trim() || `${me?.user_metadata?.display_name || "Web Tok"}'s Live`;
    const wantMic = $id("lvIncludeMic").checked;
    try {
      const dispStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: true
      });
      const tracks = [...dispStream.getTracks()];
      if (wantMic) {
        try {
          const mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          mic.getAudioTracks().forEach(t => tracks.push(t));
        } catch {}
      }
      localStream = new MediaStream(tracks);
      dispStream.getVideoTracks()[0].onended = () => leaveStream();

      const vid = $id("lvVideo");
      vid.srcObject = localStream;
      vid.muted = true;
      vid.play().catch(() => {});
      showWaitingOverlay(false);

      await connectWs();
      wsSend({ type: "go_live", title });
      $id("lvSetupCard").classList.add("hidden");
    } catch (e) {
      if (e && e.name !== "NotAllowedError") alert("Could not start screen share: " + e.message);
    }
  }

  async function watchStream(streamId) {
    try {
      seenChatIds.clear();
      if (chatMsgsEl) chatMsgsEl.innerHTML = "";
      if (fsChatMsgsEl) fsChatMsgsEl.innerHTML = "";
      resetViewerPeer();
      await connectWs();
      wsSend({ type: "watch_live", streamId });
    } catch (e) { alert(e.message); }
  }

  function leaveStream() {
    clearInterval(previewTimer); previewTimer = null;
    clearTimeout(reconnectTimer); reconnectTimer = null;
    clearTimeout(viewerVideoCheckTimer); viewerVideoCheckTimer = null;
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch {} }
    if (pipWindow && !pipWindow.closed) { try { pipWindow.close(); } catch {} }
    pipWindow = null;
    if (mode === "host") wsSend({ type: "end_live" });
    else if (mode === "viewer") wsSend({ type: "leave_watch" });
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    for (const entry of hostPeers.values()) { try { entry.pc.close(); } catch {} }
    hostPeers.clear();
    resetViewerPeer();
    const vid = $id("lvVideo");
    if (vid) vid.srcObject = null;
    activeStream = null;
    mode = "dir";
    seenChatIds.clear();
    $id("lvRoomSec").classList.add("hidden");
    $id("lvDirSec").classList.remove("hidden");
    if (location.hash) history.replaceState(null, "", "/live");
    loadDirectory();
  }

  function showRoomUI() {
    $id("lvDirSec").classList.add("hidden");
    $id("lvSetupCard").classList.add("hidden");
    $id("lvRoomSec").classList.remove("hidden");
    const t = activeStream.title || "Live Stream";
    $id("lvRoomTitle").textContent = t;
    $id("lvStageTitle").textContent = t;
    const vCheck = activeStream.verified ? '<span class="ms fill" style="font-size:14px;color:#38bdf8">verified</span>' : "";
    $id("lvHostTag").innerHTML = `@${esc(activeStream.username || "host")}${vCheck}`;
    updateViewerCount(activeStream.viewer_count || 0);
    $id("lvLeaveBtn").textContent = mode === "host" ? "End Live" : "Leave";
    $id("lvMuteBtn").classList.toggle("hidden", mode === "host");
    $id("lvReconnectBtn").classList.toggle("hidden", mode === "host");
  }

  /* ---------- Live Chat + Stickers + Emojis (synced across Main, PiP, & Fullscreen Corner) ---------- */
  function renderChatBody(text) {
    const raw = String(text || "").trim();
    const su = /^\[sticker_url:(https?:\/\/[^\]]+|\/(?!\/)[^\]]+)\]$/.exec(raw);
    if (su) return `<img class="lv-cm-stk" src="${esc(su[1])}" alt="sticker">`;
    const sbMatch = /^\[sticker:([^\]]+)\]$/.exec(raw);
    if (sbMatch) {
      const f = sbMatch[1], url = f.startsWith("/") ? f : `/stickers/${encodeURIComponent(f)}`;
      if (/\.json$/i.test(f)) return `<div class="lv-cm-stk" data-lottie="${esc(url)}"></div>`;
      return `<img class="lv-cm-stk" src="${esc(url)}" alt="sticker">`;
    }
    return esc(raw);
  }

  function buildChatRow(m) {
    const div = document.createElement("div");
    div.className = "lv-cm";
    const vCheck = m.verified ? '<span class="ms fill" style="font-size:13px;color:#38bdf8;vertical-align:-2px;margin-right:3px">verified</span>' : "";
    div.innerHTML = `${m.is_host ? '<span class="host-tag">HOST</span>' : ""}<b>${esc(m.display_name || m.username)}</b>${vCheck}<span>${renderChatBody(m.body)}</span>`;
    div.querySelectorAll("[data-lottie]").forEach(el => {
      ensureLottie().then(l => l.loadAnimation({ container: el, renderer: "svg", loop: true, autoplay: true, path: el.dataset.lottie })).catch(() => {});
    });
    return div;
  }

  function appendChat(m) {
    if (!m) return;
    if (m.id && seenChatIds.has(m.id)) return;
    if (m.id) {
      seenChatIds.add(m.id);
      if (seenChatIds.size > 200) {
        const first = seenChatIds.values().next().value;
        seenChatIds.delete(first);
      }
    }
    if (chatMsgsEl) {
      chatMsgsEl.appendChild(buildChatRow(m));
      while (chatMsgsEl.children.length > 150) chatMsgsEl.firstChild.remove();
      chatMsgsEl.scrollTop = chatMsgsEl.scrollHeight;
    }
    if (fsChatMsgsEl) {
      fsChatMsgsEl.appendChild(buildChatRow(m));
      while (fsChatMsgsEl.children.length > 80) fsChatMsgsEl.firstChild.remove();
      fsChatMsgsEl.scrollTop = fsChatMsgsEl.scrollHeight;
    }
  }

  function sendChat(body) {
    const clean = String(body || "").trim();
    if (!activeStream || !clean) return;
    if (!token) { location.href = "/login"; return; }
    wsSend({ type: "live_chat", streamId: activeStream.id, body: clean });
  }

  async function toggleStickerPop() {
    if (!stkPopEl) return;
    if (!stkPopEl.classList.contains("hidden")) { stkPopEl.classList.add("hidden"); return; }
    stkPopEl.classList.remove("hidden");
    if (!stickersCache) {
      stkPopEl.innerHTML = '<div style="grid-column:span 5;padding:10px;color:var(--muted);text-align:center">Loading…</div>';
      try { stickersCache = await (await fetch("/api/stickers")).json(); } catch { stickersCache = []; }
    }
    stkPopEl.innerHTML = "";
    (stickersCache || []).forEach(it => {
      const b = document.createElement("button");
      b.type = "button";
      if (it && typeof it === "object" && it.url) {
        b.innerHTML = `<img src="${esc(it.url)}" alt="sticker">`;
        b.onclick = () => { stkPopEl.classList.add("hidden"); sendChat(`[sticker_url:${it.url}]`); };
      } else {
        const f = String(it), url = `/stickers/${encodeURIComponent(f)}`;
        if (/\.json$/i.test(f)) {
          const box = document.createElement("div"); box.style.cssText = "width:100%;height:100%"; b.appendChild(box);
          ensureLottie().then(l => l.loadAnimation({ container: box, renderer: "svg", loop: true, autoplay: true, path: url })).catch(() => {});
        } else {
          b.innerHTML = `<img src="${esc(url)}" alt="sticker">`;
        }
        b.onclick = () => { stkPopEl.classList.add("hidden"); sendChat(`[sticker:${f}]`); };
      }
      stkPopEl.appendChild(b);
    });
  }

  /* ---------- Document Picture-in-Picture Floating Chat (Fixed Live Updates!) ---------- */
  async function openPipChat() {
    if (!chatBoxEl || !chatSlotEl) return;
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      return;
    }

    if ("documentPictureInPicture" in window) {
      try {
        pipWindow = await window.documentPictureInPicture.requestWindow({ width: 370, height: 540 });
        [...document.styleSheets].forEach(ss => {
          try {
            if (ss.href) {
              const link = pipWindow.document.createElement("link");
              link.rel = "stylesheet"; link.href = ss.href;
              pipWindow.document.head.appendChild(link);
            } else {
              const st = pipWindow.document.createElement("style");
              st.textContent = [...ss.cssRules].map(r => r.cssText).join("\n");
              pipWindow.document.head.appendChild(st);
            }
          } catch {}
        });
        pipWindow.document.documentElement.style.cssText = document.documentElement.style.cssText;
        pipWindow.document.body.style.cssText = "margin:0;padding:0;height:100vh;background:var(--bg,#141218);color:var(--text,#e6e0e9);display:flex;flex-direction:column";
        chatBoxEl.style.height = "100vh";
        chatBoxEl.style.maxHeight = "100vh";
        chatBoxEl.style.borderRadius = "0";
        pipWindow.document.body.appendChild(chatBoxEl);
        chatMsgsEl.scrollTop = chatMsgsEl.scrollHeight;
        pipWindow.addEventListener("pagehide", () => {
          chatBoxEl.style.height = "";
          chatBoxEl.style.maxHeight = "";
          chatBoxEl.style.borderRadius = "";
          chatSlotEl.appendChild(chatBoxEl);
          pipWindow = null;
        });
        return;
      } catch (e) {
        console.warn("Document PiP error:", e);
      }
    }

    const vid = $id("lvVideo");
    if (vid && document.pictureInPictureEnabled && vid.readyState >= 1) {
      try { await vid.requestPictureInPicture(); return; } catch {}
    }
    if (window.wtAlert) wtAlert({ title: "Picture-in-Picture", message: "Use Chrome or Edge desktop for floating always-on-top Live Chat Picture-in-Picture." });
  }

  /* ---------- Fullscreen with Corner Chat Pop-up ---------- */
  function toggleFullscreen() {
    if (!stageWrapEl) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (stageWrapEl.requestFullscreen) {
      stageWrapEl.requestFullscreen().catch(() => {});
    } else if (stageWrapEl.webkitRequestFullscreen) {
      stageWrapEl.webkitRequestFullscreen();
    }
  }

  document.addEventListener("fullscreenchange", () => {
    const isFs = !!document.fullscreenElement;
    const lbl = $id("lvFsBtnLbl");
    if (lbl) lbl.textContent = isFs ? "Exit Fullscreen" : "Fullscreen";
    if (isFs && fsChatMsgsEl) fsChatMsgsEl.scrollTop = fsChatMsgsEl.scrollHeight;
  });

  /* ---------- Directory (with Live Preview Thumbnails!) ---------- */
  async function loadDirectory() {
    const grid = $id("lvGrid");
    try {
      const r = await fetch("/api/live");
      const list = (await r.json())?.data || [];
      if (!list.length) {
        grid.innerHTML = '<div class="lv-card" style="grid-column:1/-1;align-items:center;text-align:center;color:var(--muted)"><span class="ms" style="font-size:44px;color:var(--primary)">sensors</span><b style="color:var(--text);font-size:17px">No one is live right now</b><span>Click <b>Go Live (Screen Share)</b> above to start the first stream!</span></div>';
        return;
      }
      grid.innerHTML = "";
      list.forEach(s => {
        const card = document.createElement("div");
        card.className = "lv-stream-card";
        const av = s.avatar_url ? `style="background-image:url(${esc(s.avatar_url)})"` : "";
        const init = esc((s.display_name || s.username || "L")[0].toUpperCase());
        const vCheck = s.verified ? '<span class="ms fill" style="font-size:14px;color:#38bdf8;vertical-align:-2px;margin-left:3px">verified</span>' : "";
        const prevHtml = s.preview_url
          ? `<img src="${esc(s.preview_url)}" alt="${esc(s.title)}">`
          : `<span class="ms" style="font-size:46px;color:rgba(255,255,255,.3)">live_tv</span>`;
        card.innerHTML = `
          <div class="lv-card-prev">
            ${prevHtml}
            <span class="lv-badge" style="position:absolute;top:10px;left:10px"><span class="lv-dot"></span>LIVE · ${s.viewer_count}</span>
          </div>
          <div class="lv-card-body">
            <div style="display:flex;align-items:center;gap:10px">
              <div class="lv-av" ${av}>${s.avatar_url ? "" : init}</div>
              <div style="min-width:0;flex:1">
                <div style="font-weight:800;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.title)}</div>
                <div style="font-size:12.5px;color:var(--muted)">@${esc(s.username)}${vCheck}</div>
              </div>
              <button type="button" class="btn sm primary">Watch</button>
            </div>
          </div>`;
        card.onclick = () => watchStream(s.id);
        grid.appendChild(card);
      });
    } catch {
      grid.innerHTML = '<div style="color:var(--bad)">Could not load live streams.</div>';
    }
  }

  /* ---------- Wire Controls & Boot ---------- */
  $id("lvGoLiveOpen").onclick = () => {
    if (!token) { location.href = "/login"; return; }
    $id("lvSetupCard").classList.toggle("hidden");
  };
  $id("lvSetupClose").onclick = () => $id("lvSetupCard").classList.add("hidden");
  $id("lvStartBtn").onclick = startHosting;
  $id("lvLeaveBtn").onclick = leaveStream;
  $id("lvRefreshBtn").onclick = loadDirectory;
  $id("lvPipBtn").onclick = openPipChat;
  $id("lvFsBtn").onclick = toggleFullscreen;
  $id("lvFsChatHideBtn").onclick = () => fsChatEl?.classList.add("fs-collapsed");
  $id("lvFsChatToggleBtn").onclick = () => {
    fsChatEl?.classList.toggle("fs-collapsed");
    if (fsChatMsgsEl) fsChatMsgsEl.scrollTop = fsChatMsgsEl.scrollHeight;
  };
  $id("lvReconnectBtn").onclick = () => {
    if (mode !== "viewer" || !activeStream) return;
    showWaitingOverlay(true, "Refreshing video…");
    resetViewerPeer();
    wsSend({ type: "request_offer", streamId: activeStream.id });
    scheduleViewerVideoCheck();
  };
  $id("lvMuteBtn").onclick = () => {
    const vid = $id("lvVideo");
    vid.muted = !vid.muted;
    $id("lvMuteBtn").innerHTML = `<span class="ms" style="font-size:17px">${vid.muted ? "volume_off" : "volume_up"}</span>${vid.muted ? "Unmute" : "Mute"}`;
  };
  stkBtnEl.onclick = toggleStickerPop;
  emojiBarEl.onclick = e => {
    const b = e.target.closest("button");
    if (!b || !chatInEl) return;
    chatInEl.value += b.textContent;
    chatInEl.focus();
  };
  chatFormEl.onsubmit = e => {
    e.preventDefault();
    const txt = (chatInEl.value || "").trim();
    if (!txt) return;
    chatInEl.value = "";
    sendChat(txt);
  };
  fsChatFormEl.onsubmit = e => {
    e.preventDefault();
    const txt = (fsChatInEl.value || "").trim();
    if (!txt) return;
    fsChatInEl.value = "";
    sendChat(txt);
  };

  (async function boot() {
    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.access_token) {
        token = data.session.access_token;
        me = data.session.user;
      }
    } catch {}
    await loadDirectory();
    if (location.hash.startsWith("#s=")) {
      const sid = decodeURIComponent(location.hash.slice(3)).trim();
      if (sid) watchStream(sid);
    } else if (location.hash.startsWith("#u=")) {
      const uname = decodeURIComponent(location.hash.slice(3)).trim().toLowerCase();
      try {
        const list = (await (await fetch("/api/live")).json())?.data || [];
        const match = list.find(s => String(s.username || "").toLowerCase() === uname);
        if (match) watchStream(match.id);
      } catch {}
    }
  })();
})();
