/* Admin panel: users, role hierarchy (owner/co_owner/admin/moderator), temporary staff roles, content moderation, support tickets, applications, TikTok logs, audit log */
const sbc = window.supabase.createClient();
const $ = id => document.getElementById(id);
const STAFF_ROLES = ["moderator", "admin", "co_owner", "owner"];
const ROLE_RANK = { user: 0, moderator: 1, admin: 2, co_owner: 3, owner: 4, system: 5 };
const ROLE_LABELS = { owner: "Owner", co_owner: "Co-Owner", admin: "Admin", moderator: "Moderator", user: "User" };
let me = null;

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  kids.flat().forEach(c => e.append(c)); return e;
}
async function api(path, body) {
  const { data } = await sbc.auth.getSession(), s = data.session;
  if (!s) return { data: null, error: { message: "Guest session — sign in required", guest: true } };
  try {
    const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify(body) }
                                     : { headers: { Authorization: "Bearer " + s.access_token } });
    const raw = await r.text();
    let j = {};
    try { j = JSON.parse(raw); } catch {}
    if (r.ok && !j.error) return j;
    const msg = j.error?.message || j.message || (raw ? `HTTP ${r.status}: ${raw.replace(/<[^>]+>/g, " ").trim().slice(0, 160)}` : `HTTP ${r.status} ${r.statusText || "Request failed"}`);
    return { data: null, error: { message: msg, status: r.status } };
  } catch (e) {
    return { data: null, error: { message: e?.message || "Network request failed" } };
  }
}
const when = iso => iso ? new Date(iso).toLocaleString() : "";
function timeLeft(iso) {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "expired";
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ${mins % 60 ? (mins % 60) + "m " : ""}left`;
  const days = Math.floor(hrs / 24);
  return `${days}d left`;
}
function toast(msg) {
  const r = $("result");
  r.classList.remove("hidden");
  r.replaceChildren(h("div", { text: msg }), h("button", { class: "btn", style: "margin-top:8px", text: "Close", onclick: () => r.classList.add("hidden") }));
}

/* ----- users ----- */
async function loadUsers() {
  const q = $("q").value.trim();
  const r = await api("/api/admin/users" + (q ? "?q=" + encodeURIComponent(q) : ""));
  const box = $("ulist"); box.replaceChildren();
  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  if (!r.data.length) box.append(h("div", { class: "msg", text: "No users found." }));
  r.data.forEach(u => box.append(userCard(u)));
}
window.wtLoadUsers = loadUsers;

function userCard(u) {
  const isOwner = u.role === "owner";
  const canAct = !isOwner && u.role !== "system" && (ROLE_RANK[me] || 0) > (ROLE_RANK[u.role] || 0);
  const canResetPw = canAct && ["admin", "co_owner", "owner"].includes(me);
  const canManageRoles = canAct && ["co_owner", "owner"].includes(me);
  const canDeleteAcct = canAct && ["co_owner", "owner"].includes(me);

  const boxes = ["post", "comment", "message"].map(k => h("label", {}, h("input", { type: "checkbox", value: k, checked: u.restrictions.includes(k) || null, disabled: !canAct }), "can't " + k));
  const name = u.display_name || u.username || "(no profile)";
  const roleLabel = ROLE_LABELS[u.role] || u.role;
  const tempBadge = u.role_expires_at
    ? h("span", { class: "badge", title: "Expires " + when(u.role_expires_at), text: "Temp · " + timeLeft(u.role_expires_at) })
    : "";

  const acts = [];
  if (canResetPw) {
    acts.push(h("button", { class: "btn", text: "Reset password", onclick: () => resetPw(u) }));
  }
  if (canManageRoles) {
    if (me === "owner") {
      acts.push(h("button", { class: "btn", text: u.role === "co_owner" ? "Remove Co-Owner" : "Make Co-Owner", onclick: () => setRole(u, u.role === "co_owner" ? "user" : "co_owner") }));
    }
    acts.push(
      h("button", { class: "btn", text: u.role === "admin" ? "Remove admin" : "Make admin", onclick: () => setRole(u, u.role === "admin" ? "user" : "admin") }),
      h("button", { class: "btn", text: u.role === "moderator" ? "Remove mod" : "Make mod", onclick: () => setRole(u, u.role === "moderator" ? "user" : "moderator") }),
      h("button", { class: "btn", text: "Temp role", onclick: () => grantTempRole(u) }),
      h("button", { class: "btn", text: u.verified ? "Remove Verified" : "Verify User", onclick: async () => {
        const r = await api("/api/admin/set-verified", { userId: u.id, verified: !u.verified });
        if (r.error) return toast(r.error.message);
        toast(u.verified ? `Removed Verified badge from @${u.username || "user"}.` : `Verified @${u.username || "user"}!`);
        loadUsers();
      } })
    );
  }
  if (me === "moderator") {
    acts.push(h("button", { class: "btn bad", disabled: !canAct || u.banned, text: "Request Ban", onclick: () => requestBan(u) }));
  } else {
    acts.push(h("button", { class: "btn " + (u.banned ? "" : "bad"), disabled: !canAct, text: u.banned ? "Unsuspend" : "Suspend", onclick: () => ban(u) }));
  }
  if (canDeleteAcct) {
    acts.push(h("button", { class: "btn bad", text: "Delete account", onclick: () => deleteUser(u) }));
  }

  const card = h("div", { class: "card" },
    h("div", { class: "line" },
      h("div", {}, h("span", { class: "name", text: name }), h("span", { class: "sub", text: "  @" + (u.username || "?") }),
        u.verified ? h("span", { class: "badge ok", text: "✓ Verified" }) : "",
        u.role !== "user" ? h("span", { class: "badge role", text: roleLabel }) : "",
        tempBadge,
        u.banned ? h("span", { class: "badge bad", text: "suspended" }) : "",
        u.restrictions.length ? h("span", { class: "badge", text: "limited" }) : ""),
      h("div", { class: "sub", text: "Joined " + when(u.created_at) })),
    h("div", { class: "sub", text: u.email + (u.ban_reason ? "  ·  reason: " + u.ban_reason : "") + (u.role_expires_at ? "  ·  temp role ends " + when(u.role_expires_at) : "") }),
    h("div", { class: "acts" }, ...acts),
    h("div", { class: "acts" }, ...boxes, h("button", { class: "btn p", disabled: !canAct, text: "Save limits", onclick: () => saveLimits(u, card) })));
  return card;
}

async function resetPw(u) {
  const pw = await wtPrompt({
    title: `Set password for @${u.username}`,
    message: "Type the new password directly (at least 6 characters). They will be signed out everywhere.",
    placeholder: "Enter new password…",
    icon: "lock_reset",
    confirmText: "Set password",
    danger: true
  });
  if (pw === null) return;
  const nextPw = pw.trim();
  if (nextPw.length < 6) return toast("Password must be at least 6 characters.");
  const r = await api("/api/admin/set-password", { userId: u.id, password: nextPw });
  if (r.error) return toast(`Password reset failed: ${r.error.message}`);
  toast(`Password updated for @${r.data.username} (${r.data.email}).`);
}

async function setRole(u, role, durationMinutes = 0) {
  const roleName = ROLE_LABELS[role] || role;
  const isDemote = role === "user";
  const ok = await wtConfirm({
    title: isDemote ? `Remove staff role from @${u.username}?` : `Make @${u.username} a ${roleName}?`,
    message: isDemote
      ? "They will return to a regular user account."
      : durationMinutes > 0
        ? `They will get temporary ${roleName} access for ${durationMinutes} minute(s) and automatically return to a regular user afterward.`
        : `They will be granted ${roleName} access on Web Tok.`,
    icon: "admin_panel_settings",
    confirmText: isDemote ? "Remove" : `Make ${roleName}`,
    danger: isDemote
  });
  if (!ok) return;
  const r = await api("/api/admin/set-role", { userId: u.id, role, durationMinutes });
  if (r.error) return toast(r.error.message);
  toast(r.data?.role_expires_at
    ? `Granted @${u.username} temporary ${roleName} until ${when(r.data.role_expires_at)}.`
    : `Updated @${u.username} to ${roleName}.`);
  loadUsers();
}

async function grantTempRole(u) {
  const pickRole = await wtPrompt({
    title: `Temporary staff role for @${u.username}`,
    message: 'Type "moderator" or "admin":',
    placeholder: "moderator or admin",
    defaultValue: "moderator",
    icon: "schedule",
    confirmText: "Next"
  });
  if (pickRole === null) return;
  const role = pickRole.trim().toLowerCase();
  if (!["moderator", "admin"].includes(role)) return toast('Role must be "moderator" or "admin".');
  const minsRaw = await wtPrompt({
    title: `How long should @${u.username} have ${ROLE_LABELS[role]}?`,
    message: "Enter duration in minutes (e.g. 30 for 30m, 60 for 1h, 1440 for 24h, 10080 for 7d):",
    placeholder: "60",
    defaultValue: "60",
    icon: "timer",
    confirmText: "Grant temp role"
  });
  if (minsRaw === null) return;
  const mins = Math.round(Number(minsRaw));
  if (!Number.isFinite(mins) || mins < 1 || mins > 525600) return toast("Enter a number between 1 and 525600 minutes.");
  const r = await api("/api/admin/set-role", { userId: u.id, role, durationMinutes: mins });
  if (r.error) return toast(r.error.message);
  toast(`Granted @${u.username} temporary ${ROLE_LABELS[role]} until ${when(r.data?.role_expires_at)}.`);
  loadUsers();
}

async function ban(u) {
  let reason = "";
  if (!u.banned) {
    reason = await wtPrompt({
      title: `Suspend @${u.username}?`,
      message: "Optional reason (they will see it when trying to sign in):",
      placeholder: "Reason for suspension…",
      icon: "block",
      confirmText: "Suspend",
      danger: true
    });
    if (reason === null) return;
  }
  const r = await api("/api/admin/ban", { userId: u.id, banned: !u.banned, reason }); if (r.error) toast(r.error.message); loadUsers();
}

async function deleteUser(u) {
  const ok = await wtConfirm({
    title: `Delete @${u.username}?`,
    message: `Permanently delete @${u.username || "?"} (${u.email}) and all of their videos, comments, messages, and data? This cannot be undone.`,
    icon: "delete_forever",
    confirmText: "Delete account",
    danger: true
  });
  if (!ok) return;
  const r = await api("/api/admin/delete-user", { userId: u.id });
  if (r.error) return toast(`Delete failed: ${r.error.message}`);
  toast(`Deleted account @${r.data.username || "?"} (${r.data.email}).`);
  loadUsers();
}

async function saveLimits(u, card) {
  const list = [...card.querySelectorAll("input[type=checkbox]:checked")].map(x => x.value);
  const r = await api("/api/admin/restrict", { userId: u.id, restrictions: list }); toast(r.error ? r.error.message : `Saved limits for @${u.username}.`); loadUsers();
}

/* ----- content ----- */
async function loadContent() {
  const box = $("content"); box.replaceChildren(h("div", { class: "msg", text: "Loading…" }));
  const r = await api("/api/admin/content");
  box.replaceChildren();
  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  box.append(h("h2", { text: "Recent videos", style: "margin:8px 0" }));
  r.data.videos.forEach(v => box.append(h("div", { class: "card line" },
    h("div", {}, h("div", { class: "name", text: v.title }), h("div", { class: "sub", text: "@" + (v.username || "?") + " · " + when(v.created_at) }), h("a", { href: v.video_url, target: "_blank", rel: "noopener", text: "Open video" })),
    h("button", { class: "btn bad", text: "Delete", onclick: async () => {
      const ok = await wtConfirm({ title: "Delete video?", message: `Delete the video "${v.title}"?`, icon: "delete", confirmText: "Delete", danger: true });
      if (!ok) return;
      const x = await api("/api/admin/delete-video", { videoId: v.id }); if (x.error) toast(x.error.message); loadContent();
    } }))));
  box.append(h("h2", { text: "Recent comments", style: "margin:16px 0 8px" }));
  r.data.comments.forEach(c => box.append(h("div", { class: "card line" },
    h("div", {}, h("div", { class: "name", text: c.text.length > 140 ? c.text.slice(0, 140) + "…" : c.text }), h("div", { class: "sub", text: "@" + (c.username || "?") + " · " + when(c.created_at) })),
    h("button", { class: "btn bad", text: "Delete", onclick: async () => { const x = await api("/api/admin/delete-comment", { commentId: c.id }); if (x.error) toast(x.error.message); loadContent(); } }))));
}

/* ----- support tickets ----- */
async function loadSupport() {
  const box = $("support"); box.replaceChildren(h("div", { class: "msg", text: "Loading support tickets…" }));
  const r = await api("/api/admin/support");
  box.replaceChildren();
  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  if (!r.data.length) { box.append(h("div", { class: "msg", text: "No support tickets yet." })); return; }
  r.data.forEach(t => {
    const sel = h("select", { style: "width:auto;margin:0;padding:8px 14px" },
      ...["open", "resolved", "closed"].map(s => h("option", { value: s, selected: t.status === s || null, text: s }))
    );
    sel.onchange = async () => {
      const x = await api(`/api/admin/support/${encodeURIComponent(t.id)}/status`, { status: sel.value });
      if (x.error) toast(x.error.message);
      else loadSupport();
    };
    const repIn = h("textarea", { rows: 2, maxlength: 2000, placeholder: "Write a response to this ticket…", style: "margin-top:10px" });
    const sendBtn = h("button", { class: "btn p", text: "Send reply & mark resolved" });
    sendBtn.onclick = async () => {
      const body = repIn.value.trim();
      if (!body) return toast("Write a reply first.");
      sendBtn.disabled = true;
      const x = await api(`/api/admin/support/${encodeURIComponent(t.id)}/reply`, { body, status: "resolved" });
      if (x.error) { toast(x.error.message); sendBtn.disabled = false; return; }
      toast("Support reply sent.");
      loadSupport();
    };
    const repliesEl = (t.replies || []).map(rep => h("div", { class: "tk-rep" + (rep.is_admin ? " adm" : "") },
      h("div", { class: "sub", text: `${rep.is_admin ? "Staff (@" + (rep.username || "staff") + ")" : "@" + (rep.username || "user")} · ${when(rep.created_at)}` }),
      h("div", { text: rep.body, style: "white-space:pre-wrap;margin-top:3px" })
    ));
    box.append(h("div", { class: "card" },
      h("div", { class: "line" },
        h("div", {}, h("span", { class: "name", text: t.subject }), h("span", { class: "badge " + (t.status === "open" ? "role" : ""), text: t.status })),
        sel),
      h("div", { class: "sub", style: "margin:4px 0 8px", text: `@${t.username || "?"} (${t.email || ""}) · ${when(t.created_at)}` }),
      h("div", { text: t.message, style: "white-space:pre-wrap;line-height:1.45" }),
      ...repliesEl,
      repIn,
      h("div", { class: "acts", style: "margin-top:0" }, sendBtn)
    ));
  });
}

/* ----- applications (Verification Applications + Admin Applications) ----- */
async function loadApps() {
  const box = $("apps"); box.replaceChildren(h("div", { class: "msg", text: "Loading applications…" }));
  const isOwnerOrCo = ["owner", "co_owner"].includes(me);
  const [r, vr] = await Promise.all([
    api("/api/admin/applications"),
    isOwnerOrCo ? api("/api/admin/verifications") : Promise.resolve({ data: [] })
  ]);
  box.replaceChildren();

  if (isOwnerOrCo) {
    box.append(h("h2", { style: "margin:4px 0 10px", text: "Verification Applications" }));
    if (vr.error) {
      box.append(h("div", { class: "msg", text: vr.error.message }));
    } else if (!vr.data || !vr.data.length) {
      box.append(h("div", { class: "msg", text: "No verification applications yet." }));
    } else {
      vr.data.forEach(a => {
        const st = a.stats || {};
        const aiBadge = a.ai_verdict
          ? h("span", { class: "badge " + (a.ai_verdict === "YES" ? "ok" : "bad"), text: `AI: ${a.ai_verdict}${a.ai_score ? ` (${a.ai_score}/10)` : ""}` })
          : "";
        const statusBadge = h("span", { class: "badge " + (a.status === "approved" ? "ok" : a.status === "declined" ? "bad" : "role"), text: a.status });
        const acts = [];
        if (a.status === "pending") {
          acts.push(
            h("button", { class: "btn p", text: "Accept & Verify", onclick: async () => {
              const ok = await wtConfirm({
                title: `Verify @${a.username || "user"}?`,
                message: "They will receive the Verified checkmark on their profile, bio, and video previews.",
                icon: "verified",
                confirmText: "Accept & Verify"
              });
              if (!ok) return;
              const res = await api(`/api/admin/verifications/${encodeURIComponent(a.id)}/decide`, { decision: "approved" });
              if (res.error) return toast(res.error.message);
              toast(`Verified @${a.username || "user"}!`);
              loadApps();
            }}),
            h("button", { class: "btn bad", text: "Decline", onclick: async () => {
              const note = await wtPrompt({
                title: `Decline @${a.username || "user"}?`,
                message: "Optional reason to send to the user:",
                placeholder: "Reason for declining (optional)…",
                icon: "block",
                confirmText: "Decline",
                danger: true
              });
              if (note === null) return;
              const res = await api(`/api/admin/verifications/${encodeURIComponent(a.id)}/decide`, { decision: "declined", note: note.trim() });
              if (res.error) return toast(res.error.message);
              toast(`Declined verification for @${a.username || "user"}.`);
              loadApps();
            }})
          );
        }
        box.append(h("div", { class: "card" },
          h("div", { class: "line" },
            h("div", {},
              h("span", { class: "name", text: a.display_name || a.username || "(user)" }),
              h("span", { class: "sub", text: `  @${a.username || "?"}` }),
              statusBadge,
              aiBadge
            ),
            h("div", { class: "sub", text: "Applied " + when(a.created_at) })
          ),
          h("div", { class: "sub", style: "margin:4px 0 8px", text: `${a.email || ""} · ${st.followers ?? 0} followers · ${st.videos ?? 0} videos · ${st.likesReceived ?? 0} likes received · ${st.communityActions ?? 0} community actions` }),
          a.bio ? h("div", { class: "tk-rep" }, h("b", { text: "Bio: " }), a.bio) : "",
          h("div", { class: "tk-rep" }, h("b", { text: "Why verify: " }), a.reason || ""),
          a.extra ? h("div", { class: "tk-rep" }, h("b", { text: "Extra notes: " }), a.extra) : "",
          h("div", { class: "tk-rep adm" },
            h("div", { class: "sub", style: "font-weight:700;margin-bottom:3px", text: `AI Account Overview — ${a.ai_verdict || "PENDING"}${a.ai_score ? ` (${a.ai_score}/10)` : ""}` }),
            h("div", { text: a.ai_reason || "No AI overview." })
          ),
          a.decision_note ? h("div", { class: "sub", style: "margin-top:6px", text: `Decision note: ${a.decision_note}` }) : "",
          acts.length ? h("div", { class: "acts" }, ...acts) : ""
        ));
      });
    }
    box.append(h("h2", { style: "margin:20px 0 10px", text: "Admin Applications" }));
  }

  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  if (!r.data.length) { box.append(h("div", { class: "msg", text: "No admin applications yet." })); return; }
  r.data.forEach(a => {
    const ans = a.answers || {};
    const aiBadge = a.ai_verdict
      ? h("span", { class: "badge " + (a.ai_verdict === "APPROVE" ? "ok" : a.ai_verdict === "DENY" ? "bad" : ""), text: `AI: ${a.ai_verdict}${a.ai_score ? ` (${a.ai_score}/10)` : ""}` })
      : "";
    const statusBadge = h("span", { class: "badge " + (a.status === "approved" ? "ok" : a.status === "denied" ? "bad" : "role"), text: a.status });
    const acts = [];
    if (a.status === "pending") {
      if (["owner", "co_owner"].includes(me)) {
        acts.push(
          h("button", { class: "btn p", text: "Yes · Approve & Make Admin", onclick: async () => {
            const ok = await wtConfirm({ title: `Approve @${a.username || "user"}?`, message: "This will grant them Admin access right away.", icon: "verified_user", confirmText: "Yes, make admin" });
            if (!ok) return;
            const res = await api(`/api/admin/applications/${encodeURIComponent(a.id)}/decide`, { decision: "approved" });
            if (res.error) return toast(res.error.message);
            toast(`Approved @${a.username || "user"} as an Admin.`);
            loadApps();
          }}),
          h("button", { class: "btn bad", text: "No · Deny", onclick: async () => {
            const reason = await wtPrompt({
              title: `Deny @${a.username || "user"}?`,
              message: "They will remain a regular user and receive a message with the reason (leave blank to send the AI's reason):",
              placeholder: a.ai_reason ? `Default: ${a.ai_reason.slice(0, 120)}` : "Reason for denial…",
              icon: "block",
              confirmText: "No, deny",
              danger: true
            });
            if (reason === null) return;
            const res = await api(`/api/admin/applications/${encodeURIComponent(a.id)}/decide`, { decision: "denied", reason: reason.trim() });
            if (res.error) return toast(res.error.message);
            toast(`Denied application from @${a.username || "user"} and sent them the reason.`);
            loadApps();
          }})
        );
      } else {
        acts.push(h("div", { class: "sub", text: "Awaiting owner / co-owner decision (Yes/No)." }));
      }
    }
    box.append(h("div", { class: "card" },
      h("div", { class: "line" },
        h("div", {}, h("span", { class: "name", text: a.display_name || a.username || "(user)" }), h("span", { class: "sub", text: `  @${a.username || "?"}` }), statusBadge, aiBadge),
        h("div", { class: "sub", text: "Applied " + when(a.created_at) })),
      h("div", { class: "sub", style: "margin:4px 0 8px", text: `${a.email || ""} · Joined ${when(a.user_created_at)}` }),
      h("div", { class: "tk-rep" }, h("b", { text: "Why become admin: " }), ans.why || ""),
      h("div", { class: "tk-rep" }, h("b", { text: "Moderation approach: " }), ans.moderation || ""),
      h("div", { class: "tk-rep" }, h("b", { text: "Activity & improvements: " }), ans.activity || ""),
      ans.extra ? h("div", { class: "tk-rep" }, h("b", { text: "Extra notes: " }), ans.extra) : "",
      h("div", { class: "tk-rep adm" }, h("div", { class: "sub", style: "font-weight:700;margin-bottom:3px", text: "AI Evaluation" }), h("div", { text: a.ai_reason || "No AI notes." })),
      acts.length ? h("div", { class: "acts" }, ...acts) : ""
    ));
  });
}

/* ----- tiktok auto-uploader logs (moderator + admin + co_owner + owner) ----- */
async function loadTikTokLogs() {
  const box = $("ttLogs");
  if (!box) return;
  box.replaceChildren(h("div", { class: "msg", text: "Loading auto-uploader logs…" }));
  const r = await api("/api/admin/tiktok-logs");
  box.replaceChildren();
  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  const { logs = [], schedules = [] } = r.data || {};
  box.append(h("div", { class: "line", style: "margin-bottom:8px" },
    h("h2", { text: `TikTok Auto-Uploader (${schedules.length} schedules)` }),
    h("button", { class: "btn", text: "Refresh", onclick: loadTikTokLogs })
  ));
  if (!schedules.length) {
    box.append(h("div", { class: "msg", text: "No active TikTok auto-upload schedules." }));
  } else {
    schedules.forEach(s => {
      const ownerLabel = s.owner_exists === 0
        ? "Deleted account"
        : `@${s.owner_username || "user"}`;
      const toggleBtn = h("button", {
        class: "btn " + (s.enabled ? "d" : "p"),
        text: s.enabled ? "Turn Off" : "Turn On",
        onclick: async () => {
          toggleBtn.disabled = true;
          const res = await api(`/api/admin/tiktok-schedules/${encodeURIComponent(s.id)}/toggle`, {});
          if (res.error) {
            alert(res.error.message);
            toggleBtn.disabled = false;
            return;
          }
          loadTikTokLogs();
        }
      });
      const delBtn = h("button", {
        class: "btn d",
        text: "Delete",
        onclick: async () => {
          const ok = typeof wtConfirm === "function"
            ? await wtConfirm({
                title: `Delete @${s.tiktok_username} auto-uploader?`,
                message: `This will permanently remove the TikTok auto-upload schedule for @${s.tiktok_username} (Owner: ${ownerLabel}).`,
                confirmText: "Delete",
                danger: true
              })
            : confirm(`Delete TikTok auto-uploader for @${s.tiktok_username}?`);
          if (!ok) return;
          delBtn.disabled = true;
          const res = await api(`/api/admin/tiktok-schedules/${encodeURIComponent(s.id)}/delete`, {});
          if (res.error) {
            alert(res.error.message);
            delBtn.disabled = false;
            return;
          }
          loadTikTokLogs();
        }
      });
      box.append(h("div", { class: "card" },
        h("div", { class: "line" },
          h("div", {},
            h("span", { class: "name", text: `@${s.tiktok_username} · Every ${s.interval_minutes}m` }),
            h("span", { class: "badge " + (s.enabled ? "ok" : "bad"), style: "margin-left:8px", text: s.enabled ? "Active" : "Off" }),
            s.owner_exists === 0 ? h("span", { class: "badge bad", style: "margin-left:6px", text: "Deleted account" }) : "",
            h("div", { class: "sub", text: `Owner: ${ownerLabel} · ${s.last_status || "Waiting"}` })
          ),
          h("div", { class: "sub", text: s.last_run_at ? "Last run " + when(s.last_run_at) : "Not run yet" })
        ),
        h("div", { class: "acts", style: "margin-top:8px" }, toggleBtn, delBtn)
      ));
    });
  }
  box.append(h("h2", { text: "Recent Auto-Uploader Runs", style: "margin:16px 0 8px" }));
  if (!logs.length) {
    box.append(h("div", { class: "msg", text: "No auto-uploader runs logged yet." }));
  } else {
    logs.forEach(l => box.append(h("div", { class: "card" },
      h("div", { class: "line" },
        h("div", {},
          h("span", { class: "badge " + (l.status === "posted" || l.status === "resumed" ? "ok" : l.status === "night_pause" ? "" : "bad"), text: l.status }),
          h("span", { class: "name", style: "margin-left:8px", text: `@${l.tiktok_username}` }),
          h("span", { class: "sub", text: `  (owner: ${l.owner_username ? "@" + l.owner_username : "deleted/unknown"})` })
        ),
        h("div", { class: "sub", text: when(l.created_at) })
      ),
      h("div", { class: "sub", style: "margin-top:4px", text: l.details || "" })
    )));
  }
}

/* ----- log (owner & co_owner) ----- */
async function loadLog() {
  const box = $("log"); box.replaceChildren();
  const r = await api("/api/admin/log");
  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  if (!r.data.length) box.append(h("div", { class: "msg", text: "Nothing yet." }));
  r.data.forEach(l => box.append(h("div", { class: "card" }, h("div", { class: "name", text: l.action.replace(/_/g, " ") }), h("div", { class: "sub", text: `${l.detail || ""}  ·  by @${l.admin || "?"}  ·  ${when(l.created_at)}` }))));
}

(() => {
  const tabsBar = document.querySelector(".tabs");
  const appEl = $("app");
  if (tabsBar && appEl && !$("ttLogs")) {
    const btn = h("button", { class: "btn", id: "ttLogsTab", "data-tab": "ttLogs", text: "TikTok Logs" });
    const logTab = $("logTab");
    if (logTab && logTab.parentNode === tabsBar) tabsBar.insertBefore(btn, logTab);
    else tabsBar.append(btn);
    appEl.append(h("section", { id: "ttLogs", class: "hidden" }));
  }
})();
async function requestBan(u) {
  const reason = await wtPrompt({
    title: `Request ban for @${u.username || "user"}`,
    message: "Moderators can only set limits. Explain why this user should be banned and it will be sent up to an Admin.",
    placeholder: "Reason for ban request…",
    icon: "gavel",
    confirmText: "Send to Admin",
    danger: true
  });
  if (reason === null || !reason.trim()) return;
  const r = await api("/api/admin/request-ban", { userId: u.id, reason: reason.trim() });
  if (r.error) return toast(r.error.message);
  toast(`Ban request for @${u.username || "user"} sent up to Admins.`);
}

async function loadReports() {
  const box = $("reports");
  box.replaceChildren(h("div", { class: "msg", text: "Loading reports…" }));
  const r = await api("/api/admin/reports");
  box.replaceChildren();
  if (r.error) { box.append(h("div", { class: "msg", text: r.error.message })); return; }
  const { reports = [], banRequests = [] } = r.data || {};
  const isHigher = ["admin", "co_owner", "owner"].includes(me);

  box.append(h("h2", { style: "margin:8px 0", text: "Escalated Ban Requests" }));
  if (!banRequests.length) {
    box.append(h("div", { class: "msg", text: "No ban requests." }));
  } else {
    banRequests.forEach(b => {
      const acts = [];
      if (b.status === "pending" && isHigher) {
        acts.push(
          h("button", { class: "btn bad", text: "Approve & Ban", onclick: async () => {
            const res = await api(`/api/admin/ban-requests/${encodeURIComponent(b.id)}/resolve`, { approve: true });
            if (res.error) return toast(res.error.message);
            toast(`Banned @${b.target_username || "user"}.`);
            loadReports();
          }}),
          h("button", { class: "btn", text: "Deny", onclick: async () => {
            const res = await api(`/api/admin/ban-requests/${encodeURIComponent(b.id)}/resolve`, { approve: false });
            if (res.error) return toast(res.error.message);
            loadReports();
          }})
        );
      }
      box.append(h("div", { class: "card" },
        h("div", { class: "line" },
          h("div", {},
            h("span", { class: "name", text: `@${b.target_username || "user"}` }),
            h("span", { class: "badge " + (b.status === "pending" ? "bad" : b.status === "approved" ? "ok" : ""), text: b.status })
          ),
          h("div", { class: "sub", text: `Requested by @${b.requester_username || "mod"} (${ROLE_LABELS[b.requester_role] || b.requester_role}) · ${when(b.created_at)}` })
        ),
        h("div", { class: "sub", style: "margin:6px 0", text: "Reason: " + b.reason }),
        b.resolution_note ? h("div", { class: "sub", text: "Resolution: " + b.resolution_note }) : "",
        acts.length ? h("div", { class: "acts" }, ...acts) : ""
      ));
    });
  }

  box.append(h("h2", { style: "margin:18px 0 8px", text: "AI-Triaged User Reports (Score 3–5)" }));
  if (!reports.length) {
    box.append(h("div", { class: "msg", text: "No reports flagged for staff review." }));
  } else {
    reports.forEach(rep => {
      const boxes = ["post", "comment", "message"].map(k =>
        h("label", {}, h("input", { type: "checkbox", value: k, checked: (rep.target_restrictions || []).includes(k) || null }), "can't " + k)
      );
      const card = h("div", { class: "card" });
      const acts = [];
      if (rep.status === "pending_staff" || rep.status === "escalated") {
        acts.push(h("button", { class: "btn p", text: "Set Limit", onclick: async () => {
          const restrictions = [...card.querySelectorAll("input[type=checkbox]:checked")].map(x => x.value);
          const res = await api(`/api/admin/reports/${encodeURIComponent(rep.id)}/resolve`, { action: "limit", restrictions });
          if (res.error) return toast(res.error.message);
          toast(`Limits updated for @${rep.target_username || "user"}.`);
          loadReports();
        }}));
        if (me === "moderator" && rep.status !== "escalated") {
          acts.push(h("button", { class: "btn bad", text: "Escalate to Admin (Ban)", onclick: async () => {
            const note = await wtPrompt({
              title: `Escalate @${rep.target_username || "user"} to Admin`,
              message: "Add a note explaining why an Admin should ban this user:",
              placeholder: rep.reason || "Reason for ban…",
              icon: "gavel",
              confirmText: "Escalate",
              danger: true
            });
            if (note === null) return;
            const res = await api(`/api/admin/reports/${encodeURIComponent(rep.id)}/resolve`, { action: "escalate", note: note.trim() });
            if (res.error) return toast(res.error.message);
            toast("Report escalated to Admins.");
            loadReports();
          }}));
        }
        if (isHigher) {
          acts.push(h("button", { class: "btn bad", text: "Ban User", onclick: async () => {
            const res = await api(`/api/admin/reports/${encodeURIComponent(rep.id)}/resolve`, { action: "ban", note: rep.reason });
            if (res.error) return toast(res.error.message);
            toast(`Banned @${rep.target_username || "user"}.`);
            loadReports();
          }}));
        }
        acts.push(h("button", { class: "btn", text: "Dismiss", onclick: async () => {
          const res = await api(`/api/admin/reports/${encodeURIComponent(rep.id)}/resolve`, { action: "dismiss" });
          if (res.error) return toast(res.error.message);
          loadReports();
        }}));
      }
      card.append(
        h("div", { class: "line" },
          h("div", {},
            h("span", { class: "name", text: `@${rep.target_username || "user"}` }),
            h("span", { class: "badge " + (rep.ai_score >= 4 ? "bad" : "role"), text: `AI Score ${rep.ai_score}/5` }),
            h("span", { class: "badge", text: rep.status })
          ),
          h("div", { class: "sub", text: `Reported by @${rep.reporter_username || "user"} · ${when(rep.created_at)}` })
        ),
        h("div", { class: "sub", style: "margin:4px 0", text: `Reason: ${rep.reason}${rep.details ? " — " + rep.details : ""}` }),
        rep.ai_summary ? h("div", { class: "sub", style: "margin:4px 0", text: `AI Summary: ${rep.ai_summary}` }) : "",
        rep.resolution_note ? h("div", { class: "sub", text: `Resolution: ${rep.resolution_note}` }) : "",
        (rep.status === "pending_staff" || rep.status === "escalated") ? h("div", { class: "acts" }, ...boxes) : "",
        acts.length ? h("div", { class: "acts" }, ...acts) : ""
      );
      box.append(card);
    });
  }
}

document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("on", x === b));
  ["users", "reports", "content", "support", "apps", "ttLogs", "log"].forEach(t => { const el = $(t); if (el) el.classList.toggle("hidden", t !== b.dataset.tab); });
  if (b.dataset.tab === "reports") loadReports();
  if (b.dataset.tab === "content") loadContent();
  if (b.dataset.tab === "support") loadSupport();
  if (b.dataset.tab === "apps") loadApps();
  if (b.dataset.tab === "ttLogs") loadTikTokLogs();
  if (b.dataset.tab === "log") loadLog();
});
let qt = null; $("q").oninput = () => { clearTimeout(qt); qt = setTimeout(loadUsers, 300); };

(async () => {
  const r = await api("/api/admin/me");
  if (r.error || !STAFF_ROLES.includes(r.data?.role)) {
    $("app")?.remove();
    const denied = $("denied");
    const isGuest = !!r.error?.guest;
    const formWrap = h("div", { class: "hidden", style: "margin-top:16px;padding-top:14px;border-top:1px solid var(--surface)" });
    const statusWrap = h("div", { style: "margin:10px 0" });
    const applyBtn = !isGuest ? h("button", { class: "btn p", text: "Apply to become an Admin", onclick: () => formWrap.classList.toggle("hidden") }) : "";

    if (!isGuest) {
      const qWhy = h("textarea", { rows: 2, maxlength: 800, placeholder: "Why do you want to be an admin on Web Tok?" });
      const qMod = h("textarea", { rows: 2, maxlength: 800, placeholder: "How would you handle spam, rule-breaking videos, or user disputes?" });
      const qAct = h("textarea", { rows: 2, maxlength: 600, placeholder: "How active are you and what would you help improve?" });
      const qExt = h("textarea", { rows: 2, maxlength: 600, placeholder: "Anything else the owner & admins should know? (optional)" });
      const hint = h("div", { class: "sub", style: "margin-bottom:10px" });
      const subBtn = h("button", { class: "btn p", text: "Submit Admin Application", onclick: async () => {
        subBtn.disabled = true; hint.textContent = "Submitting & running AI review…";
        const res = await api("/api/admin-applications", { why: qWhy.value.trim(), moderation: qMod.value.trim(), activity: qAct.value.trim(), extra: qExt.value.trim() });
        if (res.error) { hint.textContent = res.error.message; subBtn.disabled = false; return; }
        formWrap.classList.add("hidden");
        applyBtn.classList.add("hidden");
        statusWrap.replaceChildren(h("div", { class: "tk-rep adm", text: "Application submitted! The AI reviewed your answers and sent your application to the owner for a Yes/No decision." }));
      }});
      formWrap.append(
        h("div", { class: "name", style: "margin-bottom:6px", text: "Admin Application Form" }),
        h("label", { class: "lbl-q", text: "1. Why do you want to be an admin?" }), qWhy,
        h("label", { class: "lbl-q", text: "2. How would you handle spam, rule-breaking videos, or user disputes?" }), qMod,
        h("label", { class: "lbl-q", text: "3. How active are you and what would you help improve?" }), qAct,
        h("label", { class: "lbl-q", text: "4. Anything else? (optional)" }), qExt,
        hint,
        subBtn
      );
      api("/api/admin-applications/mine").then(m => {
        if (m.data) {
          if (m.data.status === "pending") applyBtn.classList.add("hidden");
          statusWrap.replaceChildren(h("div", { class: "tk-rep adm", text: `Your latest admin application (${when(m.data.created_at)}): ${m.data.status === "pending" ? "Pending owner decision" : m.data.status}.` }));
        }
      });
    }

    denied.replaceChildren(
      h("div", { class: "name", text: isGuest ? "Guest accounts can't access the Admin panel." : "You don't have access to this page." }),
      h("div", { class: "sub", style: "margin:8px 0 14px", text: isGuest ? "This is a guest session. Sign in with a staff account to use this feature." : "Only staff (moderators, admins, co-owner, and owner) can open the Admin panel. Want to apply?" }),
      statusWrap,
      h("div", { style: "display:flex;gap:10px;flex-wrap:wrap" },
        applyBtn,
        h("a", { class: "btn", href: "/login", text: isGuest ? "Sign in" : "Switch account" }),
        h("a", { class: "btn", href: "/scroll", text: "Back to Feed" })),
      formWrap
    );
    denied.classList.remove("hidden");
    return;
  }

  me = r.data.role;
  $("app").classList.remove("hidden");
  const hdrTitle = document.querySelector("header h1");
  if (hdrTitle) {
    hdrTitle.append(h("span", { class: "badge role", style: "font-size:13px;vertical-align:middle", text: ROLE_LABELS[me] || me }));
    if (r.data.role_expires_at) {
      hdrTitle.append(h("span", { class: "badge", style: "font-size:12px;vertical-align:middle", title: "Expires " + when(r.data.role_expires_at), text: "Temp · " + timeLeft(r.data.role_expires_at) }));
    }
  }
  if (["owner", "co_owner"].includes(me)) $("logTab")?.classList.remove("hidden");
  if (me === "moderator") {
    $("appsTab")?.classList.add("hidden");
  }
  loadUsers();
})();
