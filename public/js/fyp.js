/* For You page: view tracking + unwatched-first ranking with view-count popularity & hashtag affinity */
let viewRows = [];                 // this user's history: [{ video_id, created_at, liked }]
let activeVid = null;              // the video currently on screen
const seenThisSession = new Set();

function loadLocalSeen() {
  try {
    const arr = JSON.parse(localStorage.getItem("wt_seen_vids") || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function saveLocalSeen(id) {
  try {
    const list = loadLocalSeen().filter(x => x !== id);
    list.push(id);
    localStorage.setItem("wt_seen_vids", JSON.stringify(list.slice(-500)));
  } catch {}
}

async function loadViews() {
  viewRows = [];
  if (!sb || !user) return;
  const { data } = await sb.from("video_views").select("video_id, created_at, liked").eq("user_id", user.id).order("created_at");
  viewRows = data || [];
}

// Counts as a "view" once a video has been on screen for ~1.2s
function trackView(id) {
  if (!id || seenThisSession.has(id)) return;
  setTimeout(async () => {
    if (activeVid !== id || seenThisSession.has(id)) return;
    seenThisSession.add(id);
    saveLocalSeen(id);
    const alreadyInDb = viewRows.some(r => r.video_id === id);
    if (user && sb) {
      const { error } = await sb.from("video_views").upsert({ user_id: user.id, video_id: id }, { onConflict: "user_id,video_id", ignoreDuplicates: true });
      if (!error && !alreadyInDb) {
        viewRows.push({ video_id: id, created_at: new Date().toISOString(), liked: false });
        const numEl = document.querySelector(`[data-views-vid="${CSS.escape(id)}"] .vc-num`);
        if (numEl) numEl.textContent = String((parseInt(numEl.textContent, 10) || 0) + 1);
      }
    }
  }, 1200);
}

async function markLiked(id, liked) {
  if (!user) return;
  saveLocalSeen(id);
  await sb.from("video_views").upsert({ user_id: user.id, video_id: id, liked }, { onConflict: "user_id,video_id" });
  const r = viewRows.find(x => x.video_id === id);
  if (r) r.liked = liked; else viewRows.push({ video_id: id, created_at: new Date().toISOString(), liked });
}

const TAG_TRIES = 5;

function fypOrder(list) {
  const byId = Object.fromEntries(list.map(v => [v.id, v]));
  const affinity = {}, streak = {};

  // Learn tag affinity from videos you liked (used to rank UNSEEN videos, never to resurface liked ones!)
  list.forEach(v => {
    if (v.likedByMe) (v.hashtags || []).forEach(t => { affinity[t] = (affinity[t] || 0) + 1; });
  });
  viewRows.forEach(r => {
    const v = byId[r.video_id]; if (!v) return;
    (v.hashtags || []).forEach(t => { streak[t] = r.liked ? 0 : (streak[t] || 0) + 1; });
  });

  const active = t => affinity[t] > 0 && (streak[t] || 0) < TAG_TRIES;
  const tagScore = v => (v.hashtags || []).reduce((s, t) => s + (active(t) ? 1 + Math.log(1 + affinity[t]) : 0), 0);
  const popScore = v => Math.log1p(v.viewsCount || 0) * 0.35 + Math.log1p(v.likesCount || 0) * 0.5;
  const ageHours = v => v.created_at ? Math.max(0, (Date.now() - Date.parse(v.created_at)) / 3600000) : 72;
  const recencyScore = v => 1.5 / (1 + ageHours(v) / 48);

  const seenAt = new Map();
  loadLocalSeen().forEach((id, idx) => seenAt.set(id, idx));
  viewRows.forEach(r => seenAt.set(r.video_id, Date.parse(r.created_at) || 1));
  seenThisSession.forEach(id => seenAt.set(id, Date.now()));

  const isSeen = v => seenAt.has(v.id) || !!v.likedByMe;

  // 1. Unwatched videos FIRST (excluding own uploads so you discover others first)
  const unseenOthers = list.filter(v => !isSeen(v) && !(user && v.user_id === user.id));
  const unseenMine = list.filter(v => !isSeen(v) && (user && v.user_id === user.id));
  const unseen = [...unseenOthers, ...unseenMine];

  // Rank unseen videos: tag affinity + view/like popularity + recency + slight freshness jitter
  const rankUnseen = pool => {
    const scored = pool.map(v => ({
      v,
      ts: tagScore(v),
      total: tagScore(v) + popScore(v) + recencyScore(v) + Math.random() * 0.65
    }));
    const exploit = scored.filter(x => x.ts > 0).sort((a, b) => b.total - a.total).map(x => x.v);
    const exIds = new Set(exploit.map(v => v.id));
    const explore = scored.filter(x => !exIds.has(x.v.id)).sort((a, b) => b.total - a.total).map(x => x.v);
    const out = []; let i = 0, j = 0;
    while (i < exploit.length || j < explore.length) {
      for (let k = 0; k < 5 && i < exploit.length; k++) out.push(exploit[i++]);
      for (let k = 0; k < 3 && j < explore.length; k++) out.push(explore[j++]);
      if (i >= exploit.length) while (j < explore.length) out.push(explore[j++]);
      if (j >= explore.length) while (i < exploit.length) out.push(exploit[i++]);
    }
    return out;
  };

  // 2. Already-viewed videos pushed to the bottom (unliked viewed first, liked videos dead last, oldest-seen first)
  const revisit = list
    .filter(v => isSeen(v))
    .sort((a, b) => {
      if (!!a.likedByMe !== !!b.likedByMe) return a.likedByMe ? 1 : -1;
      return (seenAt.get(a.id) || 0) - (seenAt.get(b.id) || 0);
    });

  return [...rankUnseen(unseen), ...revisit];
}
