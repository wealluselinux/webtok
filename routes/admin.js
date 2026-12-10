const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const NOTIF_ID = "00000000-0000-0000-0000-000000000001";
const DEFAULT_ADMIN_REMOVAL_REASON = "We are resetting the Web Tok admin team and economy.";
const STAFF_ROLES = ["moderator", "admin", "co_owner", "owner"];
const ROLE_RANK = { user: 0, moderator: 1, admin: 2, co_owner: 3, owner: 4, system: 5 };

module.exports = function mountAdmin({ app, db, run, wrap, HttpError, limit, nowIso, forget, safeArr, removeFromR2, RESTRICTIONS, NOTIF_ID = "00000000-0000-0000-0000-000000000001" }) {
  /* ---------- admin API ---------- */
  const needAdmin = req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    if (!STAFF_ROLES.includes(req.wt.role)) throw new HttpError(403, "Staff only");
    return req.wt;
  };
  const log = (me, action, detail) => db.execute({ sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)", args: [me.uid, action, String(detail || "").slice(0, 300), nowIso()] });
  async function targetOf(id) {
    const t = (await run("SELECT u.id, u.email, u.role, u.banned, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?", [String(id || "")]))[0];
    if (!t) throw new HttpError(404, "User not found");
    return t;
  }
  const mayAct = (me, t) => {
    if (t.role === "owner" || t.role === "system" || t.id === me.uid) throw new HttpError(403, "You can't change this account");
    if ((ROLE_RANK[me.role] || 0) <= (ROLE_RANK[t.role] || 0)) throw new HttpError(403, "You don't have permission to change this staff role");
  };
  const label = t => `@${t.username || "?"} (${t.email})`;
  const makePassword = () => {
    const pick = s => s[crypto.randomInt(s.length)];
    const sets = ["abcdefghjkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%&*?"], all = sets.join("");
    const c = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
    for (let i = c.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
    return c.join("");
  };

  function formatDurationLabel(mins) {
    const m = Math.round(mins);
    if (m < 60) return `${m} minute${m === 1 ? "" : "s"}`;
    if (m % 1440 === 0) { const d = m / 1440; return `${d} day${d === 1 ? "" : "s"}`; }
    if (m % 60 === 0) { const h = m / 60; return `${h} hour${h === 1 ? "" : "s"}`; }
    const h = Math.floor(m / 60), r = m % 60;
    return `${h}h ${r}m`;
  }

  async function expireTempRoles() {
    try {
      const rows = await run(
        `SELECT u.id, u.email, u.role, u.role_expires_at, p.username
         FROM users u LEFT JOIN profiles p ON p.id = u.id
         WHERE u.role_expires_at IS NOT NULL AND u.role IN ('moderator', 'admin', 'co_owner')`
      );
      const now = Date.now();
      for (const r of rows) {
        const exp = Date.parse(r.role_expires_at);
        if (Number.isFinite(exp) && exp <= now) {
          const ts = nowIso();
          await db.execute({ sql: "UPDATE users SET role = 'user', role_since = NULL, role_expires_at = NULL WHERE id = ?", args: [r.id] });
          forget(r.id);
          const roleName = r.role === "co_owner" ? "Co-Owner" : r.role === "admin" ? "Admin" : "Moderator";
          await db.execute({
            sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
            args: [NOTIF_ID, r.id, `Your temporary Web Tok ${roleName} role has expired, and your account has returned to a regular user.`, ts]
          }).catch(() => {});
          await db.execute({
            sql: "INSERT INTO admin_log (admin_id, action, detail, created_at) VALUES (?,?,?,?)",
            args: [NOTIF_ID, "temp_role_expired", `@${r.username || "?"} (${r.email}) temporary ${r.role} expired`, ts]
          }).catch(() => {});
        }
      }
    } catch {}
  }

  app.get("/api/admin/me", wrap(async req => {
    if (!req.wt) throw new HttpError(401, "Sign in required");
    await expireTempRoles();
    const fresh = (await run("SELECT role, role_expires_at FROM users WHERE id = ?", [req.wt.uid]))[0];
    return { data: { role: fresh?.role || req.wt.role, role_expires_at: fresh?.role_expires_at || null }, error: null };
  }));
  app.get("/api/admin/users", wrap(async req => {
    needAdmin(req);
    await expireTempRoles();
    const q = String(req.query.q || "").trim().slice(0, 60), like = `%${q}%`;
    const rows = await run(`SELECT u.id, u.email, u.role, u.role_since, u.role_expires_at, u.banned, u.ban_reason, u.restrictions, u.created_at, u.tos_accepted_at, p.username, p.display_name, p.verified
      FROM users u LEFT JOIN profiles p ON p.id = u.id
      WHERE u.role != 'system' ${q ? "AND (u.email LIKE ? OR p.username LIKE ? OR p.display_name LIKE ?)" : ""} ORDER BY u.created_at DESC LIMIT 60`, q ? [like, like, like] : []);
    return { data: rows.map(r => ({ ...r, banned: !!r.banned, verified: !!r.verified, restrictions: safeArr(r.restrictions) })), error: null };
  }));
  app.post("/api/admin/reset-password", limit(30, 600000), wrap(async req => {
    const me = needAdmin(req); if (!["admin", "co_owner", "owner"].includes(me.role)) throw new HttpError(403, "Admins or higher only");
    const t = await targetOf(req.body?.userId); mayAct(me, t);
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
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can view the admin removal roster.");
    await expireTempRoles();
    const rows = await run(
      `SELECT u.id, u.email, u.role, u.role_since, u.role_expires_at, p.username, p.display_name
       FROM users u LEFT JOIN profiles p ON p.id = u.id
       WHERE u.role IN ('co_owner', 'admin', 'moderator')
       ORDER BY CASE u.role WHEN 'co_owner' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END, u.role_since DESC, u.created_at DESC`
    );
    return { data: rows, error: null };
  }));

  app.post("/api/admin/remove-admins", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can remove admins and notify them to re-apply.");
    const removeAll = req.body?.removeAll === true;
    const ids = Array.isArray(req.body?.userIds) ? [...new Set(req.body.userIds.map(x => String(x || "").trim()).filter(Boolean))] : [];
    const reason = String(req.body?.reason || "").trim().slice(0, 300) || DEFAULT_ADMIN_REMOVAL_REASON;
    const removableRoles = me.role === "owner" ? ["co_owner", "admin", "moderator"] : ["admin", "moderator"];
    const rph = removableRoles.map(() => "?").join(",");

    let targets = [];
    if (removeAll) {
      targets = await run(
        `SELECT u.id, u.email, u.role, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.role IN (${rph}) AND u.id != ?`,
        [...removableRoles, me.uid]
      );
    } else {
      if (!ids.length) throw new HttpError(400, "Select at least one staff member to remove.");
      const ph = ids.map(() => "?").join(",");
      targets = await run(
        `SELECT u.id, u.email, u.role, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.role IN (${rph}) AND u.id != ? AND u.id IN (${ph})`,
        [...removableRoles, me.uid, ...ids]
      );
    }

    if (!targets.length) {
      return { data: { removedCount: 0, removed: [] }, error: null };
    }

    for (const t of targets) {
      await db.execute({ sql: "UPDATE users SET role = 'user', role_since = NULL, role_expires_at = NULL WHERE id = ?", args: [t.id] });
      forget(t.id);
      await notifyAdminRemoved(t.id, reason);
    }

    const summary = targets.map(t => `@${t.username || "?"} (${t.role})`).join(", ");
    await log(me, removeAll ? "remove_all_staff" : "remove_staff", `Removed ${targets.length} staff (${summary}): ${reason}`);
    return {
      data: {
        removedCount: targets.length,
        removed: targets.map(t => ({ id: t.id, username: t.username, email: t.email, role: t.role }))
      },
      error: null
    };
  }));

  app.post("/api/admin/set-role", wrap(async req => {
    const me = needAdmin(req);
    if (!["owner", "co_owner"].includes(me.role)) throw new HttpError(403, "Only the owner or co-owner can assign staff roles.");
    let t;
    if (req.body?.userId) {
      t = await targetOf(req.body.userId);
    } else if (req.body?.username) {
      const uname = String(req.body.username).replace(/^@+/, "").trim().toLowerCase();
      const row = (await run("SELECT u.id, u.email, u.role, u.banned, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE LOWER(p.username) = ?", [uname]))[0];
      if (!row) throw new HttpError(404, `User @${uname} not found.`);
      t = row;
    } else {
      throw new HttpError(400, "Provide userId or username.");
    }
    mayAct(me, t);

    const allowed = me.role === "owner" ? ["user", "moderator", "admin", "co_owner"] : ["user", "moderator", "admin"];
    const reqRole = String(req.body?.role || "user").trim().toLowerCase();
    if (!allowed.includes(reqRole)) throw new HttpError(403, `You can't assign the "${reqRole}" role.`);

    // Enforce up to 2 Co-Owners limit
    if (reqRole === "co_owner" && t.role !== "co_owner") {
      const existingCos = await run("SELECT u.id, p.username FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.role = 'co_owner' AND u.id != ?", [t.id]);
      if (existingCos.length >= 2) {
        const names = existingCos.map(c => "@" + (c.username || "unknown")).join(" and ");
        throw new HttpError(409, `There can only be up to 2 Co-Owners at a time (${names} are already Co-Owners). Demote one first.`);
      }
    }

    const rawDur = req.body?.durationMinutes;
    let durationMinutes = 0;
    if (rawDur !== undefined && rawDur !== null && rawDur !== "") {
      const parsed = Number(rawDur);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 525600) {
        throw new HttpError(400, "Duration must be between 1 minute and 1 year (525600 minutes), or 0 for permanent.");
      }
      durationMinutes = Math.round(parsed);
    }
    const roleExpiresAt = (reqRole !== "user" && durationMinutes > 0)
      ? new Date(Date.now() + durationMinutes * 60000).toISOString()
      : null;

    const wasStaff = ["moderator", "admin", "co_owner"].includes(t.role);
    await db.execute({
      sql: "UPDATE users SET role = ?, role_since = ?, role_expires_at = ? WHERE id = ?",
      args: [reqRole, reqRole === "user" ? null : nowIso(), roleExpiresAt, t.id]
    });
    forget(t.id);
    if (wasStaff && reqRole === "user") {
      await notifyAdminRemoved(t.id, req.body?.reason);
    } else if (reqRole !== "user") {
      const roleName = reqRole === "co_owner" ? "Co-Owner" : reqRole === "admin" ? "Admin" : "Moderator";
      const body = roleExpiresAt
        ? `You have been granted temporary ${roleName} access on Web Tok for ${formatDurationLabel(durationMinutes)} (until ${new Date(roleExpiresAt).toUTCString()}). Open the Admin panel at /admin.`
        : `You have been assigned the ${roleName} role on Web Tok. You can now open the Admin panel at /admin.`;
      await db.execute({
        sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
        args: [NOTIF_ID, t.id, body, nowIso()]
      }).catch(() => {});
    }
    const durNote = roleExpiresAt ? `, temp ${formatDurationLabel(durationMinutes)}` : "";
    await log(me, `set_role_${reqRole}`, `${label(t)} (${t.role} -> ${reqRole}${durNote})`);
    return { data: { userId: t.id, username: t.username, role: reqRole, role_expires_at: roleExpiresAt }, error: null };
  }));
  app.post("/api/admin/restrict", wrap(async req => {
    const me = needAdmin(req), t = await targetOf(req.body?.userId); mayAct(me, t);
    const list = [...new Set((Array.isArray(req.body?.restrictions) ? req.body.restrictions : []).filter(x => RESTRICTIONS.includes(x)))];
    await db.execute({ sql: "UPDATE users SET restrictions = ? WHERE id = ?", args: [JSON.stringify(list), t.id] });
    forget(t.id); await log(me, "restrict", `${label(t)}: ${list.join(", ") || "none"}`);
    return { data: true, error: null };
  }));
  app.post("/api/admin/ban", wrap(async req => {
    const me = needAdmin(req);
    if (me.role === "moderator") throw new HttpError(403, "Moderators can only set limits. Send a ban request up to an Admin or higher.");
    const t = await targetOf(req.body?.userId); mayAct(me, t);
    const banned = req.body?.banned === true, reason = String(req.body?.reason || "").slice(0, 200);
    await db.execute({ sql: "UPDATE users SET banned = ?, ban_reason = ?, sessions_valid_after = ? WHERE id = ?", args: [banned ? 1 : 0, banned ? reason : null, nowIso(), t.id] });
    forget(t.id); await log(me, banned ? "ban" : "unban", `${label(t)}${banned && reason ? ": " + reason : ""}`);
    return { data: true, error: null };
  }));

  /* ---------- Moderator -> Admin ban escalations & AI-triaged user reports ---------- */
  async function notifyHigherStaff(msg) {
    const ts = nowIso();
    const higher = await run("SELECT id FROM users WHERE role IN ('admin', 'co_owner', 'owner') AND banned = 0");
    for (const s of higher) {
      await db.execute({ sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)", args: [NOTIF_ID, s.id, msg, ts] }).catch(() => {});
    }
  }

  app.post("/api/admin/request-ban", wrap(async req => {
    const me = needAdmin(req);
    const t = await targetOf(req.body?.userId);
    mayAct(me, t);
    const reason = String(req.body?.reason || "").trim().slice(0, 300);
    if (!reason) throw new HttpError(400, "Please provide a reason for the ban request.");
    const reportId = req.body?.reportId ? String(req.body.reportId).trim() : null;
    const id = crypto.randomUUID(), ts = nowIso();
    await db.execute({
      sql: "INSERT INTO ban_requests (id, requested_by, target_id, report_id, reason, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
      args: [id, me.uid, t.id, reportId, reason, "pending", ts, ts]
    });
    if (reportId) {
      await db.execute({
        sql: "UPDATE user_reports SET status = 'escalated', escalated_by = ?, escalated_reason = ?, updated_at = ? WHERE id = ?",
        args: [me.uid, reason, ts, reportId]
      });
    }
    await log(me, "request_ban", `${label(t)}: ${reason}`);
    await notifyHigherStaff(`Ban request from moderator @${me.username || "staff"} for @${t.username || "user"}: ${reason}. Review in /admin under Reports.`);
    return { data: { id, status: "pending" }, error: null };
  }));

  app.get("/api/admin/reports", wrap(async req => {
    needAdmin(req);
    const reports = await run(`
      SELECT r.*,
        rp.username AS reporter_username, rp.display_name AS reporter_display_name,
        tp.username AS target_username, tp.display_name AS target_display_name, tu.role AS target_role, tu.banned AS target_banned, tu.restrictions AS target_restrictions,
        ep.username AS escalated_by_username
      FROM user_reports r
      LEFT JOIN profiles rp ON rp.id = r.reporter_id
      LEFT JOIN profiles tp ON tp.id = r.target_id
      LEFT JOIN users tu ON tu.id = r.target_id
      LEFT JOIN profiles ep ON ep.id = r.escalated_by
      WHERE r.ai_score >= 3
      ORDER BY CASE r.status WHEN 'escalated' THEN 1 WHEN 'pending_staff' THEN 2 ELSE 3 END, r.ai_score DESC, r.created_at DESC
      LIMIT 100`);
    reports.forEach(r => { r.target_restrictions = safeArr(r.target_restrictions); r.target_banned = !!r.target_banned; });
    const banRequests = await run(`
      SELECT b.*,
        qp.username AS requester_username, qp.display_name AS requester_display_name, qu.role AS requester_role,
        tp.username AS target_username, tp.display_name AS target_display_name, tu.role AS target_role, tu.banned AS target_banned
      FROM ban_requests b
      LEFT JOIN profiles qp ON qp.id = b.requested_by
      LEFT JOIN users qu ON qu.id = b.requested_by
      LEFT JOIN profiles tp ON tp.id = b.target_id
      LEFT JOIN users tu ON tu.id = b.target_id
      ORDER BY CASE b.status WHEN 'pending' THEN 1 ELSE 2 END, b.created_at DESC
      LIMIT 100`);
    banRequests.forEach(b => { b.target_banned = !!b.target_banned; });
    return { data: { reports, banRequests }, error: null };
  }));

  app.post("/api/admin/reports/:id/resolve", wrap(async req => {
    const me = needAdmin(req);
    const id = String(req.params.id || "").trim();
    const rep = (await run("SELECT * FROM user_reports WHERE id = ?", [id]))[0];
    if (!rep) throw new HttpError(404, "Report not found");
    const action = String(req.body?.action || "").trim().toLowerCase();
    const note = String(req.body?.note || "").trim().slice(0, 300);
    const ts = nowIso();
    if (action === "dismiss") {
      await db.execute({ sql: "UPDATE user_reports SET status = 'dismissed', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, note || null, ts, id] });
      await log(me, "report_dismiss", `Report ${id} dismissed`);
      return { data: { status: "dismissed" }, error: null };
    }
    const t = await targetOf(rep.target_id);
    mayAct(me, t);
    if (action === "limit") {
      const list = [...new Set((Array.isArray(req.body?.restrictions) ? req.body.restrictions : []).filter(x => RESTRICTIONS.includes(x)))];
      await db.execute({ sql: "UPDATE users SET restrictions = ? WHERE id = ?", args: [JSON.stringify(list), t.id] });
      forget(t.id);
      await db.execute({ sql: "UPDATE user_reports SET status = 'resolved', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, note || `Limited: ${list.join(", ") || "none"}`, ts, id] });
      await log(me, "report_limit", `${label(t)}: ${list.join(", ") || "none"}`);
      return { data: { status: "resolved" }, error: null };
    }
    if (action === "escalate") {
      const escReason = note || rep.reason || "Escalated by moderator for ban review";
      const reqId = crypto.randomUUID();
      await db.execute({
        sql: "INSERT INTO ban_requests (id, requested_by, target_id, report_id, reason, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
        args: [reqId, me.uid, t.id, id, escReason, "pending", ts, ts]
      });
      await db.execute({
        sql: "UPDATE user_reports SET status = 'escalated', escalated_by = ?, escalated_reason = ?, updated_at = ? WHERE id = ?",
        args: [me.uid, escReason, ts, id]
      });
      await log(me, "report_escalate", `${label(t)}: ${escReason}`);
      await notifyHigherStaff(`Escalated report on @${t.username || "user"} (ban review requested): ${escReason}. Review in /admin under Reports.`);
      return { data: { status: "escalated", banRequestId: reqId }, error: null };
    }
    if (action === "ban") {
      if (me.role === "moderator") throw new HttpError(403, "Moderators cannot ban users directly; escalate the report to an Admin instead.");
      const reason = note || rep.reason || "Violated community guidelines";
      await db.execute({ sql: "UPDATE users SET banned = 1, ban_reason = ?, sessions_valid_after = ? WHERE id = ?", args: [reason.slice(0, 200), ts, t.id] });
      forget(t.id);
      await db.execute({ sql: "UPDATE user_reports SET status = 'resolved', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, `Banned: ${reason}`, ts, id] });
      await log(me, "report_ban", `${label(t)}: ${reason}`);
      return { data: { status: "resolved" }, error: null };
    }
    throw new HttpError(400, "Unknown report action");
  }));

  app.post("/api/admin/ban-requests/:id/resolve", wrap(async req => {
    const me = needAdmin(req);
    if (me.role === "moderator") throw new HttpError(403, "Only an Admin, Co-Owner, or Owner can approve or deny ban requests.");
    const id = String(req.params.id || "").trim();
    const br = (await run("SELECT * FROM ban_requests WHERE id = ?", [id]))[0];
    if (!br) throw new HttpError(404, "Ban request not found");
    const approve = req.body?.approve === true;
    const note = String(req.body?.note || "").trim().slice(0, 300);
    const ts = nowIso();
    const t = await targetOf(br.target_id);
    mayAct(me, t);
    if (approve) {
      const reason = (note || br.reason || "Approved moderator ban request").slice(0, 200);
      await db.execute({ sql: "UPDATE users SET banned = 1, ban_reason = ?, sessions_valid_after = ? WHERE id = ?", args: [reason, ts, t.id] });
      forget(t.id);
      await db.execute({ sql: "UPDATE ban_requests SET status = 'approved', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, note || reason, ts, id] });
      if (br.report_id) {
        await db.execute({ sql: "UPDATE user_reports SET status = 'resolved', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, `Banned: ${reason}`, ts, br.report_id] });
      }
      await log(me, "ban_request_approved", `${label(t)}: ${reason}`);
      return { data: { status: "approved" }, error: null };
    } else {
      await db.execute({ sql: "UPDATE ban_requests SET status = 'denied', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, note || "Denied", ts, id] });
      if (br.report_id) {
        await db.execute({ sql: "UPDATE user_reports SET status = 'resolved', reviewed_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?", args: [me.uid, `Ban request denied${note ? ": " + note : ""}`, ts, br.report_id] });
      }
      await log(me, "ban_request_denied", `${label(t)}${note ? ": " + note : ""}`);
      return { data: { status: "denied" }, error: null };
    }
  }));

  /* ---------- Owner & Co-Owner account deletion (logged) ---------- */
  app.post("/api/admin/delete-user", wrap(async req => {
    const me = needAdmin(req);
    if (!["owner", "co_owner"].includes(me.role)) throw new HttpError(403, "Only the owner or co-owner can delete user accounts.");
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
    await db.execute({ sql: "DELETE FROM tiktok_auto_schedules WHERE user_id = ?", args: [uid] }).catch(() => {});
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
    const me = needAdmin(req); if (!["owner", "co_owner"].includes(me.role)) throw new HttpError(403, "Only the owner or co-owner can see the log");
    return { data: await run(`SELECT l.action, l.detail, l.created_at, p.username AS admin FROM admin_log l LEFT JOIN profiles p ON p.id = l.admin_id ORDER BY l.id DESC LIMIT 100`), error: null };
  }));

  /* ---------- Storage Cleanup & Video Stats ---------- */
  app.get("/api/admin/video-stats", wrap(async req => {
    needAdmin(req);
    const totalRow = (await run("SELECT COUNT(*) AS c FROM videos"))[0];
    const topUploaders = await run(
      `SELECT v.user_id AS id, p.username, p.display_name, u.email, u.role, COUNT(*) AS video_count
       FROM videos v
       LEFT JOIN users u ON u.id = v.user_id
       LEFT JOIN profiles p ON p.id = v.user_id
       GROUP BY v.user_id
       ORDER BY video_count DESC
       LIMIT 30`
    );
    return { data: { totalVideos: Number(totalRow?.c || 0), topUploaders }, error: null };
  }));

  app.post("/api/admin/purge-user-videos", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can bulk-delete videos.");
    const t = await targetOf(req.body?.userId);
    const keepCount = Math.max(0, Math.floor(Number(req.body?.keepCount || 0)));
    const notifyUser = req.body?.notifyUser !== false;
    const allVids = await run("SELECT id, storage_path FROM videos WHERE user_id = ? ORDER BY created_at DESC", [t.id]);
    const toDelete = keepCount > 0 ? allVids.slice(keepCount) : allVids;
    if (!toDelete.length) return { data: { deletedCount: 0, remaining: allVids.length }, error: null };

    const r2Keys = toDelete.filter(v => v.storage_path).map(v => `videos/${v.storage_path}`);
    for (const v of toDelete) {
      await db.batch([
        { sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM video_sounds WHERE video_id = ?", args: [v.id] },
        { sql: "DELETE FROM videos WHERE id = ?", args: [v.id] }
      ], "write");
    }
    if (r2Keys.length && removeFromR2) await removeFromR2(r2Keys).catch(() => {});
    if (notifyUser) {
      const msg = keepCount > 0
        ? `Storage cleanup: ${toDelete.length} of your older videos were removed so you stay within the storage limit (${keepCount} newest kept).`
        : `Storage cleanup: ${toDelete.length} of your videos were removed due to exceeding the upload limit.`;
      await db.execute({
        sql: "INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)",
        args: [NOTIF_ID, t.id, msg, nowIso()]
      }).catch(() => {});
    }
    await log(me, "purge_user_videos", `Deleted ${toDelete.length} videos from ${label(t)} (kept ${keepCount})`);
    return { data: { deletedCount: toDelete.length, remaining: allVids.length - toDelete.length }, error: null };
  }));

  /* ---------- Owner-only Danger Zone: Delete Everyone / Wipe All Videos ---------- */
  app.post("/api/admin/delete-everyone", wrap(async req => {
    const me = needAdmin(req);
    if (me.role !== "owner") throw new HttpError(403, "Only the owner can run a full wipe.");
    if (String(req.body?.confirmText || "").trim() !== "DELETE EVERYONE") {
      throw new HttpError(400, 'Type "DELETE EVERYONE" to confirm.');
    }
    const mode = req.body?.mode === "accounts_and_videos" ? "accounts_and_videos" : "videos_only";

    if (mode === "videos_only") {
      const vids = await run("SELECT id, storage_path FROM videos");
      const r2Keys = vids.filter(v => v.storage_path).map(v => `videos/${v.storage_path}`);
      await db.batch([
        { sql: "DELETE FROM likes", args: [] },
        { sql: "DELETE FROM comments", args: [] },
        { sql: "DELETE FROM video_views", args: [] },
        { sql: "DELETE FROM video_sounds", args: [] },
        { sql: "DELETE FROM videos", args: [] }
      ], "write");
      if (r2Keys.length && removeFromR2) {
        for (let i = 0; i < r2Keys.length; i += 100) {
          await removeFromR2(r2Keys.slice(i, i + 100)).catch(() => {});
        }
      }
      await log(me, "wipe_all_videos", `Deleted all ${vids.length} videos across the site`);
      return { data: { mode, deletedVideos: vids.length, deletedUsers: 0 }, error: null };
    }

    // accounts_and_videos: delete all non-staff regular users (preserves owner, co_owner, admin, moderator, system)
    const users = await run("SELECT id FROM users WHERE role = 'user' AND id != ?", [me.uid]);
    let deletedVideos = 0;
    const allR2Keys = [];
    for (const u of users) {
      const uid = u.id;
      const vids = await run("SELECT id, storage_path FROM videos WHERE user_id = ?", [uid]);
      const snds = await run("SELECT storage_path FROM sounds WHERE user_id = ?", [uid]);
      deletedVideos += vids.length;
      vids.filter(v => v.storage_path).forEach(v => allR2Keys.push(`videos/${v.storage_path}`));
      snds.filter(s => s.storage_path).forEach(s => allR2Keys.push(`sounds/${s.storage_path}`));
      for (const v of vids) {
        await db.batch([
          { sql: "DELETE FROM likes WHERE video_id = ?", args: [v.id] },
          { sql: "DELETE FROM comments WHERE video_id = ?", args: [v.id] },
          { sql: "DELETE FROM video_views WHERE video_id = ?", args: [v.id] },
          { sql: "DELETE FROM video_sounds WHERE video_id = ?", args: [v.id] }
        ], "write");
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
        { sql: "DELETE FROM stories WHERE user_id = ?", args: [uid] },
        { sql: "DELETE FROM sounds WHERE user_id = ?", args: [uid] },
        { sql: "DELETE FROM profiles WHERE id = ?", args: [uid] },
        { sql: "DELETE FROM users WHERE id = ?", args: [uid] }
      ], "write");
      await db.execute({ sql: "DELETE FROM tiktok_auto_schedules WHERE user_id = ?", args: [uid] }).catch(() => {});
      forget(uid);
    }
    if (allR2Keys.length && removeFromR2) {
      for (let i = 0; i < allR2Keys.length; i += 100) {
        await removeFromR2(allR2Keys.slice(i, i + 100)).catch(() => {});
      }
    }
    await log(me, "delete_everyone", `Deleted ${users.length} non-staff user(s) and ${deletedVideos} video(s)`);
    return { data: { mode, deletedUsers: users.length, deletedVideos }, error: null };
  }));

  return { needAdmin, log };
};
