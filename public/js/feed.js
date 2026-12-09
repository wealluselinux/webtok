/* Video feed: loading, slides, M3 shaped buttons, left mute button, seek bar, attached sounds, share to Web Tok AI / friends / groups */
function getFeedPrefs() { try { return JSON.parse(localStorage.getItem("wt_theme") || "{}"); } catch { return {}; } }
let obs, muted = getFeedPrefs().vidStartUnmuted === true ? false : true;
const AI_BOT_ID = "00000000-0000-0000-0000-000000000002";

function fmtVidTime(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

async function listVideos() {
  if (!sb) return [];
  let { data: vids, error } = await sb
    .from("videos")
    .select("id, user_id, title, description, captions, video_url, orientation, hashtags, media_type, photos, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    const res = await sb
      .from("videos")
      .select("id, user_id, title, video_url, created_at")
      .order("created_at", { ascending: false });
    if (res.error) throw res.error;
    vids = res.data;
  }
  if (!vids || !vids.length) return [];

  const userIds = [...new Set(vids.map(v => v.user_id))];
  const vidIds = vids.map(v => v.id);

  const [profRes, likeRes, cmtRes, soundRes, shareRes] = await Promise.all([
    sb.from("profiles").select("id, username, display_name, verified").in("id", userIds),
    sb.from("likes").select("video_id, user_id").in("video_id", vidIds),
    sb.from("comments").select("video_id").in("video_id", vidIds),
    fetch("/api/video-sounds?ids=" + encodeURIComponent(vidIds.slice(0, 50).join(",")))
      .then(r => r.json())
      .catch(() => ({ data: {} })),
    fetch("/api/video-shares?ids=" + encodeURIComponent(vidIds.slice(0, 100).join(",")))
      .then(r => r.json())
      .catch(() => ({ data: {} }))
  ]);

  const profMap = Object.fromEntries((profRes.data || []).map(p => [p.id, p]));
  const soundMap = soundRes?.data || {};
  const shareMap = shareRes?.data || {};
  const likeCounts = {}, likedSet = new Set(), cmtCounts = {};
  (likeRes.data || []).forEach(l => {
    likeCounts[l.video_id] = (likeCounts[l.video_id] || 0) + 1;
    if (user && l.user_id === user.id) likedSet.add(l.video_id);
  });
  (cmtRes.data || []).forEach(c => {
    cmtCounts[c.video_id] = (cmtCounts[c.video_id] || 0) + 1;
  });

  return filterMode(vids.map(v => ({
    id: v.id,
    user_id: v.user_id,
    name: v.title,
    description: v.description || "",
    captions: v.captions || "",
    src: v.video_url,
    media_type: v.media_type || "video",
    photos: Array.isArray(v.photos) ? v.photos : [],
    orientation: v.orientation || null,
    hashtags: v.hashtags || [],
    sound: soundMap[v.id] || null,
    username: profMap[v.user_id]?.username || null,
    verified: Boolean(profMap[v.user_id]?.verified),
    likesCount: likeCounts[v.id] || 0,
    commentsCount: cmtCounts[v.id] || 0,
    sharesCount: shareMap[v.id] || 0,
    created_at: v.created_at || null,
    likedByMe: likedSet.has(v.id)
  })));
}

function toggleFeedSound() {
  muted = !muted;
  document.querySelectorAll(".slide").forEach(sl => {
    const vid = sl.querySelector("video");
    const snd = sl.querySelector(".wt-vid-snd");
    if (snd) {
      if (vid) vid.muted = true;
      snd.muted = muted;
      const isActivePhoto = sl.dataset.mediaType === "photo" && sl.dataset.active === "1";
      if (!muted && ((vid && !vid.paused) || isActivePhoto)) snd.play().catch(() => {});
    } else if (vid) {
      vid.muted = muted;
    }
  });
  document.querySelectorAll('[data-a="sound"]').forEach(btn => {
    btn.querySelector("span").textContent = muted ? "volume_off" : "volume_up";
    btn.querySelector("small").textContent = muted ? "Muted" : "Sound";
  });
}

async function openShareVideo(v, shareBtn) {
  requireLogin(async () => {
    let dlg = document.getElementById("wt-share-dlg");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "wt-share-dlg";
      document.body.appendChild(dlg);
    }
    const fmtShares = n => `${n} share${n === 1 ? "" : "s"}`;
    dlg.innerHTML = `<div class="dlg-head"><h2>Share video <span id="shCountLbl" style="font-size:13px;font-weight:500;color:var(--muted)">· ${fmtShares(v.sharesCount || 0)}</span></h2><button type="button" class="btn icon" aria-label="Close" onclick="document.getElementById('wt-share-dlg').close()"><span class="ms">close</span></button></div>
      <div style="font-size:13px;color:var(--muted);margin-bottom:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(v.name || "Web Tok")}</div>
      <input type="text" id="shNote" placeholder="Add a message or ask Web Tok AI…" maxlength="200">
      <div class="sh-list" id="shList"><div style="color:var(--muted);padding:12px;text-align:center">Loading…</div></div>
      <div class="row" style="justify-content:space-between;margin-top:14px">
        <button type="button" class="btn sm" id="shCopy"><span class="ms" style="font-size:18px">link</span>Copy link</button>
        <button type="button" class="btn sm" onclick="document.getElementById('wt-share-dlg').close()">Done</button>
      </div>`;
    dlg.showModal();

    const bumpShare = async () => {
      v.sharesCount = (v.sharesCount || 0) + 1;
      if (shareBtn) { const sm = shareBtn.querySelector("small"); if (sm) sm.textContent = v.sharesCount; }
      const lbl = $("shCountLbl"); if (lbl) lbl.textContent = `· ${fmtShares(v.sharesCount)}`;
      try {
        const r = await fetch(`/api/videos/${encodeURIComponent(v.id)}/share`, { method: "POST" });
        const j = await r.json().catch(() => ({}));
        if (typeof j?.data?.count === "number") {
          v.sharesCount = j.data.count;
          if (shareBtn) { const sm = shareBtn.querySelector("small"); if (sm) sm.textContent = v.sharesCount; }
          if (lbl) lbl.textContent = `· ${fmtShares(v.sharesCount)}`;
        }
      } catch {}
    };

    $("shCopy").onclick = async () => {
      const link = `${location.origin}/scroll#v=${encodeURIComponent(v.id)}`;
      try { await navigator.clipboard.writeText(link); $("shCopy").innerHTML = '<span class="ms" style="font-size:18px">check</span>Copied!'; bumpShare(); }
      catch { if (window.wtAlert) await wtAlert({ title: "Video link", message: link }); }
    };

    const listEl = $("shList");
    try {
      const { data: sessData } = await sb.auth.getSession();
      const tok = sessData?.session?.access_token;
      const [a, b, grpRes] = await Promise.all([
        sb.from("follows").select("following_id").eq("follower_id", user.id),
        sb.from("follows").select("follower_id").eq("following_id", user.id),
        fetch("/api/groups", { headers: { Authorization: "Bearer " + tok } }).then(r => r.json()).catch(() => ({ data: { groups: [] } }))
      ]);
      const mine = new Set((a.data || []).map(r => r.following_id));
      const friendIds = (b.data || []).map(r => r.follower_id).filter(id => mine.has(id));
      const friends = friendIds.length ? (await sb.from("profiles").select("id,username,display_name,avatar_url").in("id", friendIds)).data || [] : [];
      const groups = grpRes?.data?.groups || [];

      const buildPayload = (defNote = "") => {
        const note = ($("shNote").value || "").trim() || defNote;
        const tag = `[video_share:${v.id}|${String(v.name || "Web Tok").replace(/[\r\n\]|]/g, " ").slice(0, 80)}]`;
        return note ? `${tag}\n${note}` : tag;
      };

      listEl.innerHTML = "";
      const aiLbl = document.createElement("div"); aiLbl.className = "sh-sec"; aiLbl.textContent = "Assistant"; listEl.appendChild(aiLbl);
      const aiRow = document.createElement("div"); aiRow.className = "sh-row";
      aiRow.innerHTML = `<div class="sh-av grp" style="background:var(--primary);color:var(--on-primary)"><span class="ms" style="font-size:20px">smart_toy</span></div>
        <div class="sh-meta"><b>Web Tok AI</b><small>Ask what this video is about</small></div>
        <button type="button" class="btn primary sm">Ask AI</button>`;
      const aiBtn = aiRow.querySelector("button");
      aiBtn.onclick = async () => {
        aiBtn.disabled = true; aiBtn.textContent = "Sending…";
        try {
          const r = await fetch("/api/ai/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
            body: JSON.stringify({ body: buildPayload("What is this video about?") })
          });
          if (!r.ok) throw new Error();
          bumpShare();
          dlg.close();
          location.href = "/messages#" + AI_BOT_ID;
        } catch {
          aiBtn.disabled = false; aiBtn.textContent = "Retry";
        }
      };
      listEl.appendChild(aiRow);

      if (groups.length) {
        const lbl = document.createElement("div"); lbl.className = "sh-sec"; lbl.textContent = "Group Chats"; listEl.appendChild(lbl);
        groups.forEach(g => {
          const row = document.createElement("div"); row.className = "sh-row";
          row.innerHTML = `<div class="sh-av grp"><span class="ms" style="font-size:20px">groups</span></div>
            <div class="sh-meta"><b>${escapeHtml(g.name)}</b><small>${g.member_count || 1} member${(g.member_count || 1) === 1 ? "" : "s"}</small></div>
            <button type="button" class="btn primary sm">Send</button>`;
          const btn = row.querySelector("button");
          btn.onclick = async () => {
            btn.disabled = true; btn.textContent = "Sending…";
            try {
              const r = await fetch(`/api/groups/${encodeURIComponent(g.id)}/messages`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
                body: JSON.stringify({ body: buildPayload() })
              });
              const j = await r.json().catch(() => ({}));
              if (!r.ok || j.error) throw new Error(j.error?.message || "Failed");
              bumpShare();
              btn.textContent = "Sent"; btn.className = "btn sm";
            } catch {
              btn.disabled = false; btn.textContent = "Retry";
            }
          };
          listEl.appendChild(row);
        });
      }

      if (friends.length) {
        const lbl = document.createElement("div"); lbl.className = "sh-sec"; lbl.textContent = "Friends"; listEl.appendChild(lbl);
        friends.forEach(f => {
          const row = document.createElement("div"); row.className = "sh-row";
          const init = escapeHtml((f.display_name || f.username || "U")[0].toUpperCase());
          const av = f.avatar_url ? `style="background-image:url(${escapeHtml(f.avatar_url)})"` : "";
          row.innerHTML = `<div class="sh-av" ${av}>${f.avatar_url ? "" : init}</div>
            <div class="sh-meta"><b>${escapeHtml(f.display_name || f.username)}</b><small>@${escapeHtml(f.username)}</small></div>
            <button type="button" class="btn primary sm">Send</button>`;
          const btn = row.querySelector("button");
          btn.onclick = async () => {
            btn.disabled = true; btn.textContent = "Sending…";
            const { error } = await sb.from("messages").insert({ sender_id: user.id, recipient_id: f.id, body: buildPayload() });
            if (error) { btn.disabled = false; btn.textContent = "Retry"; return; }
            bumpShare();
            btn.textContent = "Sent"; btn.className = "btn sm";
          };
          listEl.appendChild(row);
        });
      }
    } catch {
      listEl.innerHTML = '<div style="color:var(--bad);padding:12px;text-align:center">Could not load friends or groups.</div>';
    }
  });
}

function slide(v) {
  const s = document.createElement("section");
  s.className = "slide";
  s.dataset.vid = v.id;
  if (v.sound?.title) s.dataset.soundTitle = v.sound.title;
  const photos = (Array.isArray(v.photos) && v.photos.length) ? v.photos : (v.src ? [v.src] : []);
  const isPhoto = v.media_type === "photo" || (Array.isArray(v.photos) && v.photos.length > 0) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(v.src || "");
  s.dataset.mediaType = isPhoto ? "photo" : "video";

  const vCheck = v.verified ? `<span class="ms fill" title="Verified" style="font-size:15px;color:#38bdf8;vertical-align:middle;margin-left:3px">verified</span>` : "";
  const by = v.username ? `<small><a href="/profile?u=${encodeURIComponent(v.username)}" style="display:inline-flex;align-items:center">@${escapeHtml(v.username)}${vCheck}</a></small>` : "";
  const orientClass = v.orientation === "landscape" || v.orientation === "square" ? " " + v.orientation : "";
  const sndHtml = v.sound?.audio_url ? `<audio class="wt-vid-snd" loop preload="none" src="${escapeHtml(v.sound.audio_url)}"></audio>` : "";
  const mediaHtml = isPhoto
    ? `<div class="wt-photo-stage" style="position:relative;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden">
         <img class="wt-photo-img" alt="${escapeHtml(v.name || "Photo")}" style="width:100%;height:100%;object-fit:contain;display:block;user-select:none">
         ${photos.length > 1 ? `
           <button type="button" class="wt-ph-nav wt-ph-prev" aria-label="Previous photo" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);z-index:4;width:36px;height:36px;border-radius:999px;border:0;background:rgba(0,0,0,.55);color:#fff;display:grid;place-items:center;cursor:pointer"><span class="ms">chevron_left</span></button>
           <button type="button" class="wt-ph-nav wt-ph-next" aria-label="Next photo" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:4;width:36px;height:36px;border-radius:999px;border:0;background:rgba(0,0,0,.55);color:#fff;display:grid;place-items:center;cursor:pointer"><span class="ms">chevron_right</span></button>
           <div class="wt-ph-dots" style="position:absolute;top:14px;left:50%;transform:translateX(-50%);z-index:4;display:flex;gap:5px;background:rgba(0,0,0,.45);padding:5px 10px;border-radius:999px">
             ${photos.map((_, idx) => `<span class="wt-ph-dot" data-i="${idx}" style="width:7px;height:7px;border-radius:999px;background:${idx === 0 ? "#fff" : "rgba(255,255,255,.4)"};cursor:pointer;transition:background .15s"></span>`).join("")}
           </div>
           <div class="wt-ph-count" style="position:absolute;top:14px;right:14px;z-index:4;background:rgba(0,0,0,.55);color:#fff;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px">1 / ${photos.length}</div>
         ` : ""}
       </div>`
    : `<video playsinline muted preload="none"></video>`;

  s.innerHTML = `<div class="player${orientClass}">${mediaHtml}<div class="cap"><span class="cap-t"></span>${by}</div></div>
    ${sndHtml}
    <div class="vid-seek-wrap"${isPhoto && !sndHtml ? ' style="display:none"' : ""}>
      <input type="range" class="vid-seek" min="0" max="1000" value="0" aria-label="Seek">
      <span class="vid-time">0:00 / 0:00</span>
    </div>
    <div class="sound-left">
      <button class="fab" data-a="sound" aria-label="Sound"><span class="ms">${muted ? "volume_off" : "volume_up"}</span><small>${muted ? "Muted" : "Sound"}</small></button>
    </div>
    <div class="rail">
      ${followBtn(v)}
      <button class="fab ${v.likedByMe ? "on" : ""}" data-a="like" aria-label="Like"><span class="ms">favorite</span><small>${v.likesCount || 0}</small></button>
      <button class="fab" data-a="comment" aria-label="Comment"><span class="ms">chat_bubble</span><small>${v.commentsCount || 0}</small></button>
      <button class="fab" data-a="share" aria-label="Share"><span class="ms">share</span><small>${v.sharesCount || 0}</small></button>
    </div>`;
  const player = s.querySelector(".player");
  const vid = s.querySelector("video");
  const sndEl = s.querySelector(".wt-vid-snd");
  const seek = s.querySelector(".vid-seek");
  const timeEl = s.querySelector(".vid-time");
  let scrubbing = false;

  if (isPhoto) {
    const imgEl = s.querySelector(".wt-photo-img");
    const countEl = s.querySelector(".wt-ph-count");
    const dots = [...s.querySelectorAll(".wt-ph-dot")];
    let pIdx = 0, autoTimer = null, photoPaused = false;
    const showPhoto = idx => {
      pIdx = ((idx % photos.length) + photos.length) % photos.length;
      if (imgEl) imgEl.src = photos[pIdx];
      if (countEl) countEl.textContent = `${pIdx + 1} / ${photos.length}`;
      dots.forEach((d, i) => { d.style.background = i === pIdx ? "#fff" : "rgba(255,255,255,.4)"; });
    };
    if (imgEl) {
      imgEl.dataset.src = photos[0] || "";
      imgEl.onload = () => {
        if (!v.orientation) {
          if (imgEl.naturalWidth > imgEl.naturalHeight * 1.15) player.classList.add("landscape");
          else if (Math.abs(imgEl.naturalWidth - imgEl.naturalHeight) <= imgEl.naturalWidth * 0.15) player.classList.add("square");
        }
      };
      imgEl.onclick = () => {
        photoPaused = !photoPaused;
        if (sndEl) {
          if (photoPaused) sndEl.pause();
          else { sndEl.muted = muted; sndEl.play().catch(() => {}); }
        }
      };
    }
    const prevBtn = s.querySelector(".wt-ph-prev");
    const nextBtn = s.querySelector(".wt-ph-next");
    if (prevBtn) prevBtn.onclick = e => { e.stopPropagation(); showPhoto(pIdx - 1); };
    if (nextBtn) nextBtn.onclick = e => { e.stopPropagation(); showPhoto(pIdx + 1); };
    dots.forEach(d => { d.onclick = e => { e.stopPropagation(); showPhoto(Number(d.dataset.i) || 0); }; });

    s._photoActivate = () => {
      s.dataset.active = "1";
      photoPaused = false;
      if (imgEl && !imgEl.src && photos[0]) showPhoto(0);
      if (sndEl) {
        sndEl.loop = getFeedPrefs().vidLoop !== false;
        sndEl.muted = muted;
        if (getFeedPrefs().vidAutoplay !== false) sndEl.play().catch(() => {});
      }
      if (photos.length > 1) {
        clearInterval(autoTimer);
        autoTimer = setInterval(() => { if (!photoPaused) showPhoto(pIdx + 1); }, 3500);
      }
    };
    s._photoDeactivate = () => {
      s.dataset.active = "0";
      clearInterval(autoTimer);
      autoTimer = null;
      if (sndEl) { sndEl.pause(); sndEl.currentTime = 0; }
    };
    if (sndEl) {
      sndEl.onloadedmetadata = () => {
        timeEl.textContent = `${fmtVidTime(sndEl.currentTime)} / ${fmtVidTime(sndEl.duration)}`;
      };
      sndEl.ontimeupdate = () => {
        if (scrubbing || !isFinite(sndEl.duration) || sndEl.duration <= 0) return;
        seek.value = Math.round((sndEl.currentTime / sndEl.duration) * 1000);
        timeEl.textContent = `${fmtVidTime(sndEl.currentTime)} / ${fmtVidTime(sndEl.duration)}`;
      };
      seek.oninput = () => {
        scrubbing = true;
        if (isFinite(sndEl.duration) && sndEl.duration > 0) {
          const target = (seek.value / 1000) * sndEl.duration;
          sndEl.currentTime = target;
          timeEl.textContent = `${fmtVidTime(target)} / ${fmtVidTime(sndEl.duration)}`;
        }
      };
      seek.onchange = () => { scrubbing = false; };
    }
  } else {
    vid.dataset.src = v.src;
    vid.loop = getFeedPrefs().vidLoop !== false;
    if (sndEl) sndEl.loop = vid.loop;
    vid.onloadedmetadata = () => {
      if (!v.orientation) {
        if (vid.videoWidth > vid.videoHeight * 1.15) player.classList.add("landscape");
        else if (Math.abs(vid.videoWidth - vid.videoHeight) <= vid.videoWidth * 0.15) player.classList.add("square");
      }
      timeEl.textContent = `${fmtVidTime(vid.currentTime)} / ${fmtVidTime(vid.duration)}`;
    };
    vid.onplay = () => {
      if (sndEl) {
        vid.muted = true;
        sndEl.muted = muted;
        if (isFinite(sndEl.duration) && sndEl.duration > 0) sndEl.currentTime = vid.currentTime % sndEl.duration;
        sndEl.play().catch(() => {});
      }
    };
    vid.onpause = () => {
      if (sndEl) sndEl.pause();
    };
    vid.ontimeupdate = () => {
      if (scrubbing || !isFinite(vid.duration) || vid.duration <= 0) return;
      seek.value = Math.round((vid.currentTime / vid.duration) * 1000);
      timeEl.textContent = `${fmtVidTime(vid.currentTime)} / ${fmtVidTime(vid.duration)}`;
    };
    seek.oninput = () => {
      scrubbing = true;
      if (isFinite(vid.duration) && vid.duration > 0) {
        const target = (seek.value / 1000) * vid.duration;
        vid.currentTime = target;
        if (sndEl && isFinite(sndEl.duration) && sndEl.duration > 0) sndEl.currentTime = target % sndEl.duration;
        timeEl.textContent = `${fmtVidTime(target)} / ${fmtVidTime(vid.duration)}`;
      }
    };
    seek.onchange = () => { scrubbing = false; };
    vid.onclick = () => vid.paused ? vid.play() : vid.pause();
  }

  s.querySelector(".cap-t").textContent = v.name;
  if (v.description) {
    const descEl = document.createElement("div");
    descEl.className = "cap-desc";
    descEl.style.cssText = "font-size:13px;opacity:.92;margin-top:3px;line-height:1.35;max-width:74ch;white-space:pre-line";
    descEl.textContent = v.description;
    s.querySelector(".cap").appendChild(descEl);
  }
  if (v.captions) {
    const ccEl = document.createElement("div");
    ccEl.className = "wt-vid-cc";
    ccEl.style.cssText = "position:absolute;left:50%;bottom:84px;transform:translateX(-50%);z-index:4;background:rgba(0,0,0,.72);color:#fff;padding:6px 14px;border-radius:12px;font-size:13px;font-weight:600;max-width:min(86%,420px);text-align:center;line-height:1.35;pointer-events:none";
    ccEl.textContent = v.captions;
    player.appendChild(ccEl);
  }
  if ((v.hashtags || []).length) {
    const tg = document.createElement("div");
    tg.className = "cap-tags";
    v.hashtags.forEach(t => { const a = document.createElement("a"); a.href = "/scroll#search=" + encodeURIComponent("#" + t); a.textContent = "#" + t; tg.appendChild(a); });
    s.querySelector(".cap").appendChild(tg);
  }
  s.querySelector(".sound-left").onclick = e => { if (e.target.closest("button")) toggleFeedSound(); };
  s.querySelector(".rail").onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.animate) b.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 240, easing: "cubic-bezier(.2,.9,.3,1.1)" });
    if (b.dataset.a === "follow") requireLogin(async () => {
      const id = v.user_id, was = following.has(id);
      const { error } = was ? await sb.from("follows").delete().eq("follower_id", user.id).eq("following_id", id)
                            : await sb.from("follows").insert({ follower_id: user.id, following_id: id });
      if (error) return;
      was ? following.delete(id) : following.add(id);
      document.querySelectorAll(`[data-follow="${id}"]`).forEach(paintFollow);
    });
    if (b.dataset.a === "like") requireLogin(async () => {
      if (v.likedByMe) {
        const { error } = await sb.from("likes").delete().eq("video_id", v.id).eq("user_id", user.id);
        if (error) return;
        v.likedByMe = false; v.likesCount = Math.max(0, v.likesCount - 1); markLiked(v.id, false);
      } else {
        const { error } = await sb.from("likes").insert({ video_id: v.id, user_id: user.id });
        if (error) return;
        v.likedByMe = true; v.likesCount += 1; markLiked(v.id, true);
      }
      b.classList.toggle("on", v.likedByMe);
      b.querySelector("small").textContent = v.likesCount;
    });
    if (b.dataset.a === "comment") openComments(v, b);
    if (b.dataset.a === "share") openShareVideo(v, b);
  };
  return s;
}

function livePreviewSlide(st) {
  const s = document.createElement("section");
  s.className = "slide wt-live-slide";
  s.dataset.liveId = st.id;
  s.dataset.mediaType = "live";
  const vCheck = st.verified ? `<span class="ms fill" title="Verified" style="font-size:15px;color:#38bdf8;vertical-align:middle;margin-left:3px">verified</span>` : "";
  const init = escapeHtml((st.display_name || st.username || "L")[0].toUpperCase());
  const avBg = st.avatar_url ? `background-image:url(${escapeHtml(st.avatar_url)})` : "";
  const prevHtml = st.preview_url
    ? `<img class="wt-lv-prev-img" src="${escapeHtml(st.preview_url)}" alt="${escapeHtml(st.title || "Live stream")}" style="width:100%;height:100%;object-fit:contain;display:block;background:#000">`
    : `<div class="wt-lv-prev-fallback" style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at center,#281736 0%,#0b0812 75%);color:#fff">
         <div style="width:88px;height:88px;border-radius:50%;border:4px solid #e11d48;box-shadow:0 0 0 6px rgba(225,29,72,.28);background:var(--primary) center/cover;${avBg};display:grid;place-items:center;font-size:32px;font-weight:800">${st.avatar_url ? "" : init}</div>
         <div style="font-size:14px;opacity:.82;font-weight:600">Live Screen Share</div>
       </div>`;

  s.innerHTML = `<div class="player landscape" style="cursor:pointer;position:relative">
      <div class="wt-lv-stage" style="width:100%;height:100%;background:#000;position:relative;overflow:hidden">${prevHtml}</div>
      <div style="position:absolute;top:14px;left:14px;z-index:4;display:inline-flex;align-items:center;gap:6px;padding:6px 13px;border-radius:999px;background:#e11d48;color:#fff;font-size:12.5px;font-weight:800;letter-spacing:.04em;box-shadow:0 4px 16px rgba(225,29,72,.45)">
        <span style="width:8px;height:8px;border-radius:50%;background:#fff"></span>
        <span>LIVE · <span class="wt-lv-vc">${st.viewer_count || 0}</span> watching</span>
      </div>
      <div style="position:absolute;top:14px;right:14px;z-index:4;display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:rgba(0,0,0,.68);color:#fff;font-size:12.5px;font-weight:700;backdrop-filter:blur(8px)">
        <span class="ms" style="font-size:16px">open_in_new</span>Tap to watch Live
      </div>
      <div class="cap" style="pointer-events:none">
        <span class="cap-t">${escapeHtml(st.title || "Live Stream")}</span>
        <small style="display:inline-flex;align-items:center">@${escapeHtml(st.username || "host")}${vCheck}</small>
      </div>
    </div>`;

  const player = s.querySelector(".player");
  player.onclick = () => { location.href = "/live#s=" + encodeURIComponent(st.id); };

  // Refresh live preview thumbnail & viewer count while this slide is active on FYP
  let refreshTimer = null;
  s._liveActivate = () => {
    clearInterval(refreshTimer);
    refreshTimer = setInterval(async () => {
      try {
        const list = (await (await fetch("/api/live")).json())?.data || [];
        const cur = list.find(x => x.id === st.id);
        if (!cur) { clearInterval(refreshTimer); return; }
        const vc = s.querySelector(".wt-lv-vc");
        if (vc) vc.textContent = String(cur.viewer_count || 0);
        if (cur.preview_url) {
          const stage = s.querySelector(".wt-lv-stage");
          let img = stage?.querySelector(".wt-lv-prev-img");
          if (!img && stage) {
            stage.innerHTML = `<img class="wt-lv-prev-img" alt="${escapeHtml(cur.title || "Live stream")}" style="width:100%;height:100%;object-fit:contain;display:block;background:#000">`;
            img = stage.querySelector(".wt-lv-prev-img");
          }
          if (img) img.src = cur.preview_url;
        }
      } catch {}
    }, 6000);
  };
  s._liveDeactivate = () => { clearInterval(refreshTimer); refreshTimer = null; };
  return s;
}

async function loadFeed() {
  const feed = $("feed");
  feed.innerHTML = '<div class="empty"><div>Loading…</div></div>';
  try {
    const h = location.hash;
    const isFyp = !h || h === "#fyp" || h === "#explore";
    const wantLive = isFyp && getFeedPrefs().showLiveOnFyp !== false;
    const [vids, liveList] = await Promise.all([
      listVideos(),
      wantLive ? fetch("/api/live").then(r => r.json()).then(j => j?.data || []).catch(() => []) : Promise.resolve([])
    ]);
    if (!vids.length && !liveList.length) {
      const msg = h === "#following" ? "You're not following anyone with videos yet.<br>Tap <b>Follow</b> on a video to see them here."
        : h === "#friends" ? "No videos from friends yet.<br>Follow someone and have them follow you back to become friends."
        : h.startsWith("#search=") ? "No results found."
        : "No videos yet.<br>Click <b>+ Upload</b> to post the first one!";
      feed.innerHTML = `<div class="empty"><div>${msg}</div></div>`;
      return;
    }
    feed.innerHTML = "";
    obs = new IntersectionObserver(es => es.forEach(e => {
      if (e.target.dataset.mediaType === "live") {
        if (e.isIntersecting) { if (typeof e.target._liveActivate === "function") e.target._liveActivate(); }
        else { if (typeof e.target._liveDeactivate === "function") e.target._liveDeactivate(); }
        return;
      }
      const v = e.target.querySelector("video");
      const snd = e.target.querySelector(".wt-vid-snd");
      if (e.target.dataset.mediaType === "photo") {
        if (e.isIntersecting) {
          if (typeof e.target._photoActivate === "function") e.target._photoActivate();
          activeVid = e.target.dataset.vid;
          trackView(activeVid);
        } else {
          if (typeof e.target._photoDeactivate === "function") e.target._photoDeactivate();
        }
        return;
      }
      if (!v) return;
      if (e.isIntersecting) {
        if (!v.src && v.dataset.src) v.src = v.dataset.src;
        v.preload = "auto";
        const fp = getFeedPrefs();
        v.loop = fp.vidLoop !== false;
        if (snd) snd.loop = v.loop;
        if (fp.vidAutoplay !== false) {
          if (snd) {
            v.muted = true;
            snd.muted = muted;
            v.play().then(() => { snd.play().catch(() => {}); }).catch(() => {});
          } else {
            v.muted = muted;
            v.play().catch(() => {});
          }
        }
        activeVid = e.target.dataset.vid;
        trackView(activeVid);
      } else {
        v.pause(); v.currentTime = 0;
        if (snd) { snd.pause(); snd.currentTime = 0; }
      }
    }), { threshold: .7 });
    const near = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const v = e.target.querySelector("video");
      if (v && !v.src && v.dataset.src) { v.preload = "metadata"; v.src = v.dataset.src; }
      const img = e.target.querySelector(".wt-photo-img");
      if (img && !img.src && img.dataset.src) img.src = img.dataset.src;
    }), { root: feed, rootMargin: "100% 0px 100% 0px" });

    // Interleave active live stream previews into the FYP (after 1st video, then every 4th)
    let liveIdx = 0;
    const appendLiveIfAny = () => {
      if (liveIdx < liveList.length) {
        const ls = livePreviewSlide(liveList[liveIdx++]);
        feed.appendChild(ls);
        obs.observe(ls);
      }
    };
    if (!vids.length) {
      while (liveIdx < liveList.length) appendLiveIfAny();
    } else {
      vids.forEach((v, i) => {
        const s = slide(v);
        feed.appendChild(s);
        obs.observe(s);
        near.observe(s);
        if (liveIdx < liveList.length && (i === 0 || (i > 0 && i % 4 === 0))) {
          appendLiveIfAny();
        }
      });
    }
    if (location.hash.startsWith("#v=")) {
      const targetId = decodeURIComponent(location.hash.slice(3));
      const el = feed.querySelector(`[data-vid="${CSS.escape(targetId)}"]`);
      if (el) el.scrollIntoView({ behavior: "instant" });
    }
  } catch (e) {
    feed.innerHTML = `<div class="empty"><div>Couldn't load videos.<br>${e.message}</div></div>`;
  }
}
