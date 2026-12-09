/* Web Tok Live Streams: Screen Share (WebRTC), Live Chat with Stickers & Emojis, Document Picture-in-Picture Chat */
(function () {
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $id = id => document.getElementById(id);

  let token = "", me = null, ws = null;
  let mode = "dir"; // "dir" | "host" | "viewer"
  let activeStream = null;
  let localStream = null;
  let viewerPc = null;
  const hostPeers = new Map(); // viewerId -> RTCPeerConnection
  let pipWindow = null;
  let stickersCache = null, lottieP = null;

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

  /* ---------- WebSocket ---------- */
  function connectWs() {
    if (ws && ws.readyState === 1) return Promise.resolve(ws);
    return new Promise((resolve, reject) => {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const q = token ? `?token=${encodeURIComponent(token)}` : "";
      ws = new WebSocket(`${proto}//${location.host}/ws/live${q}`);
      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new Error("Could not connect to Live server."));
      ws.onmessage = ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        handleWs(msg);
      };
      ws.onclose = () => { ws = null; };
    });
  }

  function wsSend(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function handleWs(msg) {
    if (msg.type === "live_started") {
      activeStream = msg.stream;
      mode = "host";
      showRoomUI();
    } else if (msg.type === "watch_ready") {
      activeStream = msg.stream;
      mode = "viewer";
      showRoomUI();
      $id("lvChatMsgs").innerHTML = "";
      (msg.chat || []).forEach(appendChat);
    } else if (msg.type === "viewer_joined" && mode === "host" && activeStream && localStream) {
      startHostPeer(msg.viewerId);
    } else if (msg.type === "viewer_left" && mode === "host") {
      const pc = hostPeers.get(msg.viewerId);
      if (pc) { try { pc.close(); } catch {} hostPeers.delete(msg.viewerId); }
    } else if (msg.type === "viewer_count" && activeStream && msg.streamId === activeStream.id) {
      $id("lvViewers").textContent = msg.count;
      $id("lvPipCount").textContent = `${msg.count} watching`;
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

  /* ---------- WebRTC Screen Share (Host -> Viewers) ---------- */
  function startHostPeer(viewerId) {
    const old = hostPeers.get(viewerId);
    if (old) { try { old.close(); } catch {} }
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    hostPeers.set(viewerId, pc);
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    pc.onicecandidate = ev => {
      if (ev.candidate) wsSend({ type: "rtc_signal", streamId: activeStream.id, to: viewerId, data: { candidate: ev.candidate } });
    };
    pc.createOffer().then(o => pc.setLocalDescription(o).then(() => {
      wsSend({ type: "rtc_signal", streamId: activeStream.id, to: viewerId, data: { sdp: pc.localDescription } });
    })).catch(() => {});
  }

  async function handleRtc(from, data) {
    try {
      if (mode === "host") {
        const pc = hostPeers.get(from);
        if (!pc) return;
        if (data.sdp) await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        else if (data.candidate) await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } else if (mode === "viewer") {
        if (!viewerPc) {
          viewerPc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
          viewerPc.ontrack = ev => {
            const vid = $id("lvVideo");
            vid.srcObject = ev.streams[0];
            vid.play().catch(() => {});
          };
          viewerPc.onicecandidate = ev => {
            if (ev.candidate) wsSend({ type: "rtc_signal", streamId: activeStream.id, data: { candidate: ev.candidate } });
          };
        }
        if (data.sdp) {
          await viewerPc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          if (data.sdp.type === "offer") {
            const ans = await viewerPc.createAnswer();
            await viewerPc.setLocalDescription(ans);
            wsSend({ type: "rtc_signal", streamId: activeStream.id, data: { sdp: viewerPc.localDescription } });
          }
        } else if (data.candidate) {
          await viewerPc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      }
    } catch {}
  }

  /* ---------- Start / Watch / Leave ---------- */
  async function startHosting() {
    if (!token) { location.href = "/login"; return; }
    const title = ($id("lvTitleIn").value || "").trim() || `${me?.user_metadata?.display_name || "Web Tok"}'s Live`;
    const wantMic = $id("lvIncludeMic").checked;
    try {
      const dispStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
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

      await connectWs();
      wsSend({ type: "go_live", title });
      $id("lvSetupCard").classList.add("hidden");
    } catch (e) {
      if (e && e.name !== "NotAllowedError") alert("Could not start screen share: " + e.message);
    }
  }

  async function watchStream(streamId) {
    try {
      await connectWs();
      wsSend({ type: "watch_live", streamId });
    } catch (e) { alert(e.message); }
  }

  function leaveStream() {
    if (pipWindow && !pipWindow.closed) { try { pipWindow.close(); } catch {} }
    pipWindow = null;
    if (mode === "host") wsSend({ type: "end_live" });
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    for (const pc of hostPeers.values()) { try { pc.close(); } catch {} }
    hostPeers.clear();
    if (viewerPc) { try { viewerPc.close(); } catch {} viewerPc = null; }
    const vid = $id("lvVideo");
    if (vid) vid.srcObject = null;
    activeStream = null;
    mode = "dir";
    $id("lvRoomSec").classList.add("hidden");
    $id("lvDirSec").classList.remove("hidden");
    loadDirectory();
  }

  function showRoomUI() {
    $id("lvDirSec").classList.add("hidden");
    $id("lvSetupCard").classList.add("hidden");
    $id("lvRoomSec").classList.remove("hidden");
    $id("lvRoomTitle").textContent = activeStream.title || "Live Stream";
    $id("lvHostTag").textContent = "@" + (activeStream.username || "host");
    $id("lvViewers").textContent = activeStream.viewer_count || 0;
    $id("lvPipCount").textContent = `${activeStream.viewer_count || 0} watching`;
    $id("lvLeaveBtn").textContent = mode === "host" ? "End Live" : "Leave";
    const mBtn = $id("lvMuteBtn");
    mBtn.classList.toggle("hidden", mode === "host");
  }

  /* ---------- Live Chat + Stickers + Emojis ---------- */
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

  function appendChat(m) {
    const box = $id("lvChatMsgs");
    if (!box) return;
    const div = document.createElement("div");
    div.className = "lv-cm";
    div.innerHTML = `${m.is_host ? '<span class="host-tag">HOST</span>' : ""}<b>${esc(m.display_name || m.username)}</b><span>${renderChatBody(m.body)}</span>`;
    box.appendChild(div);
    div.querySelectorAll("[data-lottie]").forEach(el => {
      ensureLottie().then(l => l.loadAnimation({ container: el, renderer: "svg", loop: true, autoplay: true, path: el.dataset.lottie })).catch(() => {});
    });
    box.scrollTop = box.scrollHeight;
  }

  function sendChat(body) {
    if (!activeStream || !body.trim()) return;
    if (!token) { location.href = "/login"; return; }
    wsSend({ type: "live_chat", streamId: activeStream.id, body: body.trim() });
  }

  async function toggleStickerPop() {
    const pop = $id("lvStkPop");
    if (!pop.classList.contains("hidden")) { pop.classList.add("hidden"); return; }
    pop.classList.remove("hidden");
    if (!stickersCache) {
      pop.innerHTML = '<div style="grid-column:span 5;padding:10px;color:var(--muted);text-align:center">Loading…</div>';
      try { stickersCache = await (await fetch("/api/stickers")).json(); } catch { stickersCache = []; }
    }
    pop.innerHTML = "";
    (stickersCache || []).forEach(it => {
      const b = document.createElement("button");
      b.type = "button";
      if (it && typeof it === "object" && it.url) {
        b.innerHTML = `<img src="${esc(it.url)}" alt="sticker">`;
        b.onclick = () => { pop.classList.add("hidden"); sendChat(`[sticker_url:${it.url}]`); };
      } else {
        const f = String(it), url = `/stickers/${encodeURIComponent(f)}`;
        if (/\.json$/i.test(f)) {
          const box = document.createElement("div"); box.style.cssText = "width:100%;height:100%"; b.appendChild(box);
          ensureLottie().then(l => l.loadAnimation({ container: box, renderer: "svg", loop: true, autoplay: true, path: url })).catch(() => {});
        } else {
          b.innerHTML = `<img src="${esc(url)}" alt="sticker">`;
        }
        b.onclick = () => { pop.classList.add("hidden"); sendChat(`[sticker:${f}]`); };
      }
      pop.appendChild(b);
    });
  }

  /* ---------- Document Picture-in-Picture Floating Chat ---------- */
  async function openPipChat() {
    const chatBox = $id("lvChatBox");
    const slot = $id("lvChatSlot");
    if (!chatBox || !slot) return;

    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      return;
    }

    if ("documentPictureInPicture" in window) {
      try {
        pipWindow = await window.documentPictureInPicture.requestWindow({ width: 360, height: 520 });
        // Copy stylesheets & theme variables so the floating chat matches Web Tok M3!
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
        chatBox.style.height = "100vh";
        chatBox.style.maxHeight = "100vh";
        chatBox.style.borderRadius = "0";
        pipWindow.document.body.appendChild(chatBox);
        pipWindow.addEventListener("pagehide", () => {
          chatBox.style.height = "";
          chatBox.style.maxHeight = "";
          chatBox.style.borderRadius = "";
          slot.appendChild(chatBox);
          pipWindow = null;
        });
        return;
      } catch (e) {
        console.warn("Document PiP error:", e);
      }
    }

    // Fallback: standard video Picture-in-Picture if Document PiP is unavailable
    const vid = $id("lvVideo");
    if (vid && document.pictureInPictureEnabled && vid.readyState >= 1) {
      try { await vid.requestPictureInPicture(); return; } catch {}
    }
    if (window.wtAlert) wtAlert({ title: "Picture-in-Picture", message: "Use Chrome or Edge desktop for floating always-on-top Live Chat Picture-in-Picture." });
  }

  /* ---------- Directory ---------- */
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
        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px">
            <div class="lv-av" ${av}>${s.avatar_url ? "" : init}</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:800;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.title)}</div>
              <div style="font-size:12.5px;color:var(--muted)">@${esc(s.username)}</div>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="lv-badge"><span class="lv-dot"></span>LIVE · ${s.viewer_count}</span>
            <button type="button" class="btn sm primary">Watch</button>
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
  $id("lvMuteBtn").onclick = () => {
    const vid = $id("lvVideo");
    vid.muted = !vid.muted;
    $id("lvMuteBtn").innerHTML = `<span class="ms" style="font-size:17px">${vid.muted ? "volume_off" : "volume_up"}</span>${vid.muted ? "Unmute" : "Mute"}`;
  };
  $id("lvStkBtn").onclick = toggleStickerPop;
  $id("lvEmojiBar").onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    const inp = $id("lvChatIn");
    inp.value += b.textContent;
    inp.focus();
  };
  $id("lvChatForm").onsubmit = e => {
    e.preventDefault();
    const inp = $id("lvChatIn");
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = "";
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
