/* Break Update Community API: Global Chat Room, Watch Parties, Streaks & Quests, 10-Tier Event Pass, Mystery Crates, Gifting, Arcade Leaderboards, Community Creations & Voice Lounge */
const crypto = require("crypto");

const CRATES = [
  {
    id: "crate_cyber",
    name: "Cyber Crate",
    price: 60,
    color: "#00e5ff",
    desc: "Neon & glitch drops for your profile, card, and videos.",
    pool: [
      { item_id: "crate_av_pulse", slot: "avatar", name: "Cyber Pulse Ring", color: "#00e5ff", style: "cyber", icon: "bolt", rarity: "Common", weight: 45 },
      { item_id: "crate_pr_grid", slot: "profile", name: "Synthwave Grid Card", color: "#ff4081", style: "arcade", icon: "grid_on", rarity: "Rare", weight: 30 },
      { item_id: "crate_bn_overdrive", slot: "banner", name: "Neon Overdrive Banner", color: "#00e5ff", style: "cyber", icon: "electric_bolt", rarity: "Epic", weight: 18 },
      { item_id: "crate_av_singularity", slot: "avatar", name: "Quantum Halo (Legendary)", color: "#a855f7", style: "prism", icon: "auto_awesome", rarity: "Legendary", weight: 7 }
    ]
  },
  {
    id: "crate_retro",
    name: "Retro Arcade Crate",
    price: 90,
    color: "#f472b6",
    desc: "Pixel-art, 8-bit, and arcade champion cosmetics.",
    pool: [
      { item_id: "crate_pr_pixel", slot: "profile", name: "8-Bit Hero Card", color: "#34d399", style: "emerald", icon: "sports_esports", rarity: "Common", weight: 42 },
      { item_id: "crate_av_joystick", slot: "avatar", name: "Arcade King Frame", color: "#fbbf24", style: "crown", icon: "trophy", rarity: "Rare", weight: 32 },
      { item_id: "crate_bn_highscore", slot: "banner", name: "High Score Banner", color: "#f472b6", style: "premiere", icon: "military_tech", rarity: "Epic", weight: 19 },
      { item_id: "crate_pr_godmode", slot: "profile", name: "God Mode Crest (Legendary)", color: "#fbbf24", style: "crest", icon: "diamond", rarity: "Legendary", weight: 7 }
    ]
  },
  {
    id: "crate_nebula",
    name: "Nebula Mythic Crate",
    price: 120,
    color: "#c084fc",
    desc: "High-odds cosmic & celestial frames, cards, and banners.",
    pool: [
      { item_id: "crate_av_stardust", slot: "avatar", name: "Stardust Frame", color: "#c084fc", style: "sparkle", icon: "nights_stay", rarity: "Rare", weight: 40 },
      { item_id: "crate_pr_nebula", slot: "profile", name: "Nebula Glass Card", color: "#818cf8", style: "aurora", icon: "flare", rarity: "Epic", weight: 35 },
      { item_id: "crate_bn_supernova", slot: "banner", name: "Supernova Banner", color: "#f472b6", style: "spotlight", icon: "wb_sunny", rarity: "Epic", weight: 15 },
      { item_id: "crate_av_eclipse", slot: "avatar", name: "Cosmic Eclipse (Mythic)", color: "#38bdf8", style: "prism", icon: "blur_on", rarity: "Legendary", weight: 10 }
    ]
  }
];

const PASS_TIERS = Array.from({ length: 10 }, (_, i) => ({
  tier: i + 1,
  xpNeeded: (i + 1) * 50,
  rewardCoins: i === 9 ? 250 : i === 4 ? 120 : 40 + i * 10,
  label: i === 9 ? "Break Legend (+250 Coins)" : i === 4 ? "Halfway Hero (+120 Coins)" : `Tier ${i + 1} (+${40 + i * 10} Coins)`
}));

function pickWeighted(pool) {
  const total = pool.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return pool[0];
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayKey() {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

module.exports = function mountCommunity({ app, db, run, wrap, uidFrom, HttpError, nowIso, getWallet, catalog }) {
  let ready = false;
  async function ensureCommunityTables() {
    if (ready) return;
    await db.batch([
      `CREATE TABLE IF NOT EXISTS global_chat_messages (
        id TEXT PRIMARY KEY,
        channel TEXT NOT NULL,
        user_id TEXT NOT NULL,
        body TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'text',
        meta TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS watch_parties (
        code TEXT PRIMARY KEY,
        host_id TEXT NOT NULL,
        video_id TEXT,
        video_url TEXT,
        video_title TEXT,
        playing INTEGER NOT NULL DEFAULT 1,
        position REAL NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_streaks (
        user_id TEXT PRIMARY KEY,
        streak INTEGER NOT NULL DEFAULT 0,
        best_streak INTEGER NOT NULL DEFAULT 0,
        last_day TEXT,
        xp INTEGER NOT NULL DEFAULT 0,
        claimed_tiers TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_daily_quests (
        user_id TEXT NOT NULL,
        day TEXT NOT NULL,
        likes_prog INTEGER NOT NULL DEFAULT 0,
        chat_prog INTEGER NOT NULL DEFAULT 0,
        game_prog INTEGER NOT NULL DEFAULT 0,
        crate_prog INTEGER NOT NULL DEFAULT 0,
        claimed TEXT NOT NULL DEFAULT '[]',
        PRIMARY KEY (user_id, day)
      )`,
      `CREATE TABLE IF NOT EXISTS game_scores (
        id TEXT PRIMARY KEY,
        game_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS community_creations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        html_code TEXT NOT NULL,
        likes INTEGER NOT NULL DEFAULT 0,
        tips INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS voice_lounge_peers (
        user_id TEXT PRIMARY KEY,
        room TEXT NOT NULL,
        muted INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_gchat_ch ON global_chat_messages(channel, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_gscores_g ON game_scores(game_id, score DESC)",
      "CREATE INDEX IF NOT EXISTS idx_cc_created ON community_creations(created_at DESC)"
    ], "write");
    ready = true;
  }

  async function addQuestProgress(uid, field, inc = 1, xpAdd = 15) {
    if (!uid) return;
    await ensureCommunityTables();
    const day = todayKey();
    const ts = nowIso();
    await db.execute({
      sql: `INSERT INTO user_daily_quests (user_id, day) VALUES (?, ?) ON CONFLICT(user_id, day) DO NOTHING`,
      args: [uid, day]
    });
    if (["likes_prog", "chat_prog", "game_prog", "crate_prog"].includes(field)) {
      await db.execute({
        sql: `UPDATE user_daily_quests SET ${field} = ${field} + ? WHERE user_id = ? AND day = ?`,
        args: [inc, uid, day]
      });
    }
    if (xpAdd > 0) {
      await db.execute({
        sql: `INSERT INTO user_streaks (user_id, streak, best_streak, last_day, xp, claimed_tiers, updated_at)
              VALUES (?, 1, 1, ?, ?, '[]', ?)
              ON CONFLICT(user_id) DO UPDATE SET xp = xp + ?, updated_at = ?`,
        args: [uid, day, xpAdd, ts, xpAdd, ts]
      });
    }
  }

  /* ---------- 1. Global Chat Room (Everyone has access) ---------- */
  app.get("/api/chat/global", wrap(async req => {
    await ensureCommunityTables();
    const ch = String(req.query.channel || "general").replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || "general";
    const rows = await run(
      `SELECT m.id, m.channel, m.user_id, m.body, m.kind, m.meta, m.created_at,
              p.username, p.display_name, p.avatar_url, u.role
       FROM global_chat_messages m
       LEFT JOIN profiles p ON p.id = m.user_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.channel = ?
       ORDER BY m.created_at DESC LIMIT 60`,
      [ch]
    );
    const activeRows = await run(
      "SELECT COUNT(DISTINCT user_id) AS c FROM global_chat_messages WHERE created_at > ?",
      [new Date(Date.now() - 15 * 60000).toISOString()]
    );
    return {
      data: {
        channel: ch,
        messages: rows.reverse().map(r => ({
          ...r,
          meta: (() => { try { return r.meta ? JSON.parse(r.meta) : null; } catch { return null; } })()
        })),
        activeCount: Number(activeRows[0]?.c || 0)
      },
      error: null
    };
  }));

  app.post("/api/chat/global", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in to chat in the Global Room");
    await ensureCommunityTables();
    const channel = String(req.body?.channel || "general").replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || "general";
    const body = String(req.body?.body || "").trim().slice(0, 600);
    const kind = ["text", "sound", "game_challenge", "watch_invite"].includes(req.body?.kind) ? req.body.kind : "text";
    const meta = req.body?.meta ? JSON.stringify(req.body.meta).slice(0, 1000) : null;
    if (!body) throw new HttpError(400, "Type a message first.");

    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO global_chat_messages (id, channel, user_id, body, kind, meta, created_at) VALUES (?,?,?,?,?,?,?)",
      args: [id, channel, uid, body, kind, meta, ts]
    });
    await addQuestProgress(uid, "chat_prog", 1, 10);
    return { data: { id, channel, user_id: uid, body, kind, created_at: ts }, error: null };
  }));

  app.delete("/api/chat/global/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const id = String(req.params.id || "").trim();
    const row = (await run("SELECT user_id FROM global_chat_messages WHERE id = ?", [id]))[0];
    if (!row) throw new HttpError(404, "Message not found");
    const isAdmin = ["admin", "owner"].includes(req.wt?.role);
    if (row.user_id !== uid && !isAdmin) throw new HttpError(403, "Cannot delete another user's message");
    await db.execute({ sql: "DELETE FROM global_chat_messages WHERE id = ?", args: [id] });
    return { data: true, error: null };
  }));

  /* ---------- 2. Voice Hangout Lounge ---------- */
  app.get("/api/voice-lounge", wrap(async req => {
    await ensureCommunityTables();
    const room = String(req.query.room || "general").slice(0, 24);
    const cutoff = new Date(Date.now() - 45000).toISOString();
    await db.execute({ sql: "DELETE FROM voice_lounge_peers WHERE updated_at < ?", args: [cutoff] });
    const peers = await run(
      `SELECT v.user_id, v.room, v.muted, v.updated_at, p.username, p.display_name, p.avatar_url
       FROM voice_lounge_peers v
       LEFT JOIN profiles p ON p.id = v.user_id
       WHERE v.room = ?
       ORDER BY v.updated_at DESC`,
      [room]
    );
    return { data: peers, error: null };
  }));

  app.post("/api/voice-lounge/join", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const room = String(req.body?.room || "general").slice(0, 24);
    const muted = req.body?.muted ? 1 : 0;
    await db.execute({
      sql: `INSERT INTO voice_lounge_peers (user_id, room, muted, updated_at) VALUES (?,?,?,?)
            ON CONFLICT(user_id) DO UPDATE SET room=excluded.room, muted=excluded.muted, updated_at=excluded.updated_at`,
      args: [uid, room, muted, nowIso()]
    });
    return { data: { joined: true, room, muted: !!muted }, error: null };
  }));

  app.post("/api/voice-lounge/leave", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    await db.execute({ sql: "DELETE FROM voice_lounge_peers WHERE user_id = ?", args: [uid] });
    return { data: { left: true }, error: null };
  }));

  /* ---------- 3. Watch Parties ---------- */
  app.post("/api/watch-party/create", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in to host a Watch Party");
    await ensureCommunityTables();
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const videoId = String(req.body?.videoId || "").slice(0, 120);
    const videoUrl = String(req.body?.videoUrl || "").slice(0, 500);
    const videoTitle = String(req.body?.videoTitle || "Web Tok Watch Party").slice(0, 120);
    const ts = nowIso();
    await db.execute({
      sql: "INSERT INTO watch_parties (code, host_id, video_id, video_url, video_title, playing, position, updated_at) VALUES (?,?,?,?,?,1,0,?)",
      args: [code, uid, videoId, videoUrl, videoTitle, ts]
    });
    return { data: { code, host_id: uid, video_id: videoId, video_url: videoUrl, video_title: videoTitle, playing: 1, position: 0 }, error: null };
  }));

  app.get("/api/watch-party/:code", wrap(async req => {
    await ensureCommunityTables();
    const code = String(req.params.code || "").trim().toUpperCase();
    const row = (await run(
      `SELECT w.*, p.username AS host_username, p.display_name AS host_name
       FROM watch_parties w LEFT JOIN profiles p ON p.id = w.host_id WHERE w.code = ?`,
      [code]
    ))[0];
    if (!row) throw new HttpError(404, "Watch Party room not found.");
    return { data: row, error: null };
  }));

  app.post("/api/watch-party/:code/sync", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const code = String(req.params.code || "").trim().toUpperCase();
    const row = (await run("SELECT host_id FROM watch_parties WHERE code = ?", [code]))[0];
    if (!row) throw new HttpError(404, "Watch Party not found");
    if (row.host_id !== uid) throw new HttpError(403, "Only the host can control playback");
    await db.execute({
      sql: "UPDATE watch_parties SET video_id = ?, video_url = ?, video_title = ?, playing = ?, position = ?, updated_at = ? WHERE code = ?",
      args: [
        String(req.body?.videoId || "").slice(0, 120),
        String(req.body?.videoUrl || "").slice(0, 500),
        String(req.body?.videoTitle || "Watch Party").slice(0, 120),
        req.body?.playing ? 1 : 0,
        Number(req.body?.position || 0),
        nowIso(),
        code
      ]
    });
    return { data: true, error: null };
  }));

  /* ---------- 4. Daily Streaks, Quests & 10-Tier Break Event Pass ---------- */
  app.get("/api/quests/me", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const today = todayKey(), yest = yesterdayKey(), ts = nowIso();
    let st = (await run("SELECT * FROM user_streaks WHERE user_id = ?", [uid]))[0];
    let dailyBonus = 0;

    if (!st) {
      await db.execute({
        sql: "INSERT INTO user_streaks (user_id, streak, best_streak, last_day, xp, claimed_tiers, updated_at) VALUES (?,1,1,?,25,'[]',?)",
        args: [uid, today, ts]
      });
      await db.execute({
        sql: "INSERT INTO user_coin_grants (id, user_id, amount, granted_by, created_at) VALUES (?,?,?,?,?)",
        args: [crypto.randomUUID(), uid, 25, "daily_streak", ts]
      });
      dailyBonus = 25;
      st = (await run("SELECT * FROM user_streaks WHERE user_id = ?", [uid]))[0];
    } else if (st.last_day !== today) {
      const nextStreak = st.last_day === yest ? Number(st.streak || 0) + 1 : 1;
      const best = Math.max(Number(st.best_streak || 0), nextStreak);
      dailyBonus = 25 + Math.min(50, (nextStreak - 1) * 5);
      await db.execute({
        sql: "UPDATE user_streaks SET streak = ?, best_streak = ?, last_day = ?, xp = xp + 20, updated_at = ? WHERE user_id = ?",
        args: [nextStreak, best, today, ts, uid]
      });
      await db.execute({
        sql: "INSERT INTO user_coin_grants (id, user_id, amount, granted_by, created_at) VALUES (?,?,?,?,?)",
        args: [crypto.randomUUID(), uid, dailyBonus, "daily_streak", ts]
      });
      st = (await run("SELECT * FROM user_streaks WHERE user_id = ?", [uid]))[0];
    }

    await db.execute({
      sql: "INSERT INTO user_daily_quests (user_id, day) VALUES (?, ?) ON CONFLICT(user_id, day) DO NOTHING",
      args: [uid, today]
    });
    const qRow = (await run("SELECT * FROM user_daily_quests WHERE user_id = ? AND day = ?", [uid, today]))[0];
    const claimedQ = (() => { try { return JSON.parse(qRow?.claimed || "[]"); } catch { return []; } })();
    const claimedTiers = (() => { try { return JSON.parse(st?.claimed_tiers || "[]"); } catch { return []; } })();

    const quests = [
      { id: "likes", title: "Like or Watch 3 Videos", target: 3, prog: Number(qRow?.likes_prog || 0), rewardCoins: 30, rewardXp: 40, claimed: claimedQ.includes("likes") },
      { id: "chat", title: "Send 3 Messages in Global Chat", target: 3, prog: Number(qRow?.chat_prog || 0), rewardCoins: 35, rewardXp: 40, claimed: claimedQ.includes("chat") },
      { id: "game", title: "Play 1 Arcade Game", target: 1, prog: Number(qRow?.game_prog || 0), rewardCoins: 40, rewardXp: 50, claimed: claimedQ.includes("game") },
      { id: "crate", title: "Open 1 Mystery Crate", target: 1, prog: Number(qRow?.crate_prog || 0), rewardCoins: 60, rewardXp: 60, claimed: claimedQ.includes("crate") }
    ];

    const wallet = await getWallet(uid);
    return {
      data: {
        streak: Number(st?.streak || 1),
        bestStreak: Number(st?.best_streak || 1),
        xp: Number(st?.xp || 0),
        dailyBonus,
        balance: wallet.balance,
        quests,
        passTiers: PASS_TIERS.map(t => ({ ...t, claimed: claimedTiers.includes(t.tier), unlocked: Number(st?.xp || 0) >= t.xpNeeded }))
      },
      error: null
    };
  }));

  app.post("/api/quests/progress", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const type = String(req.body?.type || "").trim();
    const map = { likes: "likes_prog", chat: "chat_prog", game: "game_prog", crate: "crate_prog" };
    if (!map[type]) throw new HttpError(400, "Unknown quest type");
    await addQuestProgress(uid, map[type], 1, 10);
    return { data: true, error: null };
  }));

  app.post("/api/quests/claim", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const today = todayKey(), ts = nowIso();

    if (req.body?.tier) {
      const tierNum = Number(req.body.tier);
      const tier = PASS_TIERS.find(t => t.tier === tierNum);
      if (!tier) throw new HttpError(404, "Tier not found");
      const st = (await run("SELECT xp, claimed_tiers FROM user_streaks WHERE user_id = ?", [uid]))[0];
      if (!st || Number(st.xp || 0) < tier.xpNeeded) throw new HttpError(400, `Need ${tier.xpNeeded} XP to unlock Tier ${tierNum}.`);
      const claimed = (() => { try { return JSON.parse(st.claimed_tiers || "[]"); } catch { return []; } })();
      if (claimed.includes(tierNum)) throw new HttpError(409, "Tier already claimed!");
      claimed.push(tierNum);
      await db.batch([
        { sql: "UPDATE user_streaks SET claimed_tiers = ?, updated_at = ? WHERE user_id = ?", args: [JSON.stringify(claimed), ts, uid] },
        { sql: "INSERT INTO user_coin_grants (id, user_id, amount, granted_by, created_at) VALUES (?,?,?,?,?)", args: [crypto.randomUUID(), uid, tier.rewardCoins, "pass_tier_" + tierNum, ts] }
      ], "write");
      return { data: { rewardCoins: tier.rewardCoins }, error: null };
    }

    const qid = String(req.body?.questId || "").trim();
    const defs = {
      likes: { col: "likes_prog", target: 3, coins: 30, xp: 40 },
      chat: { col: "chat_prog", target: 3, coins: 35, xp: 40 },
      game: { col: "game_prog", target: 1, coins: 40, xp: 50 },
      crate: { col: "crate_prog", target: 1, coins: 60, xp: 60 }
    };
    const def = defs[qid];
    if (!def) throw new HttpError(400, "Unknown quest");
    const qRow = (await run("SELECT * FROM user_daily_quests WHERE user_id = ? AND day = ?", [uid, today]))[0];
    if (!qRow || Number(qRow[def.col] || 0) < def.target) throw new HttpError(400, "Quest not completed yet!");
    const claimed = (() => { try { return JSON.parse(qRow.claimed || "[]"); } catch { return []; } })();
    if (claimed.includes(qid)) throw new HttpError(409, "Quest already claimed today!");
    claimed.push(qid);
    await db.batch([
      { sql: "UPDATE user_daily_quests SET claimed = ? WHERE user_id = ? AND day = ?", args: [JSON.stringify(claimed), uid, today] },
      { sql: "INSERT INTO user_coin_grants (id, user_id, amount, granted_by, created_at) VALUES (?,?,?,?,?)", args: [crypto.randomUUID(), uid, def.coins, "quest_" + qid, ts] },
      { sql: "UPDATE user_streaks SET xp = xp + ?, updated_at = ? WHERE user_id = ?", args: [def.xp, ts, uid] }
    ], "write");
    return { data: { rewardCoins: def.coins, rewardXp: def.xp }, error: null };
  }));

  /* ---------- 5. Mystery Crates & Item Gifting ---------- */
  app.get("/api/shop/crates", wrap(async () => ({ data: CRATES, error: null })));

  app.post("/api/shop/open-crate", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const crateId = String(req.body?.crateId || "").trim();
    const crate = CRATES.find(c => c.id === crateId);
    if (!crate) throw new HttpError(404, "Crate not found");

    const wallet = await getWallet(uid);
    if (wallet.balance < crate.price) throw new HttpError(400, `Need ${crate.price} Tok Coins (you have ${wallet.balance}).`);

    const won = pickWeighted(crate.pool);
    const owned = await run("SELECT 1 FROM user_shop_items WHERE user_id = ? AND item_id = ?", [uid, won.item_id]);
    const isDuplicate = owned.length > 0;
    const ts = nowIso();

    if (isDuplicate) {
      const netCost = Math.floor(crate.price * 0.5);
      await db.execute({
        sql: "INSERT INTO user_coin_transfers (id, from_user_id, to_user_id, amount, note, created_at) VALUES (?,?,?,?,?,?)",
        args: [crypto.randomUUID(), uid, "00000000-0000-0000-0000-000000000000", netCost, `Duplicate ${crate.name} (50% refund)`, ts]
      });
    } else {
      await db.execute({
        sql: "INSERT INTO user_shop_items (id, user_id, item_id, slot, name, price, is_custom, image_url, color, style, icon, created_at) VALUES (?,?,?,?,?,?,0,NULL,?,?,?,?)",
        args: [crypto.randomUUID(), uid, won.item_id, won.slot, won.name, crate.price, won.color, won.style, won.icon, ts]
      });
    }
    await addQuestProgress(uid, "crate_prog", 1, 35);
    const updated = await getWallet(uid);
    return { data: { crate: crate.name, won, isDuplicate, refundCoins: isDuplicate ? Math.ceil(crate.price * 0.5) : 0, balance: updated.balance }, error: null };
  }));

  app.post("/api/shop/gift", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const rawUser = String(req.body?.username || "").replace(/^@+/, "").trim().toLowerCase();
    const itemId = String(req.body?.itemId || "").trim();
    if (!rawUser) throw new HttpError(400, "Enter a recipient @username.");
    const item = catalog.find(x => x.id === itemId && !x.retired);
    if (!item) throw new HttpError(404, "Item not found in shop.");

    const recipient = (await run("SELECT id, username FROM profiles WHERE LOWER(username) = ?", [rawUser]))[0];
    if (!recipient) throw new HttpError(404, `User @${rawUser} not found.`);
    if (recipient.id === uid) throw new HttpError(400, "You can't gift an item to yourself.");

    const already = await run("SELECT 1 FROM user_shop_items WHERE user_id = ? AND item_id = ?", [recipient.id, item.id]);
    if (already.length) throw new HttpError(409, `@${recipient.username} already owns ${item.name}!`);

    const wallet = await getWallet(uid);
    if (wallet.balance < item.price) throw new HttpError(400, `Need ${item.price} Tok Coins (you have ${wallet.balance}).`);

    const ts = nowIso();
    await db.batch([
      {
        sql: "INSERT INTO user_coin_transfers (id, from_user_id, to_user_id, amount, note, created_at) VALUES (?,?,?,?,?,?)",
        args: [crypto.randomUUID(), uid, "00000000-0000-0000-0000-000000000000", item.price, `Gifted ${item.name} to @${recipient.username}`, ts]
      },
      {
        sql: "INSERT INTO user_shop_items (id, user_id, item_id, slot, name, price, is_custom, image_url, color, style, icon, created_at) VALUES (?,?,?,?,?,0,0,NULL,?,?,?,?)",
        args: [crypto.randomUUID(), recipient.id, item.id, item.slot, item.name, item.color, item.style, item.icon, ts]
      }
    ], "write");
    return { data: { toUsername: recipient.username, itemName: item.name }, error: null };
  }));

  /* ---------- 6. Arcade Leaderboards ---------- */
  app.get("/api/games/leaderboard", wrap(async req => {
    await ensureCommunityTables();
    const gameId = String(req.query.gameId || "meteor_dodge").slice(0, 40);
    const rows = await run(
      `SELECT g.user_id, MAX(g.score) AS best_score, MAX(g.created_at) AS achieved_at,
              p.username, p.display_name, p.avatar_url
       FROM game_scores g
       LEFT JOIN profiles p ON p.id = g.user_id
       WHERE g.game_id = ?
       GROUP BY g.user_id
       ORDER BY best_score DESC
       LIMIT 10`,
      [gameId]
    );
    return { data: rows, error: null };
  }));

  app.post("/api/games/score", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in to submit scores");
    await ensureCommunityTables();
    const gameId = String(req.body?.gameId || "meteor_dodge").replace(/[^a-z0-9_-]/gi, "").slice(0, 40);
    const score = Math.floor(Number(req.body?.score || 0));
    if (!Number.isFinite(score) || score < 0 || score > 100000000) throw new HttpError(400, "Invalid score");

    const prevBestRow = (await run("SELECT MAX(score) AS b FROM game_scores WHERE game_id = ? AND user_id = ?", [gameId, uid]))[0];
    const prevBest = Number(prevBestRow?.b || 0);
    const ts = nowIso();
    await db.execute({
      sql: "INSERT INTO game_scores (id, game_id, user_id, score, created_at) VALUES (?,?,?,?,?)",
      args: [crypto.randomUUID(), gameId, uid, score, ts]
    });

    let bonus = 0;
    if (score > prevBest && score > 0) {
      bonus = 15;
      await db.execute({
        sql: "INSERT INTO user_coin_grants (id, user_id, amount, granted_by, created_at) VALUES (?,?,?,?,?)",
        args: [crypto.randomUUID(), uid, bonus, "pb_" + gameId, ts]
      });
    }
    await addQuestProgress(uid, "game_prog", 1, 20);
    return { data: { score, isNewBest: score > prevBest, bonusCoins: bonus }, error: null };
  }));

  /* ---------- 7. Dev Studio Community Creations Arcade ---------- */
  app.get("/api/community-games", wrap(async () => {
    await ensureCommunityTables();
    const rows = await run(
      `SELECT c.id, c.user_id, c.title, c.description, c.html_code, c.likes, c.tips, c.created_at,
              p.username, p.display_name
       FROM community_creations c
       LEFT JOIN profiles p ON p.id = c.user_id
       ORDER BY c.likes DESC, c.created_at DESC
       LIMIT 30`
    );
    return { data: rows, error: null };
  }));

  app.post("/api/community-games", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in to publish");
    await ensureCommunityTables();
    const title = String(req.body?.title || "").trim().slice(0, 60);
    const description = String(req.body?.description || "").trim().slice(0, 200);
    const htmlCode = String(req.body?.htmlCode || "").slice(0, 60000);
    if (!title || !htmlCode.trim()) throw new HttpError(400, "Enter a title and HTML/JS code.");

    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO community_creations (id, user_id, title, description, html_code, likes, tips, created_at) VALUES (?,?,?,?,?,0,0,?)",
      args: [id, uid, title, description, htmlCode, ts]
    });
    return { data: { id, title }, error: null };
  }));

  app.post("/api/community-games/:id/like", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const id = String(req.params.id || "").trim();
    await db.execute({ sql: "UPDATE community_creations SET likes = likes + 1 WHERE id = ?", args: [id] });
    return { data: true, error: null };
  }));

  app.post("/api/community-games/:id/tip", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureCommunityTables();
    const id = String(req.params.id || "").trim();
    const amount = Math.floor(Number(req.body?.amount || 10));
    if (!Number.isFinite(amount) || amount < 1 || amount > 10000) throw new HttpError(400, "Tip 1–10,000 coins.");
    const game = (await run("SELECT user_id, title FROM community_creations WHERE id = ?", [id]))[0];
    if (!game) throw new HttpError(404, "Creation not found");
    if (game.user_id === uid) throw new HttpError(400, "You can't tip your own creation.");
    const wallet = await getWallet(uid);
    if (wallet.balance < amount) throw new HttpError(400, `Not enough Tok Coins (have ${wallet.balance}).`);
    const ts = nowIso();
    await db.batch([
      { sql: "INSERT INTO user_coin_transfers (id, from_user_id, to_user_id, amount, note, created_at) VALUES (?,?,?,?,?,?)", args: [crypto.randomUUID(), uid, game.user_id, amount, `Tip for ${game.title}`, ts] },
      { sql: "UPDATE community_creations SET tips = tips + ? WHERE id = ?", args: [amount, id] }
    ], "write");
    return { data: { tipped: amount }, error: null };
  }));

  /* ---------- 8. E2EE Key Exchange & Safety Bypass for Ciphertext ---------- */
  const origCheckText = app.locals.checkTextSafety;
  if (typeof origCheckText === "function") {
    app.locals.checkTextSafety = async (text, kind) => {
      if (/^e2ee:v1:/i.test(String(text || "").trim())) return { safe: true };
      return origCheckText(text, kind);
    };
  }

  let extraReady = false;
  async function ensureExtraTables() {
    if (extraReady) return;
    await db.batch([
      `CREATE TABLE IF NOT EXISTS user_e2ee_keys (
        user_id TEXT PRIMARY KEY,
        public_jwk TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS e2ee_group_keys (
        group_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        sender_id TEXT NOT NULL,
        wrapped_key TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (group_id, user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS tiktok_auto_schedules (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        tiktok_username TEXT NOT NULL,
        interval_minutes INTEGER NOT NULL DEFAULT 10,
        night_start_hour INTEGER NOT NULL DEFAULT 22,
        night_end_hour INTEGER NOT NULL DEFAULT 7,
        tz_offset_min INTEGER NOT NULL DEFAULT 300,
        enabled INTEGER NOT NULL DEFAULT 1,
        posted_urls TEXT NOT NULL DEFAULT '[]',
        last_run_at TEXT,
        last_status TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS video_sound_tracks (
        video_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT,
        audio_url TEXT NOT NULL,
        source TEXT NOT NULL,
        cover_url TEXT,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS tiktok_auto_logs (
        id TEXT PRIMARY KEY,
        schedule_id TEXT,
        user_id TEXT NOT NULL,
        tiktok_username TEXT NOT NULL,
        status TEXT NOT NULL,
        details TEXT,
        video_id TEXT,
        created_at TEXT NOT NULL
      )`
    ], "write");
    extraReady = true;
  }

  app.post("/api/e2ee/key", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const pub = typeof req.body?.publicJwk === "string" ? req.body.publicJwk : JSON.stringify(req.body?.publicJwk || {});
    if (!pub || pub.length < 20 || pub.length > 2000) throw new HttpError(400, "Invalid public key");
    await db.execute({
      sql: "INSERT INTO user_e2ee_keys (user_id, public_jwk, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET public_jwk=excluded.public_jwk, updated_at=excluded.updated_at",
      args: [uid, pub, nowIso()]
    });
    return { data: true, error: null };
  }));

  app.get("/api/e2ee/key/:userId", wrap(async req => {
    await ensureExtraTables();
    const target = String(req.params.userId || "").trim();
    const row = (await run("SELECT public_jwk, updated_at FROM user_e2ee_keys WHERE user_id = ?", [target]))[0];
    return { data: row ? { publicJwk: JSON.parse(row.public_jwk), updated_at: row.updated_at } : null, error: null };
  }));

  app.post("/api/e2ee/group/:groupId/keys", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const gid = String(req.params.groupId || "").trim();
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const ts = nowIso();
    const stmts = entries.slice(0, 100).map(e => ({
      sql: "INSERT INTO e2ee_group_keys (group_id, user_id, sender_id, wrapped_key, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(group_id, user_id) DO UPDATE SET sender_id=excluded.sender_id, wrapped_key=excluded.wrapped_key, updated_at=excluded.updated_at",
      args: [gid, String(e.userId), uid, String(e.wrappedKey).slice(0, 1000), ts]
    }));
    if (stmts.length) await db.batch(stmts, "write");
    return { data: true, error: null };
  }));

  app.get("/api/e2ee/group/:groupId/key", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const gid = String(req.params.groupId || "").trim();
    const row = (await run(
      `SELECT g.sender_id, g.wrapped_key, k.public_jwk AS sender_pub
       FROM e2ee_group_keys g LEFT JOIN user_e2ee_keys k ON k.user_id = g.sender_id
       WHERE g.group_id = ? AND g.user_id = ?`,
      [gid, uid]
    ))[0];
    if (!row) return { data: null, error: null };
    return { data: { senderId: row.sender_id, wrappedKey: row.wrapped_key, senderPub: row.sender_pub ? JSON.parse(row.sender_pub) : null }, error: null };
  }));

  /* ---------- 9. Scheduled TikTok Account Auto-Uploader (5 min min + Night Shutoff) ---------- */
  function isNightQuietHours(startH, endH, tzOffsetMin) {
    const localMs = Date.now() - Number(tzOffsetMin || 0) * 60000;
    const h = new Date(localMs).getUTCHours();
    if (startH === endH) return false;
    if (startH > endH) return h >= startH || h < endH;
    return h >= startH && h < endH;
  }

  const TT_BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

  function mapTikwmVideos(list, clean) {
    return (Array.isArray(list) ? list : []).map(v => {
      let play = String(v.play || v.hdplay || v.wmplay || "").trim();
      if (play.startsWith("/")) play = "https://www.tikwm.com" + play;
      const rawTitle = String(v.title || v.desc || "").trim();
      return {
        vid: String(v.video_id || v.aweme_id || v.id || ""),
        title: rawTitle.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`,
        description: rawTitle.slice(0, 300),
        hashtags: [...new Set((rawTitle.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5),
        playUrl: play
      };
    }).filter(x => x.vid && /^https?:\/\//i.test(x.playUrl));
  }

  async function resolveSingleTikTokUrl(videoUrl, clean) {
    try {
      const r = await fetch("https://www.tikwm.com/api/", {
        method: "POST",
        headers: { "User-Agent": TT_BROWSER_UA, "Content-Type": "application/x-www-form-urlencoded", "Referer": "https://www.tikwm.com/", "Origin": "https://www.tikwm.com" },
        body: `url=${encodeURIComponent(videoUrl)}&hd=1`,
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      if (j?.code === 0 && j?.data) {
        let play = String(j.data.hdplay || j.data.play || j.data.wmplay || "").trim();
        if (play.startsWith("/")) play = "https://www.tikwm.com" + play;
        if (/^https?:\/\//i.test(play)) {
          const rawTitle = String(j.data.title || "").trim();
          return {
            vid: String(j.data.id || videoUrl.split("/").pop()),
            title: rawTitle.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`,
            description: rawTitle.slice(0, 300),
            hashtags: [...new Set((rawTitle.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5),
            playUrl: play
          };
        }
      }
    } catch {}
    try {
      const r2 = await fetch(`https://api.tiklydown.eu.org/api/download?url=${encodeURIComponent(videoUrl)}`, {
        headers: { "User-Agent": TT_BROWSER_UA },
        signal: AbortSignal.timeout(12000)
      });
      const j2 = await r2.json().catch(() => null);
      const play = String(j2?.video?.noWatermark || j2?.video?.watermark || "").trim();
      if (/^https?:\/\//i.test(play)) {
        const rawTitle = String(j2.title || "").trim();
        return {
          vid: String(j2.id || videoUrl.split("/").pop()),
          title: rawTitle.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`,
          description: rawTitle.slice(0, 300),
          hashtags: [...new Set((rawTitle.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5),
          playUrl: play
        };
      }
    } catch {}
    return null;
  }

  async function fetchTikTokProfileVideos(username) {
    const clean = String(username || "").replace(/^@+/, "").trim();
    if (!clean) return { videos: [], sourceInfo: "empty username" };
    const notes = [];

    // 1. tikwm POST user/posts
    try {
      const r = await fetch("https://www.tikwm.com/api/user/posts", {
        method: "POST",
        headers: { "User-Agent": TT_BROWSER_UA, "Content-Type": "application/x-www-form-urlencoded", "Referer": "https://www.tikwm.com/", "Origin": "https://www.tikwm.com" },
        body: `unique_id=${encodeURIComponent(clean)}&count=12&cursor=0`,
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      const mapped = mapTikwmVideos(j?.data?.videos || j?.data?.aweme_list, clean);
      if (mapped.length) return { videos: mapped, sourceInfo: "tikwm POST" };
      notes.push(`tikwm POST: ${j?.msg || r.status}`);
    } catch (e) { notes.push(`tikwm POST err: ${e.message}`); }

    // 2. tikwm GET user/posts
    try {
      const r = await fetch(`https://www.tikwm.com/api/user/posts?unique_id=${encodeURIComponent(clean)}&count=12`, {
        headers: { "User-Agent": TT_BROWSER_UA, "Referer": "https://www.tikwm.com/" },
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      const mapped = mapTikwmVideos(j?.data?.videos || j?.data?.aweme_list, clean);
      if (mapped.length) return { videos: mapped, sourceInfo: "tikwm GET" };
      notes.push(`tikwm GET: ${j?.msg || r.status}`);
    } catch (e) { notes.push(`tikwm GET err: ${e.message}`); }

    // 3. Direct TikTok profile HTML scrape -> resolve first video
    try {
      const r = await fetch(`https://www.tiktok.com/@${encodeURIComponent(clean)}`, {
        headers: { "User-Agent": TT_BROWSER_UA, "Accept-Language": "en-US,en;q=0.9" },
        signal: AbortSignal.timeout(12000)
      });
      const html = await r.text();
      const ids = new Set();
      for (const m of html.matchAll(/\/video\/(\d{15,22})/g)) ids.add(m[1]);
      for (const m of html.matchAll(/"itemId":"(\d{15,22})"/g)) ids.add(m[1]);
      if (ids.size) {
        const out = [];
        for (const vid of [...ids].slice(0, 5)) {
          const resolved = await resolveSingleTikTokUrl(`https://www.tiktok.com/@${clean}/video/${vid}`, clean);
          if (resolved) out.push(resolved);
        }
        if (out.length) return { videos: out, sourceInfo: "tiktok direct scrape" };
      }
      notes.push(`direct scrape: ${r.status} (${ids.size} ids)`);
    } catch (e) { notes.push(`direct err: ${e.message}`); }

    // 4. tikwm feed/search fallback filtered by author unique_id
    try {
      const r = await fetch(`https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(clean)}&count=15`, {
        headers: { "User-Agent": TT_BROWSER_UA, "Referer": "https://www.tikwm.com/" },
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      const raw = (j?.data?.videos || []).filter(v => String(v.author?.unique_id || "").toLowerCase() === clean.toLowerCase());
      const mapped = mapTikwmVideos(raw, clean);
      if (mapped.length) return { videos: mapped, sourceInfo: "tikwm search" };
      notes.push(`tikwm search: ${raw.length} matches`);
    } catch (e) { notes.push(`tikwm search err: ${e.message}`); }

    return { videos: [], sourceInfo: notes.join(" | ") };
  }

  async function logAutoUpload(scheduleId, userId, username, status, details, videoId = null) {
    try {
      await ensureExtraTables();
      await db.execute({
        sql: "INSERT INTO tiktok_auto_logs (id, schedule_id, user_id, tiktok_username, status, details, video_id, created_at) VALUES (?,?,?,?,?,?,?,?)",
        args: [crypto.randomUUID(), scheduleId || null, userId, username, status, String(details || "").slice(0, 400), videoId, nowIso()]
      });
    } catch {}
  }

  async function runOneTikTokSchedule(sch) {
    await ensureExtraTables();
    if (isNightQuietHours(Number(sch.night_start_hour ?? 22), Number(sch.night_end_hour ?? 7), Number(sch.tz_offset_min ?? 300))) {
      const msg = "Paused for night shutoff (10 PM – 7 AM)";
      await db.execute({ sql: "UPDATE tiktok_auto_schedules SET last_status = ?, last_run_at = ? WHERE id = ?", args: [msg, nowIso(), sch.id] });
      await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, "night_pause", msg);
      return { skippedNight: true };
    }
    const { videos, sourceInfo } = await fetchTikTokProfileVideos(sch.tiktok_username);
    const posted = (() => { try { return JSON.parse(sch.posted_urls || "[]"); } catch { return []; } })();
    const nextVid = videos.find(v => !posted.includes(v.vid));
    if (!nextVid) {
      const msg = videos.length
        ? `All ${videos.length} recent videos from @${sch.tiktok_username} already posted`
        : `No public videos found for @${sch.tiktok_username} (${sourceInfo || "no match"})`;
      await db.execute({ sql: "UPDATE tiktok_auto_schedules SET last_status = ?, last_run_at = ? WHERE id = ?", args: [msg.slice(0, 200), nowIso(), sch.id] });
      await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, "no_videos", msg);
      return { none: true, details: msg };
    }
    const id = crypto.randomUUID(), ts = nowIso();
    const tags = nextVid.hashtags.length ? nextVid.hashtags : ["#tiktok", "#webtok"];
    try {
      await db.execute({
        sql: "INSERT INTO videos (id, user_id, title, description, video_url, orientation, hashtags, created_at) VALUES (?,?,?,?,?,?,?,?)",
        args: [id, sch.user_id, nextVid.title, nextVid.description || null, nextVid.playUrl, "portrait", JSON.stringify(tags), ts]
      });
    } catch {
      await db.execute({
        sql: "INSERT INTO videos (id, user_id, title, video_url, hashtags, created_at) VALUES (?,?,?,?,?,?)",
        args: [id, sch.user_id, nextVid.title, nextVid.playUrl, JSON.stringify(tags), ts]
      });
    }
    posted.push(nextVid.vid);
    const okMsg = `Posted "${nextVid.title}" via ${sourceInfo} at ${ts.slice(11, 16)} UTC`;
    await db.execute({
      sql: "UPDATE tiktok_auto_schedules SET posted_urls = ?, last_run_at = ?, last_status = ? WHERE id = ?",
      args: [JSON.stringify(posted.slice(-100)), ts, okMsg, sch.id]
    });
    await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, "posted", okMsg, id);
    return { posted: nextVid.title, videoId: id };
  }

  app.get("/api/admin/tiktok-logs", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (!["admin", "owner"].includes(req.wt.role)) throw new HttpError(403, "Admins only");
    await ensureExtraTables();
    const [logs, schedules] = await Promise.all([
      run(
        `SELECT l.*, p.username AS owner_username
         FROM tiktok_auto_logs l LEFT JOIN profiles p ON p.id = l.user_id
         ORDER BY l.created_at DESC LIMIT 60`
      ),
      run(
        `SELECT s.*, p.username AS owner_username
         FROM tiktok_auto_schedules s LEFT JOIN profiles p ON p.id = s.user_id
         ORDER BY s.created_at DESC`
      )
    ]);
    return { data: { logs, schedules }, error: null };
  }));

  setInterval(async () => {
    try {
      await ensureExtraTables();
      const rows = await run("SELECT * FROM tiktok_auto_schedules WHERE enabled = 1");
      const now = Date.now();
      for (const sch of rows) {
        const minMs = Math.max(5, Number(sch.interval_minutes || 10)) * 60000;
        const lastMs = sch.last_run_at ? Date.parse(sch.last_run_at) : 0;
        if (now - lastMs >= minMs) {
          await runOneTikTokSchedule(sch).catch(() => {});
        }
      }
    } catch {}
  }, 60000);

  app.get("/api/tiktok-schedules", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const rows = await run("SELECT * FROM tiktok_auto_schedules WHERE user_id = ? ORDER BY created_at DESC", [uid]);
    return { data: rows, error: null };
  }));

  app.post("/api/tiktok-schedules", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const tiktokUsername = String(req.body?.tiktokUsername || "").replace(/^@+/, "").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 40);
    if (!tiktokUsername) throw new HttpError(400, "Enter a TikTok @username.");
    const intervalMinutes = Math.max(5, Math.min(1440, Math.floor(Number(req.body?.intervalMinutes || 10))));
    const nightStartHour = Math.max(0, Math.min(23, Math.floor(Number(req.body?.nightStartHour ?? 22))));
    const nightEndHour = Math.max(0, Math.min(23, Math.floor(Number(req.body?.nightEndHour ?? 7))));
    const tzOffsetMin = Number.isFinite(Number(req.body?.tzOffsetMin)) ? Number(req.body.tzOffsetMin) : 300;
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO tiktok_auto_schedules (id, user_id, tiktok_username, interval_minutes, night_start_hour, night_end_hour, tz_offset_min, enabled, posted_urls, last_status, created_at) VALUES (?,?,?,?,?,?,?,1,'[]',?,?)",
      args: [id, uid, tiktokUsername, intervalMinutes, nightStartHour, nightEndHour, tzOffsetMin, "Scheduled (active)", ts]
    });
    return { data: { id, tiktok_username: tiktokUsername, interval_minutes: intervalMinutes }, error: null };
  }));

  app.post("/api/tiktok-schedules/:id/toggle", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const id = String(req.params.id || "");
    await db.execute({ sql: "UPDATE tiktok_auto_schedules SET enabled = CASE WHEN enabled = 1 THEN 0 ELSE 1 END WHERE id = ? AND user_id = ?", args: [id, uid] });
    return { data: true, error: null };
  }));

  app.post("/api/tiktok-schedules/:id/run", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const sch = (await run("SELECT * FROM tiktok_auto_schedules WHERE id = ? AND user_id = ?", [String(req.params.id || ""), uid]))[0];
    if (!sch) throw new HttpError(404, "Schedule not found");
    const res = await runOneTikTokSchedule(sch);
    return { data: res, error: null };
  }));

  app.delete("/api/tiktok-schedules/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    await db.execute({ sql: "DELETE FROM tiktok_auto_schedules WHERE id = ? AND user_id = ?", args: [String(req.params.id || ""), uid] });
    return { data: true, error: null };
  }));

  /* ---------- 10. Silent Video Sound Picker (Webify, Web Tok Sounds & Deezer) ---------- */
  app.get("/api/sounds/deezer", wrap(async req => {
    const q = String(req.query.q || "top hits").trim().slice(0, 80) || "top hits";
    try {
      const r = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=15`, { signal: AbortSignal.timeout(7000) });
      const j = await r.json().catch(() => null);
      if (Array.isArray(j?.data) && j.data.length) {
        return {
          data: j.data.filter(t => t.preview).map(t => ({
            id: "dz_" + t.id,
            title: t.title_short || t.title,
            artist: t.artist?.name || "Artist",
            album: t.album?.title || "Deezer",
            audio_url: t.preview,
            cover_url: t.album?.cover_medium || t.album?.cover || null,
            source: "deezer"
          })),
          error: null
        };
      }
    } catch {}
    try {
      const r2 = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=15`, { signal: AbortSignal.timeout(7000) });
      const j2 = await r2.json().catch(() => null);
      return {
        data: (j2?.results || []).filter(t => t.previewUrl).map(t => ({
          id: "it_" + t.trackId,
          title: t.trackName,
          artist: t.artistName,
          album: t.collectionName || "Music",
          audio_url: t.previewUrl,
          cover_url: t.artworkUrl100 || null,
          source: "deezer"
        })),
        error: null
      };
    } catch {
      return { data: [], error: null };
    }
  }));

  app.post("/api/videos/:id/attach-sound", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureExtraTables();
    const vid = String(req.params.id || "").trim();
    const v = (await run("SELECT user_id FROM videos WHERE id = ?", [vid]))[0];
    if (!v) throw new HttpError(404, "Video not found");
    if (v.user_id !== uid) throw new HttpError(403, "Only the video creator can add a sound.");
    const title = String(req.body?.title || "Added Sound").trim().slice(0, 100);
    const artist = String(req.body?.artist || "").trim().slice(0, 80);
    const audio_url = String(req.body?.audio_url || "").trim();
    const source = String(req.body?.source || "webtok").slice(0, 24);
    const cover_url = req.body?.cover_url ? String(req.body.cover_url).slice(0, 500) : null;
    if (!/^https?:\/\//i.test(audio_url)) throw new HttpError(400, "Invalid audio URL");
    await db.execute({
      sql: "INSERT INTO video_sound_tracks (video_id, user_id, title, artist, audio_url, source, cover_url, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET title=excluded.title, artist=excluded.artist, audio_url=excluded.audio_url, source=excluded.source, cover_url=excluded.cover_url, updated_at=excluded.updated_at",
      args: [vid, uid, title, artist, audio_url, source, cover_url, nowIso()]
    });
    return { data: { video_id: vid, title, artist, audio_url, source }, error: null };
  }));

  app.get("/api/videos/sound-tracks", wrap(async req => {
    await ensureExtraTables();
    const ids = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 50);
    if (!ids.length) return { data: {}, error: null };
    const ph = ids.map(() => "?").join(",");
    const rows = await run(`SELECT * FROM video_sound_tracks WHERE video_id IN (${ph})`, ids);
    const out = {};
    rows.forEach(r => { out[r.video_id] = r; });
    return { data: out, error: null };
  }));
};
