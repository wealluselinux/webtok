/* Web Tok /scroll Silent-Video Detector, Sound Picker & Attached Track Playback (Zero MutationObserver) */
(() => {
  if (window.__wtScrollSoundInit) return;
  window.__wtScrollSoundInit = true;
  if (!location.pathname.startsWith("/scroll")) return;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const style = document.createElement("style");
  style.textContent = `
    .wt-sp-bg{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px}
    .wt-sp-card{background:var(--card,#1e1b24);color:var(--text,#fff);width:min(540px,96vw);max-height:86vh;border-radius:24px;padding:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
    .wt-sp-tabs{display:flex;gap:6px;flex-wrap:wrap}
    .wt-sp-tab{padding:7px 14px;border-radius:999px;border:0;background:var(--surface,#2b2633);color:var(--text,#fff);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
    .wt-sp-tab.on{background:var(--primary,#f472b6);color:var(--on-primary,#111)}
    .wt-sp-list{overflow-y:auto;display:flex;flex-direction:column;gap:8px;max-height:52vh}
    .wt-sp-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;background:var(--surface,#2b2633);font-size:13px}
    .wt-silent-banner{position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:9000;background:var(--card,#1e1b24);border:1px solid var(--primary,#f472b6);color:var(--text,#fff);padding:12px 16px;border-radius:18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;max-width:min(520px,92vw);box-shadow:0 12px 32px rgba(0,0,0,.45);font-size:13px}
  `;
  document.head.appendChild(style);

  async function getToken() {
    try {
      const c = window.sb || window.supabase?.createClient?.();
      return (await c?.auth?.getSession())?.data?.session?.access_token || null;
    } catch { return null; }
  }

  function openSoundPicker(videoId, videoTitle, onAttached) {
    let activeTab = "webify", query = "", prevAudio = null;
    const bg = document.createElement("div");
    bg.className = "wt-sp-bg";
    bg.innerHTML = `
      <div class="wt-sp-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <b style="font-size:16px">Add Sound to "${esc(videoTitle || "Video")}"</b>
          <button type="button" class="btn icon" id="wtSpClose">✕</button>
        </div>
        <div class="wt-sp-tabs">
          <button type="button" class="wt-sp-tab on" data-t="webify">Webify</button>
          <button type="button" class="wt-sp-tab" data-t="webtok">Web Tok Sounds</button>
          <button type="button" class="wt-sp-tab" data-t="deezer">Deezer / Music</button>
        </div>
        <div style="display:flex;gap:8px">
          <input type="text" id="wtSpQ" placeholder="Search songs, artists, or sounds…" style="flex:1;background:var(--bg,#121016);border:0;border-radius:999px;padding:9px 14px;color:var(--text,#fff);font:inherit;outline:0">
          <button type="button" class="btn primary" id="wtSpSearch">Search</button>
        </div>
        <div class="wt-sp-list" id="wtSpList">Loading sounds…</div>
      </div>`;
    document.body.appendChild(bg);
    const close = () => { if (prevAudio) { prevAudio.pause(); prevAudio.src = ""; } bg.remove(); };
    bg.querySelector("#wtSpClose").onclick = close;
    bg.onclick = e => { if (e.target === bg) close(); };

    async function loadTab() {
      const list = bg.querySelector("#wtSpList");
      list.innerHTML = '<div style="padding:12px;opacity:.7">Loading…</div>';
      try {
        let items = [];
        if (activeTab === "webtok") {
          const r = await fetch("/api/sounds");
          const j = await r.json().catch(() => ({}));
          items = (Array.isArray(j?.data) ? j.data : []).map(s => ({
            title: s.title, artist: s.artist || ("@" + (s.username || "user")),
            audio_url: s.audio_url, source: "webtok", cover_url: null
          }));
          if (query) {
            const ql = query.toLowerCase();
            items = items.filter(x => (x.title + " " + x.artist).toLowerCase().includes(ql));
          }
        } else {
          const q = query || (activeTab === "deezer" ? "top hits" : "trending");
          const r = await fetch(`/api/webify/discover?q=${encodeURIComponent(q)}`);
          const j = await r.json().catch(() => ({}));
          const all = Array.isArray(j?.data) ? j.data : [];
          items = (activeTab === "deezer" ? all.filter(x => x.source === "deezer" || x.preview_url) : all)
            .filter(x => x.preview_url || x.audio_url)
            .map(x => ({
              title: x.title || "Track", artist: x.artist || "Artist",
              audio_url: x.preview_url || x.audio_url, source: activeTab === "deezer" ? "deezer" : "webify",
              cover_url: x.cover_url || null
            }));
        }
        if (!items.length) { list.innerHTML = '<div style="padding:12px;opacity:.7">No playable sounds found.</div>'; return; }
        list.innerHTML = "";
        items.slice(0, 30).forEach(it => {
          const row = document.createElement("div");
          row.className = "wt-sp-row";
          row.innerHTML = `
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.title)}</div>
              <div style="font-size:12px;opacity:.75">${esc(it.artist)} · ${esc(it.source)}</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0">
              <button type="button" class="btn sm" data-p>Preview</button>
              <button type="button" class="btn sm primary" data-u>Attach</button>
            </div>`;
          row.querySelector("[data-p]").onclick = () => {
            if (prevAudio) prevAudio.pause();
            prevAudio = new Audio(it.audio_url);
            prevAudio.play().catch(() => {});
          };
          row.querySelector("[data-u]").onclick = async () => {
            const tok = await getToken();
            if (!tok) return;
            const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/attach-sound`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
              body: JSON.stringify(it)
            });
            if (res.ok) { close(); if (onAttached) onAttached(it); }
          };
          list.appendChild(row);
        });
      } catch (e) { list.innerHTML = `<div style="padding:12px;color:#fb7185">${esc(e.message)}</div>`; }
    }

    bg.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
      activeTab = b.dataset.t;
      bg.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === b));
      loadTab();
    });
    bg.querySelector("#wtSpSearch").onclick = () => { query = bg.querySelector("#wtSpQ").value.trim(); loadTab(); };
    bg.querySelector("#wtSpQ").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); query = e.target.value.trim(); loadTab(); } };
    loadTab();
  }

  let bgAudio = null;
  const trackCache = new Map();
  const promptedIds = new Set();

  function stopTrack() {
    if (bgAudio) { bgAudio.pause(); bgAudio.src = ""; bgAudio = null; }
  }

  async function checkSlide(slide) {
    if (!slide) return;
    const vid = slide.dataset.id || slide.getAttribute("data-video-id") || "";
    const videoEl = slide.querySelector("video");
    if (!vid || !videoEl) return;

    let track = trackCache.get(vid);
    if (track === undefined) {
      try {
        const r = await fetch(`/api/videos/sound-tracks?ids=${encodeURIComponent(vid)}`);
        const j = await r.json().catch(() => ({}));
        track = j?.data?.[vid] || null;
      } catch { track = null; }
      trackCache.set(vid, track);
    }
    stopTrack();
    if (track?.audio_url) {
      bgAudio = new Audio(track.audio_url);
      bgAudio.loop = true;
      bgAudio.volume = 0.85;
      if (!videoEl.paused) bgAudio.play().catch(() => {});
      videoEl.onplay = () => bgAudio && bgAudio.play().catch(() => {});
      videoEl.onpause = () => bgAudio && bgAudio.pause();
      return;
    }

    if (promptedIds.has(vid)) return;
    setTimeout(async () => {
      const hasAudio = typeof videoEl.mozHasAudio === "boolean" ? videoEl.mozHasAudio
        : (videoEl.audioTracks && typeof videoEl.audioTracks.length === "number") ? videoEl.audioTracks.length > 0
        : (typeof videoEl.webkitAudioDecodedByteCount === "number" && videoEl.readyState >= 3) ? videoEl.webkitAudioDecodedByteCount > 0
        : true;
      if (hasAudio) return;
      promptedIds.add(vid);
      const title = slide.querySelector("h3,.vid-title,.v-title")?.textContent?.trim() || "this video";
      const prev = document.querySelector(".wt-silent-banner");
      if (prev) prev.remove();
      const b = document.createElement("div");
      b.className = "wt-silent-banner";
      b.innerHTML = `<span>Hey, your video <b>${esc(title)}</b> doesn't have any sound. Would you like to add a sound to it?</span>
        <button type="button" class="btn sm primary" id="wtSbPick">Add Sound</button>
        <button type="button" class="btn sm" id="wtSbNo">Dismiss</button>`;
      document.body.appendChild(b);
      b.querySelector("#wtSbNo").onclick = () => b.remove();
      b.querySelector("#wtSbPick").onclick = () => {
        b.remove();
        openSoundPicker(vid, title, picked => {
          trackCache.set(vid, picked);
          checkSlide(slide);
        });
      };
    }, 900);
  }

  let lastVid = "";
  setInterval(() => {
    const cur = document.querySelector(".slide.active, .video-card.active") || [...document.querySelectorAll("video")].find(v => !v.paused)?.closest("[data-id]");
    const vid = cur?.dataset?.id || "";
    if (vid && vid !== lastVid) {
      lastVid = vid;
      checkSlide(cur);
    }
  }, 1200);
})();
