/* Web Tok Big Break Update: Global Chat Room (Everyone), Voice Lounge, Watch Parties, Streaks & Quests, 10-Tier Event Pass, Mystery Crates, Gifting, Leaderboards & Community Arcade */
(function initBigUpdate() {
  if (window.wtBigUpdateInit) return;
  window.wtBigUpdateInit = true;
  const page = document.body.dataset.page || "";
  if (["computer", "login", "forgot"].includes(page)) return;

  const st = document.createElement("style");
  st.id = "wt-big-update-css";
  st.textContent = `
    .wt-gc-sec{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding:14px 16px 6px}
    .wt-gc-row{display:flex;align-items:center;gap:12px;padding:10px 16px;cursor:pointer;border:0;background:transparent;color:var(--text);font:inherit;text-align:left;width:100%;border-radius:9999px;transition:background .15s}
    .wt-gc-row:hover{background:color-mix(in srgb,var(--text) 8%,transparent)}
    .wt-gc-ico{width:42px;height:42px;flex:none;display:grid;place-items:center;background:var(--md-sys-color-primary-container,var(--primary));color:var(--md-sys-color-on-primary-container,var(--on-primary));clip-path:var(--m3-cookie-7,circle(50%));border-radius:14px}
    .wt-gc-meta{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
    .wt-gc-meta b{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .wt-gc-meta small{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .wt-gc-dot{width:8px;height:8px;border-radius:50%;background:var(--primary);flex:none}

    #wtGlobalChatDlg,#wtQuestsDlg,#wtPlayCommDlg{border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:28px;padding:0;width:min(95vw,760px);max-height:90dvh;background:var(--md-sys-color-surface-container-high,var(--card));color:var(--text);margin:auto;box-shadow:0 24px 64px rgba(0,0,0,.28);overflow:hidden;font-family:inherit}
    #wtGlobalChatDlg::backdrop,#wtQuestsDlg::backdrop,#wtPlayCommDlg::backdrop{background:rgba(0,0,0,.45);backdrop-filter:blur(6px)}
    #wtGlobalChatDlg[open]{display:flex;flex-direction:column;height:min(86dvh,680px)}

    .gc-head{padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--md-sys-color-outline-variant,rgba(128,128,128,.2));flex-wrap:wrap;background:var(--md-sys-color-surface-container,var(--surface))}
    .gc-tabs{display:flex;gap:6px;flex-wrap:wrap}
    .gc-tab{padding:6px 14px;border-radius:9999px;border:0;background:var(--md-sys-color-surface-container-highest,var(--surface));color:var(--text);font:inherit;font-size:12px;font-weight:700;cursor:pointer;transition:background .18s,color .18s}
    .gc-tab.on{background:var(--md-sys-color-secondary-container,var(--primary));color:var(--md-sys-color-on-secondary-container,var(--on-primary))}

    .gc-voice{padding:8px 18px;background:var(--md-sys-color-surface-container-low,var(--surface));border-bottom:1px solid var(--md-sys-color-outline-variant,rgba(128,128,128,.16));display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px}
    .gc-msgs{flex:1;min-height:0;overflow-y:auto;padding:14px 18px;display:flex;flex-direction:column;gap:10px;transition:background .2s;background:var(--md-sys-color-surface,var(--bg))}
    .gc-msgs.th-cyber{background:linear-gradient(180deg,#090d1a,#140b24);color:#e0f2fe}
    .gc-msgs.th-sunset{background:linear-gradient(180deg,#2b1025,#1c1428);color:#fde68a}
    .gc-msgs.th-matrix{background:#051008;color:#4ade80;font-family:monospace}
    .gc-msgs.th-midnight{background:linear-gradient(180deg,#0b1021,#161b33);color:#e2e8f0}

    .gc-msg{display:flex;gap:10px;align-items:flex-start}
    .gc-av{width:34px;height:34px;clip-path:var(--m3-cookie-7,circle(50%));background:var(--md-sys-color-primary-container,var(--surface));color:var(--md-sys-color-on-primary-container,var(--primary));background-size:cover;background-position:center;display:grid;place-items:center;font-weight:700;font-size:13px;flex:none}
    .gc-bub{background:var(--md-sys-color-surface-container-highest,var(--surface));color:var(--text);padding:9px 14px;border-radius:18px 18px 18px 6px;max-width:84%;font-size:13.5px;line-height:1.4}
    .gc-msg.me .gc-bub{background:var(--primary);color:var(--on-primary);border-radius:18px 18px 6px 18px}
    .gc-sfx-bar{padding:8px 16px;display:flex;gap:6px;overflow-x:auto;border-top:1px solid var(--md-sys-color-outline-variant,rgba(128,128,128,.16));background:var(--md-sys-color-surface-container-low,var(--surface))}
    .gc-sfx{padding:5px 12px;border-radius:9999px;border:1px solid var(--md-sys-color-outline-variant,transparent);background:var(--md-sys-color-surface-container-high,var(--card));color:var(--text);font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap}
    .gc-sfx:hover{background:var(--md-sys-color-secondary-container,var(--card))}
    .gc-form{padding:12px 16px;display:flex;gap:8px;align-items:center;border-top:1px solid var(--md-sys-color-outline-variant,rgba(128,128,128,.16));background:var(--md-sys-color-surface-container,var(--surface))}
    .gc-form input{flex:1;padding:10px 16px;border-radius:9999px;border:1px solid var(--md-sys-color-outline-variant,transparent);background:var(--md-sys-color-surface-container-highest,var(--bg));color:var(--text);font:inherit;outline:0}
    .gc-form input:focus{border-color:var(--primary)}

    .bu-card{background:var(--md-sys-color-surface-container,var(--card));border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:28px;padding:20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 18px rgba(0,0,0,.08);margin-top:10px}
    .bu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
    .bu-sub{background:var(--md-sys-color-surface-container-high,var(--surface));border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:8px}
    .bu-bar{height:10px;border-radius:9999px;background:var(--md-sys-color-surface-container-highest,rgba(128,128,128,.2));overflow:hidden}
    .bu-bar > i{display:block;height:100%;background:linear-gradient(90deg,var(--primary),var(--md-sys-color-tertiary-container,#34d399))}
    .bu-wp-bar{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:8700;display:flex;align-items:center;gap:8px;padding:7px 14px;border-radius:9999px;background:var(--md-sys-color-surface-container-high,var(--card));border:1px solid var(--md-sys-color-outline-variant,rgba(128,128,128,.2));box-shadow:0 8px 24px rgba(0,0,0,.2);font-size:12.5px}

    #wtGlobalChatDlg .btn,#wtQuestsDlg .btn,#wtPlayCommDlg .btn,.bu-card .btn,.bu-wp-bar .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 16px;border-radius:9999px;border:0;background:var(--md-sys-color-secondary-container,var(--surface));color:var(--md-sys-color-on-secondary-container,var(--text));font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;transition:opacity .15s,transform .15s}
    #wtGlobalChatDlg .btn:hover,#wtQuestsDlg .btn:hover,#wtPlayCommDlg .btn:hover,.bu-card .btn:hover,.bu-wp-bar .btn:hover{opacity:.92}
    #wtGlobalChatDlg .btn.primary,#wtQuestsDlg .btn.primary,#wtPlayCommDlg .btn.primary,.bu-card .btn.primary,.bu-wp-bar .btn.primary{background:var(--primary);color:var(--on-primary)}
    #wtGlobalChatDlg .btn.bad{background:var(--bad,#b3261e);color:#fff}
    #wtGlobalChatDlg .btn.sm,#wtQuestsDlg .btn.sm,#wtPlayCommDlg .btn.sm,.bu-card .btn.sm,.bu-wp-bar .btn.sm{padding:6px 12px;font-size:12.5px}
    #wtGlobalChatDlg .btn.icon,#wtQuestsDlg .btn.icon,#wtPlayCommDlg .btn.icon{width:36px;height:36px;padding:0;border-radius:12px}
    #wtGlobalChatDlg .btn:disabled,#wtQuestsDlg .btn:disabled{opacity:.45;cursor:not-allowed}
  `;
  document.head.appendChild(st);

  function getClient() {
    if (typeof sb !== "undefined" && sb) return sb;
    if (window.sb) return window.sb;
    return null;
  }
  async function getAuth() {
    const c = getClient();
    if (!c?.auth?.getSession) return { tok: null, uid: null };
    const { data } = await c.auth.getSession();
    return { tok: data?.session?.access_token || null, uid: data?.session?.user?.id || null };
  }
  async function api(url, opts = {}) {
    const { tok } = await getAuth();
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (tok) headers.Authorization = "Bearer " + tok;
    const r = await fetch(url, { ...opts, headers });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error?.message || "Request failed");
    return j.data;
  }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  // Web Audio Synth Soundboard
  const SFX_DEFS = [
    { id: "airhorn", label: "📢 Airhorn", fn: ctx => { [440, 554, 659].forEach(f => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = f; g.gain.setValueAtTime(0.12, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.46); }); } },
    { id: "boom", label: "💥 Vine Boom", fn: ctx => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(140, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + 0.45); g.gain.setValueAtTime(0.5, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.52); } },
    { id: "coin", label: "🪙 Coin Ding", fn: ctx => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(987, ctx.currentTime); o.frequency.setValueAtTime(1318, ctx.currentTime + 0.08); g.gain.setValueAtTime(0.22, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.36); } },
    { id: "gg", label: "🏆 GG Fanfare", fn: ctx => { [523, 659, 784, 1046].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.value = f; const t = ctx.currentTime + i * 0.09; g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.3); }); } },
    { id: "laser", label: "⚡ Laser", fn: ctx => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(900, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.22); g.gain.setValueAtTime(0.18, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.25); } },
    { id: "bruh", label: "🗿 Bruh", fn: ctx => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(175, ctx.currentTime); o.frequency.linearRampToValueAtTime(110, ctx.currentTime + 0.35); g.gain.setValueAtTime(0.3, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.4); } }
  ];
  function playSfx(id) {
    try {
      const def = SFX_DEFS.find(s => s.id === id) || SFX_DEFS[0];
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      def.fn(ctx);
      setTimeout(() => ctx.close().catch(() => {}), 800);
    } catch {}
  }

  /* ---------- 1. Global Chat Room (Everyone has access) + Voice Lounge ---------- */
  let chatChannel = "general";
  let chatTheme = localStorage.getItem("wt_gchat_theme") || "classic";
  let chatTimer = null;
  let inVoice = false;
  let voiceMuted = false;

  async function openGlobalChat(initialChannel) {
    if (initialChannel) chatChannel = initialChannel;
    let dlg = document.getElementById("wtGlobalChatDlg");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "wtGlobalChatDlg";
      dlg.innerHTML = `
        <div class="gc-head">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <b style="font-size:17px;display:flex;align-items:center;gap:6px"><span class="ms fill" style="color:var(--primary,#d0bcff)">public</span>Global Chat Room</b>
            <span id="gcActive" style="font-size:11.5px;opacity:.7">Everyone welcome</span>
          </div>
          <div class="gc-tabs" id="gcTabs">
            <button type="button" class="gc-tab on" data-ch="general">#general</button>
            <button type="button" class="gc-tab" data-ch="gaming">#gaming</button>
            <button type="button" class="gc-tab" data-ch="watch-party">#watch-party</button>
            <button type="button" class="gc-tab" data-ch="clips">#clips</button>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <select id="gcThemeSel" style="background:var(--surface,#2b2930);color:inherit;border:0;border-radius:999px;padding:6px 10px;font:inherit;font-size:11.5px">
              <option value="classic">Theme: Classic</option>
              <option value="cyber">Theme: Neon Cyber</option>
              <option value="sunset">Theme: Sunset Glass</option>
              <option value="matrix">Theme: Matrix</option>
              <option value="midnight">Theme: Midnight</option>
            </select>
            <button type="button" class="btn icon sm" id="gcClose" title="Close">✕</button>
          </div>
        </div>
        <div class="gc-voice">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="ms fill" style="font-size:17px;color:#34d399">graphic_eq</span>
            <b>Voice Lounge:</b>
            <span id="gcVoicePeers" style="opacity:.8">Nobody in lounge yet</span>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn sm" id="gcVoiceMute" style="display:none">Mute</button>
            <button type="button" class="btn primary sm" id="gcVoiceJoin">Join Voice Lounge</button>
          </div>
        </div>
        <div class="gc-msgs" id="gcMsgs"></div>
        <div class="gc-sfx-bar">
          ${SFX_DEFS.map(s => `<button type="button" class="gc-sfx" data-sfx="${s.id}">${s.label}</button>`).join("")}
          <button type="button" class="gc-sfx" id="gcSendChallenge" style="background:rgba(96,205,255,.22)">🎮 Post Game Challenge</button>
          <button type="button" class="gc-sfx" id="gcStartParty" style="background:rgba(244,114,182,.22)">🍿 Start Watch Party</button>
        </div>
        <form class="gc-form" id="gcForm">
          <input type="text" id="gcInput" maxlength="600" placeholder="Message everyone in #general…">
          <button type="submit" class="btn primary sm">Send</button>
        </form>`;
      document.body.appendChild(dlg);

      dlg.querySelector("#gcClose").onclick = () => { dlg.close(); clearInterval(chatTimer); };
      dlg.addEventListener("close", () => clearInterval(chatTimer));

      dlg.querySelector("#gcTabs").onclick = e => {
        const b = e.target.closest("[data-ch]"); if (!b) return;
        chatChannel = b.dataset.ch;
        dlg.querySelectorAll("[data-ch]").forEach(x => x.classList.toggle("on", x.dataset.ch === chatChannel));
        dlg.querySelector("#gcInput").placeholder = `Message everyone in #${chatChannel}…`;
        loadGlobalChat();
      };

      const tSel = dlg.querySelector("#gcThemeSel");
      tSel.value = chatTheme;
      tSel.onchange = () => {
        chatTheme = tSel.value;
        localStorage.setItem("wt_gchat_theme", chatTheme);
        applyChatTheme();
      };

      dlg.querySelectorAll("[data-sfx]").forEach(b => {
        b.onclick = async () => {
          const id = b.dataset.sfx;
          playSfx(id);
          const def = SFX_DEFS.find(s => s.id === id);
          try {
            await api("/api/chat/global", { method: "POST", body: JSON.stringify({ channel: chatChannel, body: `Played sound: ${def.label}`, kind: "sound", meta: { sfxId: id } }) });
            loadGlobalChat();
          } catch {}
        };
      });

      dlg.querySelector("#gcSendChallenge").onclick = async () => {
        const games = [
          { id: "meteor_dodge", name: "Meteor Dodge" },
          { id: "2048", name: "2048" },
          { id: "target_range", name: "Target Range" },
          { id: "whack_a_bot", name: "Whack-a-Bot" }
        ];
        const g = games[Math.floor(Math.random() * games.length)];
        try {
          await api("/api/chat/global", {
            method: "POST",
            body: JSON.stringify({ channel: chatChannel, body: `🎮 I challenge everyone to beat my score in ${g.name}!`, kind: "game_challenge", meta: { gameId: g.id, gameName: g.name } })
          });
          loadGlobalChat();
        } catch (err) { alert(err.message); }
      };

      dlg.querySelector("#gcStartParty").onclick = async () => {
        try {
          const p = await api("/api/watch-party/create", { method: "POST", body: JSON.stringify({ videoTitle: "Global Watch Party" }) });
          await api("/api/chat/global", {
            method: "POST",
            body: JSON.stringify({ channel: chatChannel, body: `🍿 Started a Watch Party! Room Code: ${p.code}`, kind: "watch_invite", meta: { code: p.code } })
          });
          loadGlobalChat();
        } catch (err) { alert(err.message); }
      };

      dlg.querySelector("#gcVoiceJoin").onclick = async () => {
        try {
          if (inVoice) {
            await api("/api/voice-lounge/leave", { method: "POST" });
            inVoice = false;
          } else {
            await api("/api/voice-lounge/join", { method: "POST", body: JSON.stringify({ room: chatChannel, muted: voiceMuted }) });
            inVoice = true;
          }
          paintVoiceControls();
          loadVoicePeers();
        } catch (err) { alert(err.message); }
      };

      dlg.querySelector("#gcVoiceMute").onclick = async () => {
        voiceMuted = !voiceMuted;
        if (inVoice) {
          await api("/api/voice-lounge/join", { method: "POST", body: JSON.stringify({ room: chatChannel, muted: voiceMuted }) }).catch(() => {});
        }
        paintVoiceControls();
        loadVoicePeers();
      };

      dlg.querySelector("#gcForm").onsubmit = async e => {
        e.preventDefault();
        const inp = dlg.querySelector("#gcInput");
        const body = inp.value.trim();
        if (!body) return;
        inp.value = "";
        try {
          await api("/api/chat/global", { method: "POST", body: JSON.stringify({ channel: chatChannel, body }) });
          loadGlobalChat();
        } catch (err) {
          alert(err.message);
        }
      };
    }

    function applyChatTheme() {
      const box = dlg.querySelector("#gcMsgs");
      if (!box) return;
      box.className = "gc-msgs" + (chatTheme !== "classic" ? " th-" + chatTheme : "");
    }
    function paintVoiceControls() {
      const jb = dlg.querySelector("#gcVoiceJoin"), mb = dlg.querySelector("#gcVoiceMute");
      if (jb) {
        jb.textContent = inVoice ? "Leave Voice" : "Join Voice Lounge";
        jb.className = "btn sm " + (inVoice ? "bad" : "primary");
      }
      if (mb) {
        mb.style.display = inVoice ? "inline-flex" : "none";
        mb.textContent = voiceMuted ? "Unmute" : "Mute";
      }
    }
    async function loadVoicePeers() {
      try {
        if (inVoice) await api("/api/voice-lounge/join", { method: "POST", body: JSON.stringify({ room: chatChannel, muted: voiceMuted }) }).catch(() => {});
        const peers = await api("/api/voice-lounge?room=" + encodeURIComponent(chatChannel));
        const el = dlg.querySelector("#gcVoicePeers");
        if (el) {
          el.textContent = peers.length
            ? peers.map(p => `${p.display_name || "@" + p.username}${p.muted ? " (muted)" : ""}`).join(", ")
            : "Nobody in lounge yet";
        }
      } catch {}
    }

    async function loadGlobalChat() {
      try {
        const [{ uid }, res] = await Promise.all([getAuth(), api("/api/chat/global?channel=" + encodeURIComponent(chatChannel))]);
        const box = dlg.querySelector("#gcMsgs");
        const act = dlg.querySelector("#gcActive");
        if (act) act.textContent = `${res.activeCount || 1} chatting recently`;
        const wasBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        box.innerHTML = res.messages.length ? res.messages.map(m => {
          const isMe = uid && m.user_id === uid;
          const name = m.display_name || (m.username ? "@" + m.username : "User");
          const av = m.avatar_url ? `style="background-image:url('${esc(m.avatar_url)}')"` : "";
          let extra = "";
          if (m.kind === "sound" && m.meta?.sfxId) {
            extra = `<div><button type="button" class="btn sm" data-play-sfx="${esc(m.meta.sfxId)}" style="margin-top:6px">▶ Play Sound</button></div>`;
          } else if (m.kind === "game_challenge" && m.meta?.gameId) {
            extra = `<div><a class="btn primary sm" href="/games#${esc(m.meta.gameId)}" style="margin-top:6px">Play ${esc(m.meta.gameName || "Game")}</a></div>`;
          } else if (m.kind === "watch_invite" && m.meta?.code) {
            extra = `<div><a class="btn primary sm" href="/scroll?party=${esc(m.meta.code)}" style="margin-top:6px">Join Party (${esc(m.meta.code)})</a></div>`;
          }
          return `
            <div class="gc-msg ${isMe ? "me" : ""}">
              <div class="gc-av" ${av}>${m.avatar_url ? "" : esc(name[0].toUpperCase())}</div>
              <div class="gc-bub">
                <div style="font-size:11px;opacity:.75;margin-bottom:2px;font-weight:700">${esc(name)}${m.role === "owner" || m.role === "admin" ? " · ★" : ""}</div>
                <div>${esc(m.body)}</div>
                ${extra}
              </div>
            </div>`;
        }).join("") : `<div style="text-align:center;opacity:.65;margin:auto">No messages in #${esc(chatChannel)} yet. Say hi!</div>`;
        box.querySelectorAll("[data-play-sfx]").forEach(b => { b.onclick = () => playSfx(b.dataset.playSfx); });
        if (wasBottom) box.scrollTop = box.scrollHeight;
      } catch {}
    }

    applyChatTheme();
    paintVoiceControls();
    dlg.showModal();
    loadGlobalChat();
    loadVoicePeers();
    clearInterval(chatTimer);
    chatTimer = setInterval(() => { if (dlg.open) { loadGlobalChat(); loadVoicePeers(); } }, 2500);
  }
  window.wtOpenGlobalChat = openGlobalChat;

  /* ---------- 2. Streaks, Daily Quests & 10-Tier Break Pass Modal ---------- */
  async function openQuestsModal() {
    let dlg = document.getElementById("wtQuestsDlg");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "wtQuestsDlg";
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = `<div style="padding:24px;text-align:center">Loading your Break Pass &amp; Quests…</div>`;
    dlg.showModal();
    try {
      const q = await api("/api/quests/me");
      const badge = document.getElementById("wtStreakBadge");
      if (badge) badge.textContent = `${q.streak}d · ${q.xp} XP`;
      dlg.innerHTML = `
        <div class="gc-head">
          <b style="font-size:18px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:#fbbf24">local_fire_department</span>Daily Streak: ${q.streak} Day${q.streak === 1 ? "" : "s"} · ${q.xp} XP</b>
          <button type="button" class="btn icon sm" id="qClose">✕</button>
        </div>
        <div style="padding:18px;overflow-y:auto;max-height:76dvh;display:flex;flex-direction:column;gap:16px">
          <div style="font-size:13px;opacity:.8">Best Streak: <b>${q.bestStreak} days</b> · Balance: <b>${Number(q.balance || 0).toLocaleString()} Tok Coins</b></div>
          <div>
            <b style="display:block;margin-bottom:8px">Daily Quests</b>
            <div class="bu-grid">
              ${q.quests.map(it => {
                const done = it.prog >= it.target;
                return `
                  <div class="bu-sub">
                    <b>${esc(it.title)}</b>
                    <div style="font-size:12px;opacity:.75">${Math.min(it.prog, it.target)} / ${it.target} · +${it.rewardCoins} Coins &amp; +${it.rewardXp} XP</div>
                    <div class="bu-bar"><i style="width:${Math.min(100, Math.round((it.prog / it.target) * 100))}%"></i></div>
                    <button type="button" class="btn sm ${done && !it.claimed ? "primary" : ""}" data-claim-q="${it.id}" ${!done || it.claimed ? "disabled" : ""}>${it.claimed ? "Claimed ✓" : done ? `Claim +${it.rewardCoins}` : "In Progress"}</button>
                  </div>`;
              }).join("")}
            </div>
          </div>
          <div>
            <b style="display:block;margin-bottom:8px">Break Event Pass (10 Tiers)</b>
            <div class="bu-grid">
              ${q.passTiers.map(t => `
                <div class="bu-sub">
                  <b>Tier ${t.tier} · ${t.xpNeeded} XP</b>
                  <div style="font-size:12px;opacity:.75">${esc(t.label)}</div>
                  <button type="button" class="btn sm ${t.unlocked && !t.claimed ? "primary" : ""}" data-claim-t="${t.tier}" ${!t.unlocked || t.claimed ? "disabled" : ""}>${t.claimed ? "Claimed ✓" : t.unlocked ? "Claim Reward" : `Need ${t.xpNeeded} XP`}</button>
                </div>`).join("")}
            </div>
          </div>
        </div>`;
      dlg.querySelector("#qClose").onclick = () => dlg.close();
      dlg.querySelectorAll("[data-claim-q]").forEach(b => {
        b.onclick = async () => {
          try { await api("/api/quests/claim", { method: "POST", body: JSON.stringify({ questId: b.dataset.claimQ }) }); openQuestsModal(); }
          catch (e) { alert(e.message); }
        };
      });
      dlg.querySelectorAll("[data-claim-t]").forEach(b => {
        b.onclick = async () => {
          try { await api("/api/quests/claim", { method: "POST", body: JSON.stringify({ tier: Number(b.dataset.claimT) }) }); openQuestsModal(); }
          catch (e) { alert(e.message); }
        };
      });
    } catch (err) {
      dlg.innerHTML = `<div style="padding:24px"><p>${esc(err.message)}</p><button type="button" class="btn primary sm" onclick="location.href='/login'">Sign in</button></div>`;
    }
  }
  window.wtOpenGlobalChat = openGlobalChat;
  window.wtOpenQuests = openQuestsModal;

  /* ---------- 3. Sidebar Streak/Quests & Chat Room + /messages Entry ---------- */
  function injectMessagesRoom() {
    if (page !== "messages" || document.getElementById("wtMsgGlobalRow")) return;
    // Find the thread list container where ANNOUNCEMENTS / ASSISTANT live
    const headings = [...document.querySelectorAll("div, span, h3, h4, p")].filter(el => {
      const t = (el.textContent || "").trim().toUpperCase();
      return el.children.length === 0 && (t === "ANNOUNCEMENTS" || t === "ASSISTANT" || t === "GROUP CHATS");
    });
    const anchorHead = headings.find(h => h.textContent.trim().toUpperCase() === "GROUP CHATS")
      || headings.find(h => h.textContent.trim().toUpperCase() === "ASSISTANT")
      || headings[0];
    const listContainer = anchorHead?.parentElement
      || document.querySelector(".threads, #threads, .msg-side, .conv-list, #conv-list, .dm-list, #dm-list");
    if (!listContainer) return;

    const wrap = document.createElement("div");
    wrap.id = "wtMsgGlobalRow";
    wrap.innerHTML = `
      <div class="wt-gc-sec">GLOBAL</div>
      <button type="button" class="wt-gc-row" id="wtMsgGlobalBtn">
        <div class="wt-gc-ico"><span class="ms fill" style="font-size:20px">public</span></div>
        <div class="wt-gc-meta">
          <b>Global Chat Room</b>
          <small>Everyone · #general, voice &amp; parties</small>
        </div>
        <span class="wt-gc-dot"></span>
      </button>`;
    wrap.querySelector("#wtMsgGlobalBtn").onclick = () => openGlobalChat();

    const groupHead = headings.find(h => h.textContent.trim().toUpperCase() === "GROUP CHATS");
    if (groupHead && groupHead.parentElement === listContainer) {
      listContainer.insertBefore(wrap, groupHead);
    } else {
      listContainer.insertBefore(wrap, listContainer.firstChild);
    }
  }

  function injectLaunchers() {
    const sbNav = document.getElementById("sb");
    if (sbNav && !document.getElementById("sb-global-chat")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "it";
      btn.id = "sb-global-chat";
      btn.innerHTML = `<span class="ms">public</span><span class="lbl">Chat Room</span>`;
      btn.onclick = () => openGlobalChat();
      const msgLink = sbNav.querySelector('[data-id="messages"]');
      if (msgLink) sbNav.insertBefore(btn, msgLink.nextSibling);
      else sbNav.appendChild(btn);
    }

    if (sbNav && !document.getElementById("wtStreakBtn")) {
      const qBtn = document.createElement("button");
      qBtn.type = "button";
      qBtn.className = "it";
      qBtn.id = "wtStreakBtn";
      qBtn.title = "Daily Streak & Quests";
      qBtn.innerHTML = `<span class="ms fill" style="color:#fbbf24">local_fire_department</span><span class="lbl" id="wtStreakBadge">Quests</span>`;
      qBtn.onclick = () => openQuestsModal();
      const chatBtn = document.getElementById("sb-global-chat");
      const moreBtn = document.getElementById("sbmore");
      if (chatBtn) sbNav.insertBefore(qBtn, chatBtn.nextSibling);
      else if (moreBtn) sbNav.insertBefore(qBtn, moreBtn);
      else sbNav.appendChild(qBtn);
    }

    injectMessagesRoom();
  }
  injectLaunchers();
  setTimeout(injectLaunchers, 400);
  setTimeout(injectMessagesRoom, 1200);
  if (page === "messages") {
    const flEl = document.getElementById("fl") || document.getElementById("list");
    if (flEl) {
      let moTmr = null;
      const mo = new MutationObserver(() => {
        if (moTmr || document.getElementById("wtMsgGlobalRow")) return;
        moTmr = setTimeout(() => { moTmr = null; injectMessagesRoom(); }, 100);
      });
      mo.observe(flEl, { childList: true });
    }
  }
  api("/api/quests/me").then(q => {
    const badge = document.getElementById("wtStreakBadge");
    if (badge && q?.streak) badge.textContent = `${q.streak}d · ${q.xp} XP`;
  }).catch(() => {});

  /* ---------- 4. /scroll Watch Party + Like Quest Tracker ---------- */
  if (page === "scroll") {
    const bar = document.createElement("div");
    bar.className = "bu-wp-bar";
    bar.innerHTML = `
      <span class="ms fill" style="font-size:17px;color:#f472b6">live_tv</span>
      <span id="wpStatusTxt">Watch Party</span>
      <button type="button" class="btn primary sm" id="wpHostBtn" style="padding:4px 10px;font-size:11.5px">Host</button>
      <button type="button" class="btn sm" id="wpJoinBtn" style="padding:4px 10px;font-size:11.5px">Join</button>`;
    document.body.appendChild(bar);

    let partyCode = new URLSearchParams(location.search).get("party") || "";
    let isHost = false;
    let wpTimer = null;

    function currentSlideVideo() {
      const vids = [...document.querySelectorAll("#feed video")];
      const vis = vids.find(v => { const r = v.getBoundingClientRect(); return r.top >= -100 && r.top < window.innerHeight * 0.6; }) || vids[0];
      const slide = vis?.closest(".slide");
      return { video: vis, videoId: slide?.dataset.vid || "", title: slide?.querySelector(".cap-t")?.textContent || "Web Tok Video", src: vis?.currentSrc || vis?.src || "" };
    }

    async function startPartySync() {
      clearInterval(wpTimer);
      wpTimer = setInterval(async () => {
        if (!partyCode) return;
        try {
          if (isHost) {
            const cur = currentSlideVideo();
            if (cur.video) {
              await api(`/api/watch-party/${partyCode}/sync`, {
                method: "POST",
                body: JSON.stringify({ videoId: cur.videoId, videoUrl: cur.src, videoTitle: cur.title, playing: !cur.video.paused, position: cur.video.currentTime || 0 })
              });
            }
          } else {
            const p = await api(`/api/watch-party/${partyCode}`);
            document.getElementById("wpStatusTxt").textContent = `Party ${partyCode} · ${p.video_title || "Live"}`;
            const cur = currentSlideVideo();
            if (p.video_id && cur.videoId !== p.video_id) {
              const targetSlide = document.querySelector(`.slide[data-vid="${p.video_id}"]`);
              targetSlide?.scrollIntoView({ behavior: "smooth" });
            } else if (cur.video && Math.abs((cur.video.currentTime || 0) - Number(p.position || 0)) > 2.5) {
              cur.video.currentTime = Number(p.position || 0);
            }
          }
        } catch {}
      }, 2500);
    }

    bar.querySelector("#wpHostBtn").onclick = async () => {
      try {
        const cur = currentSlideVideo();
        const p = await api("/api/watch-party/create", { method: "POST", body: JSON.stringify({ videoId: cur.videoId, videoUrl: cur.src, videoTitle: cur.title }) });
        partyCode = p.code; isHost = true;
        bar.classList.add("wp-active");
        document.getElementById("wpStatusTxt").textContent = `Hosting: ${partyCode}`;
        startPartySync();
      } catch (e) { alert(e.message); }
    };
    bar.querySelector("#wpJoinBtn").onclick = async () => {
      const c = prompt("Enter 6-letter Watch Party code:");
      if (!c) return;
      partyCode = c.trim().toUpperCase(); isHost = false;
      bar.classList.add("wp-active");
      document.getElementById("wpStatusTxt").textContent = `Joined: ${partyCode}`;
      startPartySync();
    };
    if (partyCode) {
      bar.classList.add("wp-active");
      document.getElementById("wpStatusTxt").textContent = `Joined: ${partyCode}`;
      startPartySync();
    }

    document.addEventListener("click", e => {
      if (e.target.closest('[data-act="like"], .like-btn')) {
        api("/api/quests/progress", { method: "POST", body: JSON.stringify({ type: "likes" }) }).catch(() => {});
      }
    });
  }

  /* ---------- 5. /shop Mystery Crates, Break Event Pass & Item Gifting ---------- */
  if (page === "shop") {
    const wrap = document.querySelector("main.wrap");
    if (wrap) {
      const box = document.createElement("div");
      box.id = "wtShopExtras";
      box.innerHTML = `
        <div class="bu-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <b style="font-size:18px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:#c084fc">deployed_code</span>Mystery Crates (Gacha Drops)</b>
            <button type="button" class="btn sm" id="shopPassBtn">Open Break Pass &amp; Quests</button>
          </div>
          <div class="bu-grid" id="shopCratesGrid">Loading crates…</div>
          <div id="crateResult" style="font-size:13px;font-weight:700"></div>
        </div>
        <div class="bu-card">
          <b style="font-size:17px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:#f472b6">redeem</span>Gift a Shop Item to a Friend</b>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <input type="text" id="giftUser" placeholder="Friend @username" style="flex:1;min-width:160px;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:inherit;font:inherit">
            <select id="giftItemSel" style="flex:1;min-width:190px;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:inherit;font:inherit"></select>
            <button type="button" class="btn primary sm" id="giftSendBtn">Send Gift</button>
          </div>
          <div id="giftHint" style="font-size:12.5px"></div>
        </div>`;
      wrap.insertBefore(box, wrap.children[2] || null);
      box.querySelector("#shopPassBtn").onclick = () => openQuestsModal();

      (async () => {
        try {
          const [crates, me] = await Promise.all([api("/api/shop/crates"), api("/api/shop/me")]);
          box.querySelector("#shopCratesGrid").innerHTML = crates.map(c => `
            <div class="bu-sub" style="border:1px solid ${esc(c.color)}44">
              <b style="color:${esc(c.color)}">${esc(c.name)}</b>
              <small style="opacity:.75">${esc(c.desc)}</small>
              <button type="button" class="btn primary sm" data-crate="${esc(c.id)}">Open (${c.price} Coins)</button>
            </div>`).join("");
          box.querySelectorAll("[data-crate]").forEach(b => {
            b.onclick = async () => {
              b.disabled = true;
              try {
                const res = await api("/api/shop/open-crate", { method: "POST", body: JSON.stringify({ crateId: b.dataset.crate }) });
                box.querySelector("#crateResult").innerHTML = res.isDuplicate
                  ? `Duplicate ${esc(res.won.name)} (${esc(res.won.rarity)}) — refunded ${res.refundCoins} Tok Coins!`
                  : `🎉 Unlocked <span style="color:${esc(res.won.color)}">${esc(res.won.name)}</span> (${esc(res.won.rarity)})! Check Bought Skins below!`;
                if (typeof loadShop === "function") loadShop();
              } catch (e) {
                box.querySelector("#crateResult").textContent = e.message;
              } finally { b.disabled = false; }
            };
          });
          box.querySelector("#giftItemSel").innerHTML = (me.catalog || []).map(it =>
            `<option value="${esc(it.id)}">${esc(it.name)} (${it.price} Coins)</option>`
          ).join("");
        } catch {}
      })();

      box.querySelector("#giftSendBtn").onclick = async () => {
        const username = box.querySelector("#giftUser").value.trim();
        const itemId = box.querySelector("#giftItemSel").value;
        const hint = box.querySelector("#giftHint");
        try {
          const res = await api("/api/shop/gift", { method: "POST", body: JSON.stringify({ username, itemId }) });
          hint.style.color = "#34d399";
          hint.textContent = `Gifted ${res.itemName} to @${res.toUsername}!`;
          if (typeof loadShop === "function") loadShop();
        } catch (e) {
          hint.style.color = "#fb7185";
          hint.textContent = e.message;
        }
      };
    }
  }

  /* ---------- 6. /games Leaderboards & Community Creations Arcade ---------- */
  if (page === "games") {
    const GAME_NAMES = {
      all: "All Games",
      snake: "Snake",
      flappy: "Flappy Tok",
      breaker: "Brick Breaker",
      shooter: "Target Range",
      whack: "Whack-a-Bot",
      pong: "Pong Solo",
      memory: "Memory Match",
      simon: "Color Memory",
      g2048: "2048",
      dodge: "Meteor Dodge",
      meteor_dodge: "Meteor Dodge",
      "2048": "2048",
      target_range: "Target Range",
      whack_a_bot: "Whack-a-Bot",
      pong_solo: "Pong Solo"
    };
    const host = document.querySelector("main, .wrap, #app") || document.body;
    const panel = document.createElement("div");
    panel.style.cssText = "max-width:960px;margin:20px auto;padding:0 16px 80px;padding-left:calc(var(--sbw,0px) + 16px)";
    panel.innerHTML = `
      <div class="bu-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <b style="font-size:18px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:#fbbf24">leaderboard</span>Live Arcade Leaderboards</b>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="lbGameSel" style="background:var(--surface);border:0;border-radius:999px;padding:8px 14px;color:inherit;font:inherit">
              <option value="all">All Games (Overall)</option>
              <option value="snake">Snake</option>
              <option value="flappy">Flappy Tok</option>
              <option value="breaker">Brick Breaker</option>
              <option value="shooter">Target Range</option>
              <option value="whack">Whack-a-Bot</option>
              <option value="pong">Pong Solo</option>
              <option value="memory">Memory Match</option>
              <option value="simon">Color Memory</option>
              <option value="g2048">2048</option>
              <option value="dodge">Meteor Dodge</option>
            </select>
            <button type="button" class="btn primary sm" id="lbSubBtn">Submit High Score (+15 PB)</button>
          </div>
        </div>
        <div id="lbRows" style="display:flex;flex-direction:column;gap:6px"></div>
      </div>
      <div class="bu-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <b style="font-size:18px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:#34d399">code</span>Community Arcade (Published in Dev Studio)</b>
          <a href="/developer" class="btn sm">+ Build &amp; Publish</a>
        </div>
        <div class="bu-grid" id="commArcadeGrid">Loading community games…</div>
      </div>`;
    host.appendChild(panel);

    function syncSubBtn() {
      const gid = panel.querySelector("#lbGameSel").value;
      const btn = panel.querySelector("#lbSubBtn");
      if (gid === "all") {
        btn.textContent = "Pick a Game to Submit";
        return;
      }
      const hi = Number(localStorage.getItem("wt_hi_" + gid) || 0);
      btn.textContent = `Submit ${GAME_NAMES[gid] || gid} (${hi.toLocaleString()})`;
    }

    async function loadLb() {
      const gid = panel.querySelector("#lbGameSel").value;
      syncSubBtn();
      try {
        const rows = await api("/api/games/leaderboard?gameId=" + encodeURIComponent(gid));
        panel.querySelector("#lbRows").innerHTML = rows.length
          ? rows.map((r, i) => {
              const gName = GAME_NAMES[r.game_id] || r.game_id || GAME_NAMES[gid] || "Arcade";
              return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-radius:12px;background:var(--surface);font-size:13px"><span>#${i + 1} · <b>${esc(r.display_name || "@" + (r.username || "player"))}</b> <span style="opacity:.7">· ${esc(gName)}</span></span><b>${Number(r.best_score).toLocaleString()}</b></div>`;
            }).join("")
          : `<div style="font-size:13px;opacity:.7">No scores yet for this game. Be the first!</div>`;
      } catch {}
    }
    panel.querySelector("#lbGameSel").onchange = loadLb;
    panel.querySelector("#lbSubBtn").onclick = async () => {
      const gameId = panel.querySelector("#lbGameSel").value;
      if (gameId === "all") {
        alert("Select the specific game you played from the dropdown to submit your high score!");
        return;
      }
      const score = Number(localStorage.getItem("wt_hi_" + gameId) || 0);
      if (score <= 0) {
        alert(`No high score found for ${GAME_NAMES[gameId] || gameId} yet! Play it first to set a high score.`);
        return;
      }
      try {
        const res = await api("/api/games/score", { method: "POST", body: JSON.stringify({ gameId, score }) });
        loadLb();
        if (res.bonusCoins) alert(`New Personal Best in ${GAME_NAMES[gameId] || gameId}! +${res.bonusCoins} Tok Coins!`);
      } catch (e) { alert(e.message); }
    };
    loadLb();

    (async () => {
      try {
        const games = await api("/api/community-games");
        const grid = panel.querySelector("#commArcadeGrid");
        grid.innerHTML = games.length ? games.map(g => `
          <div class="bu-sub">
            <b>${esc(g.title)}</b>
            <small style="opacity:.7">by @${esc(g.username || "creator")} · ❤️ ${g.likes} · 🪙 ${g.tips} tipped</small>
            <div style="font-size:12px;opacity:.8">${esc(g.description || "Community HTML/JS mini-app")}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
              <button type="button" class="btn primary sm" data-play-cg="${esc(g.id)}">Play</button>
              <button type="button" class="btn sm" data-like-cg="${esc(g.id)}">❤️ ${g.likes}</button>
              <button type="button" class="btn sm" data-tip-cg="${esc(g.id)}">Tip 10c</button>
            </div>
          </div>`).join("") : `<div style="font-size:13px;opacity:.7">No community games published yet. Build one in Dev Studio!</div>`;
        grid.querySelectorAll("[data-play-cg]").forEach(b => {
          b.onclick = () => {
            const g = games.find(x => x.id === b.dataset.playCg);
            if (!g) return;
            let dlg = document.getElementById("wtPlayCommDlg");
            if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "wtPlayCommDlg"; document.body.appendChild(dlg); }
            dlg.innerHTML = `<div class="gc-head"><b>${esc(g.title)}</b><button type="button" class="btn icon sm" id="pcgClose">✕</button></div><iframe sandbox="allow-scripts" style="width:100%;height:70dvh;border:0;background:#fff"></iframe>`;
            dlg.querySelector("iframe").srcdoc = g.html_code;
            dlg.querySelector("#pcgClose").onclick = () => dlg.close();
            dlg.showModal();
          };
        });
        grid.querySelectorAll("[data-like-cg]").forEach(b => {
          b.onclick = async () => { await api(`/api/community-games/${b.dataset.likeCg}/like`, { method: "POST" }).catch(() => {}); location.reload(); };
        });
        grid.querySelectorAll("[data-tip-cg]").forEach(b => {
          b.onclick = async () => {
            try { await api(`/api/community-games/${b.dataset.tipCg}/tip`, { method: "POST", body: JSON.stringify({ amount: 10 }) }); alert("Tipped 10 Tok Coins!"); location.reload(); }
            catch (e) { alert(e.message); }
          };
        });
      } catch {}
    })();
  }

  /* ---------- 7. /developer Publish to Community Arcade ---------- */
  if (page === "developer") {
    const bar = document.createElement("div");
    bar.style.cssText = "max-width:960px;margin:14px auto;padding:0 16px;padding-left:calc(var(--sbw,0px) + 16px)";
    bar.innerHTML = `
      <div class="bu-card">
        <b style="font-size:16px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:#34d399">publish</span>Publish to Community Arcade (/games)</b>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input type="text" id="pubTitle" placeholder="Game / App title" style="flex:1;min-width:160px;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:inherit;font:inherit">
          <input type="text" id="pubDesc" placeholder="Short description" style="flex:1;min-width:180px;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:inherit;font:inherit">
          <button type="button" class="btn primary sm" id="pubBtn">Publish HTML/JS</button>
        </div>
        <div id="pubHint" style="font-size:12px"></div>
      </div>`;
    document.body.appendChild(bar);
    bar.querySelector("#pubBtn").onclick = async () => {
      const title = bar.querySelector("#pubTitle").value.trim();
      const description = bar.querySelector("#pubDesc").value.trim();
      const codeEl = document.querySelector("textarea#htmlCode, textarea#code, textarea");
      const htmlCode = codeEl?.value || "";
      const hint = bar.querySelector("#pubHint");
      try {
        await api("/api/community-games", { method: "POST", body: JSON.stringify({ title, description, htmlCode }) });
        hint.style.color = "#34d399";
        hint.textContent = "Published! Everyone can play it on /games now.";
      } catch (e) {
        hint.style.color = "#fb7185";
        hint.textContent = e.message;
      }
    };
  }
})();
