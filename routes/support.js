const crypto = require("crypto");

module.exports = function mountSupport({ app, db, run, wrap, uidFrom, HttpError, limit, nowIso, ensure, needAdmin, log }) {
  /* ---------- Support Tickets (user) ---------- */
  app.get("/api/support/tickets", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const tickets = await run(
      "SELECT id, user_id, subject, message, status, created_at, updated_at FROM support_tickets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
      [uid]
    );
    for (const t of tickets) {
      t.replies = await run(`
        SELECT r.id, r.ticket_id, r.user_id, r.is_admin, r.body, r.created_at, p.username, p.display_name
        FROM support_replies r LEFT JOIN profiles p ON p.id = r.user_id
        WHERE r.ticket_id = ? ORDER BY r.id ASC LIMIT 100`, [t.id]);
    }
    return { data: tickets, error: null };
  }));

  app.post("/api/support/tickets", limit(10, 600000), wrap(async req => {
    await ensure();
    const uid = uidFrom(req);
    const contactEmail = String(req.body?.contact_email || "").trim().toLowerCase().slice(0, 120);
    if (!uid && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail))) {
      throw new HttpError(400, "Enter a valid contact email so we can reply to you.");
    }
    const subject = String(req.body?.subject || "").trim().slice(0, 120);
    const message = String(req.body?.message || "").trim().slice(0, 2000);
    if (subject.length < 3) throw new HttpError(400, "Subject must be at least 3 characters.");
    if (message.length < 5) throw new HttpError(400, "Message must be at least 5 characters.");
    const id = crypto.randomUUID(), ts = nowIso();
    const ticketUid = uid || "guest";
    await db.execute({
      sql: "INSERT INTO support_tickets (id, user_id, subject, message, status, contact_email, created_at, updated_at) VALUES (?,?,?,?, 'open', ?,?,?)",
      args: [id, ticketUid, subject, message, uid ? null : contactEmail, ts, ts]
    });
    return { data: { id, user_id: ticketUid, subject, message, status: "open", contact_email: uid ? null : contactEmail, created_at: ts, updated_at: ts, replies: [] }, error: null };
  }));

  app.post("/api/support/tickets/:id/reply", wrap(async req => {
    const uid = uidFrom(req); if (!uid) throw new HttpError(401, "Sign in required");
    const tid = String(req.params.id || "");
    const t = (await run("SELECT id, user_id, status FROM support_tickets WHERE id = ?", [tid]))[0];
    if (!t) throw new HttpError(404, "Ticket not found");
    if (t.user_id !== uid) throw new HttpError(403, "You can only reply to your own tickets.");
    const body = String(req.body?.body || "").trim().slice(0, 2000);
    if (!body) throw new HttpError(400, "Write a reply first.");
    const ts = nowIso();
    await db.batch([
      { sql: "INSERT INTO support_replies (ticket_id, user_id, is_admin, body, created_at) VALUES (?,?,0,?,?)", args: [tid, uid, body, ts] },
      { sql: "UPDATE support_tickets SET status = 'open', updated_at = ? WHERE id = ?", args: [ts, tid] }
    ], "write");
    return { data: true, error: null };
  }));

  /* ---------- Admin Support Tickets ---------- */
  app.get("/api/admin/support", wrap(async req => {
    needAdmin(req);
    const tickets = await run(`
      SELECT t.id, t.user_id, t.subject, t.message, t.status, t.contact_email, t.created_at, t.updated_at,
        COALESCE(p.username, 'guest') AS username, COALESCE(p.display_name, 'Guest') AS display_name, COALESCE(u.email, t.contact_email) AS email
      FROM support_tickets t
      LEFT JOIN profiles p ON p.id = t.user_id
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY CASE WHEN t.status = 'open' THEN 0 ELSE 1 END, t.updated_at DESC LIMIT 100`);
    for (const t of tickets) {
      t.replies = await run(`
        SELECT r.id, r.ticket_id, r.user_id, r.is_admin, r.body, r.created_at, p.username, p.display_name
        FROM support_replies r LEFT JOIN profiles p ON p.id = r.user_id
        WHERE r.ticket_id = ? ORDER BY r.id ASC LIMIT 100`, [t.id]);
    }
    return { data: tickets, error: null };
  }));

  app.post("/api/admin/support/:id/reply", wrap(async req => {
    const me = needAdmin(req);
    const tid = String(req.params.id || "");
    const t = (await run("SELECT id, user_id, subject, contact_email FROM support_tickets WHERE id = ?", [tid]))[0];
    if (!t) throw new HttpError(404, "Ticket not found");
    const body = String(req.body?.body || "").trim().slice(0, 2000);
    if (!body) throw new HttpError(400, "Write a reply first.");
    const status = ["open", "resolved", "closed"].includes(req.body?.status) ? req.body.status : "resolved";
    const ts = nowIso();
    await db.batch([
      { sql: "INSERT INTO support_replies (ticket_id, user_id, is_admin, body, created_at) VALUES (?,?,1,?,?)", args: [tid, me.uid, body, ts] },
      { sql: "UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?", args: [status, ts, tid] }
    ], "write");
    if (t.contact_email && app.locals.sendMail) {
      const baseUrl = (process.env.RENDER_EXTERNAL_URL || "https://webtok.onrender.com").replace(/\/+$/, "");
      const html = app.locals.buildEmailHtml ? app.locals.buildEmailHtml({
        title: "Support Ticket Reply",
        bannerBg: "#d0bcff",
        bannerFg: "#1d192b",
        greeting: "Hi there!",
        intro: `Web Tok Support replied to your ticket "${t.subject}":`,
        details: [["Reply", body], ["Status", status]],
        ctaLabel: "Open Web Tok",
        ctaUrl: `${baseUrl}/support`
      }) : undefined;
      app.locals.sendMail({
        to: t.contact_email,
        subject: `Re: ${t.subject} — Web Tok Support`,
        text: `Web Tok Support replied to your ticket "${t.subject}":\n\n${body}\n\nStatus: ${status}\n\n— The Web Tok Team`,
        html
      }).catch(e => console.warn("Guest ticket email error:", e.message));
    }
    await log(me, "support_reply", `${t.subject.slice(0, 60)} (${status})`);
    return { data: { status }, error: null };
  }));

  app.post("/api/admin/support/:id/status", wrap(async req => {
    const me = needAdmin(req);
    const tid = String(req.params.id || "");
    const status = ["open", "resolved", "closed"].includes(req.body?.status) ? req.body.status : null;
    if (!status) throw new HttpError(400, "Invalid status");
    await db.execute({ sql: "UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?", args: [status, nowIso(), tid] });
    await log(me, "support_status", `${tid}: ${status}`);
    return { data: { status }, error: null };
  }));
};
