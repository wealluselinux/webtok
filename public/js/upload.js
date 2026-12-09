/* Dedicated /upload studio & batch upload (R2 direct upload + status bar + ETA + AI safety check + sound picker + TikTok URL importer) */
const MAX_INPUT_BYTES = 1024 * 1024 * 1024; // 1 GB
let upQueue = [], uploadUIReady = false, uploadedSounds = [], upPreviewAudio = null, upPreviewIdx = -1;
const _parseTags = s => typeof parseTags === "function"
  ? parseTags(s)
  : [...new Set(String(s || "").toLowerCase().match(/[a-z0-9_]{1,30}/g) || [])];


function isAutoTagsOn() {
  try { return JSON.parse(localStorage.getItem("wt_theme") || "{}").autoHashtags !== false; } catch { return true; }
}
function setAutoTagsPref(on) {
  try {
    const t = JSON.parse(localStorage.getItem("wt_theme") || "{}");
    t.autoHashtags = !!on;
    localStorage.setItem("wt_theme", JSON.stringify(t));
    if (typeof window.saveTheme === "function") window.saveTheme({ autoHashtags: !!on }).catch(() => {});
  } catch {}
}
function localQuickTags(title, desc) {
  const stop = new Set(["the","and","for","with","this","that","from","your","you","are","was","were","have","has","had","not","but","out","all","just","like","into","about","video","clip","mp4","mov","webm","new","my","our"]);
  const words = `${title || ""} ${desc || ""}`.toLowerCase().match(/[a-z0-9_]{3,20}/g) || [];
  const uniq = [...new Set(words.filter(w => !stop.has(w) && !/^\d+$/.test(w)))].slice(0, 4);
  if (!uniq.length) uniq.push("webtok", "fyp");
  return uniq.map(w => "#" + w).join(" ");
}
async function generateTagsForItem(item, idx, force = false) {
  if (!force && (!isAutoTagsOn() || item.manualTags)) return;
  const quick = localQuickTags(item.title, item.description);
  if (!item.tags || force) {
    item.tags = quick;
    const curIdx = upQueue.indexOf(item);
    const inp = curIdx >= 0 ? document.querySelector(`.up-tags[data-idx="${curIdx}"]`) : null;
    if (inp) inp.value = item.tags;
  }
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) return;
    const r = await fetch("/api/ai/hashtags", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ title: item.title || "", description: item.description || "" })
    });
    const j = await r.json().catch(() => ({}));
    const arr = j?.data?.hashtags;
    if (Array.isArray(arr) && arr.length && (force || (!item.manualTags && isAutoTagsOn()))) {
      item.tags = arr.map(t => "#" + String(t).replace(/^#+/, "")).join(" ");
      const curIdx = upQueue.indexOf(item);
      const inp = curIdx >= 0 ? document.querySelector(`.up-tags[data-idx="${curIdx}"]`) : null;
      if (inp) inp.value = item.tags;
    }
  } catch {}
}

function fmtEta(sec) {
  if (!isFinite(sec) || sec <= 0) return "almost done";
  if (sec < 60) return `~${sec}s left`;
  const m = Math.floor(sec / 60), s = sec % 60;
  return `~${m}m ${s}s left`;
}

function setStatusBar(phase, pct, etaText) {
  const wrap = $("upBarWrap");
  if (!wrap) return;
  wrap.classList.remove("hidden");
  $("upPhase").textContent = phase;
  $("upStats").textContent = etaText ? `${pct}% · ${etaText}` : `${pct}%`;
  $("upBarFill").style.width = `${Math.min(100, Math.max(0, pct))}%`;
}

function hideStatusBar() {
  const wrap = $("upBarWrap");
  if (wrap) wrap.classList.add("hidden");
}

function stopSoundPreview() {
  if (upPreviewAudio) {
    upPreviewAudio.pause();
    upPreviewAudio.src = "";
  }
  upPreviewIdx = -1;
  document.querySelectorAll(".up-snd-prev").forEach(b => {
    b.innerHTML = '<span class="ms" style="font-size:16px">play_arrow</span>Preview';
  });
}

async function loadUploadSounds() {
  try {
    const r = await fetch("/api/sounds");
    const j = await r.json();
    uploadedSounds = Array.isArray(j?.data) ? j.data : [];
  } catch {
    uploadedSounds = [];
  }
  if ($("uploadPageMount") || $("uploadDlg")?.open) renderUpQueue();
}

function soundSelectHtml(selectedId) {
  const opts = uploadedSounds.map(s => {
    const label = `${s.title}${s.artist && s.artist !== "Original sound" ? " — " + s.artist : ""} (@${s.username || "user"})`;
    return `<option value="${escapeHtml(s.id)}" ${s.id === selectedId ? "selected" : ""}>${escapeHtml(label)}</option>`;
  }).join("");
  return `<option value="">Original video audio (no added sound)</option>${opts ? `<optgroup label="Uploaded Sounds">${opts}</optgroup>` : ""}`;
}


function checkVideoHasAudio(url) {
  return new Promise(resolve => {
    const v = document.createElement("video");
    v.muted = false; v.volume = 0; v.preload = "auto"; v.src = url;
    let settled = false;
    const finish = has => { if (settled) return; settled = true; try { v.pause(); v.src = ""; } catch {} resolve(has); };
    v.onloadeddata = () => {
      try {
        if (typeof v.mozHasAudio === "boolean") return finish(v.mozHasAudio);
        if (v.audioTracks && typeof v.audioTracks.length === "number") return finish(v.audioTracks.length > 0);
        v.play().then(() => {
          setTimeout(() => {
            if (typeof v.webkitAudioDecodedByteCount === "number") finish(v.webkitAudioDecodedByteCount > 0);
            else finish(true);
          }, 350);
        }).catch(() => finish(true));
      } catch { finish(true); }
    };
    v.onerror = () => finish(true);
    setTimeout(() => finish(true), 2200);
  });
}

function openUploadSoundPicker(videoTitle, onPick) {
  let activeTab = "webify", query = "";
  let prevAudio = null;
  const bg = document.createElement("div");
  bg.className = "up-sp-bg";
  bg.innerHTML = `
    <div class="up-sp-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <b style="font-size:16px">Add Sound to "${escapeHtml(videoTitle || "Video")}"</b>
        <button type="button" class="btn icon" id="upSpClose">✕</button>
      </div>
      <div class="up-sp-tabs">
        <button type="button" class="up-or on" data-t="webify">Webify</button>
        <button type="button" class="up-or" data-t="webtok">Web Tok Sounds</button>
        <button type="button" class="up-or" data-t="deezer">Deezer / Music</button>
      </div>
      <div style="display:flex;gap:8px">
        <input type="text" id="upSpQ" placeholder="Search songs, artists, or sounds…" style="flex:1;background:var(--bg);border:0;border-radius:999px;padding:9px 14px;color:var(--text);font:inherit;outline:0">
        <button type="button" class="btn primary" id="upSpSearch">Search</button>
      </div>
      <div class="up-sp-list" id="upSpList">Loading sounds…</div>
    </div>`;
  document.body.appendChild(bg);
  const close = () => { if (prevAudio) { prevAudio.pause(); prevAudio.src = ""; } bg.remove(); };
  bg.querySelector("#upSpClose").onclick = close;
  bg.onclick = e => { if (e.target === bg) close(); };

  async function loadTab() {
    const list = bg.querySelector("#upSpList");
    list.innerHTML = '<div style="padding:12px;color:var(--muted)">Loading…</div>';
    try {
      let items = [];
      if (activeTab === "webtok") {
        const r = await fetch("/api/sounds");
        const j = await r.json().catch(() => ({}));
        items = (Array.isArray(j?.data) ? j.data : []).map(s => ({
          id: s.id, title: s.title, artist: s.artist || ("@" + (s.username || "user")),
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
            id: "", title: x.title || "Track", artist: x.artist || "Artist",
            audio_url: x.preview_url || x.audio_url, source: activeTab === "deezer" ? "deezer" : "webify",
            cover_url: x.cover_url || null
          }));
      }
      if (!items.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted)">No playable sounds found. Try another search.</div>'; return; }
      list.innerHTML = "";
      items.slice(0, 30).forEach(it => {
        const row = document.createElement("div");
        row.className = "up-sp-item";
        row.innerHTML = `
          <div style="min-width:0;flex:1">
            <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(it.title)}</div>
            <div style="font-size:12px;color:var(--muted)">${escapeHtml(it.artist)} · ${escapeHtml(it.source)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0">
            <button type="button" class="btn sm" data-p>Preview</button>
            <button type="button" class="btn sm primary" data-u>Use</button>
          </div>`;
        row.querySelector("[data-p]").onclick = () => {
          if (prevAudio) prevAudio.pause();
          prevAudio = new Audio(it.audio_url);
          prevAudio.play().catch(() => {});
        };
        row.querySelector("[data-u]").onclick = () => { close(); onPick(it); };
        list.appendChild(row);
      });
    } catch (e) { list.innerHTML = `<div style="padding:12px;color:var(--bad)">${escapeHtml(e.message)}</div>`; }
  }

  bg.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
    activeTab = b.dataset.t;
    bg.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === b));
    loadTab();
  });
  bg.querySelector("#upSpSearch").onclick = () => { query = bg.querySelector("#upSpQ").value.trim(); loadTab(); };
  bg.querySelector("#upSpQ").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); query = e.target.value.trim(); loadTab(); } };
  loadTab();
}

function captureVideoFrame(url) {
  return new Promise(resolve => {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "metadata"; v.src = url;
    const done = out => { v.src = ""; resolve(out); };
    v.onloadeddata = () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch { done(""); } };
    v.onseeked = () => {
      try {
        const c = document.createElement("canvas");
        const sc = Math.min(360 / (v.videoWidth || 360), 360 / (v.videoHeight || 360), 1);
        c.width = Math.max(1, Math.round((v.videoWidth || 360) * sc));
        c.height = Math.max(1, Math.round((v.videoHeight || 360) * sc));
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        done(c.toDataURL("image/jpeg", 0.7));
      } catch { done(""); }
    };
    v.onerror = () => done("");
    setTimeout(() => done(""), 3000);
  });
}

function captureImageFrame(url) {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        const sc = Math.min(360 / (img.naturalWidth || 360), 360 / (img.naturalHeight || 360), 1);
        c.width = Math.max(1, Math.round((img.naturalWidth || 360) * sc));
        c.height = Math.max(1, Math.round((img.naturalHeight || 360) * sc));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.7));
      } catch { resolve(""); }
    };
    img.onerror = () => resolve("");
    img.src = url;
    setTimeout(() => resolve(""), 3000);
  });
}

async function uploadToSupabaseStorage(file, path, token, onProgress, bucket = "videos") {
  const ct = file.type || (bucket === "sounds" ? "audio/mpeg" : "video/mp4");
  const pre = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ bucket, path, contentType: ct })
  });
  const info = await pre.json().catch(() => ({}));
  if (!pre.ok || !info.uploadUrl) throw new Error((info.error && info.error.message) || "Could not start upload.");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const startedAt = Date.now();
    xhr.open("PUT", info.uploadUrl);
    xhr.setRequestHeader("Content-Type", ct);
    if (info.provider === "gdrive") {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }
    xhr.timeout = 300000;
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) {
        const pct = Math.round((e.loaded / e.total) * 100);
        const elapsed = (Date.now() - startedAt) / 1000;
        const eta = pct >= 3 ? fmtEta(Math.round((elapsed / pct) * (100 - pct))) : "estimating…";
        onProgress(pct, eta);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (info.provider === "gdrive") {
          let j = {};
          try { j = JSON.parse(xhr.responseText || "{}"); } catch {}
          if (j.error || !j.data?.publicUrl || !j.data?.storagePath) {
            return reject(new Error(j.error?.message || "Google Drive upload failed."));
          }
          return resolve({ url: j.data.publicUrl, storagePath: j.data.storagePath });
        }
        return resolve({ url: info.publicUrl, storagePath: path });
      }
      let msg = `Upload failed (${xhr.status})`;
      try { const j = JSON.parse(xhr.responseText || "{}"); if (j.error?.message) msg = j.error.message; } catch {}
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.ontimeout = () => reject(new Error("Upload timed out."));
    xhr.send(file);
  });
}

function initFullUploadUI(targetEl) {
  if (uploadUIReady) return;
  uploadUIReady = true;
  const pageMount = targetEl || $("uploadPageMount");
  const dlg = $("uploadDlg");
  const host = pageMount || dlg;
  if (!host) return;
  const isPage = !!pageMount;

  const style = document.createElement("style");
  style.textContent = `
    #uploadDlg{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border-radius:0;padding:0;background:var(--bg);color:var(--text);overflow:hidden}
    #uploadDlg[open]{display:flex;flex-direction:column}
    .up-top{display:flex;align-items:center;justify-content:space-between;padding:16px 24px;border-bottom:1px solid var(--surface);background:var(--bg);gap:12px;flex-wrap:wrap}
    .up-top h2{font-size:22px;font-weight:700}
    .up-body{flex:1;overflow-y:auto;padding:24px;max-width:860px;width:100%;margin:0 auto;display:flex;flex-direction:column;gap:18px}
    .up-page-card{background:var(--bg);border-radius:var(--r-xl);display:flex;flex-direction:column;gap:18px}
    .up-page-card .up-top{padding:8px 0 16px;background:transparent}
    .up-page-card .up-body{padding:0;overflow:visible}
    .up-drop{background:var(--md-sys-color-surface-container,var(--card));border:2px dashed var(--primary);border-radius:28px;padding:28px 20px;text-align:center;cursor:pointer;transition:transform .2s var(--spring),background .18s}
    .up-drop:hover{transform:scale(.995);background:var(--md-sys-color-surface-container-high,var(--card))}
    .up-drop b{display:block;font-size:17px;margin-bottom:4px}
    .up-drop span{font-size:13px;color:var(--muted)}
    .up-bar-wrap{background:var(--md-sys-color-surface-container,var(--card));border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:24px;padding:16px 20px;display:flex;flex-direction:column;gap:10px}
    .up-bar-wrap.hidden{display:none}
    .up-bar-head{display:flex;justify-content:space-between;align-items:center;font-size:14px;font-weight:600;gap:10px}
    .up-bar-track{width:100%;height:10px;border-radius:9999px;background:var(--md-sys-color-surface-container-highest,var(--surface));overflow:hidden}
    .up-bar-fill{height:100%;width:0%;border-radius:9999px;background:var(--primary);transition:width .2s ease}
    .up-list{display:flex;flex-direction:column;gap:12px}
    .up-card{display:flex;gap:16px;background:var(--md-sys-color-surface-container,var(--surface));border:1px solid var(--md-sys-color-outline-variant,transparent);padding:16px;border-radius:28px;align-items:center;flex-wrap:wrap}
    .up-prev{width:76px;height:104px;border-radius:16px;background:#000;object-fit:contain;flex-shrink:0}
    .up-prev-wrap{position:relative;flex-shrink:0}
    .up-photo-badge{position:absolute;bottom:6px;left:6px;background:rgba(0,0,0,.78);color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;display:inline-flex;align-items:center;gap:3px}
    .up-photo-thumbs{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
    .up-photo-thumbs img{width:40px;height:40px;border-radius:10px;object-fit:cover;background:#000}
    .up-fields{flex:1;min-width:220px;display:flex;flex-direction:column;gap:10px}
    .up-meta{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted);gap:8px}
    .up-orients{display:flex;gap:6px;flex-wrap:wrap}
    .up-or{padding:7px 14px;border-radius:9999px;font-size:12px;font-weight:600;background:var(--md-sys-color-surface-container-high,var(--card));color:var(--text);display:inline-flex;align-items:center;gap:4px}
    .up-or.on{background:var(--md-sys-color-secondary-container,var(--primary));color:var(--md-sys-color-on-secondary-container,var(--on-primary))}
    .up-snd-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .up-snd{flex:1;min-width:190px;padding:9px 14px;border-radius:999px;border:0;background:var(--bg);color:var(--text);font:inherit;font-size:13px;outline:0}
    .up-snd-prev:disabled{opacity:.45;cursor:default}
    .up-snd-link{font-size:12px;font-weight:700;color:var(--primary);text-decoration:none;white-space:nowrap}
    .up-snd-link:hover{text-decoration:underline}
    .up-tt-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--card);padding:12px 16px;border-radius:var(--r-xl)}
    .up-tt-stk-card,.up-studio-card{background:var(--card);padding:14px 16px;border-radius:var(--r-xl);display:flex;flex-direction:column;gap:10px}
    .up-tt-stk-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .up-tt-stk-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .up-tt-stk-log{background:var(--bg);border-radius:16px;padding:10px 14px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;max-height:150px;overflow-y:auto;white-space:pre-wrap;color:var(--text)}
    .up-tt-stk-log.hidden{display:none}
    .up-tt-stk-prev{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .up-tt-stk-prev img{width:48px;height:48px;object-fit:contain;border-radius:12px;background:var(--bg);padding:3px}
    .up-silent-alert{background:rgba(251,191,36,.14);border:1px solid rgba(251,191,36,.35);color:var(--text);padding:10px 12px;border-radius:14px;font-size:12.5px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .up-sp-bg{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px}
    .up-sp-card{background:var(--card);color:var(--text);width:min(540px,96vw);max-height:86vh;border-radius:24px;padding:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
    .up-sp-tabs{display:flex;gap:6px;flex-wrap:wrap}
    .up-sp-list{overflow-y:auto;display:flex;flex-direction:column;gap:8px;max-height:52vh}
    .up-sp-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;background:var(--surface);font-size:13px}
  `;
  document.head.appendChild(style);
  if (isPage) host.classList.add("up-page-card");

  host.innerHTML = `
    <div class="up-top">
      <div style="display:flex;align-items:center;gap:12px">
        ${isPage ? `<a class="btn icon" href="/scroll" title="Back to Feed"><span class="ms">arrow_back</span></a>` : `<button type="button" class="btn icon" id="upClose">✕</button>`}
        <h2>Upload videos &amp; photos</h2>
      </div>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;cursor:pointer;background:var(--surface);padding:6px 12px;border-radius:999px">
          <input type="checkbox" id="upAutoTags" style="accent-color:var(--primary)">Auto hashtags
        </label>
        <span class="hint" id="upHint" style="margin:0"></span>
        <button type="button" class="btn primary" id="upSubmit">Upload all</button>
      </div>
    </div>
    <div class="up-body">
      <label class="up-drop" for="upFile">
        <b>Choose videos or photos to upload</b>
        <span>MP4, WebM, MOV, JPG, PNG, WebP, or GIF · Edit videos &amp; photos in our built-in CapCut-style Studio · Add text, transitions &amp; templates</span>
      </label>
      <input type="file" id="upFile" accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,image/gif" multiple hidden>

      <!-- WebTok Studio & Auto-Templates -->
      <div class="up-studio-card" id="upStudioBox">
        <div class="up-tt-stk-head">
          <b style="font-size:15px;display:inline-flex;align-items:center;gap:6px"><span class="ms" style="font-size:20px;color:var(--primary)">movie_edit</span>WebTok Studio &amp; Auto-Templates <span style="font-size:10px;background:var(--primary);color:var(--on-primary);padding:2px 8px;border-radius:999px">PRO FREE</span></b>
          <button type="button" class="btn primary sm" id="upOpenStudioBtn"><span class="ms" style="font-size:17px">auto_fix_high</span>Open Full Editor</button>
        </div>
        <div style="font-size:12.5px;color:var(--muted)">Pick a template below &amp; choose any video or photos — WebTok automatically builds the edit for you (cuts, flips, transitions, text &amp; beats)!</div>
        <div id="upTplGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:10px"></div>
        <input type="file" id="upTplFile" accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,image/gif" multiple hidden>
      </div>

      <div class="up-tt-row">
        <input type="url" id="upTiktokUrl" placeholder="Or paste a TikTok (video or photo post), YouTube video, or YouTube Shorts link…" style="flex:1;min-width:220px;background:var(--bg);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit;outline:0">
        <button type="button" class="btn primary" id="upTiktokBtn">Import Post</button>
      </div>
      <div class="up-tt-stk-card up-tt-auto-card" id="upTtAutoCard">
        <div class="up-tt-stk-head">
          <b style="font-size:14.5px;display:inline-flex;align-items:center;gap:6px"><span class="ms" style="font-size:19px;color:var(--primary)">sync</span>TikTok Account Importer &amp; Auto-Importer</b>
          <span style="font-size:12px;color:var(--muted)">Import videos from a TikTok account or auto-import new posts on a schedule</span>
        </div>
        <div class="up-tt-stk-row">
          <input type="text" id="upTtAcctUser" placeholder="@tiktok_username" style="flex:1;min-width:170px;background:var(--bg);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit;outline:0">
          <select id="upTtAutoInt" style="background:var(--bg);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit;font-size:13px;outline:0">
            <option value="10">Every 10 min</option>
            <option value="30" selected>Every 30 min</option>
            <option value="60">Every 1 hour</option>
            <option value="360">Every 6 hours</option>
            <option value="1440">Every 24 hours</option>
          </select>
          <button type="button" class="btn primary sm" id="upTtAcctImportBtn">Import Videos Now</button>
          <button type="button" class="btn tonal sm" id="upTtAutoAddBtn">+ Auto-Import</button>
        </div>
        <div class="hint" id="upTtAutoHint" style="margin:0"></div>
        <div id="upTtAutoList" style="display:flex;flex-direction:column;gap:8px"></div>
      </div>

      <div class="up-tt-stk-card">
        <div class="up-tt-stk-head">
          <b style="font-size:14px;display:inline-flex;align-items:center;gap:6px"><span class="ms" style="font-size:18px;color:var(--primary)">emoji_emotions</span>Grab Stickers from TikTok Comments</b>
          <span style="font-size:12px;color:var(--muted)">Saves comment stickers directly to your sticker picker</span>
        </div>
        <div class="up-tt-stk-row">
          <input type="url" id="upTtStkUrl" placeholder="Paste TikTok video link to grab comment stickers…" style="flex:1;min-width:200px;background:var(--bg);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit;outline:0">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;background:var(--bg);padding:6px 12px;border-radius:999px">
            Max
            <input type="number" id="upTtStkMax" min="1" max="50" value="10" style="width:52px;background:transparent;border:0;color:var(--text);font:inherit;font-weight:700;outline:0;text-align:center">
          </label>
          <button type="button" class="btn primary" id="upTtStkBtn">Grab Stickers</button>
        </div>
        <div class="up-tt-stk-log hidden" id="upTtStkLog"></div>
        <div class="up-tt-stk-prev hidden" id="upTtStkPrev"></div>
      </div>
      <div class="up-bar-wrap hidden" id="upBarWrap">
        <div class="up-bar-head">
          <span id="upPhase">Preparing…</span>
          <span id="upStats" style="color:var(--primary)">0%</span>
        </div>
        <div class="up-bar-track"><div class="up-bar-fill" id="upBarFill"></div></div>
      </div>
      <div class="up-list" id="upQueue"></div>
    </div>`;

  if ($("upAutoTags")) {
    $("upAutoTags").checked = isAutoTagsOn();
    $("upAutoTags").onchange = e => setAutoTagsPref(e.target.checked);
  }
  if (!isPage && dlg) {
    dlg.addEventListener("close", stopSoundPreview);
    $("upClose").onclick = () => { stopSoundPreview(); dlg.close(); };
  }
  $("upFile").onchange = e => {
    const picked = [...(e.target.files || [])];
    const imgs = picked.filter(f => /^image\//i.test(f.type));
    const vids = picked.filter(f => !/^image\//i.test(f.type));

    if (imgs.length) {
      const first = imgs[0];
      const defTitle = first.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 100);
      const urls = imgs.map(f => URL.createObjectURL(f));
      const item = {
        mediaType: "photo",
        file: first,
        photoFiles: imgs,
        photoUrls: urls,
        title: defTitle || "Photo post",
        description: "",
        captions: "",
        tags: "",
        manualTags: false,
        orientation: "portrait",
        soundId: "",
        soundFile: null,
        soundFileUrl: "",
        soundMeta: null,
        isSilent: true,
        status: "Ready",
        url: urls[0]
      };
      if (isAutoTagsOn()) item.tags = localQuickTags(defTitle, "");
      const imgProbe = new Image();
      imgProbe.onload = () => {
        if (imgProbe.naturalWidth > imgProbe.naturalHeight * 1.15) item.orientation = "landscape";
        else if (Math.abs(imgProbe.naturalWidth - imgProbe.naturalHeight) <= imgProbe.naturalWidth * 0.15) item.orientation = "square";
        renderUpQueue();
      };
      imgProbe.src = urls[0];
      upQueue.push(item);
      const newIdx = upQueue.length - 1;
      if (isAutoTagsOn()) setTimeout(() => generateTagsForItem(item, newIdx, false), 50);
    }

    vids.forEach(file => {
      const defTitle = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 100);
      const item = { mediaType: "video", file, title: defTitle, description: "", captions: "", tags: "", manualTags: false, orientation: "portrait", soundId: "", soundFile: null, soundFileUrl: "", soundMeta: null, status: "Ready", url: URL.createObjectURL(file) };
      if (isAutoTagsOn()) item.tags = localQuickTags(defTitle, "");
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.src = item.url;
      probe.onloadedmetadata = () => {
        if (probe.videoWidth > probe.videoHeight * 1.15) item.orientation = "landscape";
        else if (Math.abs(probe.videoWidth - probe.videoHeight) <= probe.videoWidth * 0.15) item.orientation = "square";
        renderUpQueue();
      };
      checkVideoHasAudio(item.url).then(has => { if (!has) { item.isSilent = true; renderUpQueue(); } });
      upQueue.push(item);
      const newIdx = upQueue.length - 1;
      if (isAutoTagsOn()) setTimeout(() => generateTagsForItem(item, newIdx, false), 50);
    });
    e.target.value = "";
    renderUpQueue();
  };
  const importTiktok = async () => {
    const inp = $("upTiktokUrl"), btn = $("upTiktokBtn"), hint = $("upHint");
    const url = (inp?.value || "").trim();
    if (!url) { hint.textContent = "Paste a TikTok, YouTube, or YouTube Shorts link first."; hint.className = "hint bad"; return; }
    const isYt = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test((() => { try { return new URL(url).hostname; } catch { return ""; } })());
    const endpoint = isYt ? "/api/videos/import-youtube" : "/api/videos/import-tiktok";
    const srcLabel = isYt ? (/\/shorts\//i.test(url) ? "YouTube Short" : "YouTube video") : "TikTok post";
    btn.disabled = true;
    btn.textContent = "Importing…";
    hint.className = "hint";
    hint.textContent = `Grabbing ${srcLabel} & info…`;
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in first to import posts.");
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ url })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error?.message || `Could not import ${srcLabel} link.`);
      const info = j.data;
      const tagsStr = Array.isArray(info.hashtags) && info.hashtags.length ? info.hashtags.join(" ") : "";

      if (info.mediaType === "photo" && Number(info.imageCount) > 0) {
        const photoFiles = [];
        const photoUrls = [];
        const total = Math.min(35, Number(info.imageCount));
        const slug = (info.author || "tiktok").replace(/[^a-z0-9_-]/gi, "") || "tiktok";
        for (let k = 0; k < total; k++) {
          hint.textContent = `Downloading TikTok photo ${k + 1} of ${total}…`;
          const pr = await fetch(`/api/videos/import-tiktok/${encodeURIComponent(info.importId)}/photo/${k}`, {
            headers: { Authorization: `Bearer ${session.access_token}` }
          });
          if (!pr.ok) {
            const pj = await pr.json().catch(() => ({}));
            throw new Error(pj.error?.message || `Could not download photo ${k + 1}.`);
          }
          const blob = await pr.blob();
          const ct = blob.type && /^image\//i.test(blob.type) ? blob.type : "image/jpeg";
          const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : ct.includes("gif") ? "gif" : "jpg";
          const f = new File([blob], `${slug}-photo-${k + 1}.${ext}`, { type: ct });
          photoFiles.push(f);
          photoUrls.push(URL.createObjectURL(f));
        }

        let soundFile = null, soundFileUrl = "", soundMeta = null;
        if (info.hasAudio) {
          hint.textContent = "Downloading TikTok sound…";
          try {
            const ar = await fetch(`/api/videos/import-tiktok/${encodeURIComponent(info.importId)}/audio`, {
              headers: { Authorization: `Bearer ${session.access_token}` }
            });
            if (ar.ok) {
              const ablob = await ar.blob();
              if (ablob.size > 0) {
                const act = ablob.type && /^audio\//i.test(ablob.type) ? ablob.type : "audio/mpeg";
                const aext = act.includes("mp4") || act.includes("m4a") ? "m4a" : act.includes("ogg") ? "ogg" : "mp3";
                soundFile = new File([ablob], `${slug}-sound.${aext}`, { type: act });
                soundFileUrl = URL.createObjectURL(soundFile);
                soundMeta = {
                  title: info.audioTitle || (info.author ? `Original sound — @${info.author}` : "TikTok Sound"),
                  artist: info.audioAuthor || (info.author ? `@${info.author}` : "TikTok"),
                  source: "tiktok"
                };
              }
            }
          } catch {}
        }

        const item = {
          mediaType: "photo",
          file: photoFiles[0],
          photoFiles,
          photoUrls,
          title: info.title || "TikTok Photo Post",
          description: info.description || "",
          captions: "",
          tags: tagsStr,
          manualTags: !!tagsStr,
          orientation: "portrait",
          soundId: "",
          soundFile,
          soundFileUrl,
          soundMeta,
          isSilent: !soundFile,
          status: "Ready",
          url: photoUrls[0]
        };
        if (!item.tags && isAutoTagsOn()) item.tags = localQuickTags(item.title, item.description);
        const imgProbe = new Image();
        imgProbe.onload = () => {
          if (imgProbe.naturalWidth > imgProbe.naturalHeight * 1.15) item.orientation = "landscape";
          else if (Math.abs(imgProbe.naturalWidth - imgProbe.naturalHeight) <= imgProbe.naturalWidth * 0.15) item.orientation = "square";
          else item.orientation = "portrait";
          renderUpQueue();
        };
        imgProbe.src = photoUrls[0];
        upQueue.push(item);
        const newIdx = upQueue.length - 1;
        if (!item.manualTags && isAutoTagsOn()) setTimeout(() => generateTagsForItem(item, newIdx, false), 50);
        inp.value = "";
        renderUpQueue();
        hint.textContent = `Added TikTok photo post (${photoFiles.length} photo${photoFiles.length === 1 ? "" : "s"}${soundFile ? " + sound" : ""}) to upload queue!`;
        hint.className = "hint ok";
        return;
      }

      hint.textContent = "Downloading video to queue…";
      const fr = await fetch(`/api/videos/import-tiktok/${encodeURIComponent(info.importId)}/file`, {
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      if (!fr.ok) {
        const fj = await fr.json().catch(() => ({}));
        throw new Error(fj.error?.message || `Could not download ${srcLabel}.`);
      }
      const blob = await fr.blob();
      const fname = `${(info.author || (isYt ? "youtube" : "tiktok")).replace(/[^a-z0-9_-]/gi, "")}-${isYt ? "yt" : "tiktok"}.mp4`;
      const file = new File([blob], fname, { type: "video/mp4" });
      const item = {
        mediaType: "video",
        file,
        title: info.title || srcLabel,
        description: info.description || "",
        captions: "",
        tags: tagsStr,
        manualTags: !!tagsStr,
        orientation: info.orientation || "portrait",
        soundId: "",
        soundFile: null,
        soundFileUrl: "",
        soundMeta: null,
        status: "Ready",
        url: URL.createObjectURL(file)
      };
      if (!item.tags && isAutoTagsOn()) item.tags = localQuickTags(item.title, item.description);
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.src = item.url;
      probe.onloadedmetadata = () => {
        if (probe.videoWidth > probe.videoHeight * 1.15) item.orientation = "landscape";
        else if (Math.abs(probe.videoWidth - probe.videoHeight) <= probe.videoWidth * 0.15) item.orientation = "square";
        else item.orientation = "portrait";
        renderUpQueue();
      };
      upQueue.push(item);
      const newIdx = upQueue.length - 1;
      if (!item.manualTags && isAutoTagsOn()) setTimeout(() => generateTagsForItem(item, newIdx, false), 50);
      inp.value = "";
      renderUpQueue();
      hint.textContent = `Added ${srcLabel} to upload queue!`;
      hint.className = "hint ok";
    } catch (e) {
      hint.textContent = e.message || "Post import failed.";
      hint.className = "hint bad";
    } finally {
      btn.disabled = false;
      btn.textContent = "Import Post";
    }
  };
  $("upTiktokBtn").onclick = importTiktok;
  $("upTiktokUrl").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); importTiktok(); } };
  const grabTiktokStickers = async () => {
    const inp = $("upTtStkUrl"), maxIn = $("upTtStkMax"), btn = $("upTtStkBtn"), logEl = $("upTtStkLog"), prevEl = $("upTtStkPrev");
    const url = (inp?.value || "").trim();
    const maxStickers = Math.max(1, Math.min(50, parseInt(maxIn?.value || "10", 10) || 10));
    const appendLog = msg => {
      if (!logEl) return;
      logEl.classList.remove("hidden");
      const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      logEl.textContent += (logEl.textContent ? "\n" : "") + `[${ts}] ${msg}`;
      logEl.scrollTop = logEl.scrollHeight;
    };
    if (!url) {
      logEl.textContent = "";
      appendLog("Paste a TikTok video link first.");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Grabbing…";
    logEl.textContent = "";
    prevEl.innerHTML = "";
    prevEl.classList.add("hidden");
    appendLog(`Starting TikTok comment sticker grabber (max ${maxStickers})...`);
    appendLog("Connecting to server & fetching TikTok comments...");
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in first to grab stickers.");
      const r = await fetch("/api/stickers/grab-tiktok", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ url, maxStickers })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error?.message || "Could not grab stickers from TikTok.");
      const d = j.data || {};
      (d.log || []).forEach(line => appendLog(line));
      const added = Array.isArray(d.added) ? d.added : [];
      if (added.length) {
        prevEl.classList.remove("hidden");
        added.forEach(s => {
          const img = document.createElement("img");
          img.src = s.url;
          img.alt = s.name || "sticker";
          img.title = s.name || "sticker";
          prevEl.appendChild(img);
        });
        if (typeof window.stickersLoaded !== "undefined") window.stickersLoaded = false;
        const pn = $("stkPanel");
        if (pn) delete pn.dataset.ready;
      }
    } catch (e) {
      appendLog(`Error: ${e.message || "Failed to grab stickers."}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Grab Stickers";
    }
  };
  $("upTtStkBtn").onclick = grabTiktokStickers;
  $("upTtStkUrl").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); grabTiktokStickers(); } };
  $("upSubmit").onclick = submitBatchUpload;

  // Wire WebTok Studio & Auto-Templates (Sparta Remix 2408 + more)
  function addExportedToQueue(res) {
    if (!res || !res.file) return;
    const url = URL.createObjectURL(res.file);
    const isPhoto = res.mediaType === "photo";
    const baseTitle = res.templateName === "sparta_2408"
      ? "Sparta Remix (2408)"
      : res.templateName ? res.templateName.replace(/_/g, " ") : (isPhoto ? "Edited Photo" : "Studio Edit");
    const item = isPhoto
      ? {
          mediaType: "photo", file: res.file, photoFiles: [res.file], photoUrls: [url],
          title: baseTitle, description: "", captions: "", tags: isAutoTagsOn() ? localQuickTags(baseTitle, "") : "",
          manualTags: false, orientation: res.orientation || "portrait", soundId: "", soundFile: null, soundFileUrl: "",
          soundMeta: null, isSilent: true, status: "Edited in Studio", url
        }
      : {
          mediaType: "video", file: res.file, title: baseTitle, description: "", captions: "",
          tags: isAutoTagsOn() ? localQuickTags(baseTitle, "") : "", manualTags: false,
          orientation: res.orientation || "portrait", soundId: "", soundFile: null, soundFileUrl: "",
          soundMeta: null, isSilent: false, status: "Edited in Studio", url
        };
    upQueue.push(item);
    renderUpQueue();
  }

  let pendingTemplateId = null;
  const tplGrid = $("upTplGrid");
  const tplFile = $("upTplFile");
  if (tplGrid && Array.isArray(window.WEBTOK_TEMPLATES)) {
    window.WEBTOK_TEMPLATES.forEach(tpl => {
      const card = document.createElement("button");
      card.type = "button";
      card.style.cssText = "text-align:left;border:1px solid var(--md-sys-color-outline-variant,transparent);background:var(--bg);color:var(--text);border-radius:18px;padding:12px;cursor:pointer;display:flex;flex-direction:column;gap:5px;font:inherit;transition:transform .15s,border-color .15s";
      card.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <span style="display:inline-flex;align-items:center;gap:5px;font-weight:800;font-size:13px"><span class="ms" style="color:${tpl.color};font-size:19px">${tpl.icon}</span>${escapeHtml(tpl.name)}</span>
          <span style="font-size:9.5px;font-weight:800;background:${tpl.color};color:#fff;padding:2px 6px;border-radius:999px">${tpl.badge}</span>
        </div>
        <span style="font-size:11.5px;color:var(--muted);line-height:1.35">${escapeHtml(tpl.desc)}</span>`;
      card.onclick = () => {
        pendingTemplateId = tpl.id;
        if (tplFile) tplFile.click();
      };
      tplGrid.appendChild(card);
    });
  }
  if (tplFile) {
    tplFile.onchange = e => {
      const picked = [...(e.target.files || [])];
      e.target.value = "";
      if (!picked.length || typeof window.openWebTokStudio !== "function") return;
      window.openWebTokStudio({
        initialFiles: picked,
        initialTemplate: pendingTemplateId,
        onExport: addExportedToQueue
      });
      pendingTemplateId = null;
    };
  }
  const openStudioBtn = $("upOpenStudioBtn");
  if (openStudioBtn) {
    openStudioBtn.onclick = () => {
      if (typeof window.openWebTokStudio !== "function") return;
      window.openWebTokStudio({ initialFiles: [], onExport: addExportedToQueue });
    };
  }

  // Wire TikTok Account Importer & Auto-Importer Schedules
  async function ttAutoFetch(url, opts = {}) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) { location.href = "/login"; return null; }
    const r = await fetch(url, {
      ...opts,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token, ...(opts.headers || {}) }
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error?.message || `Request failed (${r.status})`);
    return j.data;
  }

  async function loadTtAutoSchedules() {
    const box = $("upTtAutoList");
    if (!box) return;
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.access_token) return;
      const list = await ttAutoFetch("/api/tiktok-schedules");
      if (!Array.isArray(list) || !list.length) {
        box.innerHTML = '<div style="font-size:12px;color:var(--muted)">No active auto-importer schedules yet. Enter a TikTok @username and click <b>+ Auto-Import</b>!</div>';
        return;
      }
      box.innerHTML = "";
      list.forEach(s => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--bg);padding:10px 14px;border-radius:16px";
        row.innerHTML = `
          <div style="min-width:0;flex:1">
            <div style="font-weight:700;font-size:13.5px">@${escapeHtml(s.tiktok_username)} · Every ${s.interval_minutes}m <span style="font-size:11px;padding:2px 7px;border-radius:999px;background:${s.enabled ? "rgba(74,222,128,.18)" : "rgba(255,255,255,.1)"};color:${s.enabled ? "#4ade80" : "var(--muted)"}">${s.enabled ? "Active" : "Paused"}</span></div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px">${escapeHtml(s.last_status || "Waiting for next run")}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm primary" data-run>Run Now</button>
            <button type="button" class="btn sm tonal" data-tog>${s.enabled ? "Pause" : "Resume"}</button>
            <button type="button" class="btn sm" data-del style="background:#dc2626;color:#fff">Delete</button>
          </div>`;
        row.querySelector("[data-run]").onclick = async b => {
          const btn = b.currentTarget;
          btn.disabled = true; btn.textContent = "Running…";
          try {
            const res = await ttAutoFetch(`/api/tiktok-schedules/${encodeURIComponent(s.id)}/run`, { method: "POST" });
            $("upTtAutoHint").textContent = res?.posted ? `Posted "${res.posted}"!` : (res?.details || "Checked account.");
            loadTtAutoSchedules();
          } catch (err) { $("upTtAutoHint").textContent = err.message; btn.disabled = false; btn.textContent = "Run Now"; }
        };
        row.querySelector("[data-tog]").onclick = async () => {
          await ttAutoFetch(`/api/tiktok-schedules/${encodeURIComponent(s.id)}/toggle`, { method: "POST" }).catch(() => {});
          loadTtAutoSchedules();
        };
        row.querySelector("[data-del]").onclick = async () => {
          await ttAutoFetch(`/api/tiktok-schedules/${encodeURIComponent(s.id)}`, { method: "DELETE" }).catch(() => {});
          loadTtAutoSchedules();
        };
        box.appendChild(row);
      });
    } catch {}
  }

  if ($("upTtAcctImportBtn")) {
    $("upTtAcctImportBtn").onclick = async () => {
      const uname = ($("upTtAcctUser")?.value || "").trim().replace(/^@+/, "");
      const hint = $("upTtAutoHint");
      if (!uname) { hint.textContent = "Enter a TikTok @username first."; return; }
      const btn = $("upTtAcctImportBtn");
      btn.disabled = true; btn.textContent = "Importing…";
      hint.textContent = `Fetching public videos from @${uname}…`;
      try {
        const res = await ttAutoFetch("/api/tiktok/import-account-videos", {
          method: "POST",
          body: JSON.stringify({ username: uname, max: 12 })
        });
        hint.textContent = res.imported > 0
          ? `Imported ${res.imported} video(s) from @${uname} onto your profile!${res.skipped ? ` (${res.skipped} already imported)` : ""}`
          : (res.details || `No new public videos found for @${uname}.`);
      } catch (err) {
        hint.textContent = err.message;
      } finally {
        btn.disabled = false; btn.textContent = "Import Videos Now";
      }
    };
  }

  if ($("upTtAutoAddBtn")) {
    $("upTtAutoAddBtn").onclick = async () => {
      const uname = ($("upTtAcctUser")?.value || "").trim().replace(/^@+/, "");
      const mins = Number($("upTtAutoInt")?.value || 30);
      const hint = $("upTtAutoHint");
      if (!uname) { hint.textContent = "Enter a TikTok @username first."; return; }
      const btn = $("upTtAutoAddBtn");
      btn.disabled = true;
      try {
        await ttAutoFetch("/api/tiktok-schedules", {
          method: "POST",
          body: JSON.stringify({ tiktokUsername: uname, intervalMinutes: mins, tzOffsetMin: new Date().getTimezoneOffset() })
        });
        hint.textContent = `Auto-Importer added for @${uname} (every ${mins}m)!`;
        loadTtAutoSchedules();
      } catch (err) {
        hint.textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    };
  }
  loadTtAutoSchedules();
}

function renderUpQueue() {
  const q = $("upQueue");
  if (!q) return;
  q.innerHTML = "";
  upQueue.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "up-card";
    const isPhoto = item.mediaType === "photo";
    const filesList = isPhoto ? (item.photoFiles || [item.file]) : [item.file];
    const totalBytes = filesList.reduce((sum, f) => sum + (f?.size || 0), 0);
    const mb = (totalBytes / (1024 * 1024)).toFixed(1);
    const over = filesList.some(f => f && f.size > MAX_INPUT_BYTES);
    const isPlaying = upPreviewIdx === idx && upPreviewAudio && !upPreviewAudio.paused;
    const hasCustomSound = !!(item.soundFile && item.soundFileUrl);
    const hasAnySound = !!(item.soundId || item.externalSound || hasCustomSound);
    const prevElHtml = isPhoto
      ? `<div class="up-prev-wrap"><img class="up-prev" src="${item.url}" alt="Photo preview"><span class="up-photo-badge"><span class="ms" style="font-size:12px">photo_library</span>${filesList.length > 1 ? filesList.length : "Photo"}</span></div>`
      : `<video class="up-prev" src="${item.url}" muted playsinline></video>`;
    const extraThumbsHtml = isPhoto
      ? `<div class="up-photo-thumbs">
          ${(item.photoUrls || [item.url]).map((u, pi) => `<img src="${u}" alt="Slide ${pi + 1}">`).join("")}
          <label class="up-or" style="cursor:pointer"><span class="ms" style="font-size:15px">add_photo_alternate</span>+ Add photos<input type="file" class="up-add-photos" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden></label>
        </div>`
      : "";
    card.innerHTML = `
      ${prevElHtml}
      <div class="up-fields">
        <div class="up-meta">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(isPhoto && filesList.length > 1 ? `${filesList.length} photos (${item.file.name}…)` : item.file.name)} (${mb} MB)</span>
          <span data-st="${idx}" style="font-weight:700;color:${over ? "var(--bad)" : "var(--primary)"}">${over ? "Over 1 GB" : escapeHtml(item.status)}</span>
        </div>
        ${extraThumbsHtml}
        <input type="text" class="up-title" value="${escapeHtml(item.title)}" placeholder="${isPhoto ? "Photo post title" : "Video name / title"}" maxlength="100" style="background:var(--bg)">
        <textarea class="up-desc" rows="2" placeholder="Bio / description (optional)" maxlength="300" style="background:var(--bg);border-radius:16px;padding:10px 14px;border:0;color:var(--text);font:inherit;font-size:13px;resize:vertical;outline:0">${escapeHtml(item.description || "")}</textarea>
        <textarea class="up-caps" rows="2" placeholder="Captions / text overlay (optional)" maxlength="500" style="background:var(--bg);border-radius:16px;padding:10px 14px;border:0;color:var(--text);font:inherit;font-size:13px;resize:vertical;outline:0">${escapeHtml(item.captions || "")}</textarea>
        <div style="display:flex;gap:6px;align-items:center">
          <input type="text" class="up-tags" data-idx="${idx}" value="${escapeHtml(item.tags || "")}" placeholder="#hashtags (1 to 5, required)" maxlength="120" style="background:var(--bg);flex:1">
          <button type="button" class="up-or up-auto-btn" title="Auto-generate hashtags"><span class="ms" style="font-size:15px">auto_awesome</span>Auto</button>
        </div>
        <div class="up-orients">
          <button type="button" class="up-or ${item.orientation === "portrait" ? "on" : ""}" data-o="portrait">Portrait (9:16)</button>
          <button type="button" class="up-or ${item.orientation === "landscape" ? "on" : ""}" data-o="landscape">Landscape (16:9)</button>
          <button type="button" class="up-or ${item.orientation === "square" ? "on" : ""}" data-o="square">Square (1:1)</button>
          <button type="button" class="up-or up-edit-studio" style="background:var(--primary);color:var(--on-primary)"><span class="ms" style="font-size:15px">movie_edit</span>${isPhoto ? "Edit / Add Text" : "Edit in Studio"}</button>
        </div>
        ${item.isSilent && !hasAnySound ? `<div class="up-silent-alert"><span>${isPhoto ? "Add a sound or song to play with your photo post!" : `Hey, your video <b>${escapeHtml(item.title || item.file.name)}</b> doesn't have any sound. Would you like to add a sound to it?`}</span><button type="button" class="btn sm primary up-pick-ext">Add Sound</button></div>` : ""}
        ${item.externalSound ? `<div class="up-silent-alert" style="background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.3)"><span>Added sound: <b>${escapeHtml(item.externalSound.title)}</b> — ${escapeHtml(item.externalSound.artist)} (${escapeHtml(item.externalSound.source)})</span><button type="button" class="btn sm up-clr-ext">Remove</button></div>` : ""}
        ${hasCustomSound ? `<div class="up-silent-alert" style="background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.3)"><span>Attached audio: <b>${escapeHtml(item.soundMeta?.title || item.soundFile.name)}</b>${item.soundMeta?.artist ? " — " + escapeHtml(item.soundMeta.artist) : ""}</span><div style="display:flex;gap:6px"><button type="button" class="btn sm up-snd-prev-file"><span class="ms" style="font-size:15px">${isPlaying ? "stop" : "play_arrow"}</span>${isPlaying ? "Stop" : "Preview"}</button><button type="button" class="btn sm up-clr-file">Remove</button></div></div>` : ""}
        <div class="up-snd-row">
          <select class="up-snd" aria-label="Choose a sound">${soundSelectHtml(item.soundId || "")}</select>
          <button type="button" class="up-or up-snd-prev" ${item.soundId ? "" : "disabled"}><span class="ms" style="font-size:16px">${isPlaying ? "stop" : "play_arrow"}</span>${isPlaying ? "Stop" : "Preview"}</button>
          <button type="button" class="up-or up-pick-ext2" title="Browse Webify, Web Tok Sounds & Deezer"><span class="ms" style="font-size:15px">music_note</span>Browse Music</button>
          <label class="up-or" style="cursor:pointer" title="Attach an MP3/M4A/WAV audio file"><span class="ms" style="font-size:15px">audio_file</span>Audio file<input type="file" class="up-add-audio" accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/aac,audio/mp4,audio/x-m4a" hidden></label>
          <a href="/sounds" target="_blank" class="up-snd-link">+ Upload sound</a>
        </div>
      </div>
      <button type="button" class="btn icon" title="Remove">✕</button>`;
    let tagTmr = null;
    card.querySelector(".up-title").oninput = e => {
      item.title = e.target.value;
      if (isAutoTagsOn() && !item.manualTags) {
        clearTimeout(tagTmr);
        tagTmr = setTimeout(() => generateTagsForItem(item, idx, false), 550);
      }
    };
    card.querySelector(".up-desc").oninput = e => { item.description = e.target.value; };
    card.querySelector(".up-caps").oninput = e => { item.captions = e.target.value; };
    card.querySelector(".up-tags").oninput = e => { item.tags = e.target.value; item.manualTags = !!e.target.value.trim(); };
    card.querySelector(".up-auto-btn").onclick = () => { item.manualTags = false; generateTagsForItem(item, idx, true); };
    card.querySelectorAll(".up-or[data-o]").forEach(b => {
      b.onclick = () => { item.orientation = b.dataset.o; renderUpQueue(); };
    });
    const editStudioBtn = card.querySelector(".up-edit-studio");
    if (editStudioBtn) {
      editStudioBtn.onclick = () => {
        if (typeof window.openWebTokStudio !== "function") return;
        const initFiles = isPhoto ? (item.photoFiles || [item.file]) : [item.file];
        window.openWebTokStudio({
          initialFiles: initFiles.filter(Boolean),
          singlePhotoMode: isPhoto && initFiles.length === 1,
          onExport: res => {
            if (!res || !res.file) return;
            const newUrl = URL.createObjectURL(res.file);
            if (res.mediaType === "photo") {
              item.mediaType = "photo";
              item.file = res.file;
              item.photoFiles = [res.file];
              item.photoUrls = [newUrl];
              item.url = newUrl;
            } else {
              item.mediaType = "video";
              item.file = res.file;
              item.photoFiles = null;
              item.photoUrls = null;
              item.url = newUrl;
              item.isSilent = false;
            }
            item.orientation = res.orientation || item.orientation;
            item.status = "Edited in Studio";
            renderUpQueue();
          }
        });
      };
    }
    const addPhotosIn = card.querySelector(".up-add-photos");
    if (addPhotosIn) {
      addPhotosIn.onchange = e => {
        const more = [...(e.target.files || [])].filter(f => /^image\//i.test(f.type));
        if (!more.length) return;
        item.photoFiles = [...(item.photoFiles || [item.file]), ...more].slice(0, 35);
        item.photoUrls = [...(item.photoUrls || [item.url]), ...more.map(f => URL.createObjectURL(f))].slice(0, 35);
        renderUpQueue();
      };
    }
    const addAudioIn = card.querySelector(".up-add-audio");
    if (addAudioIn) {
      addAudioIn.onchange = e => {
        const af = e.target.files && e.target.files[0];
        if (!af) return;
        item.soundFile = af;
        item.soundFileUrl = URL.createObjectURL(af);
        item.soundMeta = { title: af.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "Custom sound", artist: "Original sound", source: "upload" };
        item.soundId = "";
        item.externalSound = null;
        renderUpQueue();
      };
    }
    const openPicker = () => openUploadSoundPicker(item.title || item.file.name, picked => {
      if (picked.source === "webtok" && picked.id) { item.soundId = picked.id; item.externalSound = null; item.soundFile = null; item.soundFileUrl = ""; item.soundMeta = null; }
      else { item.externalSound = picked; item.soundId = ""; item.soundFile = null; item.soundFileUrl = ""; item.soundMeta = null; }
      renderUpQueue();
    });
    const pick1 = card.querySelector(".up-pick-ext"); if (pick1) pick1.onclick = openPicker;
    const pick2 = card.querySelector(".up-pick-ext2"); if (pick2) pick2.onclick = openPicker;
    const clrExt = card.querySelector(".up-clr-ext"); if (clrExt) clrExt.onclick = () => { item.externalSound = null; renderUpQueue(); };
    const clrFile = card.querySelector(".up-clr-file"); if (clrFile) clrFile.onclick = () => { if (upPreviewIdx === idx) stopSoundPreview(); item.soundFile = null; item.soundFileUrl = ""; item.soundMeta = null; renderUpQueue(); };
    const prevFileBtn = card.querySelector(".up-snd-prev-file");
    if (prevFileBtn) {
      prevFileBtn.onclick = () => {
        if (upPreviewIdx === idx && upPreviewAudio && !upPreviewAudio.paused) { stopSoundPreview(); renderUpQueue(); return; }
        stopSoundPreview();
        if (!upPreviewAudio) { upPreviewAudio = new Audio(); upPreviewAudio.onended = () => { stopSoundPreview(); renderUpQueue(); }; }
        upPreviewAudio.src = item.soundFileUrl;
        upPreviewIdx = idx;
        upPreviewAudio.play().catch(() => stopSoundPreview());
        renderUpQueue();
      };
    }
    const sndSel = card.querySelector(".up-snd");
    const prevBtn = card.querySelector(".up-snd-prev");
    sndSel.onchange = () => {
      item.soundId = sndSel.value;
      if (item.soundId) { item.externalSound = null; item.soundFile = null; item.soundFileUrl = ""; item.soundMeta = null; }
      if (upPreviewIdx === idx) stopSoundPreview();
      prevBtn.disabled = !item.soundId;
    };
    prevBtn.onclick = () => {
      if (upPreviewIdx === idx && upPreviewAudio && !upPreviewAudio.paused) {
        stopSoundPreview();
        return;
      }
      const snd = uploadedSounds.find(s => s.id === item.soundId);
      if (!snd) return;
      stopSoundPreview();
      if (!upPreviewAudio) {
        upPreviewAudio = new Audio();
        upPreviewAudio.onended = stopSoundPreview;
      }
      upPreviewAudio.src = snd.audio_url;
      upPreviewIdx = idx;
      prevBtn.innerHTML = '<span class="ms" style="font-size:16px">stop</span>Stop';
      upPreviewAudio.play().catch(() => stopSoundPreview());
    };
    card.querySelector(".btn.icon").onclick = () => {
      if (upPreviewIdx === idx) stopSoundPreview();
      upQueue.splice(idx, 1);
      renderUpQueue();
    };
    q.appendChild(card);
  });
}

async function submitBatchUpload() {
  stopSoundPreview();
  const isItemOversized = it => {
    const files = it.mediaType === "photo" ? (it.photoFiles || [it.file]) : [it.file];
    return files.some(f => f && f.size > MAX_INPUT_BYTES);
  };
  const valid = upQueue.filter(it => !isItemOversized(it));
  if (!valid.length) {
    $("upHint").textContent = upQueue.length ? "All selected files exceed 1 GB." : "Pick one or more video or photo files first.";
    $("upHint").className = "hint bad";
    return;
  }
  $("upSubmit").disabled = true;
  $("upHint").className = "hint";
  setStatusBar("Starting upload…", 0, "");
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token || !session?.user?.id) throw new Error("Session expired. Sign in again.");
    const uid = (typeof user !== "undefined" && user?.id) || session.user.id;

    let okCount = 0;
    for (let i = 0; i < upQueue.length; i++) {
      const item = upQueue[i];
      if (isItemOversized(item)) { item.status = "Skipped (>1 GB)"; continue; }
      const tags = _parseTags(item.tags || "");
      if (tags.length < 1 || tags.length > 5) {
        item.status = "Add 1-5 hashtags";
        const se = document.querySelector(`[data-st="${i}"]`);
        if (se) { se.textContent = item.status; se.style.color = "var(--bad)"; }
        continue;
      }
      const stEl = document.querySelector(`[data-st="${i}"]`);
      const setSt = txt => { item.status = txt; if (stEl) stEl.textContent = txt; };
      const isPhoto = item.mediaType === "photo";
      try {
        const title = item.title.trim() || item.file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        let url = "", storagePath = "", uploadedPhotos = [], frame = "";

        if (isPhoto) {
          const files = item.photoFiles && item.photoFiles.length ? item.photoFiles : [item.file];
          frame = await captureImageFrame(item.url);
          for (let p = 0; p < files.length; p++) {
            const pf = files[p];
            const ext = (pf.name.split(".").pop() || "jpg").toLowerCase();
            const pPath = `${uid}/${Date.now()}_${i}_${p}.${ext}`;
            setStatusBar(`Uploading photo ${p + 1}/${files.length} (post ${i + 1} of ${upQueue.length})…`, Math.round((p / files.length) * 100), "");
            const up = await uploadToSupabaseStorage(pf, pPath, session.access_token, (pct, eta) => {
              const overall = Math.round(((p + pct / 100) / files.length) * 100);
              setSt(`Uploading ${overall}%`);
              setStatusBar(`Uploading photo ${p + 1}/${files.length} (post ${i + 1} of ${upQueue.length})…`, overall, eta);
            }, "videos");
            uploadedPhotos.push(up.url);
            if (p === 0) { url = up.url; storagePath = up.storagePath; }
          }
        } else {
          setStatusBar(`Uploading video (${i + 1} of ${upQueue.length})…`, 0, "estimating…");
          const ext = (item.file.name.split(".").pop() || "mp4").toLowerCase();
          const path = `${uid}/${Date.now()}_${i}.${ext}`;
          frame = await captureVideoFrame(item.url);
          const up = await uploadToSupabaseStorage(item.file, path, session.access_token, (pct, eta) => {
            setSt(`Uploading ${pct}%`);
            setStatusBar(`Uploading video (${i + 1} of ${upQueue.length})…`, pct, eta);
          }, "videos");
          url = up.url;
          storagePath = up.storagePath;
        }

        setSt("Checking safety…");
        setStatusBar(`Checking safety (${i + 1} of ${upQueue.length})…`, 100, "");
        const chkR = await fetch("/api/ai/check-media", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ title, hashtags: tags, frame, storage_path: storagePath })
        });
        const chkJ = await chkR.json().catch(() => ({}));
        if (!chkR.ok || chkJ.error) throw new Error(chkJ.error?.message || "Blocked by safety filter.");

        let uploadedSound = null;
        if (item.soundFile) {
          setSt("Uploading sound…");
          setStatusBar(`Uploading sound (${i + 1} of ${upQueue.length})…`, 100, "");
          const aext = (item.soundFile.name.split(".").pop() || "mp3").toLowerCase();
          const aPath = `${uid}/${Date.now()}_${i}_snd.${aext}`;
          const aUp = await uploadToSupabaseStorage(item.soundFile, aPath, session.access_token, null, "sounds");
          uploadedSound = {
            title: item.soundMeta?.title || item.soundFile.name.replace(/\.[^.]+$/, ""),
            artist: item.soundMeta?.artist || "Original sound",
            audio_url: aUp.url,
            source: item.soundMeta?.source || "upload"
          };
        }

        setSt("Saving…");
        setStatusBar(`Saving post (${i + 1} of ${upQueue.length})…`, 100, "");
        const description = (item.description || "").trim().slice(0, 300) || null;
        const captions = (item.captions || "").trim().slice(0, 500) || null;
        const payload = {
          user_id: uid, title, description, captions, video_url: url, storage_path: storagePath,
          orientation: item.orientation, hashtags: tags,
          media_type: isPhoto ? "photo" : "video",
          photos: isPhoto ? uploadedPhotos : []
        };
        let insRes = await sb.from("videos").insert(payload).select("id").single();
        if (insRes.error && /orientation|media_type|photos/i.test(insRes.error.message)) {
          insRes = await sb.from("videos").insert({ user_id: uid, title, video_url: url, storage_path: storagePath, hashtags: tags }).select("id").single();
        }
        if (insRes.error) throw insRes.error;
        if (item.soundId && insRes.data?.id) {
          const sr = await fetch("/api/video-sounds", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ videoId: insRes.data.id, soundId: item.soundId })
          });
          const sj = await sr.json().catch(() => ({}));
          if (!sr.ok || sj.error) throw new Error(sj.error?.message || "Could not attach sound.");
        }
        const extSnd = uploadedSound || item.externalSound;
        if (extSnd && insRes.data?.id) {
          await fetch(`/api/videos/${encodeURIComponent(insRes.data.id)}/attach-sound`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify(extSnd)
          }).catch(() => {});
        }
        setSt("Done");
        okCount++;
      } catch (err) {
        setSt("Failed");
        if (stEl) stEl.style.color = "var(--bad)";
        $("upHint").textContent = err.message;
        console.warn(err);
      }
    }
    hideStatusBar();
    if (okCount === upQueue.length) {
      if (typeof loadFeed === "function") {
        $("uploadDlg")?.close();
        await loadFeed();
      } else {
        upQueue = [];
        renderUpQueue();
        $("upSubmit").disabled = false;
        $("upHint").textContent = `Uploaded ${okCount} post${okCount === 1 ? "" : "s"}! Taking you to the feed…`;
        $("upHint").className = "hint ok";
        setTimeout(() => { location.href = "/scroll"; }, 800);
      }
    } else {
      $("upSubmit").disabled = false;
      $("upHint").textContent = `Uploaded ${okCount} of ${upQueue.length} posts.`;
      if (okCount > 0 && typeof loadFeed === "function") await loadFeed();
    }
  } catch (e) {
    hideStatusBar();
    $("upSubmit").disabled = false;
    $("upHint").textContent = e.message;
    $("upHint").className = "hint bad";
  }
}

if ($("uploadPageMount")) {
  (async () => {
    try {
      const { data } = await sb.auth.getSession();
      if (!data?.session) { location.replace("/login"); return; }
    } catch {}
    initFullUploadUI($("uploadPageMount"));
    loadUploadSounds();
  })();
} else if ($("openUpload")) {
  $("openUpload").onclick = () => { location.href = "/upload"; };
}
