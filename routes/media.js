const crypto = require("crypto");

module.exports = function mountMedia({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, removeFromR2, R2_PUBLIC_URL }) {
  /* ---------- 24-hour Stories ---------- */
  app.get("/api/stories", wrap(async req => {
    const now = nowIso();
    const uid = uidFrom(req);
    const blockSql = uid
      ? ` AND s.user_id NOT IN (SELECT blocked_id FROM user_blocks WHERE blocker_id = ? UNION SELECT blocker_id FROM user_blocks WHERE blocked_id = ?)`
      : "";
    const args = uid ? [now, uid, uid] : [now];
    const rows = await run(`
      SELECT s.id, s.user_id, s.media_url, s.media_type, s.caption, s.created_at, s.expires_at,
        p.username, p.display_name, p.avatar_url
      FROM stories s LEFT JOIN profiles p ON p.id = s.user_id
      WHERE s.expires_at > ?${blockSql} ORDER BY s.created_at DESC LIMIT 100`, args);
    return { data: rows, error: null };
  }));
  app.post("/api/stories", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    if (req.wt?.restrictions?.includes("post")) throw new HttpError(403, "You aren't allowed to post right now.");
    const media_url = String(req.body?.media_url || "").trim();
    const media_type = req.body?.media_type === "video" ? "video" : "image";
    const caption = String(req.body?.caption || "").trim().slice(0, 140);
    const isGDriveMedia = /^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}$/.test(media_url);
    if (!media_url || (!isGDriveMedia && R2_PUBLIC_URL && !media_url.startsWith(R2_PUBLIC_URL + "/"))) throw new HttpError(400, "Invalid story media URL");
    const id = crypto.randomUUID(), ts = nowIso(), exp = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    await db.execute({ sql: "INSERT INTO stories (id, user_id, media_url, media_type, caption, created_at, expires_at) VALUES (?,?,?,?,?,?,?)", args: [id, uid, media_url, media_type, caption, ts, exp] });
    return { data: { id, user_id: uid, media_url, media_type, caption, created_at: ts, expires_at: exp }, error: null };
  }));
  app.delete("/api/stories/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await db.execute({ sql: "DELETE FROM stories WHERE id = ? AND user_id = ?", args: [String(req.params.id || ""), uid] });
    return { data: true, error: null };
  }));

  /* ---------- Sounds (upload & browse) ---------- */
  app.get("/api/sounds", wrap(async () => {
    const rows = await run(`
      SELECT s.id, s.user_id, s.title, s.artist, s.audio_url, s.created_at,
        p.username, p.display_name
      FROM sounds s LEFT JOIN profiles p ON p.id = s.user_id
      ORDER BY s.created_at DESC LIMIT 100`);
    return { data: rows, error: null };
  }));
  app.post("/api/sounds", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const title = String(req.body?.title || "").trim().slice(0, 60);
    const artist = String(req.body?.artist || "").trim().slice(0, 40) || "Original sound";
    const storage_path = String(req.body?.storage_path || "").trim();
    if (!title) throw new HttpError(400, "Enter a sound title.");
    let audio_url;
    if (/^gdrive:([A-Za-z0-9_-]{10,120})$/.test(storage_path)) {
      audio_url = `/api/media/gdrive/${storage_path.slice(7)}`;
    } else {
      if (!storage_path.startsWith(uid + "/") || /\.\./.test(storage_path)) throw new HttpError(400, "Invalid storage path.");
      audio_url = `${R2_PUBLIC_URL}/sounds/${storage_path}`;
    }
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({ sql: "INSERT INTO sounds (id, user_id, title, artist, audio_url, storage_path, created_at) VALUES (?,?,?,?,?,?,?)", args: [id, uid, title, artist, audio_url, storage_path, ts] });
    return { data: { id, user_id: uid, title, artist, audio_url, created_at: ts }, error: null };
  }));
  app.delete("/api/sounds/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const sid = String(req.params.id || "");
    const s = (await run("SELECT storage_path FROM sounds WHERE id = ? AND user_id = ?", [sid, uid]))[0];
    if (s) {
      await db.batch([
        { sql: "DELETE FROM video_sounds WHERE sound_id = ?", args: [sid] },
        { sql: "DELETE FROM sounds WHERE id = ? AND user_id = ?", args: [sid, uid] }
      ], "write");
      if (s.storage_path && removeFromR2) await removeFromR2([s.storage_path.startsWith("gdrive:") ? s.storage_path : `sounds/${s.storage_path}`]);
    }
    return { data: true, error: null };
  }));

  app.get("/api/video-views", wrap(async req => {
    const ids = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 100);
    if (!ids.length) return { data: {}, error: null };
    const ph = ids.map(() => "?").join(",");
    const rows = await run(`SELECT video_id, COUNT(*) AS c FROM video_views WHERE video_id IN (${ph}) GROUP BY video_id`, ids);
    const out = {};
    rows.forEach(r => { out[r.video_id] = Number(r.c || 0); });
    return { data: out, error: null };
  }));

  app.get("/api/video-sounds", wrap(async req => {
    const ids = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 50);
    if (!ids.length) return { data: {}, error: null };
    const ph = ids.map(() => "?").join(",");
    const rows = await run(`
      SELECT vs.video_id, s.id, s.title, s.artist, s.audio_url, p.username, p.display_name
      FROM video_sounds vs
      JOIN sounds s ON s.id = vs.sound_id
      LEFT JOIN profiles p ON p.id = s.user_id
      WHERE vs.video_id IN (${ph})`, ids);
    const out = {};
    rows.forEach(r => {
      out[r.video_id] = { id: r.id, title: r.title, artist: r.artist, audio_url: r.audio_url, username: r.username || null, display_name: r.display_name || null };
    });
    try {
      await ensure();
      const tracks = await run(`SELECT video_id, title, artist, audio_url, source, cover_url FROM video_sound_tracks WHERE video_id IN (${ph})`, ids);
      tracks.forEach(t => {
        if (!out[t.video_id] && t.audio_url) {
          out[t.video_id] = { id: null, title: t.title || "Added Sound", artist: t.artist || "", audio_url: t.audio_url, source: t.source || "external", cover_url: t.cover_url || null };
        }
      });
    } catch {}
    return { data: out, error: null };
  }));

  /* ---------- Webify (Spotify-style music & playlist player: Web Tok Sounds + External Discover) ---------- */
  let spTokenCache = { token: "", exp: 0 };
  async function getSpotifyToken() {
    const cid = (process.env.SPOTIFY_CLIENT_ID || "").trim();
    const sec = (process.env.SPOTIFY_CLIENT_SECRET || "").trim();
    if (!cid || !sec) return "";
    if (spTokenCache.token && spTokenCache.exp > Date.now() + 15000) return spTokenCache.token;
    try {
      const r = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: "Basic " + Buffer.from(`${cid}:${sec}`).toString("base64")
        },
        body: "grant_type=client_credentials"
      });
      if (!r.ok) return "";
      const j = await r.json();
      if (j.access_token) {
        spTokenCache = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
        return spTokenCache.token;
      }
    } catch {}
    return "";
  }

  app.get("/api/webify/discover", limit(60, 600000), wrap(async req => {
    const q = String(req.query.q || "").trim().slice(0, 80) || "top hits";
    const fetchJson = async (url, opts = {}) => {
      const ac = new AbortController();
      const tm = setTimeout(() => ac.abort(), 5000);
      try {
        const r = await fetch(url, { ...opts, signal: ac.signal });
        clearTimeout(tm);
        return r.ok ? await r.json() : null;
      } catch {
        clearTimeout(tm);
        return null;
      }
    };

    const spTok = await getSpotifyToken();
    const [itJson, dzJson, spJson] = await Promise.all([
      fetchJson(`https://itunes.apple.com/search?media=music&entity=song&limit=40&term=${encodeURIComponent(q)}`),
      fetchJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=35`),
      spTok ? fetchJson(`https://api.spotify.com/v1/search?type=track&limit=25&q=${encodeURIComponent(q)}`, {
        headers: { Authorization: "Bearer " + spTok }
      }) : Promise.resolve(null)
    ]);

    const seen = new Set();
    const out = [];
    const pushTrack = t => {
      if (!t || !t.audio_url) return;
      const key = `${t.title.toLowerCase().trim()}|${t.artist.toLowerCase().trim()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(t);
    };

    (Array.isArray(spJson?.tracks?.items) ? spJson.tracks.items : []).forEach(x => {
      if (!x.preview_url) return;
      pushTrack({
        id: "sp_" + String(x.id || crypto.randomUUID()),
        source: "discover",
        provider: "Spotify",
        sound_id: null,
        title: String(x.name || "Untitled").slice(0, 80),
        artist: String((x.artists || []).map(a => a.name).join(", ") || "Unknown Artist").slice(0, 60),
        album: String(x.album?.name || "").slice(0, 80),
        audio_url: x.preview_url,
        cover_url: x.album?.images?.[0]?.url || null
      });
    });

    (Array.isArray(dzJson?.data) ? dzJson.data : []).forEach(x => {
      if (!x.preview) return;
      pushTrack({
        id: "dz_" + String(x.id || crypto.randomUUID()),
        source: "discover",
        provider: "Deezer",
        sound_id: null,
        title: String(x.title || "Untitled").slice(0, 80),
        artist: String(x.artist?.name || "Unknown Artist").slice(0, 60),
        album: String(x.album?.title || "").slice(0, 80),
        audio_url: x.preview,
        cover_url: x.album?.cover_medium || x.album?.cover || null
      });
    });

    (Array.isArray(itJson?.results) ? itJson.results : []).forEach(x => {
      if (!x.previewUrl) return;
      pushTrack({
        id: "it_" + String(x.trackId || crypto.randomUUID()),
        source: "discover",
        provider: "iTunes",
        sound_id: null,
        title: String(x.trackName || "Untitled").slice(0, 80),
        artist: String(x.artistName || "Unknown Artist").slice(0, 60),
        album: String(x.collectionName || "").slice(0, 80),
        audio_url: x.previewUrl,
        cover_url: String(x.artworkUrl100 || "").replace("100x100", "300x300") || null
      });
    });

    return { data: out, error: null };
  }));

  app.get("/api/webify/playlists", wrap(async req => {
    await ensure();
    const uid = uidFrom(req);
    const rows = await run(`
      SELECT pl.id, pl.user_id, pl.name, pl.description, pl.is_public, pl.created_at, pl.updated_at,
        p.username, p.display_name
      FROM webify_playlists pl
      LEFT JOIN profiles p ON p.id = pl.user_id
      WHERE pl.is_public = 1 ${uid ? "OR pl.user_id = ?" : ""}
      ORDER BY CASE WHEN pl.user_id = ? THEN 0 ELSE 1 END, pl.updated_at DESC LIMIT 60`,
      uid ? [uid, uid] : [""]
    );
    for (const pl of rows) {
      pl.tracks = await run(
        "SELECT id, playlist_id, source, sound_id, title, artist, audio_url, cover_url, created_at FROM webify_playlist_tracks WHERE playlist_id = ? ORDER BY id ASC LIMIT 200",
        [pl.id]
      );
    }
    return { data: rows, error: null };
  }));

  app.post("/api/webify/playlists", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const name = String(req.body?.name || "").trim().slice(0, 60);
    const description = String(req.body?.description || "").trim().slice(0, 200);
    const is_public = req.body?.is_public === false ? 0 : 1;
    if (name.length < 1) throw new HttpError(400, "Enter a playlist name.");
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO webify_playlists (id, user_id, name, description, is_public, created_at, updated_at) VALUES (?,?,?,?,?,?,?)",
      args: [id, uid, name, description || null, is_public, ts, ts]
    });
    return { data: { id, user_id: uid, name, description: description || null, is_public, created_at: ts, updated_at: ts, tracks: [] }, error: null };
  }));

  app.delete("/api/webify/playlists/:id", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const pid = String(req.params.id || "");
    const pl = (await run("SELECT user_id FROM webify_playlists WHERE id = ?", [pid]))[0];
    if (!pl) throw new HttpError(404, "Playlist not found");
    if (pl.user_id !== uid) throw new HttpError(403, "You can only delete your own playlists.");
    await db.batch([
      { sql: "DELETE FROM webify_playlist_tracks WHERE playlist_id = ?", args: [pid] },
      { sql: "DELETE FROM webify_playlists WHERE id = ? AND user_id = ?", args: [pid, uid] }
    ], "write");
    return { data: true, error: null };
  }));

  app.post("/api/webify/playlists/:id/tracks", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const pid = String(req.params.id || "");
    const pl = (await run("SELECT user_id FROM webify_playlists WHERE id = ?", [pid]))[0];
    if (!pl) throw new HttpError(404, "Playlist not found");
    if (pl.user_id !== uid) throw new HttpError(403, "You can only edit your own playlists.");
    const source = req.body?.source === "discover" ? "discover" : "webtok";
    const sound_id = req.body?.sound_id ? String(req.body.sound_id).trim().slice(0, 80) : null;
    const title = String(req.body?.title || "").trim().slice(0, 80);
    const artist = String(req.body?.artist || "Unknown").trim().slice(0, 60);
    const audio_url = String(req.body?.audio_url || "").trim();
    const cover_url = req.body?.cover_url ? String(req.body.cover_url).trim().slice(0, 400) : null;
    if (!title || !/^https?:\/\//i.test(audio_url)) throw new HttpError(400, "Invalid track data.");
    const ts = nowIso();
    const rs = await db.execute({
      sql: "INSERT INTO webify_playlist_tracks (playlist_id, source, sound_id, title, artist, audio_url, cover_url, created_at) VALUES (?,?,?,?,?,?,?,?)",
      args: [pid, source, sound_id, title, artist, audio_url, cover_url, ts]
    });
    await db.execute({ sql: "UPDATE webify_playlists SET updated_at = ? WHERE id = ?", args: [ts, pid] });
    return { data: { id: Number(rs.lastInsertRowid), playlist_id: pid, source, sound_id, title, artist, audio_url, cover_url, created_at: ts }, error: null };
  }));

  app.delete("/api/webify/playlists/:id/tracks/:trackId", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const pid = String(req.params.id || "");
    const tid = parseInt(req.params.trackId, 10) || 0;
    const pl = (await run("SELECT user_id FROM webify_playlists WHERE id = ?", [pid]))[0];
    if (!pl) throw new HttpError(404, "Playlist not found");
    if (pl.user_id !== uid) throw new HttpError(403, "You can only edit your own playlists.");
    await db.execute({ sql: "DELETE FROM webify_playlist_tracks WHERE id = ? AND playlist_id = ?", args: [tid, pid] });
    await db.execute({ sql: "UPDATE webify_playlists SET updated_at = ? WHERE id = ?", args: [nowIso(), pid] });
    return { data: true, error: null };
  }));

  app.post("/api/video-sounds", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const videoId = String(req.body?.videoId || "").trim();
    const soundId = req.body?.soundId ? String(req.body.soundId).trim() : null;
    if (!videoId) throw new HttpError(400, "Missing video.");
    const v = (await run("SELECT 1 FROM videos WHERE id = ? AND user_id = ?", [videoId, uid]))[0];
    if (!v) throw new HttpError(403, "You can only attach sounds to your own videos.");
    if (!soundId) {
      await db.execute({ sql: "DELETE FROM video_sounds WHERE video_id = ? AND user_id = ?", args: [videoId, uid] });
      return { data: { videoId, soundId: null }, error: null };
    }
    const s = (await run("SELECT id, title, artist, audio_url FROM sounds WHERE id = ?", [soundId]))[0];
    if (!s) throw new HttpError(404, "Selected sound not found.");
    await db.execute({
      sql: "INSERT INTO video_sounds (video_id, user_id, sound_id, created_at) VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET sound_id=excluded.sound_id, created_at=excluded.created_at",
      args: [videoId, uid, soundId, nowIso()]
    });
    return { data: { videoId, soundId, sound: s }, error: null };
  }));

  /* ---------- Silent Video Sound Tracks (Webify, Web Tok Sounds, Deezer) ---------- */
  app.post("/api/videos/:id/attach-sound", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    await ensure();
    const vid = String(req.params.id || "").trim();
    const v = (await run("SELECT user_id FROM videos WHERE id = ?", [vid]))[0];
    if (!v) throw new HttpError(404, "Video not found");
    if (v.user_id !== uid) throw new HttpError(403, "Only the video creator can add a sound.");
    const title = String(req.body?.title || "Added Sound").trim().slice(0, 100);
    const artist = String(req.body?.artist || "").trim().slice(0, 80);
    const audio_url = String(req.body?.audio_url || "").trim();
    const source = String(req.body?.source || "webtok").slice(0, 24);
    const cover_url = req.body?.cover_url ? String(req.body.cover_url).slice(0, 500) : null;
    const isGDriveAudio = /^\/api\/media\/gdrive\/[A-Za-z0-9_-]{10,120}$/.test(audio_url);
    if (!isGDriveAudio && !/^https?:\/\//i.test(audio_url)) throw new HttpError(400, "Invalid audio URL");
    await db.execute({
      sql: "INSERT INTO video_sound_tracks (video_id, user_id, title, artist, audio_url, source, cover_url, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET title=excluded.title, artist=excluded.artist, audio_url=excluded.audio_url, source=excluded.source, cover_url=excluded.cover_url, updated_at=excluded.updated_at",
      args: [vid, uid, title, artist, audio_url, source, cover_url, nowIso()]
    });
    return { data: { video_id: vid, title, artist, audio_url, source }, error: null };
  }));

  app.get("/api/videos/sound-tracks", wrap(async req => {
    await ensure();
    const ids = String(req.query.ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 50);
    if (!ids.length) return { data: {}, error: null };
    const ph = ids.map(() => "?").join(",");
    const rows = await run(`SELECT * FROM video_sound_tracks WHERE video_id IN (${ph})`, ids);
    const out = {};
    rows.forEach(r => { out[r.video_id] = r; });
    return { data: out, error: null };
  }));
};
