/* Web Tok E2EE Messages, Scheduled TikTok Auto-Uploader (5m min + Night Shutoff) & Silent Video Sound Picker (Webify, Web Tok Sounds, Deezer) */
(function initE2eeAutoSound() {
  if (window.wtE2eeAutoSoundInit) return;
  window.wtE2eeAutoSoundInit = true;
  const page = document.body.dataset.page || "";
  if (["computer", "login", "forgot"].includes(page)) return;

  const st = document.createElement("style");
  st.id = "wt-eas-css";
  st.textContent = `
    .wt-e2ee-bar{display:flex;align-items:center;justify-content:center;gap:6px;padding:6px 14px;background:rgba(52,211,153,.12);color:#34d399;font-size:12px;font-weight:700;border-bottom:1px solid rgba(52,211,153,.18);text-align:center}
    .wt-e2ee-bar.wait{background:rgba(255,255,255,.05);color:var(--muted,#aaa);border-bottom-color:rgba(255,255,255,.08)}
    .wt-e2ee-lock{font-size:11px;opacity:.7;margin-left:5px;vertical-align:middle}
    .wt-tt-sched{background:var(--card,#211f26);border-radius:var(--r-xl,22px);padding:20px;margin-top:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 18px rgba(0,0,0,.2)}
    .wt-tt-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .wt-tt-in{background:var(--surface,#2b2930);border:0;border-radius:999px;padding:10px 14px;color:var(--text,#fff);font:inherit;font-size:13px;outline:0}
    .wt-tt-item{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--surface,#2b2930);padding:12px 14px;border-radius:16px;font-size:13px}
    .wt-silent-alert{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:8900;background:var(--card,#211f26);color:var(--text,#fff);border:1px solid var(--primary,#d0bcff);border-radius:20px;padding:14px 18px;box-shadow:0 16px 44px rgba(0,0,0,.55);display:flex;align-items:center;gap:12px;flex-wrap:wrap;max-width:min(94vw,540px);font-size:13.5px}
    #wtSoundPickerDlg{border:0;border-radius:24px;padding:0;width:min(95vw,640px);max-height:88dvh;background:var(--card,#1e1c24);color:var(--text,#fff);margin:auto;box-shadow:0 24px 64px #0009;overflow:hidden;font-family:inherit}
    #wtSoundPickerDlg::backdrop{background:rgba(0,0,0,.65);backdrop-filter:blur(6px)}
    .wt-sp-list{max-height:52dvh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:14px 18px}
    .wt-sp-trk{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:16px;background:var(--surface,#2b2930)}
    .wt-sp-cov{width:42px;height:42px;border-radius:10px;background:rgba(255,255,255,.08);background-size:cover;background-position:center;display:grid;place-items:center;flex:none}
    #wtSoundPickerDlg .btn,.wt-tt-sched .btn,.wt-silent-alert .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 14px;border-radius:999px;border:0;background:rgba(255,255,255,.12);color:var(--text,#fff);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
    #wtSoundPickerDlg .btn.primary,.wt-tt-sched .btn.primary,.wt-silent-alert .btn.primary{background:var(--primary,#d0bcff);color:var(--on-primary,#16121e)}
    #wtSoundPickerDlg .btn.on{background:var(--primary,#d0bcff);color:var(--on-primary,#16121e)}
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

  /* =========================================================================
     1. END-TO-END ENCRYPTION (E2EE) FOR /messages (ECDH P-256 + AES-GCM 256)
     ========================================================================= */
  if (page === "messages" && window.crypto?.subtle) {
    const E2EE_PREFIX = "e2ee:v1:";
    const b64e = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
    const b64d = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

    let myUid = null;
    let myKeyPair = null; // { privateKey, publicKey, publicJwk }
    const dmKeyCache = new Map(); // otherUid -> Promise<CryptoKey | null>
    const grpKeyCache = new Map(); // gid -> CryptoKey | null

    async function ensureMyKeys() {
      const { uid } = await getAuth();
      if (!uid) return null;
      myUid = uid;
      if (myKeyPair) return myKeyPair;
      const storeKey = "wt_e2ee_keys_" + uid;
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(storeKey) || "null"); } catch {}
      if (saved?.priv && saved?.pub) {
        const privateKey = await crypto.subtle.importKey("jwk", saved.priv, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
        const publicKey = await crypto.subtle.importKey("jwk", saved.pub, { name: "ECDH", namedCurve: "P-256" }, true, []);
        myKeyPair = { privateKey, publicKey, publicJwk: saved.pub };
      } else {
        const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
        const priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
        const pub = await crypto.subtle.exportKey("jwk", kp.publicKey);
        localStorage.setItem(storeKey, JSON.stringify({ priv, pub }));
        myKeyPair = { privateKey: kp.privateKey, publicKey: kp.publicKey, publicJwk: pub };
      }
      api("/api/e2ee/key", { method: "POST", body: JSON.stringify({ publicJwk: myKeyPair.publicJwk }) }).catch(() => {});
      return myKeyPair;
    }

    function getDmAesKey(otherUid) {
      if (!otherUid || otherUid.startsWith("00000000-")) return Promise.resolve(null);
      if (dmKeyCache.has(otherUid)) return dmKeyCache.get(otherUid);
      const p = (async () => {
        const kp = await ensureMyKeys();
        if (!kp) return null;
        const res = await api("/api/e2ee/key/" + encodeURIComponent(otherUid)).catch(() => null);
        if (!res?.publicJwk) return null;
        const theirPub = await crypto.subtle.importKey("jwk", res.publicJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
        return crypto.subtle.deriveKey(
          { name: "ECDH", public: theirPub },
          kp.privateKey,
          { name: "AES-GCM", length: 256 },
          false,
          ["encrypt", "decrypt"]
        );
      })();
      dmKeyCache.set(otherUid, p);
      return p;
    }

    async function getGroupAesKey(gid, createIfMissing = false) {
      if (!gid) return null;
      if (grpKeyCache.has(gid) && grpKeyCache.get(gid)) return grpKeyCache.get(gid);
      const kp = await ensureMyKeys();
      if (!kp) return null;
      const res = await api(`/api/e2ee/group/${encodeURIComponent(gid)}/key`).catch(() => null);
      if (res?.wrappedKey && res?.senderPub) {
        try {
          const senderPub = await crypto.subtle.importKey("jwk", res.senderPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
          const wrapAes = await crypto.subtle.deriveKey({ name: "ECDH", public: senderPub }, kp.privateKey, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
          const rawKey = await decryptBytes(res.wrappedKey, wrapAes);
          const grpAes = await crypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
          grpKeyCache.set(gid, grpAes);
          return grpAes;
        } catch {}
      }
      if (!createIfMissing) return null;
      const raw = crypto.getRandomValues(new Uint8Array(32));
      const grpAes = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
      let members = [];
      try {
        const gInfo = await api(`/api/groups/${encodeURIComponent(gid)}`);
        members = (gInfo?.members || []).map(m => m.user_id || m.id).filter(Boolean);
      } catch {}
      if (!members.includes(myUid)) members.push(myUid);
      const entries = [];
      for (const uid of members) {
        const kRes = await api(`/api/e2ee/key/${encodeURIComponent(uid)}`).catch(() => null);
        if (!kRes?.publicJwk) continue;
        const mPub = await crypto.subtle.importKey("jwk", kRes.publicJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
        const wrapAes = await crypto.subtle.deriveKey({ name: "ECDH", public: mPub }, kp.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
        const wrappedKey = await encryptBytes(raw, wrapAes);
        entries.push({ userId: uid, wrappedKey });
      }
      if (entries.length) {
        await api(`/api/e2ee/group/${encodeURIComponent(gid)}/keys`, { method: "POST", body: JSON.stringify({ entries }) }).catch(() => {});
      }
      grpKeyCache.set(gid, grpAes);
      return grpAes;
    }

    async function encryptBytes(bytes, aesKey) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, bytes);
      return `${b64e(iv)}:${b64e(ct)}`;
    }
    async function decryptBytes(payload, aesKey) {
      const [ivS, ctS] = String(payload).split(":");
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(ivS) }, aesKey, b64d(ctS));
      return new Uint8Array(pt);
    }
    async function encryptText(plain, aesKey) {
      const enc = new TextEncoder().encode(plain);
      return E2EE_PREFIX + (await encryptBytes(enc, aesKey));
    }
    async function decryptText(cipher, aesKey) {
      const raw = cipher.slice(E2EE_PREFIX.length);
      const bytes = await decryptBytes(raw, aesKey);
      return new TextDecoder().decode(bytes);
    }

    // Intercept outgoing DM / Group message requests so plaintext is encrypted before leaving the browser
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      try {
        const url = typeof input === "string" ? input : (input?.url || "");
        const method = (init?.method || "GET").toUpperCase();
        if (method === "POST" && init?.body && typeof init.body === "string") {
          if (url.endsWith("/db") || url.includes("/api/db")) {
            const parsed = JSON.parse(init.body);
            if (parsed?.table === "messages" && parsed?.op === "insert" && parsed?.data?.recipient_id && parsed?.data?.body) {
              const txt = String(parsed.data.body);
              if (!txt.startsWith(E2EE_PREFIX) && !/^\[sticker/i.test(txt)) {
                const aes = await getDmAesKey(String(parsed.data.recipient_id));
                if (aes) {
                  parsed.data.body = await encryptText(txt, aes);
                  init = { ...init, body: JSON.stringify(parsed) };
                }
              }
            }
          } else {
            const gm = url.match(/\/api\/groups\/([^/]+)\/messages$/);
            if (gm) {
              const parsed = JSON.parse(init.body);
              const txt = String(parsed?.body || "");
              if (txt && !txt.startsWith(E2EE_PREFIX) && !/^\[sticker/i.test(txt)) {
                const aes = await getGroupAesKey(decodeURIComponent(gm[1]), true);
                if (aes) {
                  parsed.body = await encryptText(txt, aes);
                  init = { ...init, body: JSON.stringify(parsed) };
                }
              }
            }
          }
        }
      } catch {}
      return origFetch(input, init);
    };

    let decryptTimer = null;
    let decryptRunning = false;
    let observedMsgsEl = null;
    let msgsObs = null;

    function scheduleDecrypt() {
      if (decryptTimer) return;
      decryptTimer = setTimeout(() => {
        decryptTimer = null;
        decryptVisibleMessages();
      }, 60);
    }

    async function decryptVisibleMessages() {
      if (decryptRunning) return;
      const msgsEl = document.getElementById("msgs");
      const chatEl = document.getElementById("chat");
      if (!msgsEl || !chatEl) return;

      if (observedMsgsEl !== msgsEl) {
        observedMsgsEl = msgsEl;
        if (msgsObs) msgsObs.disconnect();
        msgsObs = new MutationObserver(scheduleDecrypt);
        msgsObs.observe(msgsEl, { childList: true });
      }

      decryptRunning = true;
      try {
        const isBot = typeof cur !== "undefined" && cur && (cur.isAi || cur.isNotif);
        const chatId = (typeof cur !== "undefined" && cur) ? String(cur.id || "") : "";
        if (chatId && !isBot) {
          let bar = chatEl.querySelector(".wt-e2ee-bar");
          const aes = (typeof curType !== "undefined" && curType === "group")
            ? await getGroupAesKey(chatId, false)
            : await getDmAesKey(chatId);
          const stateKey = chatId + ":" + ((aes || curType === "group") ? "on" : "wait");
          if (!bar) {
            bar = document.createElement("div");
            const head = document.getElementById("head");
            if (head && head.nextSibling) chatEl.insertBefore(bar, head.nextSibling);
          }
          if (bar.dataset.e2eeState !== stateKey) {
            bar.dataset.e2eeState = stateKey;
            if (aes || (typeof curType !== "undefined" && curType === "group")) {
              bar.className = "wt-e2ee-bar";
              bar.innerHTML = `<span class="ms fill" style="font-size:15px">lock</span>End-to-End Encrypted — Not even admins can read these messages`;
            } else {
              bar.className = "wt-e2ee-bar wait";
              bar.innerHTML = `<span class="ms" style="font-size:15px">lock_open</span>End-to-End Encryption Ready — Waiting for @${esc(cur.username || "recipient")} to open Messages`;
            }
          }
        }

        const nodes = msgsEl.querySelectorAll(".m:not([data-e2ee-done]), .bubble:not([data-e2ee-done])");
        if (!nodes.length) return;
        let aes = null;
        if (typeof curType !== "undefined" && curType === "group" && chatId) aes = await getGroupAesKey(chatId, false);
        else if (chatId) aes = await getDmAesKey(chatId);

        for (const el of nodes) {
          el.dataset.e2eeDone = "1";
          const raw = (el.textContent || "").trim();
          if (!raw.startsWith(E2EE_PREFIX)) continue;
          try {
            if (aes) {
              const plain = await decryptText(raw, aes);
              el.textContent = plain;
              const lock = document.createElement("span");
              lock.className = "wt-e2ee-lock";
              lock.title = "End-to-End Encrypted";
              lock.textContent = "🔒";
              el.appendChild(lock);
            } else {
              el.textContent = "🔒 Encrypted message (key unavailable on this device)";
            }
          } catch {
            el.textContent = "🔒 Encrypted message (key unavailable on this device)";
          }
        }
      } finally {
        decryptRunning = false;
      }
    }

    ensureMyKeys();
    const chatElInit = document.getElementById("chat");
    if (chatElInit) {
      const chatObs = new MutationObserver(scheduleDecrypt);
      chatObs.observe(chatElInit, { childList: true });
    }
    setTimeout(scheduleDecrypt, 300);
  }

  /* =========================================================================
     2. SCHEDULED TIKTOK ACCOUNT AUTO-UPLOADER ON /upload
     ========================================================================= */
  if (page === "upload") {
    function mountTikTokScheduler() {
      const mount = document.getElementById("uploadPageMount") || document.querySelector("main") || document.body;
      if (!mount || document.getElementById("wtTtSchedCard")) return;
      const card = document.createElement("section");
      card.id = "wtTtSchedCard";
      card.className = "wt-tt-sched";
      card.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <b style="font-size:17px;display:flex;align-items:center;gap:8px"><span class="ms fill" style="color:var(--primary,#d0bcff)">schedule_send</span>Scheduled TikTok Account Auto-Uploader</b>
          <span style="font-size:12px;opacity:.75">5 min minimum · Auto-shuts off at night (10 PM – 7 AM)</span>
        </div>
        <div class="wt-tt-row">
          <input type="text" id="ttSchedUser" class="wt-tt-in" placeholder="TikTok @username (e.g. @nba)" style="flex:1;min-width:180px">
          <select id="ttSchedInt" class="wt-tt-in">
            <option value="5">Every 5 minutes (Max speed)</option>
            <option value="10" selected>Every 10 minutes</option>
            <option value="15">Every 15 minutes</option>
            <option value="30">Every 30 minutes</option>
            <option value="60">Every 1 hour</option>
          </select>
          <button type="button" class="btn primary" id="ttSchedAddBtn">Start Auto-Upload</button>
        </div>
        <div id="ttSchedHint" style="font-size:12.5px"></div>
        <div id="ttSchedList" style="display:flex;flex-direction:column;gap:8px"></div>`;
      mount.appendChild(card);

      async function loadSchedules() {
        try {
          const rows = await api("/api/tiktok-schedules");
          const list = card.querySelector("#ttSchedList");
          list.innerHTML = rows.length ? rows.map(s => `
            <div class="wt-tt-item">
              <div>
                <b>@${esc(s.tiktok_username)}</b> · Every <b>${s.interval_minutes} min</b> · ${s.enabled ? '<span style="color:#34d399">Active</span>' : '<span style="opacity:.6">Paused</span>'}
                <div style="font-size:11.5px;opacity:.7">${esc(s.last_status || "Waiting for next run")} (Night shutoff: 10 PM–7 AM)</div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn" data-run-tt="${esc(s.id)}">Run 1 Now</button>
                <button type="button" class="btn" data-tog-tt="${esc(s.id)}">${s.enabled ? "Pause" : "Resume"}</button>
                <button type="button" class="btn" data-del-tt="${esc(s.id)}" style="color:#fb7185">Delete</button>
              </div>
            </div>`).join("") : `<div style="font-size:12.5px;opacity:.65">No TikTok auto-upload schedules yet.</div>`;

          list.querySelectorAll("[data-run-tt]").forEach(b => {
            b.onclick = async () => {
              b.disabled = true;
              try {
                const res = await api(`/api/tiktok-schedules/${b.dataset.runTt}/run`, { method: "POST" });
                card.querySelector("#ttSchedHint").textContent = res.skippedNight ? "Paused for nighttime shutoff (10 PM – 7 AM)." : res.posted ? `Uploaded "${res.posted}"!` : "No new videos found to post.";
                loadSchedules();
              } catch (e) { card.querySelector("#ttSchedHint").textContent = e.message; }
              finally { b.disabled = false; }
            };
          });
          list.querySelectorAll("[data-tog-tt]").forEach(b => {
            b.onclick = async () => { await api(`/api/tiktok-schedules/${b.dataset.togTt}/toggle`, { method: "POST" }); loadSchedules(); };
          });
          list.querySelectorAll("[data-del-tt]").forEach(b => {
            b.onclick = async () => { await api(`/api/tiktok-schedules/${b.dataset.delTt}`, { method: "DELETE" }); loadSchedules(); };
          });
        } catch {}
      }

      card.querySelector("#ttSchedAddBtn").onclick = async () => {
        const tiktokUsername = card.querySelector("#ttSchedUser").value.trim();
        const intervalMinutes = Math.max(5, Number(card.querySelector("#ttSchedInt").value || 10));
        const hint = card.querySelector("#ttSchedHint");
        try {
          await api("/api/tiktok-schedules", {
            method: "POST",
            body: JSON.stringify({ tiktokUsername, intervalMinutes, nightStartHour: 22, nightEndHour: 7, tzOffsetMin: new Date().getTimezoneOffset() })
          });
          card.querySelector("#ttSchedUser").value = "";
          hint.style.color = "#34d399";
          hint.textContent = `Started! Posting 1 video from @${tiktokUsername.replace(/^@+/, "")} every ${intervalMinutes} min (pauses 10 PM – 7 AM).`;
          loadSchedules();
        } catch (e) {
          hint.style.color = "#fb7185";
          hint.textContent = e.message;
        }
      };
      loadSchedules();
    }
    setTimeout(mountTikTokScheduler, 500);
  }

  /* =========================================================================
     3. SILENT VIDEO DETECTION + WEBIFY / WEB TOK / DEEZER SOUND PICKER
     ========================================================================= */
  let pickerAudio = null;
  let pickerPlayingUrl = "";
  const attachedTracks = {};
  const dismissedSilent = new Set();

  function stopPickerAudio() {
    if (pickerAudio) { pickerAudio.pause(); pickerAudio.src = ""; }
    pickerPlayingUrl = "";
  }

  async function openSoundPickerModal(videoId, videoName, onSelected) {
    let dlg = document.getElementById("wtSoundPickerDlg");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "wtSoundPickerDlg";
      document.body.appendChild(dlg);
    }
    let activeTab = "webify";
    let webifyList = [], webtokList = [], deezerList = [];

    dlg.innerHTML = `
      <div style="padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(255,255,255,.08)">
        <b style="font-size:17px">Add Sound to "${esc(videoName || "Your Video")}"</b>
        <button type="button" class="btn" id="spClose">✕</button>
      </div>
      <div style="padding:12px 18px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn on" data-sptab="webify">Webify</button>
        <button type="button" class="btn" data-sptab="webtok">Web Tok Sounds</button>
        <button type="button" class="btn" data-sptab="deezer">Deezer / Music</button>
        <input type="text" id="spSearch" class="wt-tt-in" placeholder="Search songs or sounds…" style="flex:1;min-width:170px">
      </div>
      <div class="wt-sp-list" id="spList"><div style="padding:20px;text-align:center;opacity:.7">Loading sounds…</div></div>`;

    dlg.querySelector("#spClose").onclick = () => { stopPickerAudio(); dlg.close(); };
    dlg.addEventListener("close", stopPickerAudio);
    dlg.showModal();

    function renderTracks() {
      const q = (dlg.querySelector("#spSearch").value || "").trim().toLowerCase();
      let list = activeTab === "webify" ? webifyList : activeTab === "webtok" ? webtokList : deezerList;
      if (q && activeTab !== "deezer") {
        list = list.filter(t => `${t.title} ${t.artist || ""}`.toLowerCase().includes(q));
      }
      const box = dlg.querySelector("#spList");
      box.innerHTML = list.length ? list.map((t, i) => `
        <div class="wt-sp-trk">
          <div class="wt-sp-cov" style="${t.cover_url ? `background-image:url('${esc(t.cover_url)}')` : ""}">${t.cover_url ? "" : `<span class="ms">music_note</span>`}</div>
          <div style="flex:1;min-width:0">
            <b style="display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}</b>
            <small style="opacity:.7">${esc(t.artist || "Web Tok")} · ${esc(t.source)}</small>
          </div>
          <button type="button" class="btn" data-sp-prev="${i}">${pickerPlayingUrl === t.audio_url ? "⏹ Stop" : "▶ Play"}</button>
          <button type="button" class="btn primary" data-sp-use="${i}">Use Sound</button>
        </div>`).join("") : `<div style="padding:20px;text-align:center;opacity:.7">No tracks found. Try another search!</div>`;

      box.querySelectorAll("[data-sp-prev]").forEach(b => {
        b.onclick = () => {
          const t = list[Number(b.dataset.spPrev)];
          if (!t?.audio_url) return;
          if (pickerPlayingUrl === t.audio_url) { stopPickerAudio(); renderTracks(); return; }
          stopPickerAudio();
          if (!pickerAudio) pickerAudio = new Audio();
          pickerAudio.src = t.audio_url;
          pickerPlayingUrl = t.audio_url;
          pickerAudio.play().catch(() => {});
          renderTracks();
        };
      });
      box.querySelectorAll("[data-sp-use]").forEach(b => {
        b.onclick = async () => {
          const t = list[Number(b.dataset.spUse)];
          stopPickerAudio();
          if (videoId) {
            try {
              const saved = await api(`/api/videos/${encodeURIComponent(videoId)}/attach-sound`, {
                method: "POST",
                body: JSON.stringify(t)
              });
              attachedTracks[videoId] = saved;
            } catch (e) { alert(e.message); return; }
          }
          if (typeof onSelected === "function") onSelected(t);
          dlg.close();
        };
      });
    }

    async function loadDeezer(q) {
      try {
        deezerList = await api("/api/sounds/deezer?q=" + encodeURIComponent(q || "top hits"));
      } catch { deezerList = []; }
      if (activeTab === "deezer") renderTracks();
    }

    dlg.querySelectorAll("[data-sptab]").forEach(b => {
      b.onclick = () => {
        activeTab = b.dataset.sptab;
        dlg.querySelectorAll("[data-sptab]").forEach(x => x.classList.toggle("on", x === b));
        if (activeTab === "deezer" && !deezerList.length) loadDeezer(dlg.querySelector("#spSearch").value);
        else renderTracks();
      };
    });

    let dzTmr = null;
    dlg.querySelector("#spSearch").oninput = e => {
      if (activeTab === "deezer") {
        clearTimeout(dzTmr);
        dzTmr = setTimeout(() => loadDeezer(e.target.value), 350);
      } else renderTracks();
    };

    try {
      const [wfRes, wtRes] = await Promise.all([
        fetch("/api/webify/discover").then(r => r.json()).catch(() => ({ data: [] })),
        fetch("/api/sounds").then(r => r.json()).catch(() => ({ data: [] }))
      ]);
      webifyList = (wfRes?.data || []).map(t => ({ ...t, source: "Webify" }));
      webtokList = (wtRes?.data || []).map(s => ({
        id: s.id, title: s.title, artist: s.artist || `@${s.username || "user"}`, audio_url: s.audio_url, cover_url: null, source: "Web Tok Sounds"
      }));
    } catch {}
    renderTracks();
  }

  function showSilentVideoAlert(videoId, videoName) {
    if (dismissedSilent.has(videoId || videoName) || document.getElementById("wtSilentAlert")) return;
    const al = document.createElement("div");
    al.id = "wtSilentAlert";
    al.className = "wt-silent-alert";
    al.innerHTML = `
      <span class="ms fill" style="color:var(--primary,#d0bcff)">volume_off</span>
      <span style="flex:1">Hey, your video <b>${esc(videoName || "Untitled")}</b> doesn't have any sound. Would you like to add a sound to it?</span>
      <button type="button" class="btn primary" id="saAddBtn">Add Sound</button>
      <button type="button" class="btn" id="saDimBtn">Dismiss</button>`;
    document.body.appendChild(al);
    al.querySelector("#saAddBtn").onclick = () => {
      al.remove();
      openSoundPickerModal(videoId, videoName);
    };
    al.querySelector("#saDimBtn").onclick = () => {
      dismissedSilent.add(videoId || videoName);
      al.remove();
    };
  }

  // Check creator's videos on /scroll for silence + play any attached sound tracks
  if (page === "scroll") {
    let overlayAudio = null;
    let activeTrackVid = "";
    const checkedVids = new Set();

    async function syncScrollSounds() {
      const slides = [...document.querySelectorAll("#feed .slide[data-vid]")];
      const ids = slides.map(s => s.dataset.vid).filter(id => id && !(id in attachedTracks));
      if (ids.length) {
        try {
          const map = await api("/api/videos/sound-tracks?ids=" + encodeURIComponent(ids.slice(0, 30).join(",")));
          Object.assign(attachedTracks, map || {});
          ids.forEach(id => { if (!(id in attachedTracks)) attachedTracks[id] = null; });
        } catch {}
      }

      const { uid } = await getAuth();
      const vis = slides.find(s => { const r = s.getBoundingClientRect(); return r.top >= -120 && r.top < window.innerHeight * 0.6; });
      if (!vis) return;
      const vidId = vis.dataset.vid;
      const v = vis.querySelector("video");
      const track = attachedTracks[vidId];

      if (track?.audio_url && v && !v.paused) {
        v.muted = true;
        if (activeTrackVid !== vidId) {
          activeTrackVid = vidId;
          if (!overlayAudio) overlayAudio = new Audio();
          overlayAudio.src = track.audio_url;
          overlayAudio.loop = true;
          overlayAudio.play().catch(() => {});
        } else if (overlayAudio?.paused) {
          overlayAudio.play().catch(() => {});
        }
      } else if (overlayAudio && !overlayAudio.paused && activeTrackVid !== vidId) {
        overlayAudio.pause();
        activeTrackVid = "";
      }

      if (uid && v && !track && !checkedVids.has(vidId)) {
        const ownerId = vis.dataset.uid || vis.dataset.userId || "";
        const isMine = ownerId ? ownerId === uid : false;
        if (isMine && v.readyState >= 2) {
          const hasAudio = v.mozHasAudio === true
            || (v.audioTracks && v.audioTracks.length > 0)
            || (typeof v.webkitAudioDecodedByteCount === "number" && v.webkitAudioDecodedByteCount > 0);
          if (!hasAudio && v.currentTime > 1.0) {
            checkedVids.add(vidId);
            const title = vis.querySelector(".cap-t, h3, .title")?.textContent?.trim() || "your video";
            showSilentVideoAlert(vidId, title);
          }
        }
      }
    }
    setInterval(syncScrollSounds, 1500);
  }

  // Also detect silent local video files on /upload
  if (page === "upload") {
    document.addEventListener("change", e => {
      if (e.target?.id !== "upFile") return;
      [...(e.target.files || [])].forEach(file => {
        const url = URL.createObjectURL(file);
        const v = document.createElement("video");
        v.muted = true; v.playsInline = true; v.src = url;
        v.onloadeddata = () => {
          v.play().catch(() => {});
          setTimeout(() => {
            const hasAudio = v.mozHasAudio === true
              || (v.audioTracks && v.audioTracks.length > 0)
              || (typeof v.webkitAudioDecodedByteCount === "number" && v.webkitAudioDecodedByteCount > 0);
            if (!hasAudio) {
              const name = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
              showSilentVideoAlert("", name);
            }
            v.pause(); v.src = ""; URL.revokeObjectURL(url);
          }, 900);
        };
      });
    });
  }
})();
