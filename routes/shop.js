/* Tok Coins, Profile Frames, Card Decorations, Video Banners, Limited-Time Bundles, Coin Transfers & /computer Custom Apps API (Turso) */
const crypto = require("crypto");

const LIKE_REWARD = 10;
const COMMENT_REWARD = 15;
const CUSTOM_PRICE = 130;
const NOTIF_ID = "00000000-0000-0000-0000-000000000001";

const SANTA_HAT_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">
    <path d="M18 68 C26 26, 62 12, 92 34 C99 39, 104 48, 106 58 C88 46, 70 46, 54 68 Z" fill="#dc2626"/>
    <path d="M22 66 C34 32, 62 20, 88 38" fill="none" stroke="#b91c1c" stroke-width="5" stroke-linecap="round" opacity=".55"/>
    <circle cx="105" cy="58" r="11" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
    <rect x="12" y="60" width="84" height="18" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
  </svg>`
);

const CHRISTMAS_BUNDLE_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <circle cx="60" cy="60" r="54" fill="#0f172a"/>
    <circle cx="60" cy="60" r="50" fill="none" stroke="#dc2626" stroke-width="5" stroke-dasharray="14 10"/>
    <circle cx="60" cy="60" r="44" fill="none" stroke="#16a34a" stroke-width="4" stroke-dasharray="10 12"/>
    <ellipse cx="60" cy="100" rx="44" ry="14" fill="#f8fafc"/>
    <circle cx="60" cy="84" r="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <circle cx="60" cy="61" r="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <circle cx="56" cy="58" r="1.8" fill="#0f172a"/><circle cx="64" cy="58" r="1.8" fill="#0f172a"/>
    <polygon points="60,60 72,63 60,65" fill="#f97316"/>
    <rect x="49" y="69" width="22" height="5" rx="2.5" fill="#dc2626"/>
    <path d="M46 51 C50 32, 68 26, 79 38 C70 39, 64 44, 62 51 Z" fill="#dc2626"/>
    <rect x="44" y="48" width="28" height="6" rx="3" fill="#ffffff"/>
    <circle cx="81" cy="40" r="4" fill="#ffffff"/>
    <circle cx="24" cy="28" r="4" fill="#ef4444"/><circle cx="42" cy="18" r="4" fill="#22c55e"/>
    <circle cx="78" cy="18" r="4" fill="#facc15"/><circle cx="96" cy="28" r="4" fill="#38bdf8"/>
  </svg>`
);

const TURKEY_ART_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <g opacity="0.95">
      <path d="M60 12 C48 28,44 46,60 58 C76 46,72 28,60 12Z" fill="#dc2626"/>
      <path d="M36 20 C32 38,38 54,56 60 C62 42,50 28,36 20Z" fill="#ea580c"/>
      <path d="M84 20 C70 28,58 42,64 60 C82 54,88 38,84 20Z" fill="#d97706"/>
      <path d="M18 42 C24 58,38 66,54 64 C52 48,34 40,18 42Z" fill="#f59e0b"/>
      <path d="M102 42 C86 40,68 48,66 64 C82 66,96 58,102 42Z" fill="#b45309"/>
    </g>
    <ellipse cx="60" cy="76" rx="22" ry="20" fill="#78350f"/>
    <circle cx="60" cy="54" r="13" fill="#92400e"/>
    <circle cx="55" cy="51" r="2.2" fill="#fff"/><circle cx="65" cy="51" r="2.2" fill="#fff"/>
    <circle cx="55" cy="51" r="1.1" fill="#111"/><circle cx="65" cy="51" r="1.1" fill="#111"/>
    <polygon points="56,56 64,56 60,62" fill="#fbbf24"/>
    <path d="M61 58 C65 62,64 67,60 66 C58 64,59 60,61 58Z" fill="#ef4444"/>
    <path d="M22 92 L28 84 L34 90 L30 98 Z" fill="#ea580c"/>
    <path d="M88 90 L95 83 L100 92 L92 98 Z" fill="#dc2626"/>
    <path d="M46 98 L52 91 L58 98 L52 105 Z" fill="#f59e0b"/>
  </svg>`
);

const CATALOG = [
  { id: "av_neon_ring", slot: "avatar", name: "Neon Prism Frame", desc: "Glowing Material You gradient frame around your profile picture.", price: 60, style: "prism", color: "#d0bcff", icon: "auto_awesome" },
  { id: "av_sparkle_aura", slot: "avatar", name: "Starlight Frame", desc: "Twinkling starlight frame and corner sparkle badge.", price: 75, style: "sparkle", color: "#ffd58a", icon: "star" },
  { id: "av_sakura_bloom", slot: "avatar", name: "Sakura Frame", desc: "Soft blossom frame with rosy petal glow.", price: 80, style: "sakura", color: "#ff9ed2", icon: "local_florist" },
  { id: "av_gold_crown", slot: "avatar", name: "Golden Crown Frame", desc: "Royal gold frame with a floating crown crest.", price: 90, style: "crown", color: "#ffca28", icon: "workspace_premium" },
  { id: "av_cyber_glitch", slot: "avatar", name: "Cyber Glitch Frame", desc: "Electric cyan & magenta cyber frame.", price: 110, style: "cyber", color: "#4dd0e1", icon: "bolt" },
  { id: "av_christmas_hat", slot: "avatar", name: "Christmas Hat Frame", desc: "Festive Christmas ring around your profile picture topped with a Santa hat (December exclusive).", price: 115, style: "christmas", color: "#dc2626", icon: "ac_unit", sprite: SANTA_HAT_SVG, limited: true },
  { id: "av_turkey_leaves", slot: "avatar", name: "Turkey Leaves Frame", desc: "Thanksgiving picture frame with autumn fall leaves & turkey crest.", price: 115, style: "turkey", color: "#d97706", icon: "eco", sprite: TURKEY_ART_SVG, limited: true, retired: true },
  { id: "av_capri_frame", slot: "avatar", name: "Capri Glitch Frame", desc: "Limited-time crimson-magenta & neon-green Capri frame with mini Capri sprite.", price: 80, style: "capri", color: "#ff1744", icon: "auto_awesome", sprite: "/images/capri_assets/grin.webp", limited: true, retired: true },

  { id: "pr_aurora_glow", slot: "profile", name: "Aurora Card Glow", desc: "Iridescent aurora border and ambient glow on your profile card.", price: 70, style: "aurora", color: "#a8dab5", icon: "nights_stay" },
  { id: "pr_emerald_wave", slot: "profile", name: "Emerald Wave", desc: "Mint-emerald expressive trim and crest on your profile card.", price: 85, style: "emerald", color: "#66bb6a", icon: "waves" },
  { id: "pr_retro_arcade", slot: "profile", name: "Arcade Neon", desc: "Retro arcade neon outline and gamer badge on your profile.", price: 95, style: "arcade", color: "#f48fb1", icon: "sports_esports" },
  { id: "pr_vip_badge", slot: "profile", name: "Creator Crest", desc: "Bold Material You creator crest & gold accent border.", price: 100, style: "crest", color: "#ffd58a", icon: "verified" },
  { id: "pr_christmas_snow", slot: "profile", name: "Christmas Snow & Lights Card", desc: "Piled snow along the bottom, glowing Christmas lights all around your profile card, and a cute snowman (December exclusive).", price: 125, style: "christmas", color: "#16a34a", icon: "ac_unit", sprite: CHRISTMAS_BUNDLE_SVG, limited: true },
  { id: "pr_turkey_card", slot: "profile", name: "Fall Leaves Profile Frame", desc: "Thanksgiving profile frame lined with colorful fall leaves along the bottom.", price: 120, style: "turkey", color: "#b45309", icon: "eco", sprite: TURKEY_ART_SVG, limited: true, retired: true },
  { id: "pr_capri_card", slot: "profile", name: "Capri Profile Card", desc: "Limited-time crimson & neon-green Capri glitch border with Capri crest.", price: 85, style: "capri", color: "#00e676", icon: "bolt", sprite: "/images/capri_assets/glitch.webp", limited: true, retired: true },

  { id: "bn_neon_spotlight", slot: "banner", name: "Spotlight Banner", desc: "Glowing Material You top banner on any video you choose.", price: 75, style: "spotlight", color: "#d0bcff", icon: "auto_awesome" },
  { id: "bn_gold_premiere", slot: "banner", name: "Gold Premiere Banner", desc: "Royal gold premiere ribbon banner for your featured video.", price: 95, style: "premiere", color: "#ffca28", icon: "workspace_premium" },
  { id: "bn_cyber_ticker", slot: "banner", name: "Cyber Neon Banner", desc: "Electric cyan & pink neon banner across the top of your video.", price: 105, style: "cyber", color: "#4dd0e1", icon: "bolt" },
  { id: "bn_christmas_lights", slot: "banner", name: "Christmas Lights Banner", desc: "Glowing string of colorful Christmas lights across your featured video (December exclusive).", price: 105, style: "christmas", color: "#dc2626", icon: "ac_unit", sprite: CHRISTMAS_BUNDLE_SVG, limited: true },
  { id: "bn_turkey_banner", slot: "banner", name: "Harvest Turkey Banner", desc: "Warm Thanksgiving autumn-leaf & turkey banner for your featured video.", price: 110, style: "turkey", color: "#d97706", icon: "eco", sprite: TURKEY_ART_SVG, limited: true, retired: true },
  { id: "bn_capri_banner", slot: "banner", name: "Capri Video Banner", desc: "Limited-time crimson-magenta & neon-green Capri banner for your video.", price: 85, style: "capri", color: "#ff1744", icon: "auto_awesome", sprite: "/images/capri_assets/idle.webp", limited: true, retired: true }
];

const BUNDLES = [
  {
    id: "christmas_bundle",
    name: "Christmas Bundle",
    desc: "All-December Holiday Set: Christmas Hat & Festive Ring Picture Frame, Snow & Christmas Lights Profile Card with Snowman, and Christmas Lights Video Banner!",
    price: 260,
    style: "christmas",
    color: "#dc2626",
    accent: "#16a34a",
    expiresAt: "2026-12-31T23:59:59Z",
    preview: CHRISTMAS_BUNDLE_SVG,
    items: ["av_christmas_hat", "pr_christmas_snow", "bn_christmas_lights"]
  },
  {
    id: "capri_bundle",
    name: "Capri Bundle",
    desc: "Complete Capri set: Capri Glitch Frame, Capri Profile Card, and Capri Video Banner!",
    price: 195,
    color: "#ff1744",
    accent: "#00e676",
    expiresAt: "2026-11-26T20:40:00Z",
    preview: "/images/capri_assets/idle.webp",
    items: ["av_capri_frame", "pr_capri_card", "bn_capri_banner"]
  }
];

function extractIconFromHtml(html, baseUrl) {
  const m = html.match(/<link[^>]+rel=["'](?:shortcut\s+icon|icon|apple-touch-icon)["'][^>]*>/i);
  if (m) {
    const hrefMatch = m[0].match(/href=["']([^"']+)["']/i);
    if (hrefMatch?.[1]) {
      try { return new URL(hrefMatch[1], baseUrl).href; } catch {}
    }
  }
  return null;
}

module.exports = function mountShop({ app, db, run, wrap, uidFrom, HttpError, nowIso }) {
  // Strip X-Frame-Options at the very top of Express stack so all pages & static files work in iframes
  app.use((_req, res, next) => {
    const origSet = res.setHeader.bind(res);
    res.setHeader = (name, value) => {
      if (String(name).toLowerCase() === "x-frame-options") return res;
      return origSet(name, value);
    };
    res.removeHeader("X-Frame-Options");
    next();
  });

  let ready = false;
  let likesHasCreatedAt = false;
  async function ensureTables() {
    if (ready) return;
    await db.batch([
      `CREATE TABLE IF NOT EXISTS user_shop_items (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        slot TEXT NOT NULL,
        name TEXT NOT NULL,
        price INTEGER NOT NULL,
        is_custom INTEGER NOT NULL DEFAULT 0,
        image_url TEXT,
        color TEXT,
        style TEXT,
        icon TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_equipped_decos (
        user_id TEXT PRIMARY KEY,
        avatar_deco TEXT,
        profile_deco TEXT,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_coin_grants (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        amount INTEGER NOT NULL,
        granted_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_video_banners (
        video_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_coin_transfers (
        id TEXT PRIMARY KEY,
        from_user_id TEXT NOT NULL,
        to_user_id TEXT NOT NULL,
        amount INTEGER NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_computer_apps (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        logo_url TEXT,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX IF NOT EXISTS idx_shop_user ON user_shop_items(user_id, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_grants_user ON user_coin_grants(user_id)",
      "CREATE INDEX IF NOT EXISTS idx_vb_user ON user_video_banners(user_id)",
      "CREATE INDEX IF NOT EXISTS idx_xfer_from ON user_coin_transfers(from_user_id, created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_xfer_to ON user_coin_transfers(to_user_id, created_at DESC)",
      `CREATE TABLE IF NOT EXISTS shop_economy_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        reset_at TEXT,
        base_coins INTEGER NOT NULL DEFAULT 0,
        reset_like_rowid INTEGER NOT NULL DEFAULT 0,
        updated_by TEXT,
        updated_at TEXT
      )`,
      "CREATE INDEX IF NOT EXISTS idx_comp_apps_user ON user_computer_apps(user_id, created_at ASC)"
    ], "write");
    try {
      const cols = await run("PRAGMA table_info(likes)");
      likesHasCreatedAt = cols.some(c => String(c.name || "").toLowerCase() === "created_at");
    } catch {
      likesHasCreatedAt = false;
    }
    ready = true;
  }

  /* ---------- /computer Custom Apps API ---------- */
  app.get("/api/computer/apps", wrap(async req => {
    const uid = uidFrom(req);
    if (!uid) return { data: [], isAdmin: false, error: null };
    await ensureTables();
    const rows = await run("SELECT id, name, url, logo_url, created_at FROM user_computer_apps WHERE user_id = ? ORDER BY created_at ASC", [uid]);
    const isAdmin = ["moderator", "admin", "co_owner", "owner"].includes(req.wt?.role);
    return { data: rows, isAdmin, error: null };
  }));

  app.post("/api/computer/apps", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required to save apps.");
    await ensureTables();
    const name = String(req.body?.name || "").trim().slice(0, 40);
    const rawUrl = String(req.body?.url || "").trim();
    const rawLogo = String(req.body?.logoUrl || "").trim();
    if (!name) throw new HttpError(400, "Enter an app name.");

    let parsedUrl;
    try {
      parsedUrl = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : "https://" + rawUrl);
    } catch {
      throw new HttpError(400, "Enter a valid website URL (e.g. https://example.com).");
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new HttpError(400, "Only http/https URLs are supported.");

    let logoUrl = "";
    if (rawLogo) {
      if (!/^https?:\/\//i.test(rawLogo)) throw new HttpError(400, "Logo URL must start with http:// or https://");
      logoUrl = rawLogo.slice(0, 500);
    }

    const reqHost = String(req.headers.host || "").split(":")[0].toLowerCase();
    const isSameHost = parsedUrl.hostname.toLowerCase() === reqHost;

    let detectedIcon = null;
    if (!logoUrl && !isSameHost) {
      try {
        const resp = await fetch(parsedUrl.href, {
          method: "GET",
          redirect: "follow",
          headers: { "User-Agent": "Mozilla/5.0 (compatible; WebTok/1.0)" },
          signal: AbortSignal.timeout(3500)
        });
        const ct = String(resp.headers.get("content-type") || "");
        if (ct.includes("text/html")) {
          const html = (await resp.text()).slice(0, 45000);
          detectedIcon = extractIconFromHtml(html, resp.url || parsedUrl.href);
        }
      } catch {}
    }

    if (!logoUrl) {
      logoUrl = detectedIcon || `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedUrl.hostname)}&sz=128`;
    }

    const id = crypto.randomUUID();
    const ts = nowIso();
    await db.execute({
      sql: "INSERT INTO user_computer_apps (id, user_id, name, url, logo_url, created_at) VALUES (?,?,?,?,?,?)",
      args: [id, uid, name, parsedUrl.href, logoUrl, ts]
    });
    return { data: { id, name, url: parsedUrl.href, logo_url: logoUrl, created_at: ts }, error: null };
  }));

  app.put("/api/computer/apps/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureTables();
    const id = String(req.params.id || "").trim();
    const existing = (await run("SELECT id, user_id, name, url, logo_url, created_at FROM user_computer_apps WHERE id = ? AND user_id = ?", [id, uid]))[0];
    if (!existing) throw new HttpError(404, "App not found");

    const name = String(req.body?.name ?? existing.name).trim().slice(0, 40);
    const rawUrl = String(req.body?.url ?? existing.url).trim();
    const rawLogo = req.body?.logoUrl !== undefined ? String(req.body.logoUrl || "").trim() : (existing.logo_url || "");
    if (!name) throw new HttpError(400, "Enter an app name.");

    let parsedUrl;
    try {
      parsedUrl = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : "https://" + rawUrl);
    } catch {
      throw new HttpError(400, "Enter a valid website URL (e.g. https://example.com).");
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new HttpError(400, "Only http/https URLs are supported.");

    let logoUrl = rawLogo ? rawLogo.slice(0, 500) : "";
    if (logoUrl && !/^https?:\/\//i.test(logoUrl)) throw new HttpError(400, "Logo URL must start with http:// or https://");
    if (!logoUrl) {
      logoUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedUrl.hostname)}&sz=128`;
    }

    await db.execute({
      sql: "UPDATE user_computer_apps SET name = ?, url = ?, logo_url = ? WHERE id = ? AND user_id = ?",
      args: [name, parsedUrl.href, logoUrl, id, uid]
    });
    return { data: { id, name, url: parsedUrl.href, logo_url: logoUrl, created_at: existing.created_at }, error: null };
  }));

  app.delete("/api/computer/apps/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureTables();
    await db.execute({ sql: "DELETE FROM user_computer_apps WHERE id = ? AND user_id = ?", args: [String(req.params.id || ""), uid] });
    return { data: true, error: null };
  }));

  async function getEconomyState() {
    await ensureTables();
    const row = (await run("SELECT reset_at, base_coins, reset_like_rowid, updated_at FROM shop_economy_state WHERE id = 1"))[0];
    return row || { reset_at: null, base_coins: 0, reset_like_rowid: 0, updated_at: null };
  }

  async function getWallet(uid) {
    const eco = await getEconomyState();
    const resetAt = eco.reset_at || null;
    const baseCoins = resetAt ? Math.max(0, Math.min(100, Number(eco.base_coins || 0))) : 0;
    const likeRowIdCutoff = Number(eco.reset_like_rowid || 0);

    const likesQuery = resetAt
      ? (likesHasCreatedAt
          ? run("SELECT COUNT(*) AS c FROM likes l JOIN videos v ON v.id = l.video_id WHERE v.user_id = ? AND l.user_id != v.user_id AND l.created_at > ?", [uid, resetAt])
          : run("SELECT COUNT(*) AS c FROM likes l JOIN videos v ON v.id = l.video_id WHERE v.user_id = ? AND l.user_id != v.user_id AND l.rowid > ?", [uid, likeRowIdCutoff]))
      : run("SELECT COUNT(*) AS c FROM likes l JOIN videos v ON v.id = l.video_id WHERE v.user_id = ? AND l.user_id != v.user_id", [uid]);

    // Anti-glitch: exclude self-comments (c.user_id != v.user_id) and count at most 1 rewarded comment per unique (video_id, commenter)
    const cmtsQuery = resetAt
      ? run("SELECT COUNT(*) AS c FROM (SELECT DISTINCT c.video_id, c.user_id FROM comments c JOIN videos v ON v.id = c.video_id WHERE v.user_id = ? AND c.user_id != v.user_id AND c.created_at > ?)", [uid, resetAt])
      : run("SELECT COUNT(*) AS c FROM (SELECT DISTINCT c.video_id, c.user_id FROM comments c JOIN videos v ON v.id = c.video_id WHERE v.user_id = ? AND c.user_id != v.user_id)", [uid]);

    const spentQuery = resetAt
      ? run("SELECT COALESCE(SUM(price), 0) AS s FROM user_shop_items WHERE user_id = ? AND created_at > ?", [uid, resetAt])
      : run("SELECT COALESCE(SUM(price), 0) AS s FROM user_shop_items WHERE user_id = ?", [uid]);

    const grantQuery = resetAt
      ? run("SELECT COALESCE(SUM(amount), 0) AS g FROM user_coin_grants WHERE user_id = ? AND created_at > ?", [uid, resetAt])
      : run("SELECT COALESCE(SUM(amount), 0) AS g FROM user_coin_grants WHERE user_id = ?", [uid]);

    const recvQuery = resetAt
      ? run("SELECT COALESCE(SUM(amount), 0) AS r FROM user_coin_transfers WHERE to_user_id = ? AND created_at > ?", [uid, resetAt])
      : run("SELECT COALESCE(SUM(amount), 0) AS r FROM user_coin_transfers WHERE to_user_id = ?", [uid]);

    const sentQuery = resetAt
      ? run("SELECT COALESCE(SUM(amount), 0) AS s FROM user_coin_transfers WHERE from_user_id = ? AND created_at > ?", [uid, resetAt])
      : run("SELECT COALESCE(SUM(amount), 0) AS s FROM user_coin_transfers WHERE from_user_id = ?", [uid]);

    const [likesRow, cmtsRow, spentRow, grantRow, recvRow, sentRow] = await Promise.all([
      likesQuery, cmtsQuery, spentQuery, grantQuery, recvQuery, sentQuery
    ]);
    const likesCount = Number(likesRow[0]?.c || 0);
    const commentsCount = Number(cmtsRow[0]?.c || 0);
    const granted = Number(grantRow[0]?.g || 0);
    const received = Number(recvRow[0]?.r || 0);
    const sent = Number(sentRow[0]?.s || 0);
    const earned = baseCoins + likesCount * LIKE_REWARD + commentsCount * COMMENT_REWARD + granted + received;
    const spent = Number(spentRow[0]?.s || 0) + sent;
    return { balance: Math.max(0, earned - spent), earned, spent, granted, received, sent, likesCount, commentsCount, baseCoins, resetAt };
  }

  app.get("/api/admin/economy-status", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (!["admin", "co_owner", "owner"].includes(req.wt.role)) throw new HttpError(403, "Admins only");
    const eco = await getEconomyState();
    return { data: eco, error: null };
  }));

  app.post("/api/admin/economy-reset", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (req.wt.role !== "owner") throw new HttpError(403, "Only the owner can reset the Tok Coins economy.");
    await ensureTables();
    const rawBase = Number(req.body?.baseCoins);
    const baseCoins = Math.floor(rawBase);
    if (!Number.isFinite(baseCoins) || baseCoins < 0 || baseCoins > 100) {
      throw new HttpError(400, "Starting balance must be between 0 and 100 Tok Coins.");
    }
    const notifyUsers = req.body?.notifyUsers !== false;
    let maxLikeRowId = 0;
    try {
      const r = await run("SELECT COALESCE(MAX(rowid), 0) AS m FROM likes");
      maxLikeRowId = Number(r[0]?.m || 0);
    } catch {}
    const ts = nowIso();
    await db.execute({
      sql: `INSERT INTO shop_economy_state (id, reset_at, base_coins, reset_like_rowid, updated_by, updated_at)
            VALUES (1, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              reset_at = excluded.reset_at,
              base_coins = excluded.base_coins,
              reset_like_rowid = excluded.reset_like_rowid,
              updated_by = excluded.updated_by,
              updated_at = excluded.updated_at`,
      args: [ts, baseCoins, maxLikeRowId, req.wt.uid, ts]
    });
    try {
      await db.execute({
        sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)",
        args: [req.wt.uid, "economy_reset", `Reset all Tok Coin balances to ${baseCoins}`, ts]
      });
    } catch {}

    let notifiedCount = 0;
    if (notifyUsers) {
      try {
        const users = await run("SELECT id FROM users WHERE role != 'system'");
        const msg = `Tok Coins Economy Reset: All Tok Coin balances have been reset to ${baseCoins} Tok Coins to keep the economy fair and fix coin glitches. Your owned decorations and frames are still safe!`;
        for (let i = 0; i < users.length; i += 40) {
          const chunk = users.slice(i, i + 40);
          await db.batch(
            chunk.map(u => ({
              sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
              args: [NOTIF_ID, u.id, msg, ts]
            })),
            "write"
          );
          notifiedCount += chunk.length;
        }
      } catch {}
    }

    return { data: { resetAt: ts, baseCoins, notifiedCount }, error: null };
  }));

  app.post("/api/admin/tok-coins", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (!["admin", "co_owner", "owner"].includes(req.wt.role)) throw new HttpError(403, "Admins only");
    await ensureTables();
    const rawAmt = Number(req.body?.amount);
    const amount = Math.floor(rawAmt);
    if (!Number.isFinite(amount) || amount < 1 || amount > 1000000000) {
      throw new HttpError(400, "Enter a valid amount of Tok Coins (1 to 1,000,000,000).");
    }
    const targetUid = req.body?.userId ? String(req.body.userId) : req.wt.uid;
    const ts = nowIso();
    await db.execute({
      sql: "INSERT INTO user_coin_grants (id, user_id, amount, granted_by, created_at) VALUES (?,?,?,?,?)",
      args: [crypto.randomUUID(), targetUid, amount, req.wt.uid, ts]
    });
    try {
      await db.execute({
        sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)",
        args: [req.wt.uid, "grant_tok_coins", `Granted ${amount} Tok Coins to ${targetUid === req.wt.uid ? "self" : targetUid}`, ts]
      });
    } catch {}
    const wallet = await getWallet(targetUid);
    return { data: { amount, balance: wallet.balance, userId: targetUid }, error: null };
  }));

  app.get("/api/shop/me", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const wallet = await getWallet(uid);
    const [ownedRows, eqRows, myVideos, videoBanners, transfers] = await Promise.all([
      run("SELECT * FROM user_shop_items WHERE user_id = ? ORDER BY created_at DESC", [uid]),
      run("SELECT avatar_deco, profile_deco FROM user_equipped_decos WHERE user_id = ?", [uid]),
      run("SELECT id, title, created_at FROM videos WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", [uid]),
      run("SELECT video_id, item_id FROM user_video_banners WHERE user_id = ?", [uid]),
      run(
        `SELECT t.id, t.from_user_id, t.to_user_id, t.amount, t.note, t.created_at,
                pf.username AS from_username, pt.username AS to_username
         FROM user_coin_transfers t
         LEFT JOIN profiles pf ON pf.id = t.from_user_id
         LEFT JOIN profiles pt ON pt.id = t.to_user_id
         WHERE t.from_user_id = ? OR t.to_user_id = ?
         ORDER BY t.created_at DESC LIMIT 10`,
        [uid, uid]
      )
    ]);
    const eq = eqRows[0] || {};
    const now = Date.now();
    const activeBundles = BUNDLES.filter(b => !b.expiresAt || Date.parse(b.expiresAt) > now);
    const activeCatalog = CATALOG.filter(x => !x.retired);
    const owned = ownedRows.map(ow => {
      const cat = CATALOG.find(x => x.id === ow.item_id);
      return {
        ...cat,
        ...ow,
        image_url: ow.image_url || cat?.image_url || null,
        sprite: cat?.sprite || null,
        desc: cat?.desc || (ow.is_custom ? "Your custom-made decoration." : ""),
        limited: !!cat?.limited,
        retired: !!cat?.retired
      };
    });
    return {
      data: {
        ...wallet,
        likeReward: LIKE_REWARD,
        commentReward: COMMENT_REWARD,
        customPrice: CUSTOM_PRICE,
        catalog: activeCatalog,
        bundles: activeBundles,
        owned,
        myVideos,
        videoBanners,
        transfers,
        equipped: { avatar: eq.avatar_deco || null, profile: eq.profile_deco || null }
      },
      error: null
    };
  }));

  app.post("/api/shop/transfer", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const rawUser = String(req.body?.username || "").replace(/^@+/, "").trim().toLowerCase();
    const amount = Math.floor(Number(req.body?.amount));
    const note = String(req.body?.note || "").trim().slice(0, 100);
    if (!rawUser) throw new HttpError(400, "Enter the recipient's @username.");
    if (!Number.isFinite(amount) || amount < 1 || amount > 1000000000) {
      throw new HttpError(400, "Enter a valid amount of Tok Coins (1 or more).");
    }

    const recipient = (await run("SELECT id, username, display_name FROM profiles WHERE LOWER(username) = ?", [rawUser]))[0];
    if (!recipient) throw new HttpError(404, `User @${rawUser} not found.`);
    if (recipient.id === uid) throw new HttpError(400, "You can't send Tok Coins to yourself.");

    const wallet = await getWallet(uid);
    if (wallet.balance < amount) {
      throw new HttpError(400, `Not enough Tok Coins (need ${amount}, have ${wallet.balance}).`);
    }

    await db.execute({
      sql: "INSERT INTO user_coin_transfers (id, from_user_id, to_user_id, amount, note, created_at) VALUES (?,?,?,?,?,?)",
      args: [crypto.randomUUID(), uid, recipient.id, amount, note || null, nowIso()]
    });

    const updated = await getWallet(uid);
    return {
      data: {
        toUserId: recipient.id,
        toUsername: recipient.username,
        toDisplayName: recipient.display_name || recipient.username,
        amount,
        balance: updated.balance
      },
      error: null
    };
  }));

  app.post("/api/shop/buy-bundle", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const bundleId = String(req.body?.bundleId || "").trim();
    const videoId = req.body?.videoId ? String(req.body.videoId).trim() : null;
    const bundle = BUNDLES.find(b => b.id === bundleId);
    if (!bundle) throw new HttpError(404, "Bundle not found");
    if (bundle.expiresAt && Date.parse(bundle.expiresAt) <= Date.now()) {
      throw new HttpError(410, "This limited-time bundle has expired.");
    }

    const wallet = await getWallet(uid);
    const ownedRows = await run("SELECT item_id FROM user_shop_items WHERE user_id = ?", [uid]);
    const ownedSet = new Set(ownedRows.map(r => r.item_id));
    const missing = bundle.items.filter(id => !ownedSet.has(id));
    if (!missing.length) throw new HttpError(409, "You already own every item in this bundle!");
    if (wallet.balance < bundle.price) throw new HttpError(400, `Not enough Tok Coins (need ${bundle.price}, have ${wallet.balance}).`);

    const ts = nowIso();
    const stmts = missing.map((itemId, idx) => {
      const it = CATALOG.find(x => x.id === itemId);
      return {
        sql: "INSERT INTO user_shop_items (id, user_id, item_id, slot, name, price, is_custom, image_url, color, style, icon, created_at) VALUES (?,?,?,?,?, ?,0,NULL,?,?,?,?)",
        args: [crypto.randomUUID(), uid, it.id, it.slot, it.name, idx === 0 ? bundle.price : 0, it.color, it.style, it.icon, ts]
      };
    });

    const avId = bundle.items.find(id => CATALOG.find(x => x.id === id)?.slot === "avatar");
    const prId = bundle.items.find(id => CATALOG.find(x => x.id === id)?.slot === "profile");
    const bnId = bundle.items.find(id => CATALOG.find(x => x.id === id)?.slot === "banner");
    if (avId && prId) {
      stmts.push({
        sql: "INSERT INTO user_equipped_decos (user_id, avatar_deco, profile_deco, updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET avatar_deco=excluded.avatar_deco, profile_deco=excluded.profile_deco, updated_at=excluded.updated_at",
        args: [uid, avId, prId, ts]
      });
    }
    if (bnId && videoId) {
      const v = await run("SELECT 1 FROM videos WHERE id = ? AND user_id = ?", [videoId, uid]);
      if (v.length) {
        stmts.push({
          sql: "INSERT INTO user_video_banners (video_id, user_id, item_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET item_id=excluded.item_id, updated_at=excluded.updated_at",
          args: [videoId, uid, bnId, ts]
        });
      }
    }
    await db.batch(stmts, "write");
    return { data: { bundleId: bundle.id, unlocked: missing }, error: null };
  }));

  app.post("/api/shop/buy", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const itemId = String(req.body?.itemId || "").trim();
    const videoId = req.body?.videoId ? String(req.body.videoId).trim() : null;
    const item = CATALOG.find(x => x.id === itemId);
    if (!item) throw new HttpError(404, "Decoration not found");
    if (item.retired) throw new HttpError(410, "This limited-time item is no longer for sale.");
    const wallet = await getWallet(uid);
    const already = await run("SELECT 1 FROM user_shop_items WHERE user_id = ? AND item_id = ?", [uid, item.id]);
    if (already.length) throw new HttpError(409, "You already own this decoration!");
    if (wallet.balance < item.price) throw new HttpError(400, `Not enough Tok Coins (need ${item.price}, have ${wallet.balance}).`);

    const id = crypto.randomUUID(), ts = nowIso();
    const stmts = [{
      sql: "INSERT INTO user_shop_items (id, user_id, item_id, slot, name, price, is_custom, image_url, color, style, icon, created_at) VALUES (?,?,?,?,?, ?,0,NULL,?,?,?,?)",
      args: [id, uid, item.id, item.slot, item.name, item.price, item.color, item.style, item.icon, ts]
    }];
    if (item.slot === "banner") {
      if (videoId) {
        const v = await run("SELECT 1 FROM videos WHERE id = ? AND user_id = ?", [videoId, uid]);
        if (v.length) {
          stmts.push({
            sql: "INSERT INTO user_video_banners (video_id, user_id, item_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET item_id=excluded.item_id, updated_at=excluded.updated_at",
            args: [videoId, uid, item.id, ts]
          });
        }
      }
    } else {
      const col = item.slot === "avatar" ? "avatar_deco" : "profile_deco";
      stmts.push({
        sql: `INSERT INTO user_equipped_decos (user_id, ${col}, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET ${col}=excluded.${col}, updated_at=excluded.updated_at`,
        args: [uid, item.id, ts]
      });
    }
    await db.batch(stmts, "write");
    return { data: { itemId: item.id, slot: item.slot }, error: null };
  }));

  app.post("/api/shop/custom", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const name = String(req.body?.name || "").trim().slice(0, 32);
    const slot = ["avatar", "profile", "banner"].includes(req.body?.slot) ? req.body.slot : "avatar";
    const videoId = req.body?.videoId ? String(req.body.videoId).trim() : null;
    const image_url = String(req.body?.image_url || "").trim();
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || "")) ? req.body.color : "#d0bcff";
    if (!name) throw new HttpError(400, "Give your custom decoration a name.");
    if (image_url && !/^https?:\/\//i.test(image_url)) throw new HttpError(400, "Invalid image URL.");

    const wallet = await getWallet(uid);
    if (wallet.balance < CUSTOM_PRICE) throw new HttpError(400, `Making your own decoration costs ${CUSTOM_PRICE} Tok Coins (you have ${wallet.balance}).`);

    const id = crypto.randomUUID(), itemId = "custom_" + id.slice(0, 8), ts = nowIso();
    const stmts = [{
      sql: "INSERT INTO user_shop_items (id, user_id, item_id, slot, name, price, is_custom, image_url, color, style, icon, created_at) VALUES (?,?,?,?,?, ?,1,?,?,?,?,?)",
      args: [id, uid, itemId, slot, name, CUSTOM_PRICE, image_url || null, color, "custom", "auto_awesome", ts]
    }];
    if (slot === "banner") {
      if (videoId) {
        const v = await run("SELECT 1 FROM videos WHERE id = ? AND user_id = ?", [videoId, uid]);
        if (v.length) {
          stmts.push({
            sql: "INSERT INTO user_video_banners (video_id, user_id, item_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET item_id=excluded.item_id, updated_at=excluded.updated_at",
            args: [videoId, uid, itemId, ts]
          });
        }
      }
    } else {
      const col = slot === "avatar" ? "avatar_deco" : "profile_deco";
      stmts.push({
        sql: `INSERT INTO user_equipped_decos (user_id, ${col}, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET ${col}=excluded.${col}, updated_at=excluded.updated_at`,
        args: [uid, itemId, ts]
      });
    }
    await db.batch(stmts, "write");
    return { data: { itemId, slot }, error: null };
  }));

  app.post("/api/shop/equip", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureTables();
    const slot = req.body?.slot === "profile" ? "profile" : "avatar";
    const itemId = req.body?.itemId ? String(req.body.itemId) : null;
    if (itemId) {
      const owned = await run("SELECT 1 FROM user_shop_items WHERE user_id = ? AND item_id = ? AND slot = ?", [uid, itemId, slot]);
      if (!owned.length) throw new HttpError(403, "You don't own that decoration.");
    }
    const col = slot === "avatar" ? "avatar_deco" : "profile_deco";
    await db.execute({
      sql: `INSERT INTO user_equipped_decos (user_id, ${col}, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET ${col}=excluded.${col}, updated_at=excluded.updated_at`,
      args: [uid, itemId, nowIso()]
    });
    return { data: { slot, itemId }, error: null };
  }));

  app.post("/api/shop/equip-banner", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensureTables();
    const videoId = String(req.body?.videoId || "").trim();
    const itemId = req.body?.itemId ? String(req.body.itemId).trim() : null;
    if (!videoId) throw new HttpError(400, "Choose a video.");
    const v = await run("SELECT 1 FROM videos WHERE id = ? AND user_id = ?", [videoId, uid]);
    if (!v.length) throw new HttpError(403, "You can only add banners to your own videos.");
    if (!itemId) {
      await db.execute({ sql: "DELETE FROM user_video_banners WHERE video_id = ? AND user_id = ?", args: [videoId, uid] });
      return { data: { videoId, itemId: null }, error: null };
    }
    const owned = await run("SELECT 1 FROM user_shop_items WHERE user_id = ? AND item_id = ? AND slot = 'banner'", [uid, itemId]);
    if (!owned.length) throw new HttpError(403, "You don't own that video banner.");
    await db.execute({
      sql: "INSERT INTO user_video_banners (video_id, user_id, item_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET item_id=excluded.item_id, updated_at=excluded.updated_at",
      args: [videoId, uid, itemId, nowIso()]
    });
    return { data: { videoId, itemId }, error: null };
  }));

  app.get("/api/shop/banners", wrap(async req => {
    await ensureTables();
    const ids = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 50);
    if (!ids.length) return { data: {}, error: null };
    const ph = ids.map(() => "?").join(",");
    const rows = await run(`SELECT b.video_id, b.user_id, b.item_id FROM user_video_banners b WHERE b.video_id IN (${ph})`, ids);
    if (!rows.length) return { data: {}, error: null };
    const uids = [...new Set(rows.map(r => r.user_id))];
    const uph = uids.map(() => "?").join(",");
    const owned = await run(`SELECT user_id, item_id, name, is_custom, image_url, color, style, icon FROM user_shop_items WHERE user_id IN (${uph}) AND slot = 'banner'`, uids);
    const out = {};
    rows.forEach(r => {
      const cat = CATALOG.find(x => x.id === r.item_id);
      const ow = owned.find(x => x.user_id === r.user_id && x.item_id === r.item_id);
      out[r.video_id] = ow ? { ...cat, ...ow } : (cat || null);
    });
    return { data: out, error: null };
  }));

  app.get("/api/shop/equipped", wrap(async req => {
    await ensureTables();
    const uid = String(req.query.userId || "").trim();
    if (!uid) return { data: { avatar: null, profile: null }, error: null };
    const eq = (await run("SELECT avatar_deco, profile_deco FROM user_equipped_decos WHERE user_id = ?", [uid]))[0];
    if (!eq) return { data: { avatar: null, profile: null }, error: null };
    const owned = await run("SELECT item_id, slot, name, is_custom, image_url, color, style, icon FROM user_shop_items WHERE user_id = ?", [uid]);
    const find = id => {
      if (!id) return null;
      const cat = CATALOG.find(x => x.id === id);
      const ow = owned.find(x => x.item_id === id);
      return ow ? { ...cat, ...ow } : (cat || null);
    };
    return { data: { avatar: find(eq.avatar_deco), profile: find(eq.profile_deco) }, error: null };
  }));


  app.get("/api/shop/equipped-batch", wrap(async req => {
    await ensureTables();
    const rawIds = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 100);
    const rawUsers = String(req.query.usernames || "").split(",").map(s => s.replace(/^@+/, "").trim().toLowerCase()).filter(Boolean).slice(0, 100);
    const idSet = new Set(rawIds);
    const unameToId = {};
    if (rawUsers.length) {
      const uph = rawUsers.map(() => "?").join(",");
      const profs = await run(`SELECT id, LOWER(username) AS uname FROM profiles WHERE LOWER(username) IN (${uph})`, rawUsers);
      profs.forEach(p => { if (p.id && p.uname) { idSet.add(p.id); unameToId[p.uname] = p.id; } });
    }
    const uids = [...idSet].slice(0, 100);
    if (!uids.length) return { data: { byId: {}, byUsername: {} }, error: null };
    const ph = uids.map(() => "?").join(",");
    const [eqRows, ownedRows, profRows] = await Promise.all([
      run(`SELECT user_id, avatar_deco, profile_deco FROM user_equipped_decos WHERE user_id IN (${ph})`, uids),
      run(`SELECT user_id, item_id, slot, name, is_custom, image_url, color, style, icon FROM user_shop_items WHERE user_id IN (${ph}) AND slot = 'avatar'`, uids),
      run(`SELECT id, LOWER(username) AS uname FROM profiles WHERE id IN (${ph})`, uids)
    ]);
    const idToUname = {};
    profRows.forEach(p => { if (p.id && p.uname) idToUname[p.id] = p.uname; });
    const byId = {};
    const byUsername = {};
    eqRows.forEach(eq => {
      if (!eq.avatar_deco) return;
      const cat = CATALOG.find(x => x.id === eq.avatar_deco);
      const ow = ownedRows.find(x => x.user_id === eq.user_id && x.item_id === eq.avatar_deco);
      const av = ow ? { ...cat, ...ow } : (cat || null);
      if (!av) return;
      byId[eq.user_id] = av;
      const un = idToUname[eq.user_id];
      if (un) byUsername[un] = av;
    });
    return { data: { byId, byUsername }, error: null };
  }));

  require("./community")({ app, db, run, wrap, uidFrom, HttpError, nowIso, getWallet, catalog: CATALOG });
};
