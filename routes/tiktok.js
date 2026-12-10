const crypto = require("crypto");
const { isGDriveEnabled, uploadToGDrive } = require("./gdrive-storage");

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
  function pickBestImageUrl(urlList) {
    const arr = (Array.isArray(urlList) ? urlList : [urlList])
      .map(u => String(u || "").trim())
      .filter(u => /^https?:\/\//i.test(u));
    if (!arr.length) return "";
    // Prefer browser-renderable formats (jpeg/png/webp) over .heic
    return arr.find(u => !/\.heic(\?|$)/i.test(u)) || arr[0];
  }

  function findItemStructInScope(parsedJson) {
    const scope = parsedJson?.__DEFAULT_SCOPE__;
    if (scope && typeof scope === "object") {
      for (const k of ["webapp.video-detail", "webapp.photo-detail", "webapp.reflow.video.detail"]) {
        const st = scope[k]?.itemInfo?.itemStruct;
        if (st && typeof st === "object") return st;
      }
      for (const v of Object.values(scope)) {
        const st = v?.itemInfo?.itemStruct;
        if (st && typeof st === "object") return st;
      }
    }
    const items = parsedJson?.ItemModule;
    if (items && typeof items === "object") {
      const first = Object.values(items)[0];
      if (first && typeof first === "object") return first;
    }
    return null;
  }

  async function resolveTikTokUrl(rawUrl) {
    try {
      const p = new URL(rawUrl);
      const isShort = /^(vm|vt|m)\.tiktok\.com$/i.test(p.hostname) || /^\/t\//i.test(p.pathname);
      if (!isShort) return `${p.origin}${p.pathname}`;
      const r = await fetch(rawUrl, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": TT_UA, "Accept-Language": "en-US,en;q=0.9" },
        signal: AbortSignal.timeout(10000)
      });
      if (r.url && /(^|\.)tiktok\.com$/i.test(new URL(r.url).hostname)) {
        const fp = new URL(r.url);
        return `${fp.origin}${fp.pathname}`;
      }
    } catch {}
    try {
      const p = new URL(rawUrl);
      return `${p.origin}${p.pathname}`;
    } catch {
      return rawUrl;
    }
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
      const m = /<script[^>]+id=["'](?:__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE)["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
      if (!m) return null;
      const parsedJson = JSON.parse(m[1]);
      const item = findItemStructInScope(parsedJson);
      if (!item) return null;
      const baseHeaders = {
        "User-Agent": TT_UA,
        "Referer": "https://www.tiktok.com/",
        ...(cookie ? { "Cookie": cookie } : {})
      };
      const rawImages = Array.isArray(item.imagePost?.images)
        ? item.imagePost.images
        : (Array.isArray(item.image_post_info?.images) ? item.image_post_info.images : []);
      const images = rawImages
        .map(im => pickBestImageUrl(im?.imageURL?.urlList || im?.displayImage?.urlList || im?.display_image?.url_list || im?.url))
        .filter(Boolean)
        .slice(0, 35);
      if (images.length) {
        const audioUrl = String(item.music?.playUrl || item.music?.play_url?.url_list?.[0] || "").trim();
        return {
          mediaType: "photo",
          images,
          audioUrl: /^https?:\/\//i.test(audioUrl) ? audioUrl : "",
          audioTitle: String(item.music?.title || "").trim(),
          audioAuthor: String(item.music?.authorName || item.music?.author || "").trim(),
          rawCaption: String(item.desc || "").trim(),
          authorName: String(item.author?.nickname || "").trim(),
          authorId: String(item.author?.uniqueId || item.author?.unique_id || "").trim(),
          headers: baseHeaders
        };
      }
      if (!item.video) return null;
      const playUrl = String(
        item.video.playAddr
        || item.video.downloadAddr
        || item.video.bitrateInfo?.[0]?.PlayAddr?.UrlList?.[0]
        || ""
      ).trim();
      if (!/^https?:\/\//i.test(playUrl)) return null;
      return {
        mediaType: "video",
        playUrl,
        rawCaption: String(item.desc || "").trim(),
        authorName: String(item.author?.nickname || "").trim(),
        authorId: String(item.author?.uniqueId || "").trim(),
        headers: baseHeaders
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
              "Accept": "application/json, text/javascript, */*; q=0.01",
              "X-Requested-With": "XMLHttpRequest",
              "Referer": "https://www.tikwm.com/",
              "Origin": "https://www.tikwm.com"
            },
            body: `url=${encodeURIComponent(targetUrl)}&hd=1`
          }
        : {
            signal: ac.signal,
            headers: {
              "User-Agent": TT_UA,
              "Accept": "application/json, text/javascript, */*; q=0.01",
              "Referer": "https://www.tikwm.com/"
            }
          };
      const endpoint = usePost ? "https://www.tikwm.com/api/" : `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}&hd=1`;
      let r = await fetch(endpoint, opts);
      let j = await r.json().catch(() => null);
      if (j && j.code === -1 && /limit/i.test(String(j.msg || ""))) {
        await new Promise(res => setTimeout(res, 1200));
        r = await fetch(endpoint, opts);
        j = await r.json().catch(() => null);
      }
      if (!r.ok || !j || j.code !== 0 || !j.data) return null;
      const normTikwmUrl = u => {
        if (u && typeof u === "object") u = u.url || u.imageURL?.urlList?.[0] || u.display_image?.url_list?.[0] || "";
        const s = String(u || "").trim();
        return s.startsWith("/") ? `https://www.tikwm.com${s}` : s;
      };
      const rawImgs = Array.isArray(j.data.images)
        ? j.data.images
        : (Array.isArray(j.data.image_post_info?.images) ? j.data.image_post_info.images : []);
      const images = rawImgs.map(normTikwmUrl).filter(u => /^https?:\/\//i.test(u)).slice(0, 35);
      if (images.length) {
        const audioUrl = normTikwmUrl(j.data.music || j.data.music_info?.play || j.data.play || "");
        return {
          mediaType: "photo",
          images,
          audioUrl: /^https?:\/\//i.test(audioUrl) ? audioUrl : "",
          audioTitle: String(j.data.music_info?.title || "").trim(),
          audioAuthor: String(j.data.music_info?.author || "").trim(),
          rawCaption: String(j.data.title || "").trim(),
          authorName: String(j.data.author?.nickname || "").trim(),
          authorId: String(j.data.author?.unique_id || "").trim(),
          headers: { "User-Agent": TT_UA, "Referer": "https://www.tikwm.com/" }
        };
      }
      const playUrl = normTikwmUrl(j.data.hdplay || j.data.play || j.data.wmplay || "");
      if (!/^https?:\/\//i.test(playUrl)) return null;
      return {
        mediaType: "video",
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
      if (!r.ok || !j) return null;
      const rawImgs = Array.isArray(j.images) ? j.images : [];
      const images = rawImgs
        .map(x => String(typeof x === "string" ? x : (x?.url || "")).trim())
        .filter(u => /^https?:\/\//i.test(u))
        .slice(0, 35);
      if (images.length) {
        const audioUrl = String(j.music?.play_url || j.music?.play || "").trim();
        return {
          mediaType: "photo",
          images,
          audioUrl: /^https?:\/\//i.test(audioUrl) ? audioUrl : "",
          audioTitle: String(j.music?.title || "").trim(),
          audioAuthor: String(j.music?.author || "").trim(),
          rawCaption: String(j.title || "").trim(),
          authorName: String(j.author?.name || "").trim(),
          authorId: String(j.author?.unique_id || "").trim(),
          headers: { "User-Agent": TT_UA }
        };
      }
      if (!j.video) return null;
      const playUrl = String(j.video.noWatermark || j.video.watermark || "").trim();
      if (!/^https?:\/\//i.test(playUrl)) return null;
      return {
        mediaType: "video",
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
    const cleanUrl = await resolveTikTokUrl(rawUrl);
    const altUrl = /\/photo\/(\d+)/i.test(cleanUrl)
      ? cleanUrl.replace(/\/photo\//i, "/video/")
      : (/\/video\/(\d+)/i.test(cleanUrl) ? cleanUrl.replace(/\/video\//i, "/photo/") : null);

    let result = (await fetchTikTokViaDirect(cleanUrl))
      || (await fetchTikTokViaTikwm(cleanUrl, true));
    if (!result && altUrl) {
      result = await fetchTikTokViaDirect(altUrl);
    }
    if (!result) {
      await new Promise(res => setTimeout(res, 1100));
      result = (await fetchTikTokViaTikwm(altUrl || cleanUrl, false))
        || (await fetchTikTokViaTiklydown(cleanUrl));
    }

    const isPhoto = result?.mediaType === "photo" && Array.isArray(result.images) && result.images.length > 0;
    if (!result || (!isPhoto && !result.playUrl)) {
      console.warn("[tiktok-import] Could not fetch:", rawUrl, "-> resolved:", cleanUrl);
      throw new HttpError(400, "Could not fetch that TikTok post. It may be private, region-locked, or temporarily blocked.");
    }
    const rawCaption = result.rawCaption || "";
    const hashtags = [...new Set((rawCaption.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5);
    const cleanTitle = rawCaption.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100)
      || (result.authorName ? `${result.authorName} TikTok` : (isPhoto ? "TikTok Photo Post" : "TikTok Video"));
    const description = rawCaption.slice(0, 300);
    const now = Date.now();
    for (const [k, v] of tiktokImportCache.entries()) {
      if (v.expiresAt <= now) tiktokImportCache.delete(k);
    }
    const importId = crypto.randomUUID();
    tiktokImportCache.set(importId, {
      mediaType: isPhoto ? "photo" : "video",
      playUrl: result.playUrl || "",
      images: isPhoto ? result.images : [],
      audioUrl: result.audioUrl || "",
      headers: result.headers || { "User-Agent": TT_UA },
      uid,
      expiresAt: now + 5 * 60 * 1000
    });
    return {
      data: {
        importId,
        mediaType: isPhoto ? "photo" : "video",
        imageCount: isPhoto ? result.images.length : 0,
        hasAudio: !!(isPhoto && result.audioUrl),
        audioTitle: result.audioTitle || "",
        audioAuthor: result.audioAuthor || "",
        title: cleanTitle,
        description,
        hashtags,
        author: result.authorId || ""
      },
      error: null
    };
  }));

  function extractYouTubeId(rawUrl) {
    let parsed;
    try { parsed = new URL(rawUrl); } catch { return null; }
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const host = parsed.hostname.toLowerCase();
    if (!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)) return null;
    let id = "";
    let isShort = false;
    if (host.includes("youtu.be")) {
      id = parsed.pathname.replace(/^\/+/, "").split("/")[0];
    } else if (/^\/shorts\/([A-Za-z0-9_-]{11})/i.test(parsed.pathname)) {
      id = RegExp.$1;
      isShort = true;
    } else if (/^\/(?:embed|live|v)\/([A-Za-z0-9_-]{11})/i.test(parsed.pathname)) {
      id = RegExp.$1;
    } else {
      id = parsed.searchParams.get("v") || "";
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? { id, isShort } : null;
  }

  async function fetchYouTubeViaYtDlp(videoId) {
    const { execFile } = require("child_process");
    return new Promise(resolve => {
      const url = `https://www.youtube.com/watch?v=${videoId}`;
      execFile("yt-dlp", [
        "--no-playlist", "--no-warnings", "-J",
        "-f", "best[ext=mp4][vcodec!=none][acodec!=none][height<=1080]/best[ext=mp4]/best",
        url
      ], { timeout: 22000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        if (err || !stdout) return resolve(null);
        try {
          const info = JSON.parse(stdout);
          const playUrl = info.url || (Array.isArray(info.requested_formats) && info.requested_formats[0]?.url) || "";
          if (!playUrl) return resolve(null);
          const w = Number(info.width || 0), h = Number(info.height || 0);
          resolve({
            playUrl,
            headers: info.http_headers || { "User-Agent": "Mozilla/5.0", "Referer": "https://www.youtube.com/" },
            title: String(info.title || "").trim(),
            description: String(info.description || "").trim(),
            author: String(info.uploader || info.channel || "").trim(),
            isShort: h > w && h > 0
          });
        } catch { resolve(null); }
      });
    });
  }

  async function fetchYouTubePlayer(videoId) {
    // 1. Try local yt-dlp first if installed on the host (most reliable for YouTube)
    const ytdlpRes = await fetchYouTubeViaYtDlp(videoId);
    if (ytdlpRes?.playUrl) return ytdlpRes;

    // 2. Try YouTube InnerTube player clients
    const clients = [
      {
        name: "ANDROID_VR",
        body: { context: { client: { clientName: "ANDROID_VR", clientVersion: "1.60.19", deviceMake: "Oculus", deviceModel: "Quest 3", osName: "Android", osVersion: "12L", androidSdkVersion: 32, hl: "en", gl: "US" } }, videoId },
        ua: "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
      },
      {
        name: "IOS",
        body: { context: { client: { clientName: "IOS", clientVersion: "20.10.4", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.2.22D82", hl: "en", gl: "US" } }, videoId },
        ua: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
      },
      {
        name: "ANDROID",
        body: { context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, hl: "en", gl: "US" } }, videoId },
        ua: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip"
      },
      {
        name: "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
        body: {
          context: {
            client: { clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER", clientVersion: "2.0", hl: "en", gl: "US" },
            thirdParty: { embedUrl: "https://www.youtube.com/" }
          },
          videoId
        },
        ua: "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version"
      }
    ];
    for (const c of clients) {
      try {
        const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": c.ua, "Origin": "https://www.youtube.com" },
          body: JSON.stringify(c.body),
          signal: AbortSignal.timeout(12000)
        });
        if (!r.ok) continue;
        const j = await r.json().catch(() => null);
        const formats = Array.isArray(j?.streamingData?.formats) ? j.streamingData.formats : [];
        const mp4 = formats
          .filter(f => f.url && /video\/mp4/i.test(f.mimeType || ""))
          .sort((a, b) => (Number(b.height || 0) - Number(a.height || 0)))[0]
          || formats.find(f => f.url);
        if (mp4?.url) {
          const vd = j.videoDetails || {};
          return {
            playUrl: mp4.url,
            headers: { "User-Agent": c.ua, "Referer": "https://www.youtube.com/" },
            title: String(vd.title || "").trim(),
            description: String(vd.shortDescription || "").trim(),
            author: String(vd.author || "").trim(),
            isShort: Number(mp4.height || 0) > Number(mp4.width || 0)
          };
        }
      } catch {}
    }

    // 3. Fallback to public Piped API instances
    const pipedHosts = ["https://pipedapi.kavin.rocks", "https://pipedapi.adminforge.de"];
    for (const host of pipedHosts) {
      try {
        const r = await fetch(`${host}/streams/${encodeURIComponent(videoId)}`, {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(10000)
        });
        if (!r.ok) continue;
        const j = await r.json().catch(() => null);
        const streams = Array.isArray(j?.videoStreams) ? j.videoStreams : [];
        const mp4 = streams
          .filter(s => s.url && !s.videoOnly && /mp4/i.test(s.mimeType || s.format || ""))
          .sort((a, b) => (parseInt(b.quality, 10) || 0) - (parseInt(a.quality, 10) || 0))[0];
        if (mp4?.url) {
          return {
            playUrl: mp4.url,
            headers: { "User-Agent": "Mozilla/5.0" },
            title: String(j.title || "").trim(),
            description: String(j.description || "").replace(/<[^>]+>/g, " ").trim(),
            author: String(j.uploader || "").trim(),
            isShort: Number(mp4.height || 0) > Number(mp4.width || 0)
          };
        }
      } catch {}
    }
    return null;
  }

  app.post("/api/videos/import-youtube", limit(20, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const rawUrl = String(req.body?.url || "").trim();
    const yt = extractYouTubeId(rawUrl);
    if (!yt) throw new HttpError(400, "Please enter a valid YouTube video or YouTube Shorts link.");
    const result = await fetchYouTubePlayer(yt.id);
    if (!result || !result.playUrl) {
      throw new HttpError(400, "Could not fetch that YouTube video. It may be private, age-restricted, or temporarily blocked.");
    }
    const rawCaption = `${result.title} ${result.description}`.trim();
    const hashtags = [...new Set((rawCaption.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5);
    if (!hashtags.length) hashtags.push(yt.isShort ? "#shorts" : "#youtube", "#webtok");
    const cleanTitle = result.title.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100)
      || (yt.isShort ? "YouTube Short" : "YouTube Video");
    const description = result.description.slice(0, 300);
    const now = Date.now();
    for (const [k, v] of tiktokImportCache.entries()) {
      if (v.expiresAt <= now) tiktokImportCache.delete(k);
    }
    const importId = crypto.randomUUID();
    tiktokImportCache.set(importId, {
      playUrl: result.playUrl,
      headers: result.headers,
      isYouTube: true,
      uid,
      expiresAt: now + 5 * 60 * 1000
    });
    return {
      data: {
        importId,
        title: cleanTitle,
        description,
        hashtags,
        author: result.author || "",
        orientation: (yt.isShort || result.isShort) ? "portrait" : "landscape"
      },
      error: null
    };
  }));

  async function downloadMediaBuffer(url, headers, isYouTube, signal) {
    const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB limit
    const baseHeaders = { ...(headers || { "User-Agent": TT_UA }) };

    // YouTube throttles/cuts un-ranged requests; fetch in 2 MB Range chunks just like YouTube's player
    if (isYouTube || /googlevideo\.com/i.test(url)) {
      const CHUNK = 2 * 1024 * 1024;
      const parts = [];
      let offset = 0;
      let total = null;
      let contentType = "video/mp4";
      while (offset < MAX_BYTES) {
        const end = total !== null ? Math.min(offset + CHUNK - 1, total - 1) : offset + CHUNK - 1;
        if (total !== null && offset >= total) break;
        const r = await fetch(url, {
          signal,
          redirect: "follow",
          headers: { ...baseHeaders, Range: `bytes=${offset}-${end}` }
        });
        if (r.status === 416) break;
        if (!r.ok && r.status !== 206) {
          if (parts.length > 0) break;
          throw new HttpError(502, `Could not download video (${r.status}).`);
        }
        if (offset === 0 && r.headers.get("content-type")) {
          contentType = r.headers.get("content-type");
        }
        const cr = r.headers.get("content-range") || "";
        const cm = /\/(\d+)$/.exec(cr);
        if (cm) {
          total = Number(cm[1]);
          if (total > MAX_BYTES) throw new HttpError(413, "Video exceeds 1 GB limit.");
        }
        const ab = await r.arrayBuffer();
        const chunkBuf = Buffer.from(ab);
        if (!chunkBuf.length) break;
        parts.push(chunkBuf);
        offset += chunkBuf.length;
        // If server ignored Range and returned full 200 response, stop after first read
        if (r.status === 200) break;
        if (total !== null && offset >= total) break;
      }
      const full = Buffer.concat(parts);
      if (!full.length) throw new HttpError(502, "Downloaded video was empty.");
      if (full.length > MAX_BYTES) throw new HttpError(413, "Video exceeds 1 GB limit.");
      return { buf: full, contentType };
    }

    const vr = await fetch(url, { signal, redirect: "follow", headers: baseHeaders });
    if (!vr.ok) throw new HttpError(502, `Could not download video (${vr.status}).`);
    const len = Number(vr.headers.get("content-length") || 0);
    if (len > MAX_BYTES) throw new HttpError(413, "Video exceeds 1 GB limit.");
    const parts = [];
    let received = 0;
    const reader = vr.body?.getReader ? vr.body.getReader() : null;
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength) {
            received += value.byteLength;
            if (received > MAX_BYTES) throw new HttpError(413, "Video exceeds 1 GB limit.");
            parts.push(Buffer.from(value));
          }
        }
      } catch (err) {
        if (err instanceof HttpError) throw err;
        if (!parts.length) throw err;
      }
    } else {
      parts.push(Buffer.from(await vr.arrayBuffer()));
    }
    const buf = Buffer.concat(parts);
    if (!buf.length) throw new HttpError(502, "Downloaded video was empty.");
    return { buf, contentType: vr.headers.get("content-type") || "video/mp4" };
  }

  app.get("/api/videos/import-tiktok/:id/file", async (req, res) => {
    try {
      const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
      const entry = tiktokImportCache.get(String(req.params.id || ""));
      if (!entry || entry.uid !== uid || entry.expiresAt <= Date.now()) {
        return res.status(404).json({ error: { message: "Import expired. Paste the link again." } });
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 120000);
      try {
        const { buf, contentType } = await downloadMediaBuffer(entry.playUrl, entry.headers, !!entry.isYouTube, ac.signal);
        tiktokImportCache.delete(req.params.id);
        res.setHeader("Content-Type", contentType || "video/mp4");
        res.setHeader("Cache-Control", "no-store");
        res.send(buf);
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      res.status(e instanceof HttpError ? e.status : 500).json({ error: { message: e?.message || "Import failed." } });
    }
  });

  app.get("/api/videos/import-tiktok/:id/photo/:idx", async (req, res) => {
    try {
      const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
      const entry = tiktokImportCache.get(String(req.params.id || ""));
      if (!entry || entry.uid !== uid || entry.expiresAt <= Date.now()) {
        return res.status(404).json({ error: { message: "Import expired. Paste the TikTok link again." } });
      }
      const idx = parseInt(req.params.idx, 10);
      const imgUrl = Array.isArray(entry.images) ? entry.images[idx] : null;
      if (!imgUrl) return res.status(404).json({ error: { message: "Photo index not found." } });
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 30000);
      try {
        const ir = await fetch(imgUrl, { signal: ac.signal, redirect: "follow", headers: entry.headers || { "User-Agent": TT_UA } });
        if (!ir.ok) return res.status(502).json({ error: { message: `Could not download TikTok photo (${ir.status}).` } });
        const buf = Buffer.from(await ir.arrayBuffer());
        if (buf.length > 25 * 1024 * 1024) return res.status(413).json({ error: { message: "Photo exceeds 25 MB limit." } });
        res.setHeader("Content-Type", ir.headers.get("content-type") || "image/jpeg");
        res.setHeader("Cache-Control", "no-store");
        res.send(buf);
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      res.status(e instanceof HttpError ? e.status : 500).json({ error: { message: e?.message || "Photo import failed." } });
    }
  });

  app.get("/api/videos/import-tiktok/:id/audio", async (req, res) => {
    try {
      const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
      const entry = tiktokImportCache.get(String(req.params.id || ""));
      if (!entry || entry.uid !== uid || entry.expiresAt <= Date.now()) {
        return res.status(404).json({ error: { message: "Import expired. Paste the TikTok link again." } });
      }
      if (!entry.audioUrl) return res.status(404).json({ error: { message: "No sound found for this TikTok post." } });
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 30000);
      try {
        const ar = await fetch(entry.audioUrl, { signal: ac.signal, redirect: "follow", headers: entry.headers || { "User-Agent": TT_UA } });
        if (!ar.ok) return res.status(502).json({ error: { message: `Could not download TikTok sound (${ar.status}).` } });
        const buf = Buffer.from(await ar.arrayBuffer());
        if (buf.length > 25 * 1024 * 1024) return res.status(413).json({ error: { message: "Sound exceeds 25 MB limit." } });
        res.setHeader("Content-Type", ar.headers.get("content-type") || "audio/mpeg");
        res.setHeader("Cache-Control", "no-store");
        res.send(buf);
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      res.status(e instanceof HttpError ? e.status : 500).json({ error: { message: e?.message || "Sound import failed." } });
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
    const normU = u => { const s = String(u || "").trim(); return s.startsWith("/") ? "https://www.tikwm.com" + s : s; };
    return (Array.isArray(list) ? list : []).map(v => {
      const images = (Array.isArray(v.images) ? v.images : []).map(normU).filter(u => /^https?:\/\//i.test(u)).slice(0, 35);
      const isPhoto = images.length > 0;
      const play = normU(v.play || v.hdplay || v.wmplay || "");
      const audioUrl = isPhoto ? normU(v.music || v.music_info?.play || v.play || "") : "";
      const rawTitle = String(v.title || v.desc || "").trim();
      return {
        vid: String(v.video_id || v.aweme_id || v.id || ""),
        mediaType: isPhoto ? "photo" : "video",
        images,
        audioUrl: /^https?:\/\//i.test(audioUrl) ? audioUrl : "",
        audioTitle: String(v.music_info?.title || "").trim(),
        audioAuthor: String(v.music_info?.author || "").trim(),
        title: rawTitle.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`,
        description: rawTitle.slice(0, 300),
        hashtags: [...new Set((rawTitle.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5),
        playUrl: isPhoto ? images[0] : play
      };
    }).filter(x => x.vid && /^https?:\/\//i.test(x.playUrl));
  }

  async function fetchTikTokProfileViaYtDlp(clean, maxCount = 12) {
    const { execFile } = require("child_process");
    return new Promise(resolve => {
      const url = `https://www.tiktok.com/@${clean}`;
      execFile("yt-dlp", [
        "--no-warnings", "--ignore-errors", "--dump-json",
        "--playlist-end", String(Math.max(1, Math.min(20, maxCount))),
        url
      ], { timeout: 35000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
        if (!stdout) return resolve({ videos: [], err: err ? (err.code === "ENOENT" ? "yt-dlp not installed" : err.message) : "empty" });
        const out = [];
        for (const line of stdout.split(/\r?\n/)) {
          const s = line.trim();
          if (!s.startsWith("{")) continue;
          try {
            const info = JSON.parse(s);
            const playUrl = info.url || (Array.isArray(info.formats) && info.formats.filter(f => f.url && /mp4/i.test(f.ext || "")).pop()?.url) || "";
            if (!playUrl || !/^https?:\/\//i.test(playUrl)) continue;
            const rawCaption = String(info.description || info.title || "").trim();
            const hashtags = [...new Set((rawCaption.match(/#[a-zA-Z0-9_]{1,30}/g) || []).map(t => t.toLowerCase()))].slice(0, 5);
            const title = rawCaption.replace(/#[a-zA-Z0-9_]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100) || `@${clean} TikTok`;
            const vidId = String(info.id || crypto.randomUUID());
            out.push({
              vid: vidId,
              title,
              description: rawCaption.slice(0, 300),
              hashtags: hashtags.length ? hashtags : ["#tiktok", "#webtok"],
              playUrl,
              webpageUrl: info.webpage_url || `https://www.tiktok.com/@${clean}/video/${vidId}`,
              httpHeaders: info.http_headers || null,
              orientation: (Number(info.width || 0) > Number(info.height || 0) * 1.15) ? "landscape" : "portrait",
              mediaType: "video",
              images: []
            });
          } catch {}
        }
        resolve({ videos: out, err: out.length ? "" : (err?.message || "0 playable entries") });
      });
    });
  }

  async function fetchTikTokProfileVideos(username) {
    const clean = String(username || "").replace(/^@+/, "").trim();
    if (!clean) return { videos: [], sourceInfo: "empty username" };
    const notes = [];

    // 0. Try local yt-dlp first (most reliable on self-hosted Linux Mint!)
    const ytdlp = await fetchTikTokProfileViaYtDlp(clean, 12);
    if (ytdlp.videos.length) return { videos: ytdlp.videos, sourceInfo: "yt-dlp" };
    if (ytdlp.err) notes.push(`yt-dlp: ${ytdlp.err}`);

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

  async function downloadViaYtDlpBuffer(webpageUrl) {
    const { execFile } = require("child_process");
    return new Promise(resolve => {
      execFile("yt-dlp", [
        "--no-warnings", "--no-playlist",
        "-f", "best[ext=mp4][vcodec!=none][acodec!=none]/best[ext=mp4]/best",
        "-o", "-",
        webpageUrl
      ], { encoding: "buffer", timeout: 90000, maxBuffer: 150 * 1024 * 1024 }, (err, stdout) => {
        if (err || !stdout || !stdout.length) return resolve(null);
        resolve(Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout));
      });
    });
  }

  async function mirrorTikTokVideoToGDrive(vidObj, userId) {
    if (!isGDriveEnabled()) return { videoUrl: vidObj.playUrl, storagePath: null };
    let buf = null;
    // 1. Try direct fetch with yt-dlp's exact signed headers first (fast)
    if (vidObj.playUrl && /^https?:\/\//i.test(vidObj.playUrl)) {
      try {
        const r = await fetch(vidObj.playUrl, {
          redirect: "follow",
          headers: vidObj.httpHeaders || { "User-Agent": TT_UA, "Referer": "https://www.tiktok.com/" },
          signal: AbortSignal.timeout(45000)
        });
        if (r.ok) {
          const ct = String(r.headers.get("content-type") || "").toLowerCase();
          if (!ct.includes("text/html")) {
            const b = Buffer.from(await r.arrayBuffer());
            if (b.length > 4096) buf = b;
          }
        }
      } catch {}
    }
    // 2. Fallback to yt-dlp streaming to stdout (handles cookies/signatures reliably)
    if (!buf && vidObj.webpageUrl) {
      buf = await downloadViaYtDlpBuffer(vidObj.webpageUrl);
    }
    if (!buf || buf.length < 4096) {
      throw new Error("Could not download video bytes from TikTok CDN.");
    }
    const fileId = await uploadToGDrive(buf, `tiktok-${vidObj.vid || crypto.randomUUID()}.mp4`, "video/mp4", buf.length, userId);
    return { videoUrl: `/api/media/gdrive/${fileId}`, storagePath: `gdrive:${fileId}` };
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
    const isPhoto = nextVid.mediaType === "photo" && Array.isArray(nextVid.images) && nextVid.images.length > 0;
    let finalVideoUrl = nextVid.playUrl;
    let finalStoragePath = null;
    if (!isPhoto) {
      try {
        const mirrored = await mirrorTikTokVideoToGDrive(nextVid, sch.user_id);
        finalVideoUrl = mirrored.videoUrl;
        finalStoragePath = mirrored.storagePath;
      } catch (e) {
        const errMsg = `Download/mirror failed for "${nextVid.title}": ${e.message}`;
        await db.execute({ sql: "UPDATE tiktok_auto_schedules SET last_status = ?, last_run_at = ? WHERE id = ?", args: [errMsg.slice(0, 200), ts, sch.id] });
        await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, "error", errMsg);
        return { error: errMsg };
      }
    }
    try {
      await db.execute({
        sql: "INSERT INTO videos (id, user_id, title, description, video_url, storage_path, orientation, hashtags, media_type, photos, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        args: [id, sch.user_id, nextVid.title, nextVid.description || null, finalVideoUrl, finalStoragePath, nextVid.orientation || "portrait", JSON.stringify(tags), isPhoto ? "photo" : "video", JSON.stringify(isPhoto ? nextVid.images : []), ts]
      });
    } catch {
      await db.execute({
        sql: "INSERT INTO videos (id, user_id, title, video_url, hashtags, created_at) VALUES (?,?,?,?,?,?)",
        args: [id, sch.user_id, nextVid.title, finalVideoUrl, JSON.stringify(tags), ts]
      });
    }
    if (isPhoto && nextVid.audioUrl && /^https?:\/\//i.test(nextVid.audioUrl)) {
      await db.execute({
        sql: "INSERT INTO video_sound_tracks (video_id, user_id, title, artist, audio_url, source, cover_url, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET title=excluded.title, artist=excluded.artist, audio_url=excluded.audio_url, source=excluded.source, updated_at=excluded.updated_at",
        args: [id, sch.user_id, nextVid.audioTitle || `@${sch.tiktok_username} Sound`, nextVid.audioAuthor || `@${sch.tiktok_username}`, nextVid.audioUrl, "tiktok", null, ts]
      }).catch(() => {});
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
      const rows = await run("SELECT s.*, u.id AS existing_uid FROM tiktok_auto_schedules s LEFT JOIN users u ON u.id = s.user_id WHERE s.enabled = 1");
      const now = Date.now();
      for (const sch of rows) {
        if (!sch.existing_uid) {
          await db.execute({
            sql: "UPDATE tiktok_auto_schedules SET enabled = 0, last_status = ? WHERE id = ?",
            args: ["Paused (owner account deleted)", sch.id]
          }).catch(() => {});
          continue;
        }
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

  async function importTikTokVideosForUser(uid, tiktokUsername, maxCount = 10) {
    const clean = String(tiktokUsername || "").replace(/^@+/, "").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 40);
    if (!clean) return { imported: 0, skipped: 0, totalFound: 0, details: "Invalid TikTok username." };
    const { videos, sourceInfo } = await fetchTikTokProfileVideos(clean);
    if (!videos.length) {
      return { imported: 0, skipped: 0, totalFound: 0, details: `No public videos found for @${clean} (${sourceInfo || "no match"})` };
    }
    const existing = await run("SELECT video_url, title FROM videos WHERE user_id = ? ORDER BY created_at DESC LIMIT 200", [uid]);
    const existingSet = new Set(existing.map(r => String(r.video_url || "")));
    const existingTitles = new Set(existing.map(r => String(r.title || "").toLowerCase()));
    const limitN = Math.max(1, Math.min(25, Number(maxCount) || 10));
    let imported = 0, skipped = 0;
    const createdIds = [];
    for (const v of videos.slice(0, limitN)) {
      if (!v.playUrl || existingSet.has(v.playUrl) || (v.title && existingTitles.has(v.title.toLowerCase()))) {
        skipped++;
        continue;
      }
      const id = crypto.randomUUID(), ts = nowIso();
      const tags = (Array.isArray(v.hashtags) && v.hashtags.length) ? v.hashtags : ["#tiktok", "#webtok"];
      const isPhoto = v.mediaType === "photo" && Array.isArray(v.images) && v.images.length > 0;
      let finalVideoUrl = v.playUrl;
      let finalStoragePath = null;
      if (!isPhoto) {
        try {
          const mirrored = await mirrorTikTokVideoToGDrive(v, uid);
          finalVideoUrl = mirrored.videoUrl;
          finalStoragePath = mirrored.storagePath;
        } catch {
          skipped++;
          continue;
        }
      }
      try {
        await db.execute({
          sql: "INSERT INTO videos (id, user_id, title, description, video_url, storage_path, orientation, hashtags, media_type, photos, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
          args: [id, uid, v.title || "TikTok Video", v.description || null, finalVideoUrl, finalStoragePath, v.orientation || "portrait", JSON.stringify(tags), isPhoto ? "photo" : "video", JSON.stringify(isPhoto ? v.images : []), ts]
        });
      } catch {
        await db.execute({
          sql: "INSERT INTO videos (id, user_id, title, video_url, hashtags, created_at) VALUES (?,?,?,?,?,?)",
          args: [id, uid, v.title || "TikTok Video", finalVideoUrl, JSON.stringify(tags), ts]
        });
      }
      if (isPhoto && v.audioUrl && /^https?:\/\//i.test(v.audioUrl)) {
        await db.execute({
          sql: "INSERT INTO video_sound_tracks (video_id, user_id, title, artist, audio_url, source, cover_url, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET title=excluded.title, artist=excluded.artist, audio_url=excluded.audio_url, source=excluded.source, updated_at=excluded.updated_at",
          args: [id, uid, v.audioTitle || `@${clean} Sound`, v.audioAuthor || `@${clean}`, v.audioUrl, "tiktok", null, ts]
        }).catch(() => {});
      }
      existingSet.add(v.playUrl);
      if (v.title) existingTitles.add(v.title.toLowerCase());
      createdIds.push(id);
      imported++;
    }
    return { imported, skipped, totalFound: videos.length, sourceInfo, createdIds };
  }

  app.locals.importTikTokVideosForUser = importTikTokVideosForUser;

  app.post("/api/tiktok/import-account-videos", limit(15, 600000), wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const handle = String(req.body?.username || "").replace(/^@+/, "").trim();
    if (!handle) throw new HttpError(400, "Enter a TikTok @username.");
    const maxCount = Math.max(1, Math.min(25, Math.floor(Number(req.body?.max || 10))));
    const res = await importTikTokVideosForUser(uid, handle, maxCount);
    return { data: res, error: null };
  }));

  app.delete("/api/tiktok-schedules/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    await db.execute({ sql: "DELETE FROM tiktok_auto_schedules WHERE id = ? AND user_id = ?", args: [String(req.params.id || ""), uid] });
    return { data: true, error: null };
  }));


  /* ---------- Grab Stickers from TikTok Comments ---------- */
  function firstUrlFromObj(val) {
    if (!val) return null;
    if (typeof val === "string") {
      const s = val.trim();
      return /^https?:\/\//i.test(s) ? s : null;
    }
    if (Array.isArray(val)) {
      for (const x of val) {
        const u = firstUrlFromObj(x);
        if (u) return u;
      }
      return null;
    }
    if (typeof val === "object") {
      if (Array.isArray(val.url_list) && val.url_list.length) {
        const u = firstUrlFromObj(val.url_list[0]);
        if (u) return u;
      }
      for (const k of ["static_url", "origin_url", "medium_url", "animate_url", "url", "image_url", "sticker_url", "crop_url", "thumbnail_url"]) {
        if (val[k]) {
          const u = firstUrlFromObj(val[k]);
          if (u) return u;
        }
      }
    }
    return null;
  }

  function extractCommentStickerUrls(c) {
    const out = [];
    if (!c || typeof c !== "object") return out;
    const addOne = item => {
      const u = firstUrlFromObj(item);
      if (u && !out.includes(u)) out.push(u);
    };
    addOne(c.sticker);
    addOne(c.comment_sticker);
    if (Array.isArray(c.stickers)) c.stickers.forEach(addOne);
    else addOne(c.stickers);
    if (Array.isArray(c.image_list)) c.image_list.forEach(addOne);
    else addOne(c.image_list);
    return out;
  }

  function detectImageMime(buf, headerCt) {
    if (!buf || buf.length < 12) return null;
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return "image/png";
    if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return "image/jpeg";
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
    if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
    const ct = String(headerCt || "").split(";")[0].trim().toLowerCase();
    return /^image\/(png|webp|jpeg|jpg|gif)$/.test(ct) ? (ct === "image/jpg" ? "image/jpeg" : ct) : null;
  }

  async function mirrorStickerToR2(imgUrl, uid) {
    try {
      const r = await fetch(imgUrl, {
        headers: { "User-Agent": TT_UA, "Referer": "https://www.tiktok.com/" },
        signal: AbortSignal.timeout(10000)
      });
      if (!r.ok) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length || buf.length > 3 * 1024 * 1024) return null;
      const ct = detectImageMime(buf, r.headers.get("content-type"));
      if (!ct) return null;
      const hash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
      const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
      if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
        if (buf.length <= 220 * 1024) {
          return { url: `data:${ct};base64,${buf.toString("base64")}`, hash };
        }
        return null;
      }
      const ext = ct.includes("png") ? "png" : ct.includes("gif") ? "gif" : ct.includes("jpeg") ? "jpg" : "webp";
      const key = `avatars/${uid}/tt-stk-${hash}.${ext}`;
      const S3 = require("@aws-sdk/client-s3");
      const s3 = new S3.S3Client({
        region: "auto",
        endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
      });
      await s3.send(new S3.PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: buf, ContentType: ct }));
      return { url: `${R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`, hash };
    } catch {
      return null;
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

    const existingRows = await run("SELECT url FROM user_stickers WHERE user_id = ?", [uid]);
    const existingUrls = new Set(existingRows.map(r => String(r.url || "")));
    const added = [];
    for (let i = 0; i < found.length; i++) {
      const item = found[i];
      log.push(`Processing sticker ${i + 1}/${found.length}...`);
      const mirrored = await mirrorStickerToR2(item.url, uid);
      if (!mirrored || !mirrored.url) {
        log.push(`Skipped sticker ${i + 1} (image unavailable or failed to load).`);
        continue;
      }
      if (existingUrls.has(mirrored.url)) {
        log.push(`Skipped sticker ${i + 1} (already in your stickers).`);
        continue;
      }
      if (app.locals.checkMediaSafety) {
        const chk = await app.locals.checkMediaSafety({ text: item.name, imageUrl: mirrored.url });
        if (!chk.safe) {
          log.push(`Skipped sticker ${i + 1} (blocked by safety filter: ${chk.reason || "unsafe"})`);
          continue;
        }
      }
      existingUrls.add(mirrored.url);
      const id = crypto.randomUUID(), ts = nowIso();
      await db.execute({
        sql: "INSERT INTO user_stickers (id, user_id, name, url, created_at) VALUES (?,?,?,?,?)",
        args: [id, uid, item.name.slice(0, 30), mirrored.url, ts]
      });
      added.push({ id, user_id: uid, name: item.name.slice(0, 30), url: mirrored.url, custom: true, created_at: ts });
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
      run("SELECT s.*, p.username AS owner_username, CASE WHEN u.id IS NULL THEN 0 ELSE 1 END AS owner_exists FROM tiktok_auto_schedules s LEFT JOIN profiles p ON p.id = s.user_id LEFT JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC")
    ]);
    return { data: { logs, schedules }, error: null };
  }));

  app.post("/api/admin/tiktok-schedules/:id/toggle", wrap(async req => {
    const me = needAdmin(req);
    await ensure();
    const id = String(req.params.id || "");
    const sch = (await run("SELECT * FROM tiktok_auto_schedules WHERE id = ?", [id]))[0];
    if (!sch) throw new HttpError(404, "Schedule not found");
    const nextEnabled = sch.enabled ? 0 : 1;
    const staffProf = (await run("SELECT username FROM profiles WHERE id = ?", [me.uid]))[0];
    const staffName = staffProf?.username || me.role || "staff";
    const statusText = nextEnabled ? `Resumed by @${staffName}` : `Turned off by @${staffName}`;
    await db.execute({
      sql: "UPDATE tiktok_auto_schedules SET enabled = ?, last_status = ? WHERE id = ?",
      args: [nextEnabled, statusText, id]
    });
    await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, nextEnabled ? "resumed" : "stopped", statusText);
    return { data: { id, enabled: nextEnabled, last_status: statusText }, error: null };
  }));

  async function handleAdminDeleteSchedule(req) {
    const me = needAdmin(req);
    await ensure();
    const id = String(req.params.id || "");
    const sch = (await run("SELECT * FROM tiktok_auto_schedules WHERE id = ?", [id]))[0];
    if (!sch) throw new HttpError(404, "Schedule not found");
    const staffProf = (await run("SELECT username FROM profiles WHERE id = ?", [me.uid]))[0];
    const staffName = staffProf?.username || me.role || "staff";
    await db.execute({ sql: "DELETE FROM tiktok_auto_schedules WHERE id = ?", args: [id] });
    await logAutoUpload(sch.id, sch.user_id, sch.tiktok_username, "deleted", `Deleted by @${staffName}`);
    return { data: true, error: null };
  }
  app.delete("/api/admin/tiktok-schedules/:id", wrap(handleAdminDeleteSchedule));
  app.post("/api/admin/tiktok-schedules/:id/delete", wrap(handleAdminDeleteSchedule));
};
