const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const NOTIF_ID = "00000000-0000-0000-0000-000000000001";
const DEFAULT_ADMIN_REMOVAL_REASON = "We are resetting the Web Tok admin team and economy.";

module.exports = function mountAdmin({ app, db, run, wrap, HttpError, limit, nowIso, forget, safeArr, removeFromR2, RESTRICTIONS }) {
  /* ---------- admin API ---------- */
  const needAdmin = req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (!["admin", "owner"].includes(req.wt.role)) throw new HttpError(403, "Admins only");
    return req.wt;
  };
  const log = (me, action, detail) => db.execute({ sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)", args: [me.uid, action, String(detail || "").slice(0, 300), nowIso()] });
  async function targetOf(id) {
    const t = (await run("SELECT u.id, u.email, u.role, u.banned, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [String(id || "")]))[0];
    if (!t) throw new HttpError(404, "User not found");
    return t;
  }
  const mayAct = (me, t) => { if (t.role === "owner" || t.role === "system" || t.id === me.uid) throw new HttpError(403, "You can't change this account"); if (me.role !== "owner" && t.role !== "user") throw new HttpError(403, "Only the owner can change admins"); };
  const label = t => `@${t.username || "?"} (${t.email})`;
  const makePassword = () => {
    const pick = s => s[crypto.randomInt(s.length)];
    const sets = ["abcdefghjkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%&*?"], all = sets.join("");
    const c = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
    for (let i = c.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
    return c.join("");
  };

  app.get("/api/admin/me", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    return { data: { role: req.wt.role }, error: null };
  }));
  app.get("/api/admin/users", wrap(async req => {
    needAdmin(req);
    const q = String(req.query.q || "").trim().slice(0, 60), like = `%${q}%`;
    const rows = await run(`SELECT u.id, u.email, u.role, u.banned, u.ban_reason, u.restrictions, u.created_at, u.tos_accepted_at, p.username, p.display_name
      FROM users u LEFT JOIN profiles p ON p.id = u.id
      WHERE u.role != 'system' ${q ? "AND (u.email LIKE ? OR p.username LIKE ? OR p.display_name LIKE ?)" : ""} ORDER BY u.created_at DESC LIMIT 60`, q ? [like, like, like] : []);
    return { data: rows.map(r => ({ ...r, banned: !!r.banned, restrictions: safeArr(r.restrictions) })), error: null };
  }));
  app.post("/api/admin/reset-password", limit(30, 600000), wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const pw = makePassword();
    await db.execute({ sql: "UPDATE users SET encrypted_password = ?, sessions_valid_after = ? WHERE id = ?", args: [await bcrypt.hash(pw, 10), nowIso(), t.id] });
    forget(t.id); await log(me, "reset_password", label(t));
    return { data: { password: pw, username: t.username, email: t.email }, error: null };
  }));
  async function notifyAdminRemoved(userId, rawReason) {
    const reason = String(rawReason || "").trim().slice(0, 300) || DEFAULT_ADMIN_REMOVAL_REASON;
    const body = `Your Web Tok admin role has been removed. Reason: ${reason} If you would like to become an admin again, please re-apply using the Admin Application Form at /admin.`;
    try {
      await db.execute({
        sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
        args: [NOTIF_ID, userId, body, nowIso()]
      });
    } catch {}
  }

  app.get("/api/admin/admins", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can view the admin roster.");
    const rows = await run(
      `SELECT u.id, u.email, u.role, u.role_since, p.username, p.display_name
       FROM users u LEFT JOIN profiles p ON p.id = u.id
       WHERE u.role = 'admin'
       ORDER BY u.role_since DESC, u.created_at DESC`
    );
    return { data: rows, error: null };
  }));

  app.post("/api/admin/remove-admins", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can remove admins.");
    const removeAll = req.body?.removeAll === true;
    const ids = Array.isArray(req.body?.userIds) ? [...new Set(req.body.userIds.map(x => String(x || "").trim()).filter(Boolean))] : [];
    const reason = String(req.body?.reason || "").trim().slice(0, 300) || DEFAULT_ADMIN_REMOVAL_REASON;

    let targets = [];
    if (removeAll) {
      targets = await run(
        `SELECT u.id, u.email, u.role, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.role = 'admin' AND u.id != ?`,
        [me.uid]
      );
    } else {
      if (!ids.length) throw new HttpError(400, "Select at least one admin to remove.");
      const ph = ids.map(() => "?").join(",");
      targets = await run(
        `SELECT u.id, u.email, u.role, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.role = 'admin' AND u.id != ? AND u.id IN (${ph})`,
        [me.uid, ...ids]
      );
    }

    if (!targets.length) {
      return { data: { removedCount: 0, removed: [] }, error: null };
    }

    for (const t of targets) {
      await db.execute({ sql: "UPDATE users SET role = 'user', role_since = NULL WHERE id = ?", args: [t.id] });
      forget(t.id);
      await notifyAdminRemoved(t.id, reason);
    }

    const summary = targets.map(t => `@${t.username || "?"}`).join(", ");
    await log(me, removeAll ? "remove_all_admins" : "remove_admins", `Removed ${targets.length} admin(s) (${summary}): ${reason}`);
    return {
      data: {
        removedCount: targets.length,
        removed: targets.map(t => ({ id: t.id, username: t.username, email: t.email }))
      },
      error: null
    };
  }));

  app.post("/api/admin/set-role", wrap(async req => {
    const me = needAdmin(req); if (me.role !== "owner") throw new HttpError(403, "Only the owner can make or remove admins");
    const t = await targetOf(req.body?.userId); mayAct(me, t);
    const role = req.body?.role === "admin" ? "admin" : "user";
    const wasAdmin = t.role === "admin";
    await db.execute({ sql: "UPDATE users SET role = ?, role_since = ? WHERE id = ?", args: [role, role === "admin" ? nowIso() : null, t.id] });
    forget(t.id);
    if (wasAdmin && role === "user") {
      await notifyAdminRemoved(t.id, req.body?.reason);
    }
    await log(me, role === "admin" ? "make_admin" : "remove_admin", label(t));
    return { data: true, error: null };
  }));
  app.post("/api/admin/restrict", wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const list = [...new Set((Array.isArray(req.body?.restrictions) ? req.body.restrictions : []).filter(x => RESTRICTIONS.includes(x)))];
    await db.execute({ sql: "UPDATE users SET restrictions = ? WHERE id = ?", args: [JSON.stringify(list), t.id] });
    forget(t.id); await log(me, "restrict", `${label(t)}: ${list.join(", ") || "none"}`);
    return { data: true, error: null };
  }));
  app.post("/api/admin/ban", wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const banned = req.body?.banned === true, reason = String(req.body?.reason || "").slice(0, 200);
    await db.execute({ sql: "UPDATE users SET banned = ?, ban_reason = ?, sessions_valid_after = ? WHERE id = ?", args: [banned ? 1 : 0, banned ? reason : null, nowIso(), t.id] });
    forget(t.id); await log(me, banned ? "ban" : "unban", `${label(t)}${banned && reason ? ": " + reason : ""}`);
    return { data: true, error: null };
  }));

  /* ---------- Owner-only account deletion ---------- */
  app.post("/api/admin/delete-user", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can delete user accounts.");
    const t = await targetOf(req.body?.userId);
    mayAct(me, t);
    const uid = t.id;
    const vids = await run("SELECT id, storage_path FROM videos WHERE user_id = ?", [uid]);
    const snds = await run("SELECT storage_path FROM sounds WHERE user_id = ?", [uid]);
    const r2Keys = [
      ...vids.filter(v => v.storage_path).map(v => `videos/${v.storage_path}`),
      ...snds.filter(s => s.storage_path).map(s => `sounds/${s.storage_path}`)
    ];
    for (const v of vids) {
      await db.batch([
        { sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM video_sounds WHERE video_id = ?", args: [v.id] }
      ], "write");
    }
    const userTickets = await run("SELECT id FROM support_tickets WHERE user_id = ?", [uid]);
    for (const tk of userTickets) {
      await db.execute({ sql: "DELETE FROM support_replies WHERE ticket_id = ?", args: [tk.id] });
    }
    await db.batch([
      { sql: "DELETE FROM likes WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM comments WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM video_views WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM videos WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM follows WHERE follower_id = ? OR following_id = ?", args: [uid, uid] },
      { sql: "DELETE FROM messages WHERE sender_id = ? OR recipient_id = ?", args: [uid, uid] },
      { sql: "DELETE FROM group_members WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM group_messages WHERE sender_id = ?", args: [uid] },
      { sql: "DELETE FROM user_stickers WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM known_devices WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM login_alerts WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM stories WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM sounds WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM video_sounds WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM support_replies WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM support_tickets WHERE user_id = ?", args: [uid] },
      { sql: "DELETE FROM profiles WHERE id = ?", args: [uid] },
      { sql: "DELETE FROM users WHERE id = ?", args: [uid] }
    ], "write");
    if (r2Keys.length && removeFromR2) await removeFromR2(r2Keys).catch(() => {});
    forget(uid);
    await log(me, "delete_user", label(t));
    return { data: { username: t.username, email: t.email }, error: null };
  }));

  app.get("/api/admin/content", wrap(async req => {
    needAdmin(req);
    const videos = await run(`SELECT v.id, v.title, v.video_url, v.created_at, p.username FROM videos v LEFT JOIN profiles p ON p.id = v.user_id ORDER BY v.created_at DESC LIMIT 40`);
    const comments = await run(`SELECT c.id, c.text, c.created_at, c.video_id, p.username FROM comments c LEFT JOIN profiles p ON p.id = c.user_id ORDER BY c.created_at DESC LIMIT 40`);
    return { data: { videos, comments }, error: null };
  }));
  app.post("/api/admin/delete-video", wrap(async req => {
    const me = needAdmin(req);
    const v = (await run("SELECT id, title, storage_path FROM videos WHERE id = ?", [String(req.body?.videoId || "")]))[0];
    if (!v) throw new HttpError(404, "Video not found");
    await db.batch([{ sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] },
      { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM video_sounds WHERE video_id = ?", args: [v.id] }, { sql: "DELETE FROM videos WHERE id = ?", args: [v.id] }], "write");
    if (v.storage_path && removeFromR2) await removeFromR2([`videos/${v.storage_path}`]);
    await log(me, "delete_video", `"${v.title}"`);
    return { data: true, error: null };
  }));
  app.post("/api/admin/delete-comment", wrap(async req => {
    const me = needAdmin(req);
    const c = (await run("SELECT id, text FROM comments WHERE id = ?", [String(req.body?.commentId || "")]))[0];
    if (!c) throw new HttpError(404, "Comment not found");
    await db.execute({ sql: "DELETE FROM comments WHERE id = ?", args: [c.id] });
    await log(me, "delete_comment", String(c.text).slice(0, 80));
    return { data: true, error: null };
  }));

  app.get("/api/admin/log", wrap(async req => {
    const me = needAdmin(req); if (me.role !== "owner") throw new HttpError(403, "Only the owner can see the log");
    return { data: await run(`SELECT l.action, l.detail, l.created_at, p.username AS admin FROM admin_log l LEFT JOIN profiles p ON p.id = l.admin_id ORDER BY l.id DESC LIMIT 100`), error: null };
  }));


  return { needAdmin, log };
};
