/* Profile page: load profile, role/tenure badge, private liked tab, follow button, tabs */
async function loadMyFollows() {
  myFollowing = new Set(); myFollowers = new Set();
  if (!user) return;
  const [a, b] = await Promise.all([
    sb.from("follows").select("following_id").eq("follower_id", user.id),
    sb.from("follows").select("follower_id").eq("following_id", user.id)
  ]);
  (a.data || []).forEach(r => myFollowing.add(r.following_id));
  (b.data || []).forEach(r => myFollowers.add(r.follower_id));
}

function formatTenure(iso) {
  if (!iso) return "";
  const ms = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  const mos = Math.floor(days / 30);
  if (mos < 12) return `${mos}mo`;
  return `${Math.floor(mos / 12)}y`;
}

async function resolveTargetAndLoad() {
  const qs = new URLSearchParams(location.search);
  const qUser = qs.get("u"), qId = qs.get("id");
  let row = null;
  if (qUser) {
    const { data } = await sb.from("profiles").select("*").eq("username", qUser).maybeSingle();
    row = data;
  } else if (qId) {
    const { data } = await sb.from("profiles").select("*").eq("id", qId).maybeSingle();
    row = data;
  } else if (user) {
    const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    row = data;
  } else {
    location.href = "/login";
    return;
  }

  if (!row && (qUser || qId)) {
    targetId = null;
    profile = null;
    isMe = false;
    acctData = { posted: [], liked: [], comments: [] };
    activeProfileTheme = null;
    applyTheme();
    const pfp = $("p-pfp");
    pfp.style.backgroundImage = "";
    pfp.innerHTML = '<span class="ms" style="font-size:48px">person</span>';
    $("p-display").textContent = "User not found";
    $("p-user").textContent = "";
    $("p-bio").textContent = "";
    const rb = document.getElementById("p-role-badge");
    if (rb) rb.remove();
    $("st-following").textContent = "0";
    $("st-followers").textContent = "0";
    $("st-likes").textContent = "0";
    $("st-comments").textContent = "0";
    $("openUpload").classList.add("hidden");
    $("p-actions-me").classList.add("hidden");
    $("p-actions-other").classList.add("hidden");
    document.querySelector('.tab[data-tab="liked"]')?.classList.add("hidden");
    $("acct-content").innerHTML = '<div class="empty-box">No videos</div>';
    return;
  }

  targetId = row?.id || user.id;
  isMe = !!(user && targetId === user.id);
  const meta = isMe ? (user.user_metadata || {}) : {};
  let badge = { role: "user", role_since: null, verified: false, verified_at: null };
  try {
    const br = await fetch(`/api/profiles/${encodeURIComponent(targetId)}/badge`);
    badge = (await br.json()).data || badge;
  } catch {}

  profile = {
    id: targetId,
    username: row?.username || meta.username || (isMe ? (user.email || "user").split("@")[0] : "user"),
    display_name: row?.display_name || meta.display_name || row?.username || "Web Tok User",
    bio: row?.bio ?? meta.bio ?? "",
    avatar_url: row?.avatar_url || null,
    role: badge.role,
    role_since: badge.role_since,
    verified: Boolean(row?.verified || badge.verified),
    verified_at: row?.verified_at || badge.verified_at || null
  };

  let rowTheme = row?.theme;
  if (typeof rowTheme === "string") {
    try { rowTheme = JSON.parse(rowTheme); } catch { rowTheme = null; }
  }
  if (isMe) {
    activeProfileTheme = null;
    if (rowTheme && Object.keys(rowTheme).length) {
      try { localStorage.setItem("wt_theme", JSON.stringify(rowTheme)); } catch {}
      applyTheme(rowTheme);
    }
  } else {
    const pubTheme = (rowTheme && (rowTheme.color || rowTheme.mode || rowTheme.wallpaper)) ? rowTheme : {};
    activeProfileTheme = pubTheme;
    applyTheme(pubTheme);
  }

  const likedTabBtn = document.querySelector('.tab[data-tab="liked"]');
  if (likedTabBtn) likedTabBtn.classList.toggle("hidden", !isMe);
  if (!isMe && acctTab === "liked") {
    acctTab = "posted";
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b.dataset.tab === "posted"));
  }

  $("openUpload").classList.toggle("hidden", !isMe);
  $("p-actions-me").classList.toggle("hidden", !isMe);
  $("p-actions-other").classList.toggle("hidden", isMe);
  if (!isMe) {
    paintOtherFollowBtn();
    loadBlockStatus();
  }

  paintProfileHeader();
  await loadAccountData();
  if (isMe) loadVerificationButton();
  else $("profVerifyBtn")?.classList.add("hidden");
}

let isBlockedByMe = false;
async function authFetchJson(url, opts = {}) {
  const { data } = await sb.auth.getSession();
  const tok = data?.session?.access_token;
  if (!tok) { location.href = "/login"; return null; }
  const r = await fetch(url, {
    ...opts,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, ...(opts.headers || {}) }
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message || `Request failed (${r.status})`);
  return j.data;
}

async function loadBlockStatus() {
  const btn = $("btn-block-user");
  if (!btn) return;
  if (!user) { isBlockedByMe = false; btn.textContent = "Block"; return; }
  try {
    const st = await authFetchJson(`/api/users/${encodeURIComponent(targetId)}/block-status`);
    isBlockedByMe = !!(st && st.blocked);
    paintBlockBtn();
  } catch {}
}

function paintBlockBtn() {
  const btn = $("btn-block-user");
  if (!btn) return;
  btn.textContent = isBlockedByMe ? "Unblock" : "Block";
  btn.className = "btn sm " + (isBlockedByMe ? "primary" : "tonal");
  const msgBtn = $("btn-message-user");
  if (msgBtn) msgBtn.classList.toggle("hidden", isBlockedByMe);
}

function confirmBlockDialog(username) {
  const dlg = $("blockConfirmDlg");
  if (!dlg) return Promise.resolve(true);
  $("blk-title").textContent = `Block @${username}?`;
  return new Promise(resolve => {
    let settled = false;
    const finish = val => {
      if (settled) return;
      settled = true;
      dlg.removeEventListener("close", onClose);
      $("blk-confirm").onclick = null;
      resolve(val);
    };
    const onClose = () => finish(false);
    dlg.addEventListener("close", onClose);
    $("blk-confirm").onclick = () => {
      finish(true);
      dlg.close();
    };
    dlg.showModal();
  });
}

if ($("btn-block-user")) {
  $("btn-block-user").onclick = async () => {
    if (!user) return location.href = "/login";
    const next = !isBlockedByMe;
    if (next) {
      const ok = await confirmBlockDialog(profile.username);
      if (!ok) return;
    }
    try {
      await authFetchJson(`/api/users/${encodeURIComponent(targetId)}/block`, {
        method: "POST",
        body: JSON.stringify({ blocked: next })
      });
      isBlockedByMe = next;
      if (next) {
        myFollowing.delete(targetId);
        myFollowers.delete(targetId);
        paintOtherFollowBtn();
      }
      paintBlockBtn();
      await loadAccountData();
      if (window.loadProfileStories) await window.loadProfileStories();
    } catch (e) {
      if (typeof wtAlert === "function") await wtAlert({ title: "Block failed", message: e.message });
    }
  };
}

if ($("btn-report-user")) {
  $("btn-report-user").onclick = () => {
    if (!user) return location.href = "/login";
    $("rep-title").textContent = `Report @${profile.username}`;
    $("rep-details").value = "";
    $("rep-hint").textContent = "";
    $("rep-submit").disabled = false;
    $("reportUserDlg").showModal();
  };
}

if ($("rep-submit")) {
  $("rep-submit").onclick = async () => {
    if (!user) return location.href = "/login";
    const reason = $("rep-reason").value;
    const details = $("rep-details").value.trim();
    const hint = $("rep-hint");
    $("rep-submit").disabled = true;
    hint.textContent = "Analyzing report with AI…";
    try {
      const res = await authFetchJson(`/api/users/${encodeURIComponent(targetId)}/report`, {
        method: "POST",
        body: JSON.stringify({ reason, details })
      });
      $("reportUserDlg").close();
      const msg = res.sentToStaff
        ? `Report submitted (AI severity score: ${res.score}/5). It has been sent to Web Tok moderators & admins for review.`
        : `Report recorded (AI severity score: ${res.score}/5). Score was below 3, so it was logged without escalating to staff.`;
      if (typeof wtAlert === "function") await wtAlert({ title: "Report submitted", message: msg });
    } catch (e) {
      hint.textContent = e.message;
      $("rep-submit").disabled = false;
    }
  };
}

function paintOtherFollowBtn() {
  const btn = $("btn-follow-user");
  const isF = myFollowing.has(targetId);
  const isBack = myFollowers.has(targetId);
  btn.textContent = isF ? (isBack ? "Friends" : "Following") : (isBack ? "Follow back" : "Follow");
  btn.className = "btn sm " + (isF ? "tonal" : "primary");
}

$("btn-follow-user").onclick = async () => {
  if (!user) return location.href = "/login";
  const was = myFollowing.has(targetId);
  if (was) {
    await sb.from("follows").delete().eq("follower_id", user.id).eq("following_id", targetId);
    myFollowing.delete(targetId);
  } else {
    await sb.from("follows").insert({ follower_id: user.id, following_id: targetId });
    myFollowing.add(targetId);
  }
  paintOtherFollowBtn();
  await loadAccountData();
};

function paintProfileHeader() {
  const pfp = $("p-pfp");
  if (profile.avatar_url) { pfp.style.backgroundImage = `url(${profile.avatar_url})`; pfp.textContent = ""; }
  else { pfp.style.backgroundImage = ""; pfp.textContent = (profile.display_name || profile.username || "U")[0].toUpperCase(); }

  const dispEl = $("p-display");
  dispEl.textContent = profile.display_name;
  if (profile.verified) {
    const chk = document.createElement("span");
    chk.className = "ms fill wt-v-check";
    chk.title = "Verified";
    chk.style.cssText = "font-size:20px;color:#38bdf8;vertical-align:middle;margin-left:6px";
    chk.textContent = "verified";
    dispEl.appendChild(chk);
  }
  $("p-user").textContent = "@" + profile.username;

  const bioEl = $("p-bio");
  const bioText = profile.bio || "No bio yet.";
  if (profile.verified) {
    bioEl.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#38bdf8;margin-right:8px"><span class="ms fill" style="font-size:15px">verified</span>Verified</span>${escapeHtml(bioText)}`;
  } else {
    bioEl.textContent = bioText;
  }

  let rb = document.getElementById("p-role-badge");
  if (rb) rb.remove();
  if (["owner", "co_owner", "admin", "moderator"].includes(profile.role)) {
    rb = document.createElement("span");
    rb.id = "p-role-badge";
    rb.className = "role-badge";
    const label = profile.role === "owner" ? "Owner" : profile.role === "co_owner" ? "Co-Owner" : profile.role === "admin" ? "Admin" : "Moderator";
    const ten = formatTenure(profile.role_since);
    rb.title = profile.role_since ? `${label} since ${new Date(profile.role_since).toLocaleDateString()}` : label;
    rb.innerHTML = `<span class="ms fill" style="font-size:15px">verified_user</span>${label}${ten ? " · " + ten : ""}`;
    $("p-display").parentNode.appendChild(rb);
  }
}

let verifStatusCache = null;
async function loadVerificationButton() {
  const btn = $("profVerifyBtn");
  const lbl = $("profVerifyBtnLbl");
  if (!btn || !lbl || !isMe || !user) return;
  try {
    const st = await authFetchJson("/api/verification/status");
    verifStatusCache = st;
    if (!st || st.verified) {
      btn.classList.add("hidden");
      return;
    }
    const isPending = st.latestApplication?.status === "pending";
    const hasEnoughFollowers = (st.stats?.followers || 0) >= 10;
    if (isPending) {
      lbl.textContent = "Verification Pending";
      btn.classList.remove("hidden");
    } else if (hasEnoughFollowers) {
      lbl.textContent = "Apply to become verified";
      btn.classList.remove("hidden");
    } else {
      btn.classList.add("hidden");
    }
  } catch {
    btn.classList.add("hidden");
  }
}

function openVerificationDialog() {
  const dlg = $("verifyApplyDlg");
  if (!dlg || !verifStatusCache) return;
  const st = verifStatusCache;
  const reqBox = $("verif-reqs");
  const formWrap = $("verif-form-wrap");
  const submitBtn = $("verif-submit");
  const hint = $("verif-hint");

  reqBox.innerHTML = (st.requirements || []).map(r => {
    const icon = r.met ? "check_circle" : "cancel";
    const color = r.met ? "#4ade80" : "#f87171";
    const countTxt = (typeof r.current === "number" && typeof r.required === "number")
      ? ` <span style="opacity:.75">(${r.current}/${r.required})</span>` : "";
    return `<div style="display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:14px;background:var(--md-sys-color-surface-container,var(--surface));font-size:13px">
      <span class="ms fill" style="font-size:18px;color:${color};flex-shrink:0">${icon}</span>
      <span>${escapeHtml(r.label)}${countTxt}</span>
    </div>`;
  }).join("");

  const isPending = st.latestApplication?.status === "pending";
  if (isPending) {
    formWrap.classList.add("hidden");
    submitBtn.classList.add("hidden");
    hint.textContent = "Your verification application is currently pending review by the Owner & Co-Owners.";
  } else {
    formWrap.classList.remove("hidden");
    submitBtn.classList.remove("hidden");
    submitBtn.disabled = !st.eligible;
    $("verif-reason").value = "";
    $("verif-extra").value = "";
    if (!st.eligible) {
      hint.textContent = "Complete all requirements above before sending your application.";
    } else if (st.latestApplication?.status === "declined") {
      hint.textContent = `Previous application was declined${st.latestApplication.decision_note ? ": " + st.latestApplication.decision_note : ""}. You can apply again below.`;
    } else {
      hint.textContent = "";
    }
  }
  dlg.showModal();
}

if ($("profVerifyBtn")) {
  $("profVerifyBtn").onclick = () => openVerificationDialog();
}

if ($("verif-submit")) {
  $("verif-submit").onclick = async () => {
    const reason = $("verif-reason").value.trim();
    const extra = $("verif-extra").value.trim();
    const hint = $("verif-hint");
    const btn = $("verif-submit");
    if (reason.length < 10) {
      hint.textContent = "Please write at least 10 characters explaining why you should be verified.";
      return;
    }
    btn.disabled = true;
    hint.textContent = "Running AI account overview and sending to Owner & Co-Owners…";
    try {
      const res = await authFetchJson("/api/verification/apply", {
        method: "POST",
        body: JSON.stringify({ reason, extra })
      });
      $("verifyApplyDlg").close();
      await loadVerificationButton();
      if (typeof wtAlert === "function") {
        await wtAlert({
          title: "Verification Application Sent!",
          message: `Our AI completed an initial overview (${res.ai_verdict}${res.ai_score ? ` · ${res.ai_score}/10` : ""}) and sent your application to the Owner & Co-Owners for final review.`
        });
      }
    } catch (e) {
      hint.textContent = e.message;
      btn.disabled = false;
    }
  };
}

async function loadAccountData() {
  $("acct-content").innerHTML = '<div class="empty-box">Loading…</div>';
  try {
    const [postedRes, myLikesRes, myCmtsRes, followingRes, followersRes] = await Promise.all([
      sb.from("videos").select("id, title, video_url, storage_path, media_type, photos, orientation, created_at").eq("user_id", targetId).order("created_at", { ascending: false }),
      isMe ? sb.from("likes").select("video_id").eq("user_id", targetId) : Promise.resolve({ data: [] }),
      sb.from("comments").select("id, video_id, text, created_at").eq("user_id", targetId).order("created_at", { ascending: false }),
      sb.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", targetId),
      sb.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", targetId)
    ]);

    const postedRows = postedRes.data || [];
    const likedIds = isMe ? (myLikesRes.data || []).map(l => l.video_id) : [];
    const myCmts = myCmtsRes.data || [];

    const allRelevantIds = [...new Set([...postedRows.map(v => v.id), ...likedIds, ...myCmts.map(c => c.video_id)])];
    const [allLikesRes, allCmtsRes, likedVidsRes, viewsRes] = await Promise.all([
      allRelevantIds.length ? sb.from("likes").select("video_id").in("video_id", allRelevantIds) : { data: [] },
      allRelevantIds.length ? sb.from("comments").select("video_id").in("video_id", allRelevantIds) : { data: [] },
      allRelevantIds.length ? sb.from("videos").select("id, title, video_url, media_type, photos, created_at").in("id", allRelevantIds) : { data: [] },
      allRelevantIds.length ? fetch("/api/video-views?ids=" + encodeURIComponent(allRelevantIds.slice(0, 100).join(","))).then(r => r.json()).catch(() => ({ data: {} })) : Promise.resolve({ data: {} })
    ]);

    const lCounts = {}, cCounts = {};
    const vCounts = viewsRes?.data || {};
    (allLikesRes.data || []).forEach(l => lCounts[l.video_id] = (lCounts[l.video_id] || 0) + 1);
    (allCmtsRes.data || []).forEach(c => cCounts[c.video_id] = (cCounts[c.video_id] || 0) + 1);
    const vidMap = Object.fromEntries((likedVidsRes.data || []).map(v => [v.id, v]));

    const posted = postedRows.map(v => ({
      id: v.id, name: v.title, src: v.video_url, storage_path: v.storage_path,
      media_type: v.media_type || "video", photos: Array.isArray(v.photos) ? v.photos : [],
      orientation: v.orientation || null,
      viewsCount: vCounts[v.id] || 0, likesCount: lCounts[v.id] || 0, commentsCount: cCounts[v.id] || 0
    }));
    const liked = likedIds.map(id => vidMap[id]).filter(Boolean).map(v => ({
      id: v.id, name: v.title, src: v.video_url,
      media_type: v.media_type || "video", photos: Array.isArray(v.photos) ? v.photos : [],
      viewsCount: vCounts[v.id] || 0, likesCount: lCounts[v.id] || 0, commentsCount: cCounts[v.id] || 0
    }));
    const comments = myCmts.map(c => ({
      ...c, videoName: vidMap[c.video_id]?.title || "Video", createdAt: c.created_at
    }));
    const likesReceived = posted.reduce((sum, v) => sum + v.likesCount, 0);

    acctData = { posted, liked, comments };
    $("st-following").textContent = followingRes.count || 0;
    $("st-followers").textContent = followersRes.count || 0;
    $("st-likes").textContent = likesReceived;
    $("st-comments").textContent = comments.length;
    renderAccountTab();
  } catch (e) {
    $("acct-content").innerHTML = `<div class="empty-box">Could not load account data.<br>${escapeHtml(e.message)}</div>`;
  }
}

function renderAccountTab() {
  const box = $("acct-content");
  if (!acctData) return;
  if (acctTab === "comments") {
    if (!acctData.comments.length) { box.innerHTML = '<div class="empty-box">No comments yet.</div>'; return; }
    const list = document.createElement("div");
    list.className = "cmt-feed";
    acctData.comments.forEach(c => {
      const card = document.createElement("div");
      card.className = "cmt-card";
      card.innerHTML = `<div class="meta"><b>On: ${escapeHtml(c.videoName)}</b><span>${new Date(c.createdAt).toLocaleDateString()}</span></div><div>${escapeHtml(c.text)}</div>`;
      card.onclick = () => location.href = `/scroll#v=${encodeURIComponent(c.video_id)}`;
      list.appendChild(card);
    });
    box.innerHTML = ""; box.appendChild(list);
    return;
  }
  const vids = acctTab === "liked" ? acctData.liked : acctData.posted;
  if (!vids.length) {
    box.innerHTML = `<div class="empty-box">${acctTab === "liked" ? "No liked videos yet." : "No videos"}</div>`;
    return;
  }
  const grid = document.createElement("div");
  grid.className = "vid-grid";
  vids.forEach(v => {
    const tile = document.createElement("div");
    tile.className = "vid-tile";
    const delBtn = (isMe && acctTab === "posted") ? `<button type="button" class="vid-del" title="Delete post" aria-label="Delete post"><span class="ms" style="font-size:18px">delete</span></button>` : "";
    const isPhoto = v.media_type === "photo" || (Array.isArray(v.photos) && v.photos.length > 0) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(v.src || "");
    const mediaTag = isPhoto
      ? `<img src="${escapeHtml(v.src)}" alt="${escapeHtml(v.name)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"><span style="position:absolute;top:8px;left:8px;background:rgba(0,0,0,.65);color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;display:inline-flex;align-items:center;gap:3px"><span class="ms" style="font-size:13px">photo_library</span>${v.photos && v.photos.length > 1 ? v.photos.length : ""}</span>`
      : `<video data-src="${v.src}" muted playsinline preload="none"></video>`;
    tile.innerHTML = `${delBtn}${mediaTag}
      <div class="v-ov"><b>${escapeHtml(v.name)}</b><span><span class="ms" style="font-size:13px">visibility</span> ${v.viewsCount || 0} · <span class="ms fill" style="font-size:13px">favorite</span> ${v.likesCount} · <span class="ms" style="font-size:13px">chat_bubble</span> ${v.commentsCount}</span></div>`;
    const db = tile.querySelector(".vid-del");
    if (db) db.onclick = async e => {
      e.stopPropagation();
      const ok = await wtConfirm({
        title: "Delete video?",
        message: `Permanently delete "${v.name}"?`,
        icon: "delete",
        confirmText: "Delete",
        danger: true
      });
      if (!ok) return;
      if (v.storage_path && !v.storage_path.startsWith("cloudinary:")) {
        await sb.storage.from("videos").remove([v.storage_path]);
      }
      await sb.from("videos").delete().eq("id", v.id).eq("user_id", user.id);
      await loadAccountData();
    };
    tile.onclick = () => location.href = `/scroll#v=${encodeURIComponent(v.id)}`;
    grid.appendChild(tile);
  });
  box.innerHTML = ""; box.appendChild(grid);
}

document.querySelectorAll(".tab").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b === btn));
    acctTab = btn.dataset.tab;
    renderAccountTab();
  };
});

// Profile thumbnails: only request a video file when its tile scrolls into view (saves bandwidth)
const tileObs = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting) { if (!v.src && v.dataset.src) { v.preload = "metadata"; v.src = v.dataset.src + "#t=0.1"; } tileObs.unobserve(v); }
}), { rootMargin: "200px" });
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
  if (n.querySelectorAll) n.querySelectorAll("video[data-src]").forEach(v => tileObs.observe(v));
}))).observe(document.body, { childList: true, subtree: true });
