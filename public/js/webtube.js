/* WebTube Mode (YouTube-style UI for landscape videos + WebTube Shorts shelf) & Classic WebTok Look Switcher */
(function () {
  if (document.body.dataset.page !== "scroll") return;

  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function getAppLook() {
    try {
      const t = JSON.parse(localStorage.getItem("wt_theme") || "{}");
      return t.appLook === "webtube" ? "webtube" : "webtok";
    } catch { return "webtok"; }
  }

  function setAppLook(look) {
    const val = look === "webtube" ? "webtube" : "webtok";
    try {
      localStorage.setItem("wt_look_picked", "1");
      const t = JSON.parse(localStorage.getItem("wt_theme") || "{}");
      t.appLook = val;
      localStorage.setItem("wt_theme", JSON.stringify(t));
      if (typeof window.saveTheme === "function") window.saveTheme({ appLook: val }).catch(() => {});
    } catch {}
    applyLookMode(val);
  }

  function timeAgoShort(iso) {
    if (!iso) return "";
    const s = Math.max(1, (Date.now() - Date.parse(iso)) / 1000);
    for (const [n, l] of [[31536000, "y"], [2592000, "mo"], [604800, "w"], [86400, "d"], [3600, "h"], [60, "m"]]) {
      if (s >= n) return Math.floor(s / n) + l + " ago";
    }
    return "just now";
  }

  /* ---------- Inject WebTube & Look Switcher CSS ---------- */
  const st = document.createElement("style");
  st.textContent = `
    #wt-look-toggle{position:fixed;top:14px;left:calc(var(--sbw,0px) + 16px);z-index:26;display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;border:1px solid var(--md-sys-color-outline-variant,transparent);background:var(--md-sys-color-surface-container-high,var(--surface));color:var(--text);font:inherit;font-size:13px;font-weight:800;cursor:pointer;box-shadow:0 4px 16px #0003;transition:transform .15s}
    #wt-look-toggle:hover{transform:translateY(-1px)}
    @media(max-width:800px){#wt-look-toggle{left:12px;top:14px}}
    #wtube-root{position:fixed;inset:0;left:var(--sbw,0px);z-index:22;background:var(--bg);color:var(--text);overflow-y:auto;padding:18px 22px 90px;display:none;flex-direction:column;gap:22px}
    #wtube-root.open{display:flex}
    @media(max-width:800px){#wtube-root{left:0;padding:14px 14px 90px}}
    body.wtube-active #feed,body.wtube-active #vnav,body.wtube-active #wt-top-tools,body.wtube-active #wt-live-fyp-bar,body.wtube-active #bar{display:none!important}
    body.wtube-active #wt-look-toggle{display:none!important}

    .wtb-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;position:sticky;top:0;z-index:5;background:var(--bg);padding:6px 0 12px;border-bottom:1px solid var(--md-sys-color-outline-variant,var(--surface))}
    .wtb-brand{display:inline-flex;align-items:center;gap:8px;font-size:22px;font-weight:900;letter-spacing:-.4px;cursor:pointer}
    .wtb-logo{width:34px;height:24px;border-radius:8px;background:#e11d48;color:#fff;display:grid;place-items:center}
    .wtb-srch{flex:1;min-width:200px;max-width:460px;display:flex;align-items:center;gap:8px;background:var(--md-sys-color-surface-container,var(--surface));padding:7px 14px;border-radius:999px}
    .wtb-srch input{flex:1;min-width:0;border:0;background:transparent;color:var(--text);font:inherit;font-size:14px;outline:0}
    .wtb-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .wtb-sec-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
    .wtb-sec-title h2{margin:0;font-size:18px;font-weight:800;display:inline-flex;align-items:center;gap:8px}

    /* YouTube 16:9 Grid */
    .wtb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:18px}
    .wtb-card{cursor:pointer;display:flex;flex-direction:column;gap:10px;border-radius:20px;transition:transform .16s}
    .wtb-card:hover{transform:translateY(-2px)}
    .wtb-thumb{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#09070d}
    .wtb-thumb video,.wtb-thumb img{width:100%;height:100%;object-fit:cover;display:block}
    .wtb-meta{display:flex;gap:10px;align-items:flex-start;padding:0 2px}
    .wtb-av{width:36px;height:36px;border-radius:50%;background:var(--primary);color:var(--on-primary);background-size:cover;background-position:center;display:grid;place-items:center;font-weight:800;font-size:14px;flex-shrink:0}
    .wtb-title{font-weight:700;font-size:14.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .wtb-sub{font-size:12.5px;color:var(--muted);margin-top:3px}

    /* WebTube Shorts Shelf */
    .wtb-shorts-row{display:flex;gap:14px;overflow-x:auto;padding-bottom:8px}
    .wtb-short-card{width:168px;flex-shrink:0;cursor:pointer;display:flex;flex-direction:column;gap:7px;transition:transform .16s}
    .wtb-short-card:hover{transform:translateY(-2px)}
    .wtb-short-thumb{position:relative;aspect-ratio:9/16;border-radius:18px;overflow:hidden;background:#09070d}
    .wtb-short-thumb video,.wtb-short-thumb img{width:100%;height:100%;object-fit:cover;display:block}

    /* WebTube Watch Page */
    .wtb-watch{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:22px;align-items:start}
    @media(max-width:980px){.wtb-watch{grid-template-columns:1fr}}
    .wtb-player{width:100%;aspect-ratio:16/9;background:#000;border-radius:22px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,.35)}
    .wtb-player video{width:100%;height:100%;object-fit:contain;display:block}
    .wtb-w-title{font-size:20px;font-weight:800;margin:14px 0 10px;line-height:1.3}
    .wtb-w-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--md-sys-color-outline-variant,var(--surface))}
    .wtb-desc-box{background:var(--md-sys-color-surface-container,var(--surface));border-radius:18px;padding:12px 16px;font-size:13.5px;line-height:1.5;margin-top:12px;white-space:pre-wrap}
    .wtb-cmts{margin-top:18px;display:flex;flex-direction:column;gap:10px}
    .wtb-cmt-row{background:var(--md-sys-color-surface-container,var(--surface));border-radius:16px;padding:10px 14px;font-size:13.5px}
    .wtb-upnext{display:flex;flex-direction:column;gap:10px}
    .wtb-un-card{display:flex;gap:10px;cursor:pointer;padding:6px;border-radius:14px;transition:background .14s}
    .wtb-un-card:hover{background:var(--md-sys-color-surface-container,var(--surface))}
    .wtb-un-thumb{width:142px;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000;flex-shrink:0}
    .wtb-un-thumb video,.wtb-un-thumb img{width:100%;height:100%;object-fit:cover;display:block}

    /* Look Chooser Dialog */
    #wtLookDlg{border:0;border-radius:30px;padding:26px;width:min(580px,94vw);background:var(--bg);color:var(--text);margin:auto;box-shadow:0 24px 64px rgba(0,0,0,.55)}
    #wtLookDlg::backdrop{background:rgba(0,0,0,.68);backdrop-filter:blur(6px)}
    .wt-look-cards{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:16px 0}
    @media(max-width:560px){.wt-look-cards{grid-template-columns:1fr}}
    .wt-look-opt{border:2px solid var(--md-sys-color-outline-variant,var(--surface));background:var(--md-sys-color-surface-container,var(--surface));border-radius:22px;padding:18px;cursor:pointer;text-align:left;color:var(--text);font:inherit;display:flex;flex-direction:column;gap:8px;transition:transform .15s,border-color .15s}
    .wt-look-opt:hover{transform:translateY(-2px);border-color:var(--primary)}
    #wtube-back-pill{position:fixed;top:14px;left:calc(var(--sbw,0px) + 16px);z-index:27;display:none;align-items:center;gap:6px;padding:8px 15px;border-radius:999px;border:0;background:#e11d48;color:#fff;font:inherit;font-size:13px;font-weight:800;cursor:pointer;box-shadow:0 6px 20px rgba(225,29,72,.4)}
    @media(max-width:800px){#wtube-back-pill{left:12px}}
  `;
  document.head.appendChild(st);

  /* ---------- Switcher Pill & WebTube Root ---------- */
  const toggleBtn = document.createElement("button");
  toggleBtn.id = "wt-look-toggle";
  toggleBtn.type = "button";
  toggleBtn.title = "Switch between Classic WebTok and WebTube (YouTube look)";
  toggleBtn.innerHTML = '<span class="ms" style="color:#e11d48;font-size:19px">smart_display</span><span>WebTube</span>';
  toggleBtn.onclick = () => setAppLook("webtube");
  document.body.appendChild(toggleBtn);

  const backToWebTubeBtn = document.createElement("button");
  backToWebTubeBtn.id = "wtube-back-pill";
  backToWebTubeBtn.type = "button";
  backToWebTubeBtn.innerHTML = '<span class="ms" style="font-size:18px">arrow_back</span>Back to WebTube';
  backToWebTubeBtn.onclick = () => {
    backToWebTubeBtn.style.display = "none";
    openWebTubeHome();
  };
  document.body.appendChild(backToWebTubeBtn);

  const root = document.createElement("div");
  root.id = "wtube-root";
  document.body.appendChild(root);

  let cachedVideos = [];
  let cachedAvatars = {};
  let searchQ = "";
  let watchingVideo = null;

  function pauseMainFeedVideos() {
    document.querySelectorAll("#feed video, #feed audio").forEach(el => {
      try { el.pause(); } catch {}
    });
  }

  async function loadWebTubeData() {
    if (typeof listVideos !== "function") return [];
    const all = await listVideos();
    cachedVideos = Array.isArray(all) ? all : [];
    const uids = [...new Set(cachedVideos.map(v => v.user_id).filter(Boolean))];
    if (uids.length && typeof sb !== "undefined") {
      try {
        const { data } = await sb.from("profiles").select("id, avatar_url").in("id", uids);
        cachedAvatars = Object.fromEntries((data || []).map(p => [p.id, p.avatar_url || null]));
      } catch {}
    }
    return cachedVideos;
  }

  function isLandscapeVid(v) {
    return v.orientation === "landscape" && v.media_type !== "photo" && !(Array.isArray(v.photos) && v.photos.length);
  }

  function renderWebTubeHeader() {
    return `
      <div class="wtb-head">
        <div class="wtb-brand" id="wtbHomeBrand">
          <span class="wtb-logo"><span class="ms" style="font-size:18px">play_arrow</span></span>
          <span>WebTube</span>
        </div>
        <div class="wtb-srch">
          <span class="ms" style="color:var(--muted);font-size:19px">search</span>
          <input type="search" id="wtbSearchIn" placeholder="Search WebTube videos &amp; Shorts…" value="${esc(searchQ)}">
        </div>
        <div class="wtb-nav">
          <button type="button" class="btn sm tonal" id="wtbShortsTab"><span class="ms" style="font-size:17px;color:#e11d48">bolt</span>WebTube Shorts</button>
          <a class="btn sm tonal" href="/upload#import" style="text-decoration:none"><span class="ms" style="font-size:17px">download</span>Import YouTube</a>
          <a class="btn sm primary" href="/upload#videos" style="text-decoration:none"><span class="ms" style="font-size:17px">upload</span>Upload</a>
          <button type="button" class="btn sm" id="wtbSwitchClassic" title="Switch back to Classic WebTok"><span class="ms" style="font-size:17px">view_carousel</span>Classic WebTok</button>
        </div>
      </div>`;
  }

  function wireHeaderControls() {
    root.querySelector("#wtbHomeBrand").onclick = () => { watchingVideo = null; searchQ = ""; renderWebTubeHome(); };
    root.querySelector("#wtbSwitchClassic").onclick = () => setAppLook("webtok");
    root.querySelector("#wtbShortsTab").onclick = () => enterWebTubeShorts(null);
    const sin = root.querySelector("#wtbSearchIn");
    if (sin) {
      sin.oninput = e => {
        searchQ = e.target.value;
        if (!watchingVideo) renderWebTubeHome(true);
      };
      sin.onkeydown = e => {
        if (e.key === "Enter" && watchingVideo) {
          watchingVideo = null;
          renderWebTubeHome(true);
        }
      };
    }
  }

  function enterWebTubeShorts(vidId) {
    document.body.classList.remove("wtube-active");
    root.classList.remove("open");
    backToWebTubeBtn.style.display = "inline-flex";
    toggleBtn.style.display = "none";
    if (vidId) {
      const el = document.querySelector(`#feed [data-vid="${CSS.escape(vidId)}"]`);
      if (el) el.scrollIntoView({ behavior: "instant" });
    }
  }

  function renderWebTubeHome(skipFetch = false) {
    watchingVideo = null;
    const renderBody = () => {
      const q = searchQ.trim().toLowerCase();
      const filtered = q
        ? cachedVideos.filter(v => `${v.name || ""} ${v.username || ""} ${v.description || ""} ${(v.hashtags || []).join(" ")}`.toLowerCase().includes(q))
        : cachedVideos;

      const landscapeVids = filtered.filter(isLandscapeVid);
      const shortsVids = filtered.filter(v => !isLandscapeVid(v));

      const landHtml = landscapeVids.length
        ? `<div class="wtb-grid">${landscapeVids.map(v => {
            const av = cachedAvatars[v.user_id];
            const init = esc((v.username || "U")[0].toUpperCase());
            const vCheck = v.verified ? '<span class="ms fill" style="font-size:14px;color:#38bdf8;vertical-align:-2px;margin-left:3px">verified</span>' : "";
            return `
              <article class="wtb-card" data-wtb-vid="${esc(v.id)}">
                <div class="wtb-thumb">
                  <video src="${esc(v.src)}#t=0.5" muted playsinline preload="metadata"></video>
                </div>
                <div class="wtb-meta">
                  <div class="wtb-av" style="${av ? `background-image:url(${esc(av)})` : ""}">${av ? "" : init}</div>
                  <div style="min-width:0;flex:1">
                    <div class="wtb-title">${esc(v.name || "Untitled Video")}</div>
                    <div class="wtb-sub">@${esc(v.username || "user")}${vCheck} · ${v.likesCount || 0} likes · ${timeAgoShort(v.created_at)}</div>
                  </div>
                </div>
              </article>`;
          }).join("")}</div>`
        : `<div style="background:var(--md-sys-color-surface-container,var(--surface));border-radius:22px;padding:24px;text-align:center;color:var(--muted)">
             <b style="color:var(--text);display:block;margin-bottom:6px">No landscape videos found yet</b>
             <span>Upload a Landscape (16:9) video or import any YouTube video to fill your WebTube home!</span>
             <div style="margin-top:12px"><a class="btn primary sm" href="/upload#import" style="text-decoration:none">Import a YouTube Video</a></div>
           </div>`;

      const shortsHtml = shortsVids.length
        ? `<section>
             <div class="wtb-sec-title">
               <h2><span class="ms fill" style="color:#e11d48">bolt</span>WebTube Shorts <span style="font-size:12px;font-weight:600;color:var(--muted)">(WebTok)</span></h2>
               <button type="button" class="btn sm tonal" id="wtbOpenAllShorts">Open Shorts Feed →</button>
             </div>
             <div class="wtb-shorts-row">
               ${shortsVids.slice(0, 20).map(v => {
                 const isPhoto = v.media_type === "photo" || (Array.isArray(v.photos) && v.photos.length > 0);
                 const media = isPhoto
                   ? `<img src="${esc(v.src)}" alt="${esc(v.name)}" loading="lazy">`
                   : `<video src="${esc(v.src)}#t=0.3" muted playsinline preload="metadata"></video>`;
                 return `
                   <article class="wtb-short-card" data-wtb-short="${esc(v.id)}">
                     <div class="wtb-short-thumb">${media}</div>
                     <div class="wtb-title" style="font-size:13px">${esc(v.name || "Short")}</div>
                     <div class="wtb-sub">@${esc(v.username || "user")} · ${v.likesCount || 0} likes</div>
                   </article>`;
               }).join("")}
             </div>
           </section>`
        : "";

      root.innerHTML = `
        ${renderWebTubeHeader()}
        <section>
          <div class="wtb-sec-title">
            <h2><span class="ms fill" style="color:#e11d48">smart_display</span>WebTube Videos</h2>
            <span style="font-size:12.5px;color:var(--muted)">${landscapeVids.length} landscape video${landscapeVids.length === 1 ? "" : "s"}</span>
          </div>
          ${landHtml}
        </section>
        ${shortsHtml}
      `;
      wireHeaderControls();

      root.querySelector("#wtbOpenAllShorts")?.addEventListener("click", () => enterWebTubeShorts(null));
      root.querySelectorAll("[data-wtb-vid]").forEach(card => {
        const vid = card.querySelector("video");
        card.onmouseenter = () => { if (vid) vid.play().catch(() => {}); };
        card.onmouseleave = () => { if (vid) { vid.pause(); vid.currentTime = 0.5; } };
        card.onclick = () => {
          const found = cachedVideos.find(x => x.id === card.dataset.wtbVid);
          if (found) renderWebTubeWatch(found);
        };
      });
      root.querySelectorAll("[data-wtb-short]").forEach(card => {
        card.onclick = () => enterWebTubeShorts(card.dataset.wtbShort);
      });
    };

    if (skipFetch && cachedVideos.length) {
      renderBody();
    } else {
      root.innerHTML = `${renderWebTubeHeader()}<div style="padding:32px;text-align:center;color:var(--muted)">Loading WebTube…</div>`;
      wireHeaderControls();
      loadWebTubeData().then(renderBody);
    }
  }

  async function renderWebTubeWatch(v) {
    watchingVideo = v;
    if (typeof trackView === "function") trackView(v.id);
    const av = cachedAvatars[v.user_id];
    const init = esc((v.username || "U")[0].toUpperCase());
    const vCheck = v.verified ? '<span class="ms fill" style="font-size:15px;color:#38bdf8;vertical-align:-2px;margin-left:3px">verified</span>' : "";
    const upNext = cachedVideos.filter(x => x.id !== v.id && isLandscapeVid(x)).slice(0, 12);

    root.innerHTML = `
      ${renderWebTubeHeader()}
      <div style="margin-bottom:-8px">
        <button type="button" class="btn sm tonal" id="wtbBackHome"><span class="ms" style="font-size:17px">arrow_back</span>Back to WebTube Home</button>
      </div>
      <div class="wtb-watch">
        <div>
          <div class="wtb-player">
            <video id="wtbWatchVid" src="${esc(v.src)}" controls autoplay playsinline></video>
          </div>
          <h1 class="wtb-w-title">${esc(v.name || "Untitled Video")}</h1>
          <div class="wtb-w-bar">
            <a href="/profile?u=${encodeURIComponent(v.username || "")}" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit">
              <div class="wtb-av" style="${av ? `background-image:url(${esc(av)})` : ""}">${av ? "" : init}</div>
              <div>
                <div style="font-weight:800;font-size:14.5px">@${esc(v.username || "user")}${vCheck}</div>
                <div class="wtb-sub">${timeAgoShort(v.created_at)}</div>
              </div>
            </a>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn sm ${v.likedByMe ? "primary" : "tonal"}" id="wtbLikeBtn"><span class="ms fill" style="font-size:17px">favorite</span><span id="wtbLikeNum">${v.likesCount || 0}</span></button>
              <button type="button" class="btn sm tonal" id="wtbShareBtn"><span class="ms" style="font-size:17px">share</span>Share</button>
            </div>
          </div>
          ${(v.description || (v.hashtags && v.hashtags.length)) ? `
            <div class="wtb-desc-box">
              ${v.description ? `<div>${esc(v.description)}</div>` : ""}
              ${v.hashtags && v.hashtags.length ? `<div style="margin-top:6px;color:var(--primary);font-weight:700">${v.hashtags.map(t => "#" + esc(String(t).replace(/^#+/, ""))).join(" ")}</div>` : ""}
            </div>` : ""}
          <div class="wtb-cmts">
            <b style="font-size:16px">Comments (<span id="wtbCmtCount">${v.commentsCount || 0}</span>)</b>
            <form id="wtbCmtForm" style="display:flex;gap:8px">
              <input type="text" id="wtbCmtIn" placeholder="Add a comment…" maxlength="500" style="flex:1;padding:10px 14px;border-radius:999px;border:0;background:var(--md-sys-color-surface-container,var(--surface));color:var(--text);font:inherit;outline:0">
              <button type="submit" class="btn primary sm">Comment</button>
            </form>
            <div id="wtbCmtList" style="display:flex;flex-direction:column;gap:8px"><div class="wtb-sub">Loading comments…</div></div>
          </div>
        </div>

        <aside class="wtb-upnext">
          <b style="font-size:15px">Up Next</b>
          ${upNext.length ? upNext.map(u => `
            <div class="wtb-un-card" data-wtb-un="${esc(u.id)}">
              <div class="wtb-un-thumb"><video src="${esc(u.src)}#t=0.5" muted playsinline preload="metadata"></video></div>
              <div style="min-width:0;flex:1">
                <div class="wtb-title" style="font-size:13px">${esc(u.name || "Video")}</div>
                <div class="wtb-sub">@${esc(u.username || "user")} · ${u.likesCount || 0} likes</div>
              </div>
            </div>`).join("") : '<div class="wtb-sub">No other landscape videos yet.</div>'}
        </aside>
      </div>
    `;
    wireHeaderControls();
    root.scrollTop = 0;

    root.querySelector("#wtbBackHome").onclick = () => renderWebTubeHome(true);
    root.querySelectorAll("[data-wtb-un]").forEach(el => {
      el.onclick = () => {
        const nextV = cachedVideos.find(x => x.id === el.dataset.wtbUn);
        if (nextV) renderWebTubeWatch(nextV);
      };
    });

    root.querySelector("#wtbLikeBtn").onclick = () => {
      if (typeof requireLogin !== "function") return;
      requireLogin(async () => {
        if (v.likedByMe) {
          const { error } = await sb.from("likes").delete().eq("video_id", v.id).eq("user_id", user.id);
          if (error) return;
          v.likedByMe = false; v.likesCount = Math.max(0, (v.likesCount || 1) - 1);
        } else {
          const { error } = await sb.from("likes").insert({ video_id: v.id, user_id: user.id });
          if (error) return;
          v.likedByMe = true; v.likesCount = (v.likesCount || 0) + 1;
        }
        const lb = root.querySelector("#wtbLikeBtn");
        lb.className = "btn sm " + (v.likedByMe ? "primary" : "tonal");
        root.querySelector("#wtbLikeNum").textContent = String(v.likesCount);
      });
    };

    root.querySelector("#wtbShareBtn").onclick = () => {
      const shareUrl = `${location.origin}/scroll#v=${encodeURIComponent(v.id)}`;
      if (navigator.clipboard) navigator.clipboard.writeText(shareUrl).catch(() => {});
      if (typeof wtAlert === "function") wtAlert({ title: "Link copied!", message: shareUrl });
    };

    async function loadWatchComments() {
      const box = root.querySelector("#wtbCmtList");
      if (!box || typeof sb === "undefined") return;
      try {
        const { data: rows } = await sb.from("comments").select("id, user_id, text, created_at").eq("video_id", v.id).order("created_at", { ascending: false }).limit(50);
        const list = rows || [];
        root.querySelector("#wtbCmtCount").textContent = String(list.length);
        if (!list.length) { box.innerHTML = '<div class="wtb-sub">No comments yet. Be the first!</div>'; return; }
        const uids = [...new Set(list.map(c => c.user_id))];
        const { data: profs } = await sb.from("profiles").select("id, username, display_name").in("id", uids);
        const pmap = Object.fromEntries((profs || []).map(p => [p.id, p]));
        box.innerHTML = list.map(c => {
          const p = pmap[c.user_id] || {};
          const bodyHtml = typeof commentBody === "function" ? commentBody(c.text) : `<div>${esc(c.text)}</div>`;
          return `<div class="wtb-cmt-row"><div style="font-weight:700;font-size:12.5px;margin-bottom:4px">@${esc(p.username || "user")} <span style="color:var(--muted);font-weight:500">· ${timeAgoShort(c.created_at)}</span></div>${bodyHtml}</div>`;
        }).join("");
      } catch {
        box.innerHTML = '<div class="wtb-sub">Could not load comments.</div>';
      }
    }
    loadWatchComments();

    root.querySelector("#wtbCmtForm").onsubmit = e => {
      e.preventDefault();
      const inp = root.querySelector("#wtbCmtIn");
      const tx = (inp.value || "").trim();
      if (!tx || typeof requireLogin !== "function") return;
      requireLogin(async () => {
        const { error } = await sb.from("comments").insert({ video_id: v.id, user_id: user.id, text: tx });
        if (!error) {
          inp.value = "";
          v.commentsCount = (v.commentsCount || 0) + 1;
          loadWatchComments();
        }
      });
    };
  }

  function openWebTubeHome() {
    pauseMainFeedVideos();
    document.body.classList.add("wtube-active");
    root.classList.add("open");
    backToWebTubeBtn.style.display = "none";
    renderWebTubeHome(false);
  }

  function applyLookMode(look) {
    if (look === "webtube") {
      openWebTubeHome();
    } else {
      document.body.classList.remove("wtube-active");
      root.classList.remove("open");
      backToWebTubeBtn.style.display = "none";
      toggleBtn.style.display = "inline-flex";
    }
  }

  /* ---------- First-Visit Look Chooser Modal ---------- */
  function showLookChooserIfFirstTime() {
    if (localStorage.getItem("wt_look_picked")) return;
    const dlg = document.createElement("dialog");
    dlg.id = "wtLookDlg";
    dlg.innerHTML = `
      <h2 style="margin:0 0 6px;font-size:22px;font-weight:800">Choose your WebTok look</h2>
      <div style="font-size:13.5px;color:var(--muted)">Pick how you want WebTok to look — you can switch anytime in 1 click!</div>
      <div class="wt-look-cards">
        <button type="button" class="wt-look-opt" data-pick="webtok">
          <span class="ms fill" style="font-size:32px;color:var(--primary)">view_carousel</span>
          <b style="font-size:16px">Classic WebTok</b>
          <span style="font-size:12.5px;color:var(--muted);line-height:1.4">Vertical TikTok-style swipe feed for all videos &amp; photos.</span>
        </button>
        <button type="button" class="wt-look-opt" data-pick="webtube">
          <span class="ms fill" style="font-size:32px;color:#e11d48">smart_display</span>
          <b style="font-size:16px">WebTube</b>
          <span style="font-size:12.5px;color:var(--muted);line-height:1.4">YouTube-style home for landscape videos + WebTube Shorts (WebTok) shelf!</span>
        </button>
      </div>
    `;
    document.body.appendChild(dlg);
    dlg.querySelectorAll("[data-pick]").forEach(b => {
      b.onclick = () => {
        setAppLook(b.dataset.pick);
        dlg.close();
        dlg.remove();
      };
    });
    dlg.showModal();
  }

  window.setWebTokLook = setAppLook;

  // Boot after feed initializes
  setTimeout(() => {
    const look = getAppLook();
    if (look === "webtube" && !location.hash.startsWith("#v=")) {
      applyLookMode("webtube");
    } else {
      showLookChooserIfFirstTime();
    }
  }, 450);
})();
