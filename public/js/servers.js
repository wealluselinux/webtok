/* Web Tok Servers — Discord-style servers, text & voice channels, roles & permissions, custom emojis, Web Tok stickers */
(function () {
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $id = id => document.getElementById(id);

  const PERM_DEFS = [
    ["co_owner", "Co-Owner", "Full admin access (everything except deleting the server)"],
    ["manage_channels", "Manage Channels", "Create and delete text & voice channels"],
    ["manage_roles", "Manage Roles", "Create, edit, delete, and assign roles"],
    ["moderate", "Moderator", "Delete messages, mute members, and kick members"],
    ["manage_emojis", "Manage Custom Emojis", "Upload and delete custom server emojis"],
    ["send_messages", "Send Messages", "Chat in text channels"],
    ["connect_voice", "Connect to Voice", "Join and talk in voice channels"],
    ["muted", "Muted", "Blocks sending messages and speaking in voice"]
  ];

  const ROLE_PRESETS = {
    "Co-Owner": { color: "#f59e0b", position: 90, permissions: { co_owner: true, manage_channels: true, manage_roles: true, moderate: true, manage_emojis: true, send_messages: true, connect_voice: true, muted: false } },
    "Moderator": { color: "#4ade80", position: 50, permissions: { moderate: true, manage_channels: true, manage_emojis: true, send_messages: true, connect_voice: true } },
    "Emoji Creator": { color: "#f472b6", position: 30, permissions: { manage_emojis: true, send_messages: true, connect_voice: true } },
    "Muted": { color: "#9ca3af", position: 1, permissions: { muted: true } }
  };

  let token = "", me = null;
  let servers = [];
  let activeServerId = null;
  let state = null; // { server, channels, roles, members, emojis, myPerms, voice }
  let activeChannelId = null;
  let messages = [];
  let ws = null, wsTimer = null;
  let stickersCache = null, lottieLoading = null;

  // WebRTC Voice state
  let voiceChannelId = null, voiceServerId = null, voiceMuted = false, voiceDeafened = false, voiceForcedMute = false;
  let localStream = null;
  const peers = new Map(); // peerUid -> { pc, audioEl }

  async function api(path, opts = {}) {
    const headers = { ...(opts.headers || {}), Authorization: "Bearer " + token };
    if (opts.body && typeof opts.body === "object" && !(opts.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    const r = await fetch(path, { ...opts, headers });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error?.message || `Request failed (${r.status})`);
    return j.data;
  }

  async function uploadServerImage(file, prefix = "srv") {
    const ct = file.type || "image/png";
    const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const p = `${me.id}/${prefix}-${Date.now()}.${ext}`;
    const preRes = await fetch("/api/storage/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ bucket: "avatars", path: p, contentType: ct })
    });
    const pre = await preRes.json().catch(() => ({}));
    if (!preRes.ok || pre.error || !pre.uploadUrl) {
      throw new Error(pre.error?.message || "Could not start image upload.");
    }
    const putHeaders = { "Content-Type": ct };
    if (pre.provider === "gdrive") putHeaders.Authorization = "Bearer " + token;
    const up = await fetch(pre.uploadUrl, { method: "PUT", headers: putHeaders, body: file });
    if (!up.ok) throw new Error("Image upload failed.");
    if (pre.provider === "gdrive") {
      const j = await up.json().catch(() => ({}));
      if (!j?.data?.publicUrl) throw new Error("Google Drive upload failed.");
      return j.data.publicUrl;
    }
    return pre.publicUrl;
  }

  function ensureLottie() {
    if (window.lottie) return Promise.resolve(window.lottie);
    if (lottieLoading) return lottieLoading;
    lottieLoading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/lottie-web@5.12.2/build/player/lottie.min.js";
      s.onload = () => resolve(window.lottie);
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return lottieLoading;
  }

  /* ---------- WebSocket & WebRTC Voice ---------- */
  function connectWs() {
    if (!token) return;
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}/ws/servers?token=${encodeURIComponent(token)}`);
    ws.onopen = () => {
      if (activeServerId) wsSend({ type: "subscribe", serverId: activeServerId });
    };
    ws.onmessage = ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === "message" && msg.serverId === activeServerId && msg.channelId === activeChannelId) {
        if (!messages.some(m => m.id === msg.message.id)) {
          messages.push(msg.message);
          renderMessages(true);
        }
      } else if (msg.type === "message_delete" && msg.serverId === activeServerId && msg.channelId === activeChannelId) {
        messages = messages.filter(m => m.id !== msg.messageId);
        renderMessages(false);
      } else if (msg.type === "voice_state" && state && msg.serverId === activeServerId) {
        state.voice = msg.voice || {};
        renderChannels();
      } else if (msg.type === "server_update" && msg.serverId === activeServerId) {
        loadServer(activeServerId, true);
      } else if (msg.type === "server_deleted" && msg.serverId === activeServerId) {
        if (voiceServerId === activeServerId) leaveVoiceChannel();
        activeServerId = null; state = null; activeChannelId = null;
        loadServerList();
      } else if (msg.type === "voice_joined") {
        voiceForcedMute = !!msg.forcedMute;
        if (voiceForcedMute) { voiceMuted = true; applyMicMute(); }
        updateVoiceBar();
        (msg.peers || []).forEach(pUid => createPeer(pUid, true));
      } else if (msg.type === "voice_peer_joined") {
        // Wait for offer from newcomer, or prepare peer
      } else if (msg.type === "voice_peer_left") {
        closePeer(msg.userId);
      } else if (msg.type === "rtc_signal" && msg.from && msg.data) {
        handleRtcSignal(msg.from, msg.data);
      } else if (msg.type === "voice_error" && msg.message) {
        if (window.wtAlert) wtAlert({ title: "Voice Channel", message: msg.message });
      }
    };
    ws.onclose = () => {
      clearTimeout(wsTimer);
      wsTimer = setTimeout(connectWs, 3000);
    };
  }

  function wsSend(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function applyMicMute() {
    if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = !voiceMuted; });
  }

  async function joinVoiceChannel(cid, chName) {
    if (!activeServerId) return;
    if (voiceChannelId === cid) return;
    await leaveVoiceChannel();
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      if (window.wtAlert) await wtAlert({ title: "Microphone Needed", message: "Allow microphone access in your browser to join voice channels." });
      return;
    }
    voiceChannelId = cid;
    voiceServerId = activeServerId;
    voiceMuted = !!(state?.myPerms?.muted);
    voiceForcedMute = voiceMuted;
    voiceDeafened = false;
    applyMicMute();
    $id("srvVoiceChName").textContent = chName || "Voice Channel";
    updateVoiceBar();
    wsSend({ type: "voice_join", serverId: activeServerId, channelId: cid });
  }

  async function leaveVoiceChannel() {
    if (voiceChannelId) wsSend({ type: "voice_leave" });
    voiceChannelId = null;
    voiceServerId = null;
    voiceForcedMute = false;
    for (const uid of [...peers.keys()]) closePeer(uid);
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    updateVoiceBar();
  }

  function createPeer(peerUid, initiator) {
    closePeer(peerUid);
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.muted = voiceDeafened;
    $id("srvAudioBin").appendChild(audioEl);
    peers.set(peerUid, { pc, audioEl });

    if (localStream) localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    pc.ontrack = ev => {
      audioEl.srcObject = ev.streams[0];
      audioEl.play().catch(() => {});
    };
    pc.onicecandidate = ev => {
      if (ev.candidate) wsSend({ type: "rtc_signal", to: peerUid, data: { candidate: ev.candidate } });
    };
    if (initiator) {
      pc.createOffer().then(o => pc.setLocalDescription(o).then(() => {
        wsSend({ type: "rtc_signal", to: peerUid, data: { sdp: pc.localDescription } });
      })).catch(() => {});
    }
    return pc;
  }

  async function handleRtcSignal(fromUid, data) {
    let rec = peers.get(fromUid);
    let pc = rec?.pc || createPeer(fromUid, false);
    try {
      if (data.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        if (data.sdp.type === "offer") {
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          wsSend({ type: "rtc_signal", to: fromUid, data: { sdp: pc.localDescription } });
        }
      } else if (data.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    } catch {}
  }

  function closePeer(peerUid) {
    const rec = peers.get(peerUid);
    if (!rec) return;
    try { rec.pc.close(); } catch {}
    try { rec.audioEl.remove(); } catch {}
    peers.delete(peerUid);
  }

  function updateVoiceBar() {
    const bar = $id("srvVoiceBar");
    if (!voiceChannelId) { bar.classList.add("hidden"); return; }
    bar.classList.remove("hidden");
    const mBtn = $id("srvVoiceMute");
    const dBtn = $id("srvVoiceDeafen");
    mBtn.classList.toggle("on", voiceMuted);
    mBtn.innerHTML = `<span class="ms" style="font-size:17px">${voiceMuted ? "mic_off" : "mic"}</span>${voiceMuted ? "Unmute" : "Mute"}`;
    dBtn.classList.toggle("on", voiceDeafened);
    dBtn.innerHTML = `<span class="ms" style="font-size:17px">${voiceDeafened ? "headset_off" : "headphones"}</span>${voiceDeafened ? "Undeafen" : "Deafen"}`;
  }

  /* ---------- Rendering: Server Rail, Channels, Chat, Members ---------- */
  function renderRail() {
    const rail = $id("srvRail");
    rail.innerHTML = "";
    servers.forEach(s => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "srv-icon-btn" + (s.id === activeServerId ? " act" : "") + (s.icon_url ? " has-img" : "");
      b.title = s.name;
      if (s.icon_url) b.innerHTML = `<img src="${esc(s.icon_url)}" alt="${esc(s.name)}">`;
      else if (s.icon_emoji) b.textContent = s.icon_emoji;
      else b.textContent = (s.name || "S").slice(0, 2).toUpperCase();
      b.onclick = () => loadServer(s.id);
      rail.appendChild(b);
    });
    const sep = document.createElement("div");
    sep.className = "srv-rail-sep";
    rail.appendChild(sep);

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "srv-icon-btn action";
    addBtn.title = "Create Server";
    addBtn.innerHTML = '<span class="ms">add</span>';
    addBtn.onclick = openCreateServerModal;
    rail.appendChild(addBtn);

    const joinBtn = document.createElement("button");
    joinBtn.type = "button";
    joinBtn.className = "srv-icon-btn action";
    joinBtn.title = "Join Server with Invite Code";
    joinBtn.innerHTML = '<span class="ms">login</span>';
    joinBtn.onclick = openJoinServerModal;
    rail.appendChild(joinBtn);
  }

  function renderChannels() {
    const box = $id("srvChList");
    if (!state) {
      $id("srvTitle").textContent = "Web Tok Servers";
      box.innerHTML = '<div style="padding:14px 8px;font-size:13px;color:var(--muted)">Select or create a server to see channels.</div>';
      return;
    }
    $id("srvTitle").textContent = state.server.name;
    const canManage = !!state.myPerms?.manage_channels;
    const textChs = state.channels.filter(c => c.type !== "voice");
    const voiceChs = state.channels.filter(c => c.type === "voice");

    box.innerHTML = "";
    const addSec = (label, type) => {
      const h = document.createElement("div");
      h.className = "srv-sec-head";
      h.innerHTML = `<span>${label}</span>${canManage ? `<button type="button" class="srv-mini-btn" title="Add ${type} channel" style="width:22px;height:22px"><span class="ms" style="font-size:17px">add</span></button>` : ""}`;
      if (canManage) h.querySelector("button").onclick = () => openCreateChannelModal(type);
      box.appendChild(h);
    };

    addSec("Text Channels", "text");
    textChs.forEach(c => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "srv-ch" + (c.id === activeChannelId ? " act" : "");
      b.innerHTML = `<span class="ms">tag</span><span class="srv-ch-name">${esc(c.name)}</span>${canManage && textChs.length > 1 ? '<span class="srv-ch-del" title="Delete channel"><span class="ms" style="font-size:16px">delete</span></span>' : ""}`;
      b.onclick = e => {
        if (e.target.closest(".srv-ch-del")) { e.stopPropagation(); deleteChannel(c); return; }
        selectChannel(c.id);
      };
      box.appendChild(b);
    });

    addSec("Voice Channels", "voice");
    voiceChs.forEach(c => {
      const isConn = voiceChannelId === c.id;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "srv-ch" + (isConn ? " act" : "");
      b.innerHTML = `<span class="ms" style="${isConn ? "color:#4ade80" : ""}">volume_up</span><span class="srv-ch-name">${esc(c.name)}</span>${canManage ? '<span class="srv-ch-del" title="Delete channel"><span class="ms" style="font-size:16px">delete</span></span>' : ""}`;
      b.onclick = e => {
        if (e.target.closest(".srv-ch-del")) { e.stopPropagation(); deleteChannel(c); return; }
        joinVoiceChannel(c.id, c.name);
      };
      box.appendChild(b);

      const vcList = (state.voice && state.voice[c.id]) || [];
      if (vcList.length) {
        const ul = document.createElement("div");
        ul.className = "srv-vc-users";
        vcList.forEach(u => {
          const row = document.createElement("div");
          row.className = "srv-vc-user";
          const avStyle = u.avatar_url ? `style="background-image:url(${esc(u.avatar_url)})"` : "";
          row.innerHTML = `<div class="srv-vc-av ${u.muted ? "muted" : ""}" ${avStyle}>${u.avatar_url ? "" : esc((u.display_name || "U")[0].toUpperCase())}</div>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.display_name)}</span>
            ${u.muted ? '<span class="ms" style="font-size:15px;color:var(--muted)">mic_off</span>' : ""}`;
          ul.appendChild(row);
        });
        box.appendChild(ul);
      }
    });

    if (canManage) {
      const addChBtn = document.createElement("button");
      addChBtn.type = "button";
      addChBtn.className = "srv-ch";
      addChBtn.style.cssText = "margin-top:10px;background:var(--card);color:var(--primary);justify-content:center;font-size:13px";
      addChBtn.innerHTML = '<span class="ms" style="font-size:18px">add</span><span>Create Channel</span>';
      addChBtn.onclick = () => openCreateChannelModal("text");
      box.appendChild(addChBtn);
    }
  }

  function renderMessageContent(body) {
    const raw = String(body || "").trim();
    // Web Tok sticker_url or built-in sticker
    const su = /^\[sticker_url:(https?:\/\/[^\]]+|\/(?!\/)[^\]]+)\]$/.exec(raw);
    if (su) return `<img class="srv-chat-sticker" src="${esc(su[1])}" alt="sticker" loading="lazy">`;
    const sbMatch = /^\[sticker:([^\]]+)\]$/.exec(raw);
    if (sbMatch) {
      const f = sbMatch[1];
      const url = f.startsWith("/") ? f : `/stickers/${encodeURIComponent(f)}`;
      if (/\.json$/i.test(f)) return `<div class="srv-chat-lottie" data-lottie="${esc(url)}"></div>`;
      return `<img class="srv-chat-sticker" src="${esc(url)}" alt="sticker" loading="lazy">`;
    }

    const emojiMap = Object.fromEntries((state?.emojis || []).map(e => [e.name.toLowerCase(), e.image_url]));
    const onlyEmojis = /^(?::[a-z0-9_]{2,28}:\s*)+$/i.test(raw) && raw.match(/:[a-z0-9_]{2,28}:/gi)?.every(tok => emojiMap[tok.slice(1, -1).toLowerCase()]);
    const cls = onlyEmojis ? "srv-inline-emoji jumbo" : "srv-inline-emoji";
    return esc(raw).replace(/:([a-z0-9_]{2,28}):/gi, (full, name) => {
      const url = emojiMap[name.toLowerCase()];
      return url ? `<img class="${cls}" src="${esc(url)}" alt=":${esc(name)}:" title=":${esc(name)}:">` : full;
    });
  }

  function renderMessages(scrollBottom) {
    const box = $id("srvMsgs");
    const ch = state?.channels?.find(c => c.id === activeChannelId);
    if (!state || !ch) return;

    $id("srvChatIcon").textContent = "tag";
    $id("srvChatName").textContent = ch.name;
    $id("srvChatTopic").textContent = ch.topic || "";
    const editChBtn = $id("srvEditChBtn");
    if (editChBtn) editChBtn.classList.toggle("hidden", !state.myPerms?.manage_channels);

    const mutedNow = !!state.myPerms?.muted || !state.myPerms?.send_messages;
    const inp = $id("srvInput");
    inp.disabled = mutedNow;
    inp.placeholder = mutedNow ? "You are muted in this server." : `Message #${ch.name}…`;
    $id("srvEmojiBtn").disabled = mutedNow;
    $id("srvStickerBtn").disabled = mutedNow;
    $id("srvSendBtn").disabled = mutedNow;

    if (!messages.length) {
      box.innerHTML = `<div class="srv-empty"><span class="ms" style="font-size:44px;color:var(--primary)">tag</span><h3>Welcome to #${esc(ch.name)}!</h3><p>${esc(ch.topic || "Start the conversation with a message, custom emoji, or Web Tok sticker.")}</p></div>`;
      return;
    }

    const memMap = Object.fromEntries((state.members || []).map(m => [m.user_id, m]));
    const canMod = !!state.myPerms?.moderate;
    box.innerHTML = "";
    messages.forEach(m => {
      const mem = memMap[m.user_id];
      const nameColor = mem?.top_role?.color || (mem?.is_owner ? "#f59e0b" : "var(--text)");
      const roleTag = mem?.is_owner ? "Owner" : (mem?.top_role?.name || "");
      const avStyle = m.avatar_url ? `style="background-image:url(${esc(m.avatar_url)})"` : "";
      const timeStr = new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      const canDel = m.user_id === me.id || canMod;

      const row = document.createElement("div");
      row.className = "srv-msg";
      row.innerHTML = `
        <div class="srv-msg-av" ${avStyle}>${m.avatar_url ? "" : esc((m.display_name || "U")[0].toUpperCase())}</div>
        <div class="srv-msg-body">
          <div class="srv-msg-head">
            <span class="srv-msg-author" style="color:${esc(nameColor)}">${esc(m.display_name || m.username)}</span>
            ${roleTag ? `<span class="srv-role-pill" style="border:1px solid ${esc(nameColor)}44;color:${esc(nameColor)}">${esc(roleTag)}</span>` : ""}
            <span class="srv-msg-time">${esc(timeStr)}</span>
          </div>
          <div class="srv-msg-text">${renderMessageContent(m.body)}</div>
        </div>
        ${canDel ? '<button type="button" class="srv-msg-del" title="Delete message"><span class="ms" style="font-size:17px">delete</span></button>' : ""}`;
      row.querySelector(".srv-msg-av").onclick = () => openMemberCard(m.user_id);
      row.querySelector(".srv-msg-author").onclick = () => openMemberCard(m.user_id);
      const delBtn = row.querySelector(".srv-msg-del");
      if (delBtn) delBtn.onclick = () => deleteMessage(m.id);
      box.appendChild(row);
    });

    box.querySelectorAll(".srv-chat-lottie[data-lottie]").forEach(el => {
      ensureLottie().then(l => l.loadAnimation({ container: el, renderer: "svg", loop: true, autoplay: true, path: el.dataset.lottie })).catch(() => {});
    });
    if (scrollBottom) box.scrollTop = box.scrollHeight;
  }

  function renderMembers() {
    const box = $id("srvMembers");
    if (!state) { box.innerHTML = ""; return; }
    box.innerHTML = "";

    const groups = [];
    const owner = state.members.filter(m => m.is_owner);
    if (owner.length) groups.push({ label: `Owner — ${owner.length}`, list: owner });

    const placed = new Set(owner.map(m => m.user_id));
    for (const r of state.roles) {
      const list = state.members.filter(m => !placed.has(m.user_id) && m.top_role && m.top_role.id === r.id);
      if (list.length) {
        list.forEach(m => placed.add(m.user_id));
        groups.push({ label: `${r.name} — ${list.length}`, list });
      }
    }
    const rest = state.members.filter(m => !placed.has(m.user_id));
    if (rest.length) groups.push({ label: `Members — ${rest.length}`, list: rest });

    groups.forEach(g => {
      const h = document.createElement("div");
      h.className = "srv-mem-group";
      h.textContent = g.label;
      box.appendChild(h);
      g.list.forEach(m => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "srv-mem-row";
        const avStyle = m.avatar_url ? `style="background-image:url(${esc(m.avatar_url)})"` : "";
        const color = m.top_role?.color || (m.is_owner ? "#f59e0b" : "var(--text)");
        b.innerHTML = `
          <div class="srv-mem-av" ${avStyle}>${m.avatar_url ? "" : esc((m.display_name || "U")[0].toUpperCase())}</div>
          <div class="srv-mem-meta">
            <div class="srv-mem-name" style="color:${esc(color)}">${esc(m.display_name)}${m.is_owner ? ' <span class="ms fill" style="font-size:14px;color:#f59e0b" title="Server Owner">crown</span>' : ""}</div>
            <div class="srv-mem-sub">@${esc(m.username)}</div>
          </div>`;
        b.onclick = () => openMemberCard(m.user_id);
        box.appendChild(b);
      });
    });
  }

  /* ---------- Profile-Banner Member Popout ---------- */
  function openMemberCard(uid) {
    if (!state) return;
    const m = state.members.find(x => x.user_id === uid);
    if (!m) return;
    const dlg = $id("srvProfModal");
    const theme = m.theme || {};
    const accent = theme.color || m.top_role?.color || "var(--primary)";
    let bannerStyle = `background:linear-gradient(135deg, ${esc(accent)}, var(--card))`;
    if (theme.wallpaper) {
      bannerStyle = /^(\/|https?:\/\/)/i.test(theme.wallpaper)
        ? `background-image:url(${esc(theme.wallpaper)});background-size:cover;background-position:center`
        : `background:${esc(theme.wallpaper)}`;
    }
    const avStyle = m.avatar_url ? `style="background-image:url(${esc(m.avatar_url)})"` : "";
    const memberRoles = state.roles.filter(r => m.role_ids.includes(r.id));
    const canEditRoles = (state.myPerms?.manage_roles || state.myPerms?.moderate) && (!m.is_owner || state.myPerms?.isOwner);
    const canKick = state.myPerms?.moderate && !m.is_owner && m.user_id !== me.id;

    dlg.innerHTML = `
      <div class="srv-prof-banner" style="${bannerStyle}">
        <button type="button" class="srv-mini-btn" style="position:absolute;top:10px;right:10px;background:rgba(0,0,0,.45);color:#fff" onclick="document.getElementById('srvProfModal').close()"><span class="ms" style="font-size:18px">close</span></button>
        <div class="srv-prof-av" ${avStyle}>${m.avatar_url ? "" : esc((m.display_name || "U")[0].toUpperCase())}</div>
      </div>
      <div class="srv-prof-body">
        <div>
          <div style="font-size:19px;font-weight:800;display:flex;align-items:center;gap:6px">${esc(m.display_name)}${m.is_owner ? '<span class="srv-role-pill" style="color:#f59e0b;border:1px solid #f59e0b55">Owner</span>' : ""}</div>
          <div style="font-size:13px;color:var(--muted)">@${esc(m.username)}</div>
        </div>
        ${m.bio ? `<div style="font-size:13.5px;background:var(--surface);padding:10px 12px;border-radius:14px;white-space:pre-line">${esc(m.bio)}</div>` : ""}
        <div>
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted);margin-bottom:6px">Roles</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${memberRoles.length ? memberRoles.map(r => `<span class="srv-role-pill" style="border:1px solid ${esc(r.color)};color:${esc(r.color)}">${esc(r.name)}</span>`).join("") : '<span style="font-size:12.5px;color:var(--muted)">No special roles</span>'}
          </div>
        </div>
        ${canEditRoles && state.roles.length ? `
          <div style="border-top:1px solid var(--surface);padding-top:10px">
            <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted);margin-bottom:6px">Assign Roles</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px" id="profRoleChecks">
              ${state.roles.map(r => `<label style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;background:var(--surface);font-size:12px;font-weight:700;cursor:pointer;color:${esc(r.color)}"><input type="checkbox" value="${esc(r.id)}" ${m.role_ids.includes(r.id) ? "checked" : ""} style="accent-color:${esc(r.color)}">${esc(r.name)}</label>`).join("")}
            </div>
            <button type="button" class="btn sm primary" id="profSaveRoles" style="margin-top:8px">Save Roles</button>
          </div>` : ""}
        <div style="display:flex;gap:8px;justify-content:space-between;margin-top:4px">
          <a class="btn sm tonal" href="/profile?u=${encodeURIComponent(m.username)}">View Full Profile</a>
          ${canKick ? '<button type="button" class="btn sm" id="profKickBtn" style="background:var(--bad,#dc2626);color:#fff">Kick</button>' : ""}
        </div>
      </div>`;
    dlg.showModal();

    const saveBtn = dlg.querySelector("#profSaveRoles");
    if (saveBtn) {
      saveBtn.onclick = async () => {
        const ids = [...dlg.querySelectorAll("#profRoleChecks input:checked")].map(i => i.value);
        saveBtn.disabled = true;
        try {
          await api(`/api/servers/${encodeURIComponent(activeServerId)}/members/${encodeURIComponent(m.user_id)}/roles`, { method: "PUT", body: { roleIds: ids } });
          dlg.close();
          await loadServer(activeServerId, true);
        } catch (e) { alert(e.message); saveBtn.disabled = false; }
      };
    }
    const kickBtn = dlg.querySelector("#profKickBtn");
    if (kickBtn) {
      kickBtn.onclick = async () => {
        if (!confirm(`Kick @${m.username} from ${state.server.name}?`)) return;
        try {
          await api(`/api/servers/${encodeURIComponent(activeServerId)}/members/${encodeURIComponent(m.user_id)}`, { method: "DELETE" });
          dlg.close();
          await loadServer(activeServerId, true);
        } catch (e) { alert(e.message); }
      };
    }
  }

  /* ---------- Pickers (Custom Emojis & Web Tok Stickers) ---------- */
  function toggleEmojiPicker() {
    const pop = $id("srvEmojiPop");
    $id("srvStickerPop").classList.add("hidden");
    if (!pop.classList.contains("hidden")) { pop.classList.add("hidden"); return; }
    const emojis = state?.emojis || [];
    pop.innerHTML = `
      <div class="srv-pop-head">
        <span>Server Custom Emojis (${emojis.length})</span>
        ${state?.myPerms?.manage_emojis ? '<button type="button" class="btn sm primary" id="popAddEmoji">+ Add</button>' : ""}
      </div>
      <div class="srv-pop-grid" id="popEmojiGrid"></div>`;
    const grid = pop.querySelector("#popEmojiGrid");
    if (!emojis.length) {
      grid.innerHTML = '<div style="grid-column:span 5;padding:14px 4px;text-align:center;font-size:12.5px;color:var(--muted)">No custom emojis yet.</div>';
    } else {
      emojis.forEach(em => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "srv-pop-item";
        b.title = `:${em.name}:`;
        b.innerHTML = `<img src="${esc(em.image_url)}" alt=":${esc(em.name)}:">`;
        b.onclick = () => {
          const inp = $id("srvInput");
          inp.value = (inp.value ? inp.value + " " : "") + `:${em.name}: `;
          inp.focus();
          pop.classList.add("hidden");
        };
        grid.appendChild(b);
      });
    }
    const addBtn = pop.querySelector("#popAddEmoji");
    if (addBtn) addBtn.onclick = () => { pop.classList.add("hidden"); openServerSettingsModal("emojis"); };
    pop.classList.remove("hidden");
  }

  async function toggleStickerPicker() {
    const pop = $id("srvStickerPop");
    $id("srvEmojiPop").classList.add("hidden");
    if (!pop.classList.contains("hidden")) { pop.classList.add("hidden"); return; }
    pop.innerHTML = `<div class="srv-pop-head"><span>Web Tok Stickers</span></div><div class="srv-pop-grid" id="popStkGrid"><div style="grid-column:span 5;padding:12px;text-align:center;color:var(--muted)">Loading…</div></div>`;
    pop.classList.remove("hidden");
    try {
      if (!stickersCache) stickersCache = await (await fetch("/api/stickers")).json();
      const grid = pop.querySelector("#popStkGrid");
      grid.innerHTML = "";
      (stickersCache || []).forEach(item => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "srv-pop-item";
        if (item && typeof item === "object" && item.url) {
          b.innerHTML = `<img src="${esc(item.url)}" alt="${esc(item.name || "sticker")}" loading="lazy">`;
          b.onclick = () => { pop.classList.add("hidden"); sendMessage(`[sticker_url:${item.url}]`); };
        } else {
          const f = String(item);
          const url = `/stickers/${encodeURIComponent(f)}`;
          if (/\.json$/i.test(f)) {
            const box = document.createElement("div");
            box.style.cssText = "width:100%;height:100%";
            b.appendChild(box);
            ensureLottie().then(l => l.loadAnimation({ container: box, renderer: "svg", loop: true, autoplay: true, path: url })).catch(() => {});
          } else {
            b.innerHTML = `<img src="${esc(url)}" alt="sticker" loading="lazy">`;
          }
          b.onclick = () => { pop.classList.add("hidden"); sendMessage(`[sticker:${f}]`); };
        }
        grid.appendChild(b);
      });
      if (!grid.children.length) grid.innerHTML = '<div style="grid-column:span 5;padding:12px;text-align:center;color:var(--muted)">No stickers available yet.</div>';
    } catch {
      pop.querySelector("#popStkGrid").innerHTML = '<div style="grid-column:span 5;padding:12px;color:var(--bad)">Could not load stickers.</div>';
    }
  }

  /* ---------- Modals: Create Server, Join, Create Channel, Server Settings ---------- */
  function openCreateServerModal() {
    const dlg = $id("srvModal");
    let uploadedIconUrl = "";
    dlg.innerHTML = `<div class="srv-dlg-inner">
      <div class="srv-dlg-head"><h2>Create a Server</h2><button type="button" class="srv-mini-btn" onclick="document.getElementById('srvModal').close()"><span class="ms">close</span></button></div>
      <div class="srv-field"><label>Server Name</label><input type="text" id="csName" placeholder="e.g. Gaming Squad" maxlength="50"></div>
      <div class="srv-field"><label>Server Icon (upload an image or pick an emoji)</label>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <div id="csIconPrev" style="width:54px;height:54px;border-radius:18px;background:var(--surface);display:grid;place-items:center;font-size:24px;overflow:hidden;flex-shrink:0">🚀</div>
          <label class="btn sm tonal" style="cursor:pointer">Upload Icon<input type="file" id="csIconFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden></label>
          <input type="text" id="csEmoji" value="🚀" maxlength="8" style="width:76px;text-align:center" title="Or type an emoji">
        </div>
      </div>
      <div class="srv-field"><label>Description (optional)</label><textarea id="csDesc" rows="2" maxlength="200" placeholder="What is your server about?"></textarea></div>
      <div id="csErr" style="color:var(--bad,#ef4444);font-size:13px"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="btn sm" onclick="document.getElementById('srvModal').close()">Cancel</button>
        <button type="button" class="btn primary" id="csSubmit">Create Server</button>
      </div>
    </div>`;
    dlg.showModal();

    dlg.querySelector("#csEmoji").oninput = e => {
      uploadedIconUrl = "";
      dlg.querySelector("#csIconPrev").textContent = e.target.value || "S";
    };
    dlg.querySelector("#csIconFile").onchange = async e => {
      const f = e.target.files?.[0];
      if (!f) return;
      dlg.querySelector("#csErr").textContent = "Uploading icon…";
      try {
        uploadedIconUrl = await uploadServerImage(f, "srv-icon");
        dlg.querySelector("#csIconPrev").innerHTML = `<img src="${esc(uploadedIconUrl)}" style="width:100%;height:100%;object-fit:cover">`;
        dlg.querySelector("#csErr").textContent = "";
      } catch (err) { dlg.querySelector("#csErr").textContent = err.message; }
    };
    dlg.querySelector("#csSubmit").onclick = async () => {
      const name = dlg.querySelector("#csName").value.trim();
      const icon_emoji = uploadedIconUrl ? "" : dlg.querySelector("#csEmoji").value.trim();
      const description = dlg.querySelector("#csDesc").value.trim();
      if (name.length < 2) { dlg.querySelector("#csErr").textContent = "Enter a server name (2+ characters)."; return; }
      const btn = dlg.querySelector("#csSubmit");
      btn.disabled = true; btn.textContent = "Creating…";
      try {
        const created = await api("/api/servers", { method: "POST", body: { name, icon_url: uploadedIconUrl || null, icon_emoji: icon_emoji || null, description } });
        dlg.close();
        await loadServerList(created.id);
      } catch (err) {
        dlg.querySelector("#csErr").textContent = err.message;
        btn.disabled = false; btn.textContent = "Create Server";
      }
    };
  }

  function openJoinServerModal(prefillCode = "") {
    const dlg = $id("srvModal");
    dlg.innerHTML = `<div class="srv-dlg-inner">
      <div class="srv-dlg-head"><h2>Join a Server</h2><button type="button" class="srv-mini-btn" onclick="document.getElementById('srvModal').close()"><span class="ms">close</span></button></div>
      <div class="srv-field"><label>Invite Code</label><input type="text" id="jsCode" value="${esc(prefillCode)}" placeholder="e.g. A1B2C3D4" maxlength="24"></div>
      <div id="jsErr" style="color:var(--bad,#ef4444);font-size:13px"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="btn sm" onclick="document.getElementById('srvModal').close()">Cancel</button>
        <button type="button" class="btn primary" id="jsSubmit">Join Server</button>
      </div>
    </div>`;
    dlg.showModal();
    dlg.querySelector("#jsSubmit").onclick = async () => {
      const code = dlg.querySelector("#jsCode").value.trim();
      if (!code) { dlg.querySelector("#jsErr").textContent = "Enter an invite code."; return; }
      try {
        const srv = await api("/api/servers/join", { method: "POST", body: { code } });
        dlg.close();
        await loadServerList(srv.id);
      } catch (e) { dlg.querySelector("#jsErr").textContent = e.message; }
    };
  }

  function openCreateChannelModal(defaultType = "text") {
    const dlg = $id("srvModal");
    dlg.innerHTML = `<div class="srv-dlg-inner">
      <div class="srv-dlg-head"><h2>Create Channel</h2><button type="button" class="srv-mini-btn" onclick="document.getElementById('srvModal').close()"><span class="ms">close</span></button></div>
      <div class="srv-field"><label>Channel Type</label>
        <select id="ccType">
          <option value="text" ${defaultType === "text" ? "selected" : ""}># Text Channel</option>
          <option value="voice" ${defaultType === "voice" ? "selected" : ""}>🔊 Voice Channel</option>
        </select>
      </div>
      <div class="srv-field"><label>Channel Name</label><input type="text" id="ccName" placeholder="${defaultType === "voice" ? "e.g. Lounge" : "e.g. memes"}" maxlength="40"></div>
      <div class="srv-field"><label>Topic (optional)</label><input type="text" id="ccTopic" placeholder="What's this channel for?" maxlength="140"></div>
      <div id="ccErr" style="color:var(--bad,#ef4444);font-size:13px"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="btn sm" onclick="document.getElementById('srvModal').close()">Cancel</button>
        <button type="button" class="btn primary" id="ccSubmit">Create Channel</button>
      </div>
    </div>`;
    dlg.showModal();
    dlg.querySelector("#ccSubmit").onclick = async () => {
      const type = dlg.querySelector("#ccType").value;
      const name = dlg.querySelector("#ccName").value.trim();
      const topic = dlg.querySelector("#ccTopic").value.trim();
      try {
        const ch = await api(`/api/servers/${encodeURIComponent(activeServerId)}/channels`, { method: "POST", body: { type, name, topic } });
        dlg.close();
        await loadServer(activeServerId, true);
        if (ch.type === "text") selectChannel(ch.id);
      } catch (e) { dlg.querySelector("#ccErr").textContent = e.message; }
    };
  }

  function openServerSettingsModal(initialTab = "overview") {
    if (!state) return;
    const dlg = $id("srvModal");
    let tab = initialTab;

    function paint() {
      const p = state.myPerms || {};
      const inviteLink = `${location.origin}/servers#join=${encodeURIComponent(state.server.invite_code)}`;
      dlg.innerHTML = `<div class="srv-dlg-inner">
        <div class="srv-dlg-head"><h2>${esc(state.server.name)} · Settings</h2><button type="button" class="srv-mini-btn" onclick="document.getElementById('srvModal').close()"><span class="ms">close</span></button></div>
        <div class="srv-tabs">
          <button type="button" class="srv-tab ${tab === "overview" ? "on" : ""}" data-t="overview">Overview &amp; Invite</button>
          <button type="button" class="srv-tab ${tab === "roles" ? "on" : ""}" data-t="roles">Roles &amp; Permissions</button>
          <button type="button" class="srv-tab ${tab === "emojis" ? "on" : ""}" data-t="emojis">Custom Emojis (${state.emojis.length})</button>
          <button type="button" class="srv-tab ${tab === "members" ? "on" : ""}" data-t="members">Members (${state.members.length})</button>
        </div>
        <div id="setBody" style="display:flex;flex-direction:column;gap:12px"></div>
      </div>`;
      dlg.querySelectorAll(".srv-tab").forEach(b => b.onclick = () => { tab = b.dataset.t; paint(); });
      const body = dlg.querySelector("#setBody");

      if (tab === "overview") {
        let newIconUrl = state.server.icon_url || "";
        const canEdit = p.isOwner || p.co_owner;
        body.innerHTML = `
          <div style="background:var(--surface);padding:12px 14px;border-radius:16px;display:flex;flex-direction:column;gap:8px">
            <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:var(--muted)">Invite Friends</div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <code style="background:var(--bg);padding:6px 12px;border-radius:10px;font-size:14px;font-weight:700">${esc(state.server.invite_code)}</code>
              <button type="button" class="btn sm primary" id="ovCopyLink">Copy Invite Link</button>
              ${(p.isOwner || p.co_owner || p.moderate) ? '<button type="button" class="btn sm tonal" id="ovResetInv">New Code</button>' : ""}
            </div>
          </div>
          ${canEdit ? `
            <div class="srv-field"><label>Server Name</label><input type="text" id="ovName" value="${esc(state.server.name)}" maxlength="50"></div>
            <div class="srv-field"><label>Server Icon</label>
              <div style="display:flex;gap:10px;align-items:center">
                <div id="ovIconPrev" style="width:48px;height:48px;border-radius:16px;background:var(--surface);display:grid;place-items:center;font-size:22px;overflow:hidden">${newIconUrl ? `<img src="${esc(newIconUrl)}" style="width:100%;height:100%;object-fit:cover">` : esc(state.server.icon_emoji || state.server.name.slice(0, 2).toUpperCase())}</div>
                <label class="btn sm tonal" style="cursor:pointer">Upload New Icon<input type="file" id="ovIconFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden></label>
              </div>
            </div>
            <div class="srv-field"><label>Description</label><textarea id="ovDesc" rows="2" maxlength="200">${esc(state.server.description || "")}</textarea></div>
            <button type="button" class="btn primary" id="ovSave">Save Changes</button>
          ` : ""}
          <div style="border-top:1px solid var(--surface);padding-top:10px;display:flex;justify-content:flex-end">
            ${p.isOwner ? '<button type="button" class="btn sm" id="ovDelete" style="background:var(--bad,#dc2626);color:#fff">Delete Server</button>' : '<button type="button" class="btn sm" id="ovLeave" style="background:var(--bad,#dc2626);color:#fff">Leave Server</button>'}
          </div>`;
        body.querySelector("#ovCopyLink").onclick = async () => {
          try { await navigator.clipboard.writeText(inviteLink); body.querySelector("#ovCopyLink").textContent = "Copied!"; } catch { alert(inviteLink); }
        };
        const resetBtn = body.querySelector("#ovResetInv");
        if (resetBtn) resetBtn.onclick = async () => {
          const r = await api(`/api/servers/${encodeURIComponent(activeServerId)}/invite`, { method: "POST" });
          state.server.invite_code = r.invite_code;
          paint();
        };
        if (canEdit) {
          body.querySelector("#ovIconFile").onchange = async e => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              newIconUrl = await uploadServerImage(f, "srv-icon");
              body.querySelector("#ovIconPrev").innerHTML = `<img src="${esc(newIconUrl)}" style="width:100%;height:100%;object-fit:cover">`;
            } catch (err) { alert(err.message); }
          };
          body.querySelector("#ovSave").onclick = async () => {
            await api(`/api/servers/${encodeURIComponent(activeServerId)}`, {
              method: "PATCH",
              body: { name: body.querySelector("#ovName").value.trim(), icon_url: newIconUrl || null, description: body.querySelector("#ovDesc").value.trim() }
            });
            await loadServerList(activeServerId);
            paint();
          };
        }
        const delBtn = body.querySelector("#ovDelete");
        if (delBtn) delBtn.onclick = async () => {
          if (!confirm(`Permanently delete "${state.server.name}"?`)) return;
          await api(`/api/servers/${encodeURIComponent(activeServerId)}`, { method: "DELETE" });
          dlg.close();
          activeServerId = null; state = null;
          await loadServerList();
        };
        const leaveBtn = body.querySelector("#ovLeave");
        if (leaveBtn) leaveBtn.onclick = async () => {
          if (!confirm(`Leave "${state.server.name}"?`)) return;
          await api(`/api/servers/${encodeURIComponent(activeServerId)}/leave`, { method: "POST" });
          dlg.close();
          activeServerId = null; state = null;
          await loadServerList();
        };
      } else if (tab === "roles") {
        const canRoles = !!p.manage_roles;
        body.innerHTML = `
          ${canRoles ? `
            <div style="background:var(--card);padding:12px 14px;border-radius:18px;display:flex;flex-direction:column;gap:10px">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
                <b style="font-size:14px">Create New Role</b>
                <div style="display:flex;gap:4px;flex-wrap:wrap" id="rolePresets">
                  ${Object.keys(ROLE_PRESETS).map(k => `<button type="button" class="btn sm tonal" data-preset="${esc(k)}">${esc(k)}</button>`).join("")}
                </div>
              </div>
              <div style="display:flex;gap:8px;align-items:center">
                <input type="text" id="nrName" placeholder="Role name (e.g. Moderator, Co-Owner)" maxlength="32" style="flex:1;background:var(--bg);border:0;border-radius:12px;padding:9px 12px;color:var(--text);font:inherit">
                <input type="color" id="nrColor" value="#b4a5ff" style="width:42px;height:38px;border:0;border-radius:10px;background:transparent;cursor:pointer">
              </div>
              <div class="srv-perm-grid" id="nrPerms">
                ${PERM_DEFS.map(([k, lbl, desc]) => `<label class="srv-perm-item"><input type="checkbox" value="${k}" ${k === "send_messages" || k === "connect_voice" ? "checked" : ""}><div><b>${esc(lbl)}</b><div style="font-size:11px;color:var(--muted)">${esc(desc)}</div></div></label>`).join("")}
              </div>
              <button type="button" class="btn primary sm" id="nrCreate" style="align-self:flex-end">Create Role</button>
            </div>` : '<div style="font-size:13px;color:var(--muted)">Only the Owner or members with Manage Roles can edit roles.</div>'}
          <div style="display:flex;flex-direction:column;gap:8px" id="roleList"></div>`;

        if (canRoles) {
          body.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
            const pr = ROLE_PRESETS[b.dataset.preset];
            if (!pr) return;
            body.querySelector("#nrName").value = b.dataset.preset;
            body.querySelector("#nrColor").value = pr.color;
            body.querySelectorAll("#nrPerms input").forEach(cb => { cb.checked = !!pr.permissions[cb.value]; });
          });
          body.querySelector("#nrCreate").onclick = async () => {
            const name = body.querySelector("#nrName").value.trim();
            const color = body.querySelector("#nrColor").value;
            const permissions = {};
            body.querySelectorAll("#nrPerms input").forEach(cb => { permissions[cb.value] = cb.checked; });
            if (!name) return alert("Enter a role name.");
            try {
              await api(`/api/servers/${encodeURIComponent(activeServerId)}/roles`, { method: "POST", body: { name, color, permissions, position: permissions.co_owner ? 90 : permissions.moderate ? 50 : 10 } });
              await loadServer(activeServerId, true);
              paint();
            } catch (e) { alert(e.message); }
          };
        }

        const rList = body.querySelector("#roleList");
        state.roles.forEach(r => {
          const activePerms = PERM_DEFS.filter(([k]) => r.permissions?.[k]).map(([, l]) => l);
          const card = document.createElement("div");
          card.className = "srv-role-card";
          card.innerHTML = `
            <div>
              <div style="font-weight:800;color:${esc(r.color)}">${esc(r.name)}</div>
              <div style="font-size:12px;color:var(--muted)">${activePerms.length ? esc(activePerms.join(" · ")) : "Basic member"}</div>
            </div>
            ${canRoles ? '<button type="button" class="btn sm" style="background:var(--bad,#dc2626);color:#fff">Delete</button>' : ""}`;
          if (canRoles) {
            card.querySelector("button").onclick = async () => {
              if (!confirm(`Delete role "${r.name}"?`)) return;
              await api(`/api/servers/${encodeURIComponent(activeServerId)}/roles/${encodeURIComponent(r.id)}`, { method: "DELETE" });
              await loadServer(activeServerId, true);
              paint();
            };
          }
          rList.appendChild(card);
        });
      } else if (tab === "emojis") {
        const canEmojis = !!p.manage_emojis;
        body.innerHTML = `
          ${canEmojis ? `
            <div style="background:var(--card);padding:12px 14px;border-radius:18px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <input type="text" id="emName" placeholder="shortcode (e.g. pog)" maxlength="28" style="flex:1;min-width:140px;background:var(--bg);border:0;border-radius:12px;padding:9px 12px;color:var(--text);font:inherit">
              <label class="btn sm primary" style="cursor:pointer">Upload Emoji Image<input type="file" id="emFile" accept="image/png,image/webp,image/jpeg,image/gif" hidden></label>
              <span id="emHint" style="font-size:12px;color:var(--muted);width:100%">Use custom emojis in chat by typing <code>:shortcode:</code> or from the emoji picker.</span>
            </div>` : '<div style="font-size:13px;color:var(--muted)">Ask the server owner for the <b>Manage Custom Emojis</b> role permission to add custom emojis.</div>'}
          <div style="display:flex;flex-direction:column;gap:8px" id="emList"></div>`;

        if (canEmojis) {
          body.querySelector("#emFile").onchange = async e => {
            const f = e.target.files?.[0];
            if (!f) return;
            const rawName = body.querySelector("#emName").value.trim() || f.name.replace(/\.[^.]+$/, "");
            const clean = rawName.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 28);
            if (clean.length < 2) { alert("Emoji shortcode needs at least 2 letters/numbers."); return; }
            body.querySelector("#emHint").textContent = "Uploading custom emoji…";
            try {
              const image_url = await uploadServerImage(f, "emoji");
              await api(`/api/servers/${encodeURIComponent(activeServerId)}/emojis`, { method: "POST", body: { name: clean, image_url } });
              await loadServer(activeServerId, true);
              paint();
            } catch (err) {
              body.querySelector("#emHint").textContent = err.message;
            }
          };
        }

        const emList = body.querySelector("#emList");
        if (!state.emojis.length) {
          emList.innerHTML = '<div style="color:var(--muted);font-size:13px">No custom emojis in this server yet.</div>';
        } else {
          state.emojis.forEach(em => {
            const row = document.createElement("div");
            row.className = "srv-emoji-row";
            row.innerHTML = `
              <div style="display:flex;align-items:center;gap:10px">
                <img src="${esc(em.image_url)}" alt=":${esc(em.name)}:" style="width:36px;height:36px;object-fit:contain;border-radius:8px;background:var(--bg)">
                <b>:${esc(em.name)}:</b>
              </div>
              ${canEmojis ? '<button type="button" class="btn sm" style="background:var(--bad,#dc2626);color:#fff">Delete</button>' : ""}`;
            if (canEmojis) {
              row.querySelector("button").onclick = async () => {
                await api(`/api/servers/${encodeURIComponent(activeServerId)}/emojis/${encodeURIComponent(em.id)}`, { method: "DELETE" });
                await loadServer(activeServerId, true);
                paint();
              };
            }
            emList.appendChild(row);
          });
        }
      } else if (tab === "members") {
        body.innerHTML = '<div style="font-size:13px;color:var(--muted)">Click any member to view their Web Tok profile banner or assign roles.</div><div id="memAdminList" style="display:flex;flex-direction:column;gap:8px"></div>';
        const list = body.querySelector("#memAdminList");
        state.members.forEach(m => {
          const row = document.createElement("div");
          row.className = "srv-member-admin-row";
          row.innerHTML = `
            <div><b>${esc(m.display_name)}</b> <span style="font-size:12px;color:var(--muted)">@${esc(m.username)}</span>${m.is_owner ? ' <span class="srv-role-pill" style="color:#f59e0b">Owner</span>' : ""}</div>
            <button type="button" class="btn sm tonal">Manage</button>`;
          row.querySelector("button").onclick = () => { dlg.close(); openMemberCard(m.user_id); };
          list.appendChild(row);
        });
      }
    }

    paint();
    dlg.showModal();
  }

  /* ---------- Actions ---------- */
  async function deleteChannel(ch) {
    if (!confirm(`Delete channel "${ch.name}"?`)) return;
    try {
      await api(`/api/servers/${encodeURIComponent(activeServerId)}/channels/${encodeURIComponent(ch.id)}`, { method: "DELETE" });
      if (activeChannelId === ch.id) activeChannelId = null;
      await loadServer(activeServerId, true);
    } catch (e) { alert(e.message); }
  }

  async function sendMessage(text) {
    if (!activeServerId || !activeChannelId) return;
    const body = String(text || "").trim();
    if (!body) return;
    try {
      const msg = await api(`/api/servers/${encodeURIComponent(activeServerId)}/channels/${encodeURIComponent(activeChannelId)}/messages`, {
        method: "POST",
        body: { body }
      });
      if (!messages.some(m => m.id === msg.id)) {
        messages.push(msg);
        renderMessages(true);
      }
    } catch (e) { alert(e.message); }
  }

  async function deleteMessage(mid) {
    try {
      await api(`/api/servers/${encodeURIComponent(activeServerId)}/messages/${encodeURIComponent(mid)}`, { method: "DELETE" });
      messages = messages.filter(m => m.id !== mid);
      renderMessages(false);
    } catch (e) { alert(e.message); }
  }

  async function selectChannel(cid) {
    activeChannelId = cid;
    renderChannels();
    try {
      messages = await api(`/api/servers/${encodeURIComponent(activeServerId)}/channels/${encodeURIComponent(cid)}/messages`);
      renderMessages(true);
    } catch (e) {
      $id("srvMsgs").innerHTML = `<div class="srv-empty"><p style="color:var(--bad)">${esc(e.message)}</p></div>`;
    }
  }

  async function loadServer(sid, keepChannel = false) {
    activeServerId = sid;
    renderRail();
    try {
      state = await api(`/api/servers/${encodeURIComponent(sid)}`);
      wsSend({ type: "subscribe", serverId: sid });
      renderChannels();
      renderMembers();
      const textChs = state.channels.filter(c => c.type !== "voice");
      if (!keepChannel || !textChs.some(c => c.id === activeChannelId)) {
        if (textChs[0]) await selectChannel(textChs[0].id);
      } else {
        renderMessages(false);
      }
    } catch (e) {
      console.warn(e);
    }
  }

  async function loadServerList(selectId = null) {
    servers = await api("/api/servers");
    renderRail();
    const target = selectId || (servers.some(s => s.id === activeServerId) ? activeServerId : servers[0]?.id);
    if (target) await loadServer(target);
    else {
      state = null; activeServerId = null; activeChannelId = null;
      renderChannels();
      renderMembers();
    }
  }

  /* ---------- Wiring & Boot ---------- */
  $id("srvEmptyCreate").onclick = openCreateServerModal;
  $id("srvEmptyJoin").onclick = () => openJoinServerModal("");
  $id("srvSettingsBtn").onclick = () => state && openServerSettingsModal("overview");
  $id("srvHead").onclick = e => { if (!e.target.closest("button") && state) openServerSettingsModal("overview"); };
  async function openInviteFriendsModal() {
    if (!state) return;
    const dlg = $id("srvModal");
    const inviteLink = `${location.origin}/servers#join=${encodeURIComponent(state.server.invite_code)}`;
    dlg.innerHTML = `<div class="srv-dlg-inner">
      <div class="srv-dlg-head"><h2>Invite Friends to ${esc(state.server.name)}</h2><button type="button" class="srv-mini-btn" onclick="document.getElementById('srvModal').close()"><span class="ms">close</span></button></div>
      <div class="srv-field"><label>Optional message</label><input type="text" id="invNote" placeholder="Come hang out in our server!" maxlength="180"></div>
      <div id="invFriendsList" style="display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow-y:auto"><div style="color:var(--muted);font-size:13px;padding:10px">Loading your friends…</div></div>
      <div style="border-top:1px solid var(--surface);padding-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--muted)">Invite code: <b>${esc(state.server.invite_code)}</b></span>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn sm tonal" id="invCopyLink">Copy Invite Link</button>
          <button type="button" class="btn sm" onclick="document.getElementById('srvModal').close()">Done</button>
        </div>
      </div>
    </div>`;
    dlg.showModal();

    dlg.querySelector("#invCopyLink").onclick = async () => {
      try { await navigator.clipboard.writeText(inviteLink); dlg.querySelector("#invCopyLink").textContent = "Copied!"; } catch { alert(inviteLink); }
    };

    const listEl = dlg.querySelector("#invFriendsList");
    try {
      const [a, b] = await Promise.all([
        sb.from("follows").select("following_id").eq("follower_id", me.id),
        sb.from("follows").select("follower_id").eq("following_id", me.id)
      ]);
      const mine = new Set((a.data || []).map(r => r.following_id));
      const friendIds = (b.data || []).map(r => r.follower_id).filter(id => mine.has(id));
      const friends = friendIds.length
        ? (await sb.from("profiles").select("id,username,display_name,avatar_url").in("id", friendIds)).data || []
        : [];
      const memberSet = new Set((state.members || []).map(m => m.user_id));

      if (!friends.length) {
        listEl.innerHTML = '<div style="color:var(--muted);font-size:13px;padding:10px;text-align:center">No mutual friends yet — follow someone and have them follow you back, or share the invite link below!</div>';
        return;
      }

      listEl.innerHTML = "";
      friends.forEach(f => {
        const alreadyIn = memberSet.has(f.id);
        const avStyle = f.avatar_url ? `style="background-image:url(${esc(f.avatar_url)})"` : "";
        const row = document.createElement("div");
        row.className = "srv-member-admin-row";
        row.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;min-width:0">
            <div class="srv-mem-av" ${avStyle}>${f.avatar_url ? "" : esc((f.display_name || f.username || "U")[0].toUpperCase())}</div>
            <div style="min-width:0">
              <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.display_name || f.username)}</div>
              <div style="font-size:12px;color:var(--muted)">@${esc(f.username)}</div>
            </div>
          </div>
          <button type="button" class="btn sm ${alreadyIn ? "tonal" : "primary"}" ${alreadyIn ? "disabled" : ""}>${alreadyIn ? "In Server" : "Send Invite"}</button>`;
        const btn = row.querySelector("button");
        if (!alreadyIn) {
          btn.onclick = async () => {
            btn.disabled = true;
            btn.textContent = "Sending…";
            const note = (dlg.querySelector("#invNote").value || "").trim();
            try {
              await api(`/api/servers/${encodeURIComponent(activeServerId)}/send-invite`, {
                method: "POST",
                body: { recipientId: f.id, note }
              });
              btn.textContent = "Invited!";
              btn.className = "btn sm tonal";
            } catch (err) {
              btn.disabled = false;
              btn.textContent = "Retry";
              btn.title = err.message || "Could not send invite";
            }
          };
        }
        listEl.appendChild(row);
      });
    } catch {
      listEl.innerHTML = '<div style="color:var(--bad,#ef4444);font-size:13px;padding:10px">Could not load friends list.</div>';
    }
  }

  function openEditChannelModal() {
    if (!state || !activeChannelId) return;
    const ch = state.channels.find(c => c.id === activeChannelId);
    if (!ch) return;
    const dlg = $id("srvModal");
    dlg.innerHTML = `<div class="srv-dlg-inner">
      <div class="srv-dlg-head"><h2>Edit Channel</h2><button type="button" class="srv-mini-btn" onclick="document.getElementById('srvModal').close()"><span class="ms">close</span></button></div>
      <div class="srv-field"><label>Channel Name</label><input type="text" id="ecName" value="${esc(ch.name)}" maxlength="40"></div>
      <div class="srv-field"><label>Channel Topic (shown at the top)</label><input type="text" id="ecTopic" value="${esc(ch.topic || "")}" placeholder="Describe this channel…" maxlength="140"></div>
      <div id="ecErr" style="color:var(--bad,#ef4444);font-size:13px"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="btn sm" onclick="document.getElementById('srvModal').close()">Cancel</button>
        <button type="button" class="btn primary" id="ecSave">Save</button>
      </div>
    </div>`;
    dlg.showModal();
    dlg.querySelector("#ecSave").onclick = async () => {
      const name = dlg.querySelector("#ecName").value.trim();
      const topic = dlg.querySelector("#ecTopic").value.trim();
      try {
        await api(`/api/servers/${encodeURIComponent(activeServerId)}/channels/${encodeURIComponent(ch.id)}`, { method: "PATCH", body: { name, topic } });
        dlg.close();
        await loadServer(activeServerId, true);
      } catch (e) { dlg.querySelector("#ecErr").textContent = e.message; }
    };
  }

  $id("srvEditChBtn").onclick = openEditChannelModal;
  $id("srvInviteBtn").onclick = openInviteFriendsModal;
  $id("srvToggleMembers").onclick = () => {
    const sh = $id("srvShell");
    if (window.innerWidth <= 1050) sh.classList.toggle("show-members-mob");
    else sh.classList.toggle("no-members");
  };
  $id("srvEmojiBtn").onclick = toggleEmojiPicker;
  $id("srvStickerBtn").onclick = toggleStickerPicker;
  $id("srvForm").onsubmit = e => {
    e.preventDefault();
    const inp = $id("srvInput");
    const val = inp.value.trim();
    if (!val) return;
    inp.value = "";
    sendMessage(val);
  };
  $id("srvVoiceLeave").onclick = leaveVoiceChannel;
  $id("srvVoiceMute").onclick = () => {
    if (voiceForcedMute) return;
    voiceMuted = !voiceMuted;
    applyMicMute();
    wsSend({ type: "voice_mute", muted: voiceMuted });
    updateVoiceBar();
  };
  $id("srvVoiceDeafen").onclick = () => {
    voiceDeafened = !voiceDeafened;
    peers.forEach(p => { p.audioEl.muted = voiceDeafened; });
    updateVoiceBar();
  };

  document.addEventListener("click", e => {
    if (!e.target.closest("#srvEmojiPop") && !e.target.closest("#srvEmojiBtn")) $id("srvEmojiPop").classList.add("hidden");
    if (!e.target.closest("#srvStickerPop") && !e.target.closest("#srvStickerBtn")) $id("srvStickerPop").classList.add("hidden");
  });

  (async function boot() {
    try {
      const { data } = await sb.auth.getSession();
      if (!data?.session?.access_token) { location.replace("/login"); return; }
      token = data.session.access_token;
      me = data.session.user;
      connectWs();
      if (location.hash.startsWith("#s=")) {
        const sid = decodeURIComponent(location.hash.slice(3)).trim();
        history.replaceState(null, "", "/servers");
        await loadServerList(sid || null);
        return;
      }
      if (location.hash.startsWith("#join=")) {
        const code = decodeURIComponent(location.hash.slice(6)).trim();
        history.replaceState(null, "", "/servers");
        if (code) {
          try {
            const joined = await api("/api/servers/join", { method: "POST", body: { code } });
            await loadServerList(joined.id);
            return;
          } catch { openJoinServerModal(code); }
        }
      }
      await loadServerList();
    } catch (e) {
      console.error(e);
    }
  })();
})();
