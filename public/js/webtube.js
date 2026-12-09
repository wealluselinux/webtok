/* WebTube Mode: Full YouTube-style Redesign (Top Bar, Custom Sidebar w/ Subscriptions, You, More from WebTok, Category Chips, Landscape Grid, Shorts Shelf, & Watch Page) */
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

  /* ---------- Full YouTube-style WebTube CSS ---------- */
  const st = document.createElement("style");
  st.textContent = `
    body.wtube-active #sb,
    body.wtube-active .sb,
    body.wtube-active #sb-mob-bar,
    body.wtube-active #feed,
    body.wtube-active #vnav,
    body.wtube-active #wt-top-tools,
    body.wtube-active #wt-live-fyp-bar,
    body.wtube-active #bar { display:none!important }

    #wtube-root {
      position:fixed; inset:0; z-index:40;
      background:#0f0f0f; color:#f1f1f1;
      display:none; flex-direction:column; overflow:hidden;
      font-family:"Roboto","Google Sans",system-ui,-apple-system,sans-serif;
    }
    #wtube-root.open { display:flex }

    /* Top Header */
    .yt-top {
      height:56px; padding:0 16px; display:flex; align-items:center; justify-content:space-between; gap:14px;
      background:#0f0f0f; border-bottom:1px solid rgba(255,255,255,.08); flex-shrink:0; z-index:10;
    }
    .yt-top-l { display:flex; align-items:center; gap:12px; flex-shrink:0 }
    .yt-ico-btn {
      width:40px; height:40px; border-radius:50%; border:0; background:transparent; color:#f1f1f1;
      display:grid; place-items:center; cursor:pointer; transition:background .15s; text-decoration:none;
    }
    .yt-ico-btn:hover { background:rgba(255,255,255,.12) }
    .yt-brand { display:inline-flex; align-items:center; gap:6px; font-size:19px; font-weight:800; letter-spacing:-.5px; cursor:pointer; user-select:none }
    .yt-logo-box { width:30px; height:21px; border-radius:6px; background:#ff0033; color:#fff; display:grid; place-items:center }

    .yt-top-c { flex:1; max-width:600px; display:flex; align-items:center; gap:8px }
    .yt-srch-wrap {
      flex:1; display:flex; align-items:center; background:#121212; border:1px solid #303030;
      border-radius:999px; overflow:hidden; height:40px;
    }
    .yt-srch-wrap:focus-within { border-color:#3ea6ff }
    .yt-srch-wrap input {
      flex:1; min-width:0; border:0; background:transparent; color:#f1f1f1;
      padding:0 16px; font:inherit; font-size:14px; outline:0;
    }
    .yt-srch-btn {
      width:54px; height:100%; border:0; border-left:1px solid #303030; background:#222;
      color:#f1f1f1; cursor:pointer; display:grid; place-items:center;
    }
    .yt-srch-btn:hover { background:#303030 }
    .yt-ask-btn {
      height:36px; padding:0 14px; border-radius:999px; border:1px solid #303030; background:#222;
      color:#f1f1f1; font:inherit; font-size:12.5px; font-weight:700; cursor:pointer;
      display:inline-flex; align-items:center; gap:6px; text-decoration:none; white-space:nowrap;
    }
    .yt-ask-btn:hover { background:#303030 }

    .yt-top-r { display:flex; align-items:center; gap:8px; flex-shrink:0 }
    .yt-create-btn {
      height:36px; padding:0 14px; border-radius:999px; border:0; background:#272727; color:#f1f1f1;
      font:inherit; font-size:13.5px; font-weight:700; cursor:pointer;
      display:inline-flex; align-items:center; gap:6px; text-decoration:none;
    }
    .yt-create-btn:hover { background:#3a3a3a }
    .yt-me-av {
      width:34px; height:34px; border-radius:50%; background:#6750a4; color:#fff;
      background-size:cover; background-position:center; display:grid; place-items:center;
      font-weight:800; font-size:14px; text-decoration:none;
    }
    @media(max-width:720px){
      .yt-ask-btn { display:none }
      .yt-top { padding:0 10px; gap:8px }
    }

    /* Body Shell: Left YouTube Sidebar + Main Content */
    .yt-shell { flex:1; display:flex; min-height:0; overflow:hidden }
    .yt-sb {
      width:240px; flex-shrink:0; background:#0f0f0f; overflow-y:auto; padding:10px 10px 40px;
      border-right:1px solid rgba(255,255,255,.06); display:flex; flex-direction:column; gap:2px;
    }
    .yt-sb.collapsed { width:72px; padding:10px 6px }
    .yt-sb.collapsed .yt-sb-lbl,
    .yt-sb.collapsed .yt-sb-sec,
    .yt-sb.collapsed .yt-sb-sub-item,
    .yt-sb.collapsed .yt-sb-more-wrap { display:none }
    .yt-sb.collapsed .yt-sb-item { justify-content:center; padding:10px 0 }
    @media(max-width:860px){
      .yt-sb { position:fixed; top:56px; bottom:0; left:0; z-index:20; box-shadow:8px 0 30px rgba(0,0,0,.7) }
      .yt-sb.collapsed { display:none }
    }

    .yt-sb-item {
      width:100%; border:0; background:transparent; color:#f1f1f1; border-radius:10px;
      padding:9px 12px; display:flex; align-items:center; gap:16px; cursor:pointer;
      font:inherit; font-size:13.5px; font-weight:500; text-decoration:none; text-align:left;
      transition:background .12s;
    }
    .yt-sb-item:hover { background:#272727 }
    .yt-sb-item.on { background:#272727; font-weight:700 }
    .yt-sb-hr { height:1px; background:rgba(255,255,255,.12); margin:10px 6px }
    .yt-sb-sec { font-size:14px; font-weight:700; padding:6px 12px 4px; color:#f1f1f1; display:flex; align-items:center; gap:4px }
    .yt-sub-av {
      width:24px; height:24px; border-radius:50%; background:#6750a4; color:#fff;
      background-size:cover; background-position:center; display:grid; place-items:center;
      font-size:11px; font-weight:800; flex-shrink:0;
    }
    .yt-sub-dot { width:5px; height:5px; border-radius:50%; background:#3ea6ff; margin-left:auto; flex-shrink:0 }
    .yt-sub-live { font-size:9px; font-weight:800; background:#ff0033; color:#fff; padding:1px 5px; border-radius:4px; margin-left:auto; flex-shrink:0 }

    /* Main Scrollable Area */
    .yt-main { flex:1; min-width:0; overflow-y:auto; padding:12px 24px 80px; display:flex; flex-direction:column; gap:20px }
    @media(max-width:720px){ .yt-main { padding:10px 12px 80px } }

    /* Category Chips Bar */
    .yt-chips { display:flex; gap:8px; overflow-x:auto; padding:2px 0 6px; flex-shrink:0 }
    .yt-chips::-webkit-scrollbar { height:0 }
    .yt-chip {
      border:0; border-radius:8px; padding:7px 13px; background:#272727; color:#f1f1f1;
      font:inherit; font-size:13px; font-weight:600; cursor:pointer; white-space:nowrap; transition:background .12s;
    }
    .yt-chip:hover { background:#3a3a3a }
    .yt-chip.on { background:#f1f1f1; color:#0f0f0f }

    /* Video Grid (16:9 YouTube Cards) */
    .yt-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(310px,1fr)); gap:22px 16px }
    @media(max-width:680px){ .yt-grid { grid-template-columns:1fr } }
    .yt-card { cursor:pointer; display:flex; flex-direction:column; gap:10px }
    .yt-thumb {
      position:relative; aspect-ratio:16/9; border-radius:12px; overflow:hidden; background:#1c1c1c;
    }
    .yt-thumb video,.yt-thumb img { width:100%; height:100%; object-fit:cover; display:block }
    .yt-dur {
      position:absolute; right:8px; bottom:8px; background:rgba(0,0,0,.82); color:#fff;
      font-size:11.5px; font-weight:700; padding:2px 6px; border-radius:4px;
    }
    .yt-meta { display:flex; gap:12px; align-items:flex-start }
    .yt-av {
      width:36px; height:36px; border-radius:50%; background:#6750a4; color:#fff;
      background-size:cover; background-position:center; display:grid; place-items:center;
      font-weight:800; font-size:14px; flex-shrink:0;
    }
    .yt-title { font-weight:700; font-size:15px; line-height:1.3; color:#f1f1f1; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden }
    .yt-sub { font-size:12.5px; color:#aaa; margin-top:3px }

    /* Shorts Shelf */
    .yt-shorts-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px }
    .yt-shorts-head h2 { margin:0; font-size:19px; font-weight:800; display:inline-flex; align-items:center; gap:8px }
    .yt-shorts-row { display:grid; grid-template-columns:repeat(auto-fill,minmax(175px,1fr)); gap:14px }
    @media(max-width:640px){ .yt-shorts-row { grid-template-columns:repeat(2,1fr) } }
    .yt-short-card { cursor:pointer; display:flex; flex-direction:column; gap:7px }
    .yt-short-thumb {
      position:relative; aspect-ratio:9/16; border-radius:12px; overflow:hidden; background:#1c1c1c;
    }
    .yt-short-thumb video,.yt-short-thumb img { width:100%; height:100%; object-fit:cover; display:block }
    .yt-new-tag {
      position:absolute; top:8px; left:8px; background:rgba(0,0,0,.72); color:#fff;
      font-size:10.5px; font-weight:700; padding:2px 7px; border-radius:5px;
    }

    /* Watch Page */
    .yt-watch { display:grid; grid-template-columns:minmax(0,1fr) 360px; gap:24px; align-items:start }
    @media(max-width:1020px){ .yt-watch { grid-template-columns:1fr } }
    .yt-player { width:100%; aspect-ratio:16/9; background:#000; border-radius:14px; overflow:hidden }
    .yt-player video { width:100%; height:100%; object-fit:contain; display:block }
    .yt-w-title { font-size:20px; font-weight:800; margin:12px 0 10px; line-height:1.3 }
    .yt-w-bar { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; padding-bottom:12px }
    .yt-pill-btn {
      border:0; border-radius:999px; padding:8px 16px; background:#272727; color:#f1f1f1;
      font:inherit; font-size:13.5px; font-weight:700; cursor:pointer;
      display:inline-flex; align-items:center; gap:6px;
    }
    .yt-pill-btn:hover { background:#3a3a3a }
    .yt-pill-btn.pri { background:#f1f1f1; color:#0f0f0f }
    .yt-desc-box { background:#272727; border-radius:12px; padding:12px 14px; font-size:13.5px; line-height:1.5; white-space:pre-wrap }
    .yt-cmts { margin-top:18px; display:flex; flex-direction:column; gap:12px }
    .yt-cmt-row { display:flex; gap:10px; align-items:flex-start; font-size:13.5px }
    .yt-un-card { display:flex; gap:10px; cursor:pointer; padding:4px; border-radius:10px }
    .yt-un-card:hover { background:#222 }
    .yt-un-thumb { width:160px; aspect-ratio:16/9; border-radius:8px; overflow:hidden; background:#1c1c1c; flex-shrink:0 }
    .yt-un-thumb video,.yt-un-thumb img { width:100%; height:100%; object-fit:cover; display:block }

    #wtube-back-pill {
      position:fixed; top:14px; left:calc(var(--sbw,0px) + 16px); z-index:45;
      display:none; align-items:center; gap:6px; padding:8px 15px; border-radius:999px;
      border:0; background:#272727; color:#f1f1f1; font:inherit; font-size:13px; font-weight:700;
      cursor:pointer; box-shadow:0 6px 20px rgba(0,0,0,.5);
    }
    #wtube-back-pill:hover { background:#3a3a3a }
    @media(max-width:800px){ #wtube-back-pill { left:12px } }

    /* YouTube Shorts Viewer Styling (when entering Shorts from WebTube) */
    body.wtube-shorts { background:#0f0f0f!important }
    body.wtube-shorts #wp-layer, body.wtube-shorts #wp-scrim,
    body.wtube-shorts #wt-top-tools, body.wtube-shorts #wt-live-fyp-bar,
    body.wtube-shorts #bar { display:none!important }
    body.wtube-shorts .slide { background:#0f0f0f!important }
    body.wtube-shorts .player { border-radius:16px!important; box-shadow:0 12px 40px rgba(0,0,0,.6)!important }
    body.wtube-shorts .rail { gap:12px!important }
    body.wtube-shorts .rail .fab {
      width:48px!important; height:48px!important; border-radius:50%!important;
      clip-path:none!important; background:#272727!important; color:#f1f1f1!important;
      box-shadow:0 4px 14px rgba(0,0,0,.45)!important;
    }
    body.wtube-shorts .rail .fab.on { background:#ff0033!important; color:#fff!important }
    body.wtube-shorts .rail .rail-av { clip-path:none!important; border-radius:10px!important }

    /* Watch Page Right Sidebar Shorts Shelf */
    .yt-un-shorts { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin:6px 0 }
    .yt-un-short { cursor:pointer; display:flex; flex-direction:column; gap:4px }
    .yt-un-short-thumb { aspect-ratio:9/16; border-radius:10px; overflow:hidden; background:#1c1c1c }
    .yt-un-short-thumb video,.yt-un-short-thumb img { width:100%; height:100%; object-fit:cover; display:block }
  `;
  document.head.appendChild(st);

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
  let subscriptions = []; // people current user follows
  let liveUsers = new Set();
  let sbCollapsed = window.innerWidth <= 860;
  let showAllSubs = false;
  let activeChip = "all"; // "all" | "following" | "liked" | "user:<id>" | "tag:<name>"
  let searchQ = "";
  let watchingVideo = null;
  let meAvatarUrl = null;
  let meInitial = "U";

  function pauseMainFeedVideos() {
    document.querySelectorAll("#feed video, #feed audio").forEach(el => {
      try { el.pause(); } catch {}
    });
  }

  function isLandscapeVid(v) {
    return v.orientation === "landscape" && v.media_type !== "photo" && !(Array.isArray(v.photos) && v.photos.length);
  }

  async function loadWebTubeData() {
    const [allVids, liveList] = await Promise.all([
      typeof listVideos === "function" ? listVideos().catch(() => []) : Promise.resolve([]),
      fetch("/api/live").then(r => r.json()).then(j => j?.data || []).catch(() => [])
    ]);
    cachedVideos = Array.isArray(allVids) ? allVids : [];
    liveUsers = new Set((liveList || []).map(s => String(s.username || "").toLowerCase()));

    const uids = [...new Set(cachedVideos.map(v => v.user_id).filter(Boolean))];
    if (typeof sb !== "undefined") {
      try {
        if (uids.length) {
          const { data } = await sb.from("profiles").select("id, avatar_url").in("id", uids);
          cachedAvatars = Object.fromEntries((data || []).map(p => [p.id, p.avatar_url || null]));
        }
        if (typeof user !== "undefined" && user?.id) {
          const [myProfRes, folRes] = await Promise.all([
            sb.from("profiles").select("username, display_name, avatar_url").eq("id", user.id).maybeSingle(),
            sb.from("follows").select("following_id").eq("follower_id", user.id)
          ]);
          if (myProfRes?.data) {
            meAvatarUrl = myProfRes.data.avatar_url || null;
            meInitial = (myProfRes.data.display_name || myProfRes.data.username || "U")[0].toUpperCase();
          }
          const fids = [...new Set((folRes?.data || []).map(f => f.following_id).filter(Boolean))];
          if (fids.length) {
            const { data: subProfs } = await sb.from("profiles").select("id, username, display_name, avatar_url, verified").in("id", fids);
            subscriptions = subProfs || [];
          } else {
            subscriptions = [];
          }
        }
      } catch {}
    }
    return cachedVideos;
  }

  function enterWebTubeShorts(vidId) {
    document.body.classList.remove("wtube-active");
    document.body.classList.add("wtube-shorts");
    root.classList.remove("open");
    backToWebTubeBtn.style.display = "inline-flex";
    if (vidId) {
      const el = document.querySelector(`#feed [data-vid="${CSS.escape(vidId)}"]`);
      if (el) el.scrollIntoView({ behavior: "instant" });
    }
  }

  function renderShell(mainHtml) {
    const subsToShow = showAllSubs ? subscriptions : subscriptions.slice(0, 7);
    const hasMoreSubs = subscriptions.length > 7;
    const recentUsers = new Set(cachedVideos.slice(0, 25).map(v => v.user_id));

    root.innerHTML = `
      <header class="yt-top">
        <div class="yt-top-l">
          <button type="button" class="yt-ico-btn" id="ytMenuToggle" title="Toggle sidebar"><span class="ms">menu</span></button>
          <div class="yt-brand" id="ytBrandHome">
            <span class="yt-logo-box"><span class="ms" style="font-size:18px">play_arrow</span></span>
            <span>WebTube</span>
          </div>
        </div>
        <div class="yt-top-c">
          <form class="yt-srch-wrap" id="ytSearchForm">
            <input type="search" id="ytSearchIn" placeholder="Search WebTube…" value="${esc(searchQ)}">
            <button type="submit" class="yt-srch-btn" aria-label="Search"><span class="ms">search</span></button>
          </form>
          <a class="yt-ask-btn" href="/messages" title="Chat with WebTok AI"><span class="ms" style="font-size:17px">auto_awesome</span>Ask WebTok AI</a>
        </div>
        <div class="yt-top-r">
          <a class="yt-create-btn" href="/upload#videos"><span class="ms" style="font-size:19px">add</span>Create</a>
          <a class="yt-ico-btn" href="/messages" title="Notifications & Messages"><span class="ms">notifications</span></a>
          <a class="yt-me-av" href="/profile" title="Your profile & Settings" style="${meAvatarUrl ? `background-image:url(${esc(meAvatarUrl)})` : ""}">${meAvatarUrl ? "" : esc(meInitial)}</a>
        </div>
      </header>

      <div class="yt-shell">
        <aside class="yt-sb ${sbCollapsed ? "collapsed" : ""}" id="ytSidebar">
          <button type="button" class="yt-sb-item ${!watchingVideo && activeChip === "all" ? "on" : ""}" id="ytNavHome">
            <span class="ms fill">home</span><span class="yt-sb-lbl">Home</span>
          </button>
          <button type="button" class="yt-sb-item" id="ytNavShorts">
            <span class="ms fill" style="color:#ff0033">bolt</span><span class="yt-sb-lbl">Shorts</span>
          </button>

          <div class="yt-sb-hr"></div>
          <div class="yt-sb-sec">Subscriptions <span class="ms" style="font-size:16px">chevron_right</span></div>
          ${subsToShow.length
            ? subsToShow.map(sub => {
                const isLive = liveUsers.has(String(sub.username || "").toLowerCase());
                const init = esc((sub.display_name || sub.username || "U")[0].toUpperCase());
                const isSel = activeChip === "user:" + sub.id;
                return `<button type="button" class="yt-sb-item yt-sb-sub-item ${isSel ? "on" : ""}" data-sub-id="${esc(sub.id)}">
                  <span class="yt-sub-av" style="${sub.avatar_url ? `background-image:url(${esc(sub.avatar_url)})` : ""}">${sub.avatar_url ? "" : init}</span>
                  <span class="yt-sb-lbl" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1">${esc(sub.display_name || sub.username)}</span>
                  ${isLive ? '<span class="yt-sub-live">LIVE</span>' : (recentUsers.has(sub.id) ? '<span class="yt-sub-dot"></span>' : "")}
                </button>`;
              }).join("")
            : '<div class="yt-sb-sub-item" style="font-size:12px;color:#888;padding:6px 12px">Follow creators to see them here</div>'}
          ${hasMoreSubs ? `<button type="button" class="yt-sb-item yt-sb-sub-item" id="ytToggleSubs"><span class="ms">${showAllSubs ? "expand_less" : "expand_more"}</span><span class="yt-sb-lbl">${showAllSubs ? "Show less" : "Show more"}</span></button>` : ""}

          <div class="yt-sb-hr"></div>
          <div class="yt-sb-sec">You <span class="ms" style="font-size:16px">chevron_right</span></div>
          <a class="yt-sb-item" href="/profile"><span class="ms">account_box</span><span class="yt-sb-lbl">Your channel</span></a>
          <button type="button" class="yt-sb-item ${activeChip === "liked" ? "on" : ""}" id="ytNavLiked"><span class="ms">thumb_up</span><span class="yt-sb-lbl">Liked videos</span></button>
          <a class="yt-sb-item" href="/messages"><span class="ms">chat_bubble</span><span class="yt-sb-lbl">Messages</span></a>
          <a class="yt-sb-item" href="/servers"><span class="ms">hub</span><span class="yt-sb-lbl">Servers</span></a>
          <a class="yt-sb-item" href="/live"><span class="ms" style="color:#ff0033">sensors</span><span class="yt-sb-lbl">Live Streams</span></a>

          <div class="yt-sb-hr"></div>
          <div class="yt-sb-more-wrap">
            <div class="yt-sb-sec">More from WebTok</div>
            <button type="button" class="yt-sb-item" id="ytSwitchNormal"><span class="ms fill" style="color:#d0bcff">view_carousel</span><span class="yt-sb-lbl">Switch to normal WebTok</span></button>
            <a class="yt-sb-item" href="/webify"><span class="ms" style="color:#34d399">library_music</span><span class="yt-sb-lbl">Webify</span></a>
            <a class="yt-sb-item" href="/upload#studio"><span class="ms" style="color:#a78bfa">movie_edit</span><span class="yt-sb-lbl">WebTok Studio</span></a>
            <a class="yt-sb-item" href="/upload#import"><span class="ms" style="color:#38bdf8">download</span><span class="yt-sb-lbl">Import YouTube</span></a>
            <a class="yt-sb-item" href="/shop"><span class="ms" style="color:#fbbf24">storefront</span><span class="yt-sb-lbl">Shop</span></a>
            <a class="yt-sb-item" href="/games"><span class="ms" style="color:#f472b6">sports_esports</span><span class="yt-sb-lbl">Games</span></a>
            <a class="yt-sb-item" href="/sounds"><span class="ms">music_note</span><span class="yt-sb-lbl">Sounds</span></a>
            <a class="yt-sb-item" href="/profile"><span class="ms">settings</span><span class="yt-sb-lbl">Settings</span></a>
          </div>
        </aside>

        <main class="yt-main" id="ytMainArea">${mainHtml}</main>
      </div>
    `;

    root.querySelector("#ytMenuToggle").onclick = () => {
      sbCollapsed = !sbCollapsed;
      root.querySelector("#ytSidebar")?.classList.toggle("collapsed", sbCollapsed);
    };
    root.querySelector("#ytBrandHome").onclick = () => { watchingVideo = null; activeChip = "all"; searchQ = ""; renderWebTubeHome(true); };
    root.querySelector("#ytNavHome").onclick = () => { watchingVideo = null; activeChip = "all"; renderWebTubeHome(true); };
    root.querySelector("#ytNavShorts").onclick = () => enterWebTubeShorts(null);
    root.querySelector("#ytNavLiked").onclick = () => { watchingVideo = null; activeChip = "liked"; renderWebTubeHome(true); };
    root.querySelector("#ytSwitchNormal").onclick = () => setAppLook("webtok");
    root.querySelector("#ytToggleSubs")?.addEventListener("click", () => { showAllSubs = !showAllSubs; renderWebTubeHome(true); });
    root.querySelectorAll("[data-sub-id]").forEach(b => {
      b.onclick = () => {
        watchingVideo = null;
        activeChip = "user:" + b.dataset.subId;
        renderWebTubeHome(true);
      };
    });
    const sForm = root.querySelector("#ytSearchForm");
    const sIn = root.querySelector("#ytSearchIn");
    if (sForm && sIn) {
      sForm.onsubmit = e => { e.preventDefault(); searchQ = sIn.value; watchingVideo = null; renderWebTubeHome(true); };
      sIn.oninput = e => { searchQ = e.target.value; if (!watchingVideo) renderWebTubeHome(true); };
    }
  }

  function renderWebTubeHome(skipFetch = false) {
    watchingVideo = null;
    const paint = () => {
      // Build dynamic top hashtag chips from real WebTok videos
      const tagFreq = {};
      cachedVideos.forEach(v => (v.hashtags || []).forEach(t => {
        const clean = String(t || "").replace(/^#+/, "").trim();
        if (clean.length >= 2) tagFreq[clean] = (tagFreq[clean] || 0) + 1;
      }));
      const topTags = Object.entries(tagFreq).sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => x[0]);

      const subIdSet = new Set(subscriptions.map(s => s.id));
      let list = cachedVideos;
      if (activeChip === "following") list = list.filter(v => subIdSet.has(v.user_id));
      else if (activeChip === "liked") list = list.filter(v => v.likedByMe);
      else if (activeChip.startsWith("user:")) {
        const tid = activeChip.slice(5);
        list = list.filter(v => v.user_id === tid);
      } else if (activeChip.startsWith("tag:")) {
        const tg = activeChip.slice(4).toLowerCase();
        list = list.filter(v => (v.hashtags || []).some(h => String(h).replace(/^#+/, "").toLowerCase() === tg));
      }

      const q = searchQ.trim().toLowerCase();
      if (q) {
        list = list.filter(v => `${v.name || ""} ${v.username || ""} ${v.description || ""} ${(v.hashtags || []).join(" ")}`.toLowerCase().includes(q));
      }

      const landscapeVids = list.filter(isLandscapeVid);
      const shortsVids = list.filter(v => !isLandscapeVid(v));

      const chipsHtml = `
        <div class="yt-chips">
          <button type="button" class="yt-chip ${activeChip === "all" ? "on" : ""}" data-chip="all">All</button>
          <button type="button" class="yt-chip ${activeChip === "following" ? "on" : ""}" data-chip="following">Subscriptions</button>
          <button type="button" class="yt-chip ${activeChip === "liked" ? "on" : ""}" data-chip="liked">Liked</button>
          ${topTags.map(t => `<button type="button" class="yt-chip ${activeChip === "tag:" + t ? "on" : ""}" data-chip="tag:${esc(t)}">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</button>`).join("")}
        </div>`;

      const landHtml = landscapeVids.length
        ? `<div class="yt-grid">${landscapeVids.map(v => {
            const av = cachedAvatars[v.user_id];
            const init = esc((v.username || "U")[0].toUpperCase());
            const vCheck = v.verified ? '<span class="ms fill" style="font-size:14px;color:#38bdf8;vertical-align:-2px;margin-left:3px">verified</span>' : "";
            return `
              <article class="yt-card" data-yt-vid="${esc(v.id)}">
                <div class="yt-thumb">
                  <video src="${esc(v.src)}#t=0.5" muted playsinline preload="metadata"></video>
                </div>
                <div class="yt-meta">
                  <div class="yt-av" style="${av ? `background-image:url(${esc(av)})` : ""}">${av ? "" : init}</div>
                  <div style="min-width:0;flex:1">
                    <div class="yt-title">${esc(v.name || "Untitled Video")}</div>
                    <div class="yt-sub">${esc(v.username || "user")}${vCheck}</div>
                    <div class="yt-sub">${v.likesCount || 0} likes · ${timeAgoShort(v.created_at)}</div>
                  </div>
                </div>
              </article>`;
          }).join("")}</div>`
        : `<div style="background:#1c1c1c;border-radius:16px;padding:24px;text-align:center;color:#aaa">
             <b style="color:#fff;display:block;margin-bottom:6px">No landscape videos here yet</b>
             <span>Upload a Landscape (16:9) video or import a YouTube video to fill your WebTube Home!</span>
             <div style="margin-top:12px"><a class="yt-create-btn" href="/upload#import" style="background:#ff0033;color:#fff">Import YouTube Video</a></div>
           </div>`;

      const shortsHtml = shortsVids.length
        ? `<section>
             <div class="yt-shorts-head">
               <h2><span class="ms fill" style="color:#ff0033;font-size:24px">bolt</span>Shorts</h2>
               <button type="button" class="yt-pill-btn" id="ytOpenAllShorts">Open Shorts Feed</button>
             </div>
             <div class="yt-shorts-row">
               ${shortsVids.slice(0, 12).map((v, idx) => {
                 const isPhoto = v.media_type === "photo" || (Array.isArray(v.photos) && v.photos.length > 0);
                 const media = isPhoto
                   ? `<img src="${esc(v.src)}" alt="${esc(v.name)}" loading="lazy">`
                   : `<video src="${esc(v.src)}#t=0.3" muted playsinline preload="metadata"></video>`;
                 return `
                   <article class="yt-short-card" data-yt-short="${esc(v.id)}">
                     <div class="yt-short-thumb">
                       ${media}
                       ${idx < 5 ? '<span class="yt-new-tag">New</span>' : ""}
                     </div>
                     <div class="yt-title" style="font-size:13.5px">${esc(v.name || "Short")}</div>
                     <div class="yt-sub">${v.likesCount || 0} likes</div>
                   </article>`;
               }).join("")}
             </div>
           </section>`
        : "";

      renderShell(`${chipsHtml}${landHtml}${shortsHtml}`);

      root.querySelectorAll("[data-chip]").forEach(b => {
        b.onclick = () => { activeChip = b.dataset.chip; renderWebTubeHome(true); };
      });
      root.querySelector("#ytOpenAllShorts")?.addEventListener("click", () => enterWebTubeShorts(null));
      root.querySelectorAll("[data-yt-vid]").forEach(card => {
        const vid = card.querySelector("video");
        card.onmouseenter = () => { if (vid) vid.play().catch(() => {}); };
        card.onmouseleave = () => { if (vid) { vid.pause(); vid.currentTime = 0.5; } };
        card.onclick = () => {
          const found = cachedVideos.find(x => x.id === card.dataset.ytVid);
          if (found) renderWebTubeWatch(found);
        };
      });
      root.querySelectorAll("[data-yt-short]").forEach(card => {
        card.onclick = () => enterWebTubeShorts(card.dataset.ytShort);
      });
    };

    if (skipFetch && cachedVideos.length) {
      paint();
    } else {
      renderShell('<div style="padding:40px;text-align:center;color:#aaa">Loading WebTube…</div>');
      loadWebTubeData().then(paint);
    }
  }

  async function renderWebTubeWatch(v) {
    watchingVideo = v;
    if (typeof trackView === "function") trackView(v.id);
    const av = cachedAvatars[v.user_id];
    const init = esc((v.username || "U")[0].toUpperCase());
    const vCheck = v.verified ? '<span class="ms fill" style="font-size:15px;color:#aaa;vertical-align:-2px;margin-left:4px">check_circle</span>' : "";
    const upNext = cachedVideos.filter(x => x.id !== v.id && isLandscapeVid(x)).slice(0, 12);
    const sideShorts = cachedVideos.filter(x => x.id !== v.id && !isLandscapeVid(x)).slice(0, 3);
    const isSubbed = subscriptions.some(s => s.id === v.user_id);

    // Fetch live view count & creator subscriber count
    let viewsCount = 0, subCount = 0;
    try {
      const [vr, sr] = await Promise.all([
        fetch("/api/video-views?ids=" + encodeURIComponent(v.id)).then(r => r.json()).catch(() => ({ data: {} })),
        typeof sb !== "undefined" ? sb.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", v.user_id) : Promise.resolve({ count: 0 })
      ]);
      viewsCount = vr?.data?.[v.id] || 0;
      subCount = sr?.count || 0;
    } catch {}

    const renderUpNextCard = u => `
      <div class="yt-un-card" data-yt-un="${esc(u.id)}">
        <div class="yt-un-thumb"><video src="${esc(u.src)}#t=0.5" muted playsinline preload="metadata"></video></div>
        <div style="min-width:0;flex:1">
          <div class="yt-title" style="font-size:13.5px">${esc(u.name || "Video")}</div>
          <div class="yt-sub">${esc(u.username || "user")}</div>
          <div class="yt-sub">${u.likesCount || 0} likes · ${timeAgoShort(u.created_at)}</div>
        </div>
      </div>`;

    const sideShortsHtml = sideShorts.length ? `
      <div class="yt-un-shorts">
        ${sideShorts.map(s => {
          const isPhoto = s.media_type === "photo" || (Array.isArray(s.photos) && s.photos.length > 0);
          const m = isPhoto ? `<img src="${esc(s.src)}" alt="${esc(s.name)}" loading="lazy">` : `<video src="${esc(s.src)}#t=0.3" muted playsinline preload="metadata"></video>`;
          return `<div class="yt-un-short" data-yt-short="${esc(s.id)}">
            <div class="yt-un-short-thumb">${m}</div>
            <div class="yt-title" style="font-size:11.5px">${esc(s.name || "Short")}</div>
          </div>`;
        }).join("")}
      </div>` : "";

    const watchHtml = `
      <div class="yt-watch">
        <div>
          <div class="yt-player">
            <video id="ytWatchVid" src="${esc(v.src)}" controls autoplay playsinline></video>
          </div>
          <h1 class="yt-w-title">${esc(v.name || "Untitled Video")}</h1>
          <div class="yt-w-bar">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
              <a href="/profile?u=${encodeURIComponent(v.username || "")}" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit">
                <div class="yt-av" style="width:40px;height:40px;${av ? `background-image:url(${esc(av)})` : ""}">${av ? "" : init}</div>
                <div>
                  <div style="font-weight:700;font-size:15.5px">${esc(v.username || "user")}${vCheck}</div>
                  <div class="yt-sub">${subCount} subscriber${subCount === 1 ? "" : "s"}</div>
                </div>
              </a>
              ${(typeof user === "undefined" || !user || user.id !== v.user_id) ? `<button type="button" class="yt-pill-btn ${isSubbed ? "" : "pri"}" id="ytSubBtn">${isSubbed ? "Subscribed" : "Subscribe"}</button>` : ""}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="yt-pill-btn ${v.likedByMe ? "pri" : ""}" id="ytLikeBtn"><span class="ms fill" style="font-size:18px">thumb_up</span><span id="ytLikeNum">${v.likesCount || 0}</span></button>
              <button type="button" class="yt-pill-btn" id="ytShareBtn"><span class="ms" style="font-size:18px">share</span>Share</button>
              <a class="yt-pill-btn" href="/messages" style="text-decoration:none" title="Ask WebTok AI"><span class="ms" style="font-size:18px">auto_awesome</span></a>
            </div>
          </div>
          <div class="yt-desc-box">
            <div style="font-weight:700;margin-bottom:6px">${viewsCount} view${viewsCount === 1 ? "" : "s"} · ${timeAgoShort(v.created_at)} ${v.hashtags && v.hashtags.length ? `<span style="color:#3ea6ff;margin-left:6px">${v.hashtags.map(t => "#" + esc(String(t).replace(/^#+/, ""))).join(" ")}</span>` : ""}</div>
            <div>${esc(v.description || "No description provided.")}</div>
          </div>
          <div class="yt-cmts">
            <b style="font-size:18px"><span id="ytCmtCount">${v.commentsCount || 0}</span> Comments</b>
            <form id="ytCmtForm" style="display:flex;gap:10px;align-items:center">
              <div class="yt-av" style="width:36px;height:36px;font-size:13px;${meAvatarUrl ? `background-image:url(${esc(meAvatarUrl)})` : ""}">${meAvatarUrl ? "" : esc(meInitial)}</div>
              <input type="text" id="ytCmtIn" placeholder="Add a comment…" maxlength="500" style="flex:1;padding:10px 4px;border:0;border-bottom:1px solid #303030;background:transparent;color:#f1f1f1;font:inherit;outline:0">
              <button type="submit" class="yt-pill-btn pri">Comment</button>
            </form>
            <div id="ytCmtList" style="display:flex;flex-direction:column;gap:14px;margin-top:6px"><div class="yt-sub">Loading comments…</div></div>
          </div>
        </div>

        <aside style="display:flex;flex-direction:column;gap:10px">
          ${upNext.slice(0, 2).map(renderUpNextCard).join("")}
          ${sideShortsHtml}
          ${upNext.slice(2).map(renderUpNextCard).join("")}
          ${!upNext.length && !sideShorts.length ? '<div class="yt-sub">No other videos yet.</div>' : ""}
        </aside>
      </div>
    `;
    renderShell(watchHtml);
    root.querySelector("#ytMainArea").scrollTop = 0;

    root.querySelectorAll("[data-yt-short]").forEach(el => {
      el.onclick = () => enterWebTubeShorts(el.dataset.ytShort);
    });

    root.querySelectorAll("[data-yt-un]").forEach(el => {
      el.onclick = () => {
        const nextV = cachedVideos.find(x => x.id === el.dataset.ytUn);
        if (nextV) renderWebTubeWatch(nextV);
      };
    });

    const subBtn = root.querySelector("#ytSubBtn");
    if (subBtn) {
      subBtn.onclick = () => {
        if (typeof requireLogin !== "function") return;
        requireLogin(async () => {
          const currently = subscriptions.some(s => s.id === v.user_id);
          if (currently) {
            await sb.from("follows").delete().eq("follower_id", user.id).eq("following_id", v.user_id);
            subscriptions = subscriptions.filter(s => s.id !== v.user_id);
          } else {
            await sb.from("follows").insert({ follower_id: user.id, following_id: v.user_id });
            subscriptions.push({ id: v.user_id, username: v.username, display_name: v.username, avatar_url: cachedAvatars[v.user_id] || null });
          }
          renderWebTubeWatch(v);
        });
      };
    }

    root.querySelector("#ytLikeBtn").onclick = () => {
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
        const lb = root.querySelector("#ytLikeBtn");
        lb.className = "yt-pill-btn " + (v.likedByMe ? "pri" : "");
        root.querySelector("#ytLikeNum").textContent = String(v.likesCount);
      });
    };

    root.querySelector("#ytShareBtn").onclick = () => {
      const shareUrl = `${location.origin}/scroll#v=${encodeURIComponent(v.id)}`;
      if (navigator.clipboard) navigator.clipboard.writeText(shareUrl).catch(() => {});
      if (typeof wtAlert === "function") wtAlert({ title: "Link copied!", message: shareUrl });
    };

    async function loadWatchComments() {
      const box = root.querySelector("#ytCmtList");
      if (!box || typeof sb === "undefined") return;
      try {
        const { data: rows } = await sb.from("comments").select("id, user_id, text, created_at").eq("video_id", v.id).order("created_at", { ascending: false }).limit(50);
        const list = rows || [];
        root.querySelector("#ytCmtCount").textContent = String(list.length);
        if (!list.length) { box.innerHTML = '<div class="yt-sub">No comments yet. Be the first!</div>'; return; }
        const uids = [...new Set(list.map(c => c.user_id))];
        const { data: profs } = await sb.from("profiles").select("id, username, display_name, avatar_url").in("id", uids);
        const pmap = Object.fromEntries((profs || []).map(p => [p.id, p]));
        box.innerHTML = list.map(c => {
          const p = pmap[c.user_id] || {};
          const ci = esc((p.username || "U")[0].toUpperCase());
          const bodyHtml = typeof commentBody === "function" ? commentBody(c.text) : `<div>${esc(c.text)}</div>`;
          return `<div class="yt-cmt-row">
            <div class="yt-av" style="width:32px;height:32px;font-size:12px;${p.avatar_url ? `background-image:url(${esc(p.avatar_url)})` : ""}">${p.avatar_url ? "" : ci}</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;font-size:12.5px;margin-bottom:3px">@${esc(p.username || "user")} <span style="color:#aaa;font-weight:500">${timeAgoShort(c.created_at)}</span></div>
              ${bodyHtml}
            </div>
          </div>`;
        }).join("");
      } catch {
        box.innerHTML = '<div class="yt-sub">Could not load comments.</div>';
      }
    }
    loadWatchComments();

    root.querySelector("#ytCmtForm").onsubmit = e => {
      e.preventDefault();
      const inp = root.querySelector("#ytCmtIn");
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
    document.body.classList.remove("wtube-shorts");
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
      document.body.classList.remove("wtube-shorts");
      root.classList.remove("open");
      backToWebTubeBtn.style.display = "none";
    }
  }

  window.setWebTokLook = setAppLook;

  setTimeout(() => {
    if (getAppLook() === "webtube" && !location.hash.startsWith("#v=")) {
      applyLookMode("webtube");
    }
  }, 450);
})();
