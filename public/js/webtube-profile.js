/* WebTube Channel Profile Redesign (active when wt_theme.appLook === "webtube") */
(function () {
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function isWebTubeLook() {
    try { return JSON.parse(localStorage.getItem("wt_theme") || "{}").appLook === "webtube"; } catch { return false; }
  }

  const st = document.createElement("style");
  st.textContent = `
    body.yt-prof-on { background:#0f0f0f!important; color:#f1f1f1!important; padding-top:0!important }
    body.yt-prof-on #wp-layer, body.yt-prof-on #wp-scrim,
    body.yt-prof-on #bar, body.yt-prof-on main.acct-wrap { display:none!important }

    #yt-prof-root { display:none; min-height:100dvh; background:#0f0f0f; color:#f1f1f1; font-family:"Roboto","Google Sans",system-ui,sans-serif; padding-bottom:80px }
    body.yt-prof-on #yt-prof-root { display:block }

    .ytp-top {
      height:56px; padding:0 18px; display:flex; align-items:center; justify-content:space-between; gap:12px;
      border-bottom:1px solid rgba(255,255,255,.08); position:sticky; top:0; z-index:10; background:#0f0f0f;
    }
    .ytp-brand { display:inline-flex; align-items:center; gap:7px; font-size:19px; font-weight:800; color:#f1f1f1; text-decoration:none; letter-spacing:-.4px }
    .ytp-logo { width:30px; height:21px; border-radius:6px; background:#ff0033; color:#fff; display:grid; place-items:center }
    .ytp-srch { flex:1; max-width:460px; display:flex; align-items:center; background:#121212; border:1px solid #303030; border-radius:999px; overflow:hidden; height:38px }
    .ytp-srch input { flex:1; min-width:0; border:0; background:transparent; color:#f1f1f1; padding:0 14px; font:inherit; font-size:13.5px; outline:0 }
    .ytp-srch button { width:46px; height:100%; border:0; border-left:1px solid #303030; background:#222; color:#f1f1f1; cursor:pointer; display:grid; place-items:center }
    .ytp-wrap { max-width:1120px; margin:0 auto; padding:18px 20px 0 }
    @media(max-width:720px){ .ytp-wrap { padding:12px 12px 0 } .ytp-srch { display:none } }

    .ytp-banner {
      width:100%; height:190px; border-radius:18px; overflow:hidden;
      background:linear-gradient(135deg,#3b1d5e,#1a1026 60%,#4c1d3d);
      background-size:cover; background-position:center; margin-bottom:20px;
    }
    @media(max-width:640px){ .ytp-banner { height:124px } }

    .ytp-head { display:flex; align-items:flex-start; gap:20px; flex-wrap:wrap; margin-bottom:18px }
    .ytp-av {
      width:120px; height:120px; border-radius:50%; background:#6750a4; color:#fff;
      background-size:cover; background-position:center; display:grid; place-items:center;
      font-size:44px; font-weight:800; flex-shrink:0;
    }
    @media(max-width:640px){ .ytp-av { width:80px; height:80px; font-size:30px } }
    .ytp-hinfo { flex:1; min-width:220px; display:flex; flex-direction:column; gap:6px }
    .ytp-name { font-size:28px; font-weight:800; line-height:1.2; display:flex; align-items:center; gap:8px; flex-wrap:wrap }
    .ytp-meta { font-size:13.5px; color:#aaa }
    .ytp-bio { font-size:13.5px; color:#ccc; line-height:1.45; max-width:680px; cursor:pointer }
    .ytp-acts { display:flex; gap:8px; flex-wrap:wrap; margin-top:6px }
    .ytp-btn {
      border:0; border-radius:999px; padding:9px 16px; background:#272727; color:#f1f1f1;
      font:inherit; font-size:13.5px; font-weight:700; cursor:pointer;
      display:inline-flex; align-items:center; gap:6px; text-decoration:none;
    }
    .ytp-btn:hover { background:#3a3a3a }
    .ytp-btn.pri { background:#f1f1f1; color:#0f0f0f }
    .ytp-btn.on { background:#ff0033; color:#fff }

    .ytp-tabs { display:flex; gap:24px; border-bottom:1px solid rgba(255,255,255,.14); margin-bottom:20px; overflow-x:auto }
    .ytp-tab {
      border:0; background:transparent; color:#aaa; font:inherit; font-size:14.5px; font-weight:700;
      padding:10px 2px 12px; cursor:pointer; position:relative; white-space:nowrap;
    }
    .ytp-tab.on { color:#f1f1f1 }
    .ytp-tab.on::after { content:""; position:absolute; left:0; right:0; bottom:0; height:2px; background:#f1f1f1 }

    .ytp-sec-h { font-size:18px; font-weight:800; margin:0 0 12px; display:flex; align-items:center; gap:8px }
    .ytp-land-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:18px 14px; margin-bottom:26px }
    .ytp-short-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:14px; margin-bottom:24px }
    @media(max-width:640px){ .ytp-short-grid { grid-template-columns:repeat(2,1fr) } }

    .ytp-vcard { cursor:pointer; display:flex; flex-direction:column; gap:7px; position:relative }
    .ytp-vthumb { position:relative; border-radius:12px; overflow:hidden; background:#1c1c1c }
    .ytp-vthumb.land { aspect-ratio:16/9 }
    .ytp-vthumb.short { aspect-ratio:9/16 }
    .ytp-vthumb video,.ytp-vthumb img { width:100%; height:100%; object-fit:cover; display:block }
    .ytp-vtitle { font-weight:700; font-size:14px; line-height:1.3; color:#f1f1f1; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden }
    .ytp-vsub { font-size:12px; color:#aaa; display:flex; align-items:center; gap:6px }
    .ytp-del {
      position:absolute; top:8px; right:8px; z-index:4; width:32px; height:32px; border-radius:50%;
      border:0; background:rgba(220,38,38,.92); color:#fff; display:grid; place-items:center; cursor:pointer;
    }
  `;
  document.head.appendChild(st);

  const root = document.createElement("div");
  root.id = "yt-prof-root";
  document.body.appendChild(root);

  let chanTab = "home"; // home | videos | shorts | liked | comments
  let manageMode = false;

  function renderChannel() {
    if (!isWebTubeLook() || typeof profile === "undefined" || !profile) {
      document.body.classList.remove("yt-prof-on");
      return;
    }
    document.body.classList.add("yt-prof-on");

    const themeObj = (typeof isMe !== "undefined" && isMe)
      ? (typeof getTheme === "function" ? getTheme() : {})
      : (typeof activeProfileTheme !== "undefined" && activeProfileTheme ? activeProfileTheme : {});
    const wp = themeObj?.wallpaper || "";
    const bannerStyle = wp
      ? (wp.startsWith("url(") || wp.includes("gradient") ? `background-image:${wp}` : `background-image:url("${esc(wp)}")`)
      : "";

    const posted = (typeof acctData !== "undefined" && acctData?.posted) ? acctData.posted : [];
    const liked = (typeof acctData !== "undefined" && acctData?.liked) ? acctData.liked : [];
    const comments = (typeof acctData !== "undefined" && acctData?.comments) ? acctData.comments : [];
    const followersCnt = document.getElementById("st-followers")?.textContent || "0";
    const coinsTxt = document.getElementById("profCoinsBal")?.textContent || "0";
    const showVerifyBtn = document.getElementById("profVerifyBtn") && !document.getElementById("profVerifyBtn").classList.contains("hidden");
    const verifyLbl = document.getElementById("profVerifyBtnLbl")?.textContent || "Apply to become verified";

    const vCheck = profile.verified ? '<span class="ms fill" title="Verified" style="font-size:22px;color:#38bdf8">verified</span>' : "";
    const avBg = profile.avatar_url ? `background-image:url(${esc(profile.avatar_url)})` : "";
    const init = esc((profile.display_name || profile.username || "U")[0].toUpperCase());

    const isLand = v => v.orientation === "landscape" && v.media_type !== "photo" && !(Array.isArray(v.photos) && v.photos.length);
    const landVids = posted.filter(isLand);
    const shortVids = posted.filter(v => !isLand(v));

    const cardHtml = (v, kind) => {
      const isPhoto = v.media_type === "photo" || (Array.isArray(v.photos) && v.photos.length > 0);
      const media = isPhoto
        ? `<img src="${esc(v.src)}" alt="${esc(v.name)}" loading="lazy">`
        : `<video src="${esc(v.src)}#t=0.3" muted playsinline preload="metadata"></video>`;
      const del = (isMe && manageMode && chanTab !== "liked")
        ? `<button type="button" class="ytp-del" data-del-vid="${esc(v.id)}" title="Delete video"><span class="ms" style="font-size:18px">delete</span></button>`
        : "";
      return `
        <article class="ytp-vcard" data-open-vid="${esc(v.id)}">
          ${del}
          <div class="ytp-vthumb ${kind}">${media}</div>
          <div class="ytp-vtitle">${esc(v.name || "Untitled")}</div>
          <div class="ytp-vsub">
            <span>${v.viewsCount || 0} views</span> · <span>${v.likesCount || 0} likes</span>
          </div>
        </article>`;
    };

    let tabBody = "";
    if (chanTab === "home") {
      tabBody = `
        ${landVids.length ? `<h3 class="ytp-sec-h"><span class="ms fill" style="color:#ff0033">smart_display</span>Videos</h3><div class="ytp-land-grid">${landVids.map(v => cardHtml(v, "land")).join("")}</div>` : ""}
        ${shortVids.length ? `<h3 class="ytp-sec-h"><span class="ms fill" style="color:#ff0033">bolt</span>Shorts</h3><div class="ytp-short-grid">${shortVids.map(v => cardHtml(v, "short")).join("")}</div>` : ""}
        ${!posted.length ? '<div style="color:#aaa;padding:24px 0">No videos uploaded yet.</div>' : ""}
      `;
    } else if (chanTab === "videos") {
      tabBody = landVids.length
        ? `<div class="ytp-land-grid">${landVids.map(v => cardHtml(v, "land")).join("")}</div>`
        : '<div style="color:#aaa;padding:24px 0">No landscape videos yet.</div>';
    } else if (chanTab === "shorts") {
      tabBody = shortVids.length
        ? `<div class="ytp-short-grid">${shortVids.map(v => cardHtml(v, "short")).join("")}</div>`
        : '<div style="color:#aaa;padding:24px 0">No Shorts yet.</div>';
    } else if (chanTab === "liked") {
      tabBody = liked.length
        ? `<div class="ytp-short-grid">${liked.map(v => cardHtml(v, isLand(v) ? "land" : "short")).join("")}</div>`
        : '<div style="color:#aaa;padding:24px 0">No liked videos yet.</div>';
    } else if (chanTab === "comments") {
      tabBody = comments.length
        ? `<div style="display:flex;flex-direction:column;gap:10px">${comments.map(c => `
            <div style="background:#1c1c1c;border-radius:14px;padding:12px 14px;cursor:pointer" data-open-vid="${esc(c.video_id)}">
              <div style="font-size:12px;color:#aaa;margin-bottom:4px">On: <b style="color:#f1f1f1">${esc(c.videoName)}</b> · ${new Date(c.createdAt).toLocaleDateString()}</div>
              <div style="font-size:13.5px">${esc(c.text)}</div>
            </div>`).join("")}</div>`
        : '<div style="color:#aaa;padding:24px 0">No comments yet.</div>';
    }

    const otherFollowLbl = document.getElementById("btn-follow-user")?.textContent || "Subscribe";
    const isSubbed = otherFollowLbl === "Following" || otherFollowLbl === "Friends";

    root.innerHTML = `
      <header class="ytp-top">
        <a class="ytp-brand" href="/scroll"><span class="ytp-logo"><span class="ms" style="font-size:18px">play_arrow</span></span>WebTube</a>
        <form class="ytp-srch" id="ytpSrchForm">
          <input type="search" id="ytpSrchIn" placeholder="Search WebTube…">
          <button type="submit"><span class="ms">search</span></button>
        </form>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          ${isMe ? `<a class="ytp-btn" href="/shop" style="padding:7px 12px;font-size:12.5px"><span class="ms fill" style="font-size:17px;color:#fbbf24">monetization_on</span>${esc(coinsTxt)} Tok Coins</a>` : ""}
          ${(isMe && showVerifyBtn) ? `<button type="button" class="ytp-btn" id="ytpVerifyBtn" style="padding:7px 12px;font-size:12.5px"><span class="ms fill" style="font-size:17px;color:#38bdf8">verified</span>${esc(verifyLbl)}</button>` : ""}
          <a class="ytp-btn" href="/upload#videos" style="padding:7px 14px"><span class="ms" style="font-size:18px">add</span>Create</a>
        </div>
      </header>

      <div class="ytp-wrap">
        <div class="ytp-banner" style="${bannerStyle}"></div>

        <section class="ytp-head">
          <div class="ytp-av" style="${avBg}">${profile.avatar_url ? "" : init}</div>
          <div class="ytp-hinfo">
            <div class="ytp-name">${esc(profile.display_name)}${vCheck}</div>
            <div class="ytp-meta">@${esc(profile.username)} · ${esc(followersCnt)} subscribers · ${posted.length} video${posted.length === 1 ? "" : "s"}</div>
            <div class="ytp-bio" id="ytpBioLine">
              ${profile.verified ? '<span style="color:#38bdf8;font-weight:700;margin-right:6px">✓ Verified</span>' : ""}
              ${esc(profile.bio || "More about this channel…")}
            </div>
            <div class="ytp-acts">
              ${isMe ? `
                <button type="button" class="ytp-btn" id="ytpCustomize">Customize channel</button>
                <button type="button" class="ytp-btn ${manageMode ? "on" : ""}" id="ytpManage">${manageMode ? "Done managing" : "Manage videos"}</button>
                <button type="button" class="ytp-btn" id="ytpSettings"><span class="ms" style="font-size:18px">settings</span>Settings</button>
                <button type="button" class="ytp-btn" id="ytpSwitch">Switch account</button>
              ` : `
                <button type="button" class="ytp-btn ${isSubbed ? "" : "pri"}" id="ytpSubBtn">${isSubbed ? "Subscribed" : "Subscribe"}</button>
                <a class="ytp-btn" href="/messages#${encodeURIComponent(profile.id)}">Message</a>
                <button type="button" class="ytp-btn" id="ytpBlockBtn">Block</button>
                <button type="button" class="ytp-btn" id="ytpReportBtn">Report</button>
              `}
            </div>
          </div>
        </section>

        <nav class="ytp-tabs">
          <button type="button" class="ytp-tab ${chanTab === "home" ? "on" : ""}" data-ct="home">Home</button>
          <button type="button" class="ytp-tab ${chanTab === "videos" ? "on" : ""}" data-ct="videos">Videos</button>
          <button type="button" class="ytp-tab ${chanTab === "shorts" ? "on" : ""}" data-ct="shorts">Shorts</button>
          ${isMe ? `<button type="button" class="ytp-tab ${chanTab === "liked" ? "on" : ""}" data-ct="liked">Liked</button>` : ""}
          <button type="button" class="ytp-tab ${chanTab === "comments" ? "on" : ""}" data-ct="comments">Comments</button>
        </nav>

        <div>${tabBody}</div>
      </div>
    `;

    root.querySelector("#ytpSrchForm").onsubmit = e => {
      e.preventDefault();
      const q = root.querySelector("#ytpSrchIn").value.trim();
      location.href = q ? "/scroll#search=" + encodeURIComponent(q) : "/scroll";
    };
    root.querySelectorAll("[data-ct]").forEach(b => {
      b.onclick = () => { chanTab = b.dataset.ct; renderChannel(); };
    });
    root.querySelector("#ytpCustomize")?.addEventListener("click", () => document.getElementById("btn-edit-prof")?.click());
    root.querySelector("#ytpManage")?.addEventListener("click", () => { manageMode = !manageMode; renderChannel(); });
    root.querySelector("#ytpSettings")?.addEventListener("click", () => document.getElementById("btn-settings")?.click());
    root.querySelector("#ytpSwitch")?.addEventListener("click", () => document.getElementById("btn-switch-acct")?.click());
    root.querySelector("#ytpVerifyBtn")?.addEventListener("click", () => document.getElementById("profVerifyBtn")?.click());
    root.querySelector("#ytpSubBtn")?.addEventListener("click", () => {
      document.getElementById("btn-follow-user")?.click();
      setTimeout(renderChannel, 400);
    });
    root.querySelector("#ytpBlockBtn")?.addEventListener("click", () => document.getElementById("btn-block-user")?.click());
    root.querySelector("#ytpReportBtn")?.addEventListener("click", () => document.getElementById("btn-report-user")?.click());

    root.querySelectorAll("[data-open-vid]").forEach(el => {
      el.onclick = () => location.href = "/scroll#v=" + encodeURIComponent(el.dataset.openVid);
    });
    root.querySelectorAll("[data-del-vid]").forEach(btn => {
      btn.onclick = async e => {
        e.stopPropagation();
        const vidId = btn.dataset.delVid;
        const v = posted.find(x => x.id === vidId);
        if (!v) return;
        const ok = typeof wtConfirm === "function"
          ? await wtConfirm({ title: "Delete video?", message: `Permanently delete "${v.name}"?`, icon: "delete", confirmText: "Delete", danger: true })
          : confirm(`Delete "${v.name}"?`);
        if (!ok) return;
        if (v.storage_path && !v.storage_path.startsWith("cloudinary:")) {
          await sb.storage.from("videos").remove([v.storage_path]);
        }
        await sb.from("videos").delete().eq("id", v.id).eq("user_id", user.id);
        if (typeof loadAccountData === "function") await loadAccountData();
        renderChannel();
      };
    });
  }

  // Re-render WebTube channel whenever profile data or theme updates
  const origRenderTab = window.renderAccountTab;
  if (typeof origRenderTab === "function") {
    window.renderAccountTab = function (...args) {
      const out = origRenderTab.apply(this, args);
      renderChannel();
      return out;
    };
  }
  const origSaveTheme = window.saveTheme;
  if (typeof origSaveTheme === "function") {
    window.saveTheme = async function (...args) {
      const out = await origSaveTheme.apply(this, args);
      renderChannel();
      return out;
    };
  }
  setTimeout(renderChannel, 600);
  setTimeout(renderChannel, 1500);
})();
