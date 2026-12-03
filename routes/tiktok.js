const crypto = require("crypto");

module.exports = function mountTiktok({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, safeArr }) {
  const TT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  function extractCookieHeader(res) {
    try {
      const list = typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
      return list.map(c => String(c).split(";")[0].trim()).filter(Boolean).join("; ");
    } catch { return ""; }
  }
  async function fetchTikTokViaDirect(targetUrl) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch(targetUrl, {
        signal: ac.signal,
        redirect: "follow",
        headers: {
          "User-Agent": TT_UA,
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9"
        }
      });
      if (!r.ok) return null;
      const cookie = extractCookieHeader(r);
      const html = await r.text();
      const m = /<script[^>]+id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
      if (!m) return null;
      const parsedJson = JSON.parse(m[1]);
      const item = parsedJson?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
      if (!item || !item.video) return null;
      const playUrl = String(
        item.video.playAddr
        || item.video.downloadAddr
        || item.video.bitrateInfo?.[0]?.PlayAddr?.UrlList?.[0]
        || ""
      ).trim();
      if (!/^https?:\/\//i.test(playUrl)) return null;
      return {
        playUrl,
        rawCaption: String(item.desc || "").trim(),
        authorName: String(item.author?.nickname || "").trim(),
        authorId: String(item.author?.uniqueId || "").trim(),
        headers: {
          "User-Agent": TT_UA,
          "Referer": "https://www.tiktok.com/",
          ...(cookie ? { "Cookie": cookie } : {})
        }
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function fetchTikTokViaTikwm(targetUrl, usePost) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const opts = usePost
        ? {
            method: "POST",
            signal: ac.signal,
            headers: {
              "User-Agent": TT_UA,
              "Content-Type": "application/x-www-form-urlencoded",
              "Referer": "https://www.tikwm.com/",
              "Origin": "https://www.tikwm.com"
            },
            body: `url=${encodeURIComponent(targetUrl)}&hd=1`
          }
        : {
            signal: ac.signal,
            headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" }
          };
      const endpoint = usePost ? "https://www.tikwm.com/api/" : `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}`;
      const r = await fetch(endpoint, opts);
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.code !== 0 || !j.data) return null;
      let playUrl = String(j.data.hdplay || j.data.play || j.data.wmplay || "").trim();
      if (playUrl.startsWith("/")) playUrl = `https://www.tikwm.com${playUrl}`;
      if (!/^https?:\/\//i.test(playUrl)) return null;
      return {
        playUrl,
        rawCaption: String(j.data.title || "").trim(),
        authorName: String(j.data.author?.nickname || "").trim(),
        authorId: String(j.data.author?.unique_id || "").trim(),
        headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" }
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  async function fetchTikTokViaTiklydown(targetUrl) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch(`https://api.tiklydown.eu.org/api/download?url=${encodeURIComponent(targetUrl)}`, {
        signal: ac.signal,
        headers: { "User-Agent": TT_UA }
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.video) return null;
      const playUrl = String(j.video.noWatermark || j.video.watermark || "").trim();
      if (!/^https?:\/\//i.test(playUrl)) return null;
      return {
        playUrl,
        rawCaption: String(j.title || "").trim(),
        authorName: String(j.author?.name || "").trim(),
        authorId: String(j.author?.unique_id || "").trim(),
        headers: { "User-Agent": TT_UA }
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const tiktokImportCache = new Map();
  app.post("/api/videos/import-tiktok", limit(20, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const rawUrl = String(req.body?.url || "").trim();
    let parsed;
    try { parsed = new URL(rawUrl); } catch { throw new HttpError(400, "Enter a valid TikTok video URL."); }
    if (!["http:", "https:"].includes(parsed.protocol) || !/(^|\.)tiktok\.com$/i.test(parsed.hostname)) {
      throw new HttpError(400, "Please enter a valid tiktok.com link.");
    }
    const cleanUrl = `${parsed.origin}${parsed.pathname}`;
    const result = (await fetchTikTokViaDirect(cleanUrl))
      || (await fetchTikTokViaTikwm(cleanUrl, true))
      || (await fetchTikTokViaTikwm(cleanUrl, false))
      || (await fetchTikTokViaTiklydown(cleanUrl));

    if (!result || !result.playUrl) {
      throw new HttpError(400, "Could not fetch that TikTok video. It may be private, region-locked, or temporarily blocked.");
    }
    const rawCaption = result.rawCaption || "";
    const hashtags = [...new Set((rawCaption.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5);
    const cleanTitle = rawCaption.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100)
      || (result.authorName ? `${result.authorName} TikTok` : "TikTok Video");
    const description = rawCaption.slice(0, 300);
    const now = Date.now();
    for (const [k, v] of tiktokImportCache.entries()) {
      if (v.expiresAt <= now) tiktokImportCache.delete(k);
    }
    const importId = crypto.randomUUID();
    tiktokImportCache.set(importId, {
      playUrl: result.playUrl,
      headers: result.headers || { "User-Agent": TT_UA },
      uid,
      expiresAt: now + 5 * 60 * 1000
    });
    return {
      data: { importId, title: cleanTitle, description, hashtags, author: result.authorId || "" },
      error: null
    };
  }));

  app.get("/api/videos/import-tiktok/:id/file", async (req, res) => {
    try {
      const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
      const entry = tiktokImportCache.get(String(req.params.id || ""));
      if (!entry || entry.uid !== uid || entry.expiresAt <= Date.now()) {
        return res.status(404).json({ error: { message: "Import expired. Paste the TikTok link again." } });
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 60000);
      try {
        const vr = await fetch(entry.playUrl, {
          signal: ac.signal,
          redirect: "follow",
          headers: entry.headers || { "User-Agent": TT_UA }
        });
        if (!vr.ok) return res.status(502).json({ error: { message: `Could not download TikTok video (${vr.status}).` } });
        const len = Number(vr.headers.get("content-length") || 0);
        if (len > 100 * 1024 * 1024) return res.status(413).json({ error: { message: "TikTok video exceeds 100 MB limit." } });
        const buf = Buffer.from(await vr.arrayBuffer());
        if (buf.length > 100 * 1024 * 1024) return res.status(413).json({ error: { message: "TikTok video exceeds 100 MB limit." } });
        tiktokImportCache.delete(req.params.id);
        res.setHeader("Content-Type", vr.headers.get("content-type") || "video/mp4");
        res.setHeader("Cache-Control", "no-store");
        res.send(buf);
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      res.status(e instanceof HttpError ? e.status : 500).json({ error: { message: e?.message || "Import failed." } });
    }
  });

  /* ---------- Scheduled TikTok Account Auto-Uploader (5 min min + Night Shutoff) ---------- */
  function isNightQuietHours(startH, endH, tzOffsetMin) {
    const localMs = Date.now() - Number(tzOffsetMin || 0) * 60000;
    const h = new Date(localMs).getUTCHours();
    if (startH === endH) return false;
    if (startH > endH) return h >= startH || h < endH;
    return h >= startH && h < endH;
  }

  function mapTikwmList(list, clean) {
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

  async function fetchTikTokProfileVideos(username) {
    const clean = String(username || "").replace(/^@+/, "").trim();
    if (!clean) return { videos: [], sourceInfo: "empty username" };
    const notes = [];

    try {
      const r = await fetch("https://www.tikwm.com/api/user/posts", {
        method: "POST",
        headers: { "User-Agent": TT_UA, "Content-Type": "application/x-www-form-urlencoded", "Referer": "https://www.tikwm.com/", "Origin": "https://www.tikwm.com" },
        body: `unique_id=${encodeURIComponent(clean)}&count=12&cursor=0`,
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      const mapped = mapTikwmList(j?.data?.videos || j?.data?.aweme_list, clean);
      if (mapped.length) return { videos: mapped, sourceInfo: "tikwm POST" };
      notes.push(`tikwm POST: ${j?.msg || r.status}`);
    } catch (e) { notes.push(`tikwm POST err: ${e.message}`); }

    try {
      const r = await fetch(`https://www.tikwm.com/api/user/posts?unique_id=${encodeURIComponent(clean)}&count=12`, {
        headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" },
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      const mapped = mapTikwmList(j?.data?.videos || j?.data?.aweme_list, clean);
      if (mapped.length) return { videos: mapped, sourceInfo: "tikwm GET" };
      notes.push(`tikwm GET: ${j?.msg || r.status}`);
    } catch (e) { notes.push(`tikwm GET err: ${e.message}`); }

    try {
      const r = await fetch(`https://www.tiktok.com/@${encodeURIComponent(clean)}`, {
        headers: { "User-Agent": TT_UA, "Accept-Language": "en-US,en;q=0.9" },
        signal: AbortSignal.timeout(12000)
      });
      const html = await r.text();
      const ids = new Set();
      for (const m of html.matchAll(/\/video\/(\d{15,22})/g)) ids.add(m[1]);
      for (const m of html.matchAll(/"itemId":"(\d{15,22})"/g)) ids.add(m[1]);
      if (ids.size) {
        const out = [];
        for (const vid of [...ids].slice(0, 5)) {
          const url = `https://www.tiktok.com/@${clean}/video/${vid}`;
          const res = (await fetchTikTokViaTikwm(url, true)) || (await fetchTikTokViaTikwm(url, false)) || (await fetchTikTokViaTiklydown(url));
          if (res?.playUrl) {
            out.push({
              vid,
              title: res.rawCaption.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`,
              description: res.rawCaption.slice(0, 300),
              hashtags: [...new Set((res.rawCaption.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5),
              playUrl: res.playUrl
            });
          }
        }
        if (out.length) return { videos: out, sourceInfo: "tiktok direct scrape" };
      }
      notes.push(`direct scrape: ${r.status} (${ids.size} ids)`);
    } catch (e) { notes.push(`direct err: ${e.message}`); }

    try {
      const r = await fetch(`https://urlebird.com/user/${encodeURIComponent(clean)}/`, {
        headers: { "User-Agent": TT_UA, "Accept-Language": "en-US,en;q=0.9" },
        signal: AbortSignal.timeout(12000)
      });
      const html = await r.text();
      const ids = new Set();
      for (const m of html.matchAll(/\/video\/[^"']*?-(\d{15,22})\//g)) ids.add(m[1]);
      for (const m of html.matchAll(/(\d{18,22})/g)) if (m[1].startsWith("7")) ids.add(m[1]);
      if (ids.size) {
        const out = [];
        for (const vid of [...ids].slice(0, 8)) {
          const url = `https://www.tiktok.com/@${clean}/video/${vid}`;
          const res = (await fetchTikTokViaTiklydown(url)) || (await fetchTikTokViaTikwm(url, true)) || (await fetchTikTokViaTikwm(url, false));
          if (res?.playUrl) {
            out.push({
              vid,
              title: res.rawCaption.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`,
              description: res.rawCaption.slice(0, 300),
              hashtags: [...new Set((res.rawCaption.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5),
              playUrl: res.playUrl
            });
          }
        }
        if (out.length) return { videos: out, sourceInfo: "urlebird+resolve" };
      }
      notes.push(`urlebird: ${r.status} (${ids.size} ids)`);
    } catch (e) { notes.push(`urlebird err: ${e.message}`); }

    try {
      const r = await fetch(`https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(clean)}&count=15`, {
        headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" },
        signal: AbortSignal.timeout(12000)
      });
      const j = await r.json().catch(() => null);
      const raw = (j?.data?.videos || []).filter(v => String(v.author?.unique_id || "").toLowerCase() === clean.toLowerCase());
      const mapped = mapTikwmList(raw, clean);
      if (mapped.length) return { videos: mapped, sourceInfo: "tikwm search" };
      notes.push(`tikwm search: ${raw.length} matches`);
    } catch (e) { notes.push(`tikwm search err: ${e.message}`); }

    return { videos: [], sourceInfo: notes.join(" | ") };
  }

  async function logAutoUpload(scheduleId, userId, username, status, details, videoId = null) {
    try {
      await ensure();
      await db.execute({
        sql: "INSERT INTO tiktok_auto_logs (id, schedule_id, user_id, tiktok_username, status, details, video_id, created_at) VALUES (?,?,?,?,?,?,?,?)",
        args: [crypto.randomUUID(), scheduleId || null, userId, username, status, String(details || "").slice(0, 400), videoId, nowIso()]
      });
    } catch {}
  }

  async function runOneTikTokSchedule(sch) {
    await ensure();
    if (isNightQuietHours(Number(sch.night_start_hour ?? 22), Number(sch.night_end_hour ?? 7), Number(sch.tz_offset_min ?? 300))) {
      const msg = "Paused for night shutoff (10 PM – 7 AM)";
      await db.execute({ sql: "UPDATE tiktok_auto_schedules SET last_status = ?, last_run_at = ? WHERE id = ?", args: [msg, nowIso(), sch.id] });
      await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, "night_pause", msg);
      return { skippedNight: true };
    }
    let { videos, sourceInfo } = await fetchTikTokProfileVideos(sch.tiktok_username);
    const cached = safeArr(sch.cached_videos);
    if (!videos.length && cached.length) {
      videos = cached;
      sourceInfo = "browser cache";
    }
    const posted = safeArr(sch.posted_urls);
    const nextVid = videos.find(v => !posted.includes(v.vid)) || cached.find(v => !posted.includes(v.vid));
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

  setInterval(async () => {
    try {
      await ensure();
      const rows = await run("SELECT * FROM tiktok_auto_schedules WHERE enabled = 1");
      const now = Date.now();
      for (const sch of rows) {
        const minMs = Math.max(5, Number(sch.interval_minutes || 10)) * 60000;
        const lastMs = sch.last_run_at ? Date.parse(sch.last_run_at) : 0;
        if (now - lastMs >= minMs) await runOneTikTokSchedule(sch).catch(() => {});
      }
    } catch {}
  }, 60000);

  app.get("/api/tiktok-schedules", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const rows = await run("SELECT * FROM tiktok_auto_schedules WHERE user_id = ? ORDER BY created_at DESC", [uid]);
    return { data: rows, error: null };
  }));

  app.post("/api/tiktok-schedules", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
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
    await ensure();
    await db.execute({ sql: "UPDATE tiktok_auto_schedules SET enabled = CASE WHEN enabled = 1 THEN 0 ELSE 1 END WHERE id = ? AND user_id = ?", args: [String(req.params.id || ""), uid] });
    return { data: true, error: null };
  }));

  app.post("/api/tiktok-schedules/:id/seed", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const id = String(req.params.id || "");
    const sch = (await run("SELECT id FROM tiktok_auto_schedules WHERE id = ? AND user_id = ?", [id, uid]))[0];
    if (!sch) throw new HttpError(404, "Schedule not found");
    const rawList = Array.isArray(req.body?.videos) ? req.body.videos : [];
    const cleanList = rawList.slice(0, 40).map(v => ({
      vid: String(v.vid || "").slice(0, 40),
      title: String(v.title || "TikTok Video").slice(0, 100),
      description: String(v.description || "").slice(0, 300),
      hashtags: Array.isArray(v.hashtags) ? v.hashtags.slice(0, 5) : ["#tiktok", "#webtok"],
      playUrl: String(v.playUrl || "").slice(0, 1000)
    })).filter(v => v.vid && /^https?:\/\//i.test(v.playUrl));
    if (cleanList.length) {
      await db.execute({
        sql: "UPDATE tiktok_auto_schedules SET cached_videos = ?, last_status = ? WHERE id = ? AND user_id = ?",
        args: [JSON.stringify(cleanList), `Loaded ${cleanList.length} videos from @${req.body?.username || "creator"}`, id, uid]
      });
    }
    return { data: { seeded: cleanList.length }, error: null };
  }));

  app.post("/api/tiktok-schedules/:id/run", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const sch = (await run("SELECT * FROM tiktok_auto_schedules WHERE id = ? AND user_id = ?", [String(req.params.id || ""), uid]))[0];
    if (!sch) throw new HttpError(404, "Schedule not found");
    return { data: await runOneTikTokSchedule(sch), error: null };
  }));

  app.delete("/api/tiktok-schedules/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    await db.execute({ sql: "DELETE FROM tiktok_auto_schedules WHERE id = ? AND user_id = ?", args: [String(req.params.id || ""), uid] });
    return { data: true, error: null };
  }));


  /* ---------- Grab Stickers from TikTok Comments ---------- */
  function collectUrlsFromObj(val, out) {
    if (!val) return;
    if (typeof val === "string") {
      const s = val.trim();
      if (/^https?:\/\//i.test(s) && !out.includes(s)) out.push(s);
      return;
    }
    if (Array.isArray(val)) {
      for (const x of val) collectUrlsFromObj(x, out);
      return;
    }
    if (typeof val === "object") {
      if (Array.isArray(val.url_list) && val.url_list.length) {
        collectUrlsFromObj(val.url_list[0], out);
        return;
      }
      for (const k of ["animate_url", "static_url", "origin_url", "medium_url", "crop_url", "thumbnail_url", "url", "image_url", "sticker_url"]) {
        if (val[k]) collectUrlsFromObj(val[k], out);
      }
    }
  }

  function extractCommentStickerUrls(c) {
    const out = [];
    if (!c || typeof c !== "object") return out;
    collectUrlsFromObj(c.sticker, out);
    collectUrlsFromObj(c.comment_sticker, out);
    collectUrlsFromObj(c.stickers, out);
    collectUrlsFromObj(c.image_list, out);
    return out;
  }

  async function mirrorStickerToR2(imgUrl, uid) {
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
      return imgUrl;
    }
    try {
      const r = await fetch(imgUrl, {
        headers: { "User-Agent": TT_UA, "Referer": "https://www.tiktok.com/" },
        signal: AbortSignal.timeout(10000)
      });
      if (!r.ok) return imgUrl;
      const ct = (r.headers.get("content-type") || "image/webp").split(";")[0].trim().toLowerCase();
      if (!/^image\/(png|webp|jpeg|jpg|gif)$/.test(ct)) return imgUrl;
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length || buf.length > 3 * 1024 * 1024) return imgUrl;
      const ext = ct.includes("png") ? "png" : ct.includes("gif") ? "gif" : ct.includes("jpeg") || ct.includes("jpg") ? "jpg" : "webp";
      const key = `avatars/${uid}/tt-stk-${crypto.randomUUID()}.${ext}`;
      const S3 = require("@aws-sdk/client-s3");
      const s3 = new S3.S3Client({
        region: "auto",
        endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
      });
      await s3.send(new S3.PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: buf, ContentType: ct }));
      return `${R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
    } catch {
      return imgUrl;
    }
  }

  app.post("/api/stickers/grab-tiktok", limit(10, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const rawUrl = String(req.body?.url || "").trim();
    const maxStickers = Math.max(1, Math.min(50, Math.floor(Number(req.body?.maxStickers || 10))));
    let parsed;
    try { parsed = new URL(rawUrl); } catch { throw new HttpError(400, "Enter a valid TikTok video URL."); }
    if (!["http:", "https:"].includes(parsed.protocol) || !/(^|\.)tiktok\.com$/i.test(parsed.hostname)) {
      throw new HttpError(400, "Please enter a valid tiktok.com link.");
    }

    const log = [];
    let cleanUrl = `${parsed.origin}${parsed.pathname}`;
    log.push(`Resolving TikTok URL: ${cleanUrl}`);

    if (!/\/(video|photo)\/\d{15,22}/.test(cleanUrl)) {
      try {
        const rr = await fetch(rawUrl, { method: "GET", redirect: "follow", headers: { "User-Agent": TT_UA }, signal: AbortSignal.timeout(10000) });
        if (rr.url && /tiktok\.com/i.test(rr.url)) {
          const rp = new URL(rr.url);
          cleanUrl = `${rp.origin}${rp.pathname}`;
          log.push(`Resolved short link to: ${cleanUrl}`);
        }
      } catch {}
    }

    let videoId = (cleanUrl.match(/\/(?:video|photo)\/(\d{15,22})/) || [])[1] || "";
    const found = [];
    const seenUrls = new Set();
    let commentsScanned = 0;

    // 1) Try tikwm comment list (paginated up to 4 pages)
    let cursor = 0;
    for (let page = 0; page < 4 && found.length < maxStickers; page++) {
      try {
        log.push(`Fetching comments page ${page + 1} via tikwm...`);
        const r = await fetch(`https://www.tikwm.com/api/comment/list?url=${encodeURIComponent(cleanUrl)}&count=50&cursor=${cursor}`, {
          headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" },
          signal: AbortSignal.timeout(12000)
        });
        const j = await r.json().catch(() => null);
        const list = Array.isArray(j?.data?.comments) ? j.data.comments : (Array.isArray(j?.data) ? j.data : []);
        if (!list.length) {
          log.push(page === 0 ? `tikwm returned 0 comments (${j?.msg || r.status}).` : "No more comments.");
          break;
        }
        commentsScanned += list.length;
        for (const c of list) {
          const urls = extractCommentStickerUrls(c);
          for (const u of urls) {
            if (!seenUrls.has(u) && found.length < maxStickers) {
              seenUrls.add(u);
              const author = String(c?.user?.unique_id || c?.user?.nickname || "tiktok").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 18) || "tiktok";
              found.push({ url: u, name: `${author} sticker` });
            }
          }
        }
        log.push(`Scanned ${list.length} comments on page ${page + 1} (found ${found.length} sticker${found.length === 1 ? "" : "s"} so far).`);
        if (!j?.data?.hasMore || !j?.data?.cursor) break;
        cursor = j.data.cursor;
      } catch (e) {
        log.push(`tikwm comment error: ${e.message}`);
        break;
      }
    }

    // 2) Fallback: TikTok web comment API if we have a videoId and found 0 stickers
    if (!found.length && videoId) {
      try {
        log.push(`Trying TikTok direct comment API for video ${videoId}...`);
        const r = await fetch(`https://www.tiktok.com/api/comment/list/?aid=1988&aweme_id=${encodeURIComponent(videoId)}&count=50&cursor=0`, {
          headers: { "User-Agent": TT_UA, "Referer": "https://www.tiktok.com/" },
          signal: AbortSignal.timeout(12000)
        });
        const j = await r.json().catch(() => null);
        const list = Array.isArray(j?.comments) ? j.comments : [];
        commentsScanned += list.length;
        for (const c of list) {
          const urls = extractCommentStickerUrls(c);
          for (const u of urls) {
            if (!seenUrls.has(u) && found.length < maxStickers) {
              seenUrls.add(u);
              const author = String(c?.user?.unique_id || c?.user?.nickname || "tiktok").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 18) || "tiktok";
              found.push({ url: u, name: `${author} sticker` });
            }
          }
        }
        log.push(`Direct API scanned ${list.length} comments (found ${found.length} sticker${found.length === 1 ? "" : "s"}).`);
      } catch (e) {
        log.push(`TikTok direct comment API error: ${e.message}`);
      }
    }

    if (!found.length) {
      log.push("No stickers or image comments were found on this TikTok video.");
      return { data: { added: [], foundCount: 0, commentsScanned, log }, error: null };
    }

    const added = [];
    for (let i = 0; i < found.length; i++) {
      const item = found[i];
      log.push(`Processing sticker ${i + 1}/${found.length}...`);
      if (app.locals.checkMediaSafety) {
        const chk = await app.locals.checkMediaSafety({ text: item.name, imageUrl: item.url });
        if (!chk.safe) {
          log.push(`Skipped sticker ${i + 1} (blocked by safety filter: ${chk.reason || "unsafe"})`);
          continue;
        }
      }
      const finalUrl = await mirrorStickerToR2(item.url, uid);
      const id = crypto.randomUUID(), ts = nowIso();
      await db.execute({
        sql: "INSERT INTO user_stickers (id, user_id, name, url, created_at) VALUES (?,?,?,?,?)",
        args: [id, uid, item.name.slice(0, 30), finalUrl, ts]
      });
      added.push({ id, user_id: uid, name: item.name.slice(0, 30), url: finalUrl, custom: true, created_at: ts });
      log.push(`Saved sticker ${i + 1}: ${item.name}`);
    }

    log.push(`Done! Added ${added.length} sticker${added.length === 1 ? "" : "s"} to your sticker section.`);
    return { data: { added, foundCount: found.length, commentsScanned, log }, error: null };
  }));

  app.get("/api/admin/tiktok-logs", wrap(async req => {
    needAdmin(req);
    await ensure();
    const [logs, schedules] = await Promise.all([
      run("SELECT l.*, p.username AS owner_username FROM tiktok_auto_logs l LEFT JOIN profiles p ON p.id = l.user_id ORDER BY l.created_at DESC LIMIT 60"),
      run("SELECT s.*, p.username AS owner_username FROM tiktok_auto_schedules s LEFT JOIN profiles p ON p.id = s.user_id ORDER BY s.created_at DESC")
    ]);
    return { data: { logs, schedules }, error: null };
  }));
};
