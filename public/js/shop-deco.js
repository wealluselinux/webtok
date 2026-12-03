/* Sidebar More-menu links (role-gated Admin panel + Tok Coins Shop), Admin Tok Coins grant UI, Profile Balance Chip, Capri/Turkey/Christmas/Profile Frames renderer & Big Update loader */
(function () {
  ["/js/big-update.js", "/js/e2ee-auto-sound.js"].forEach(srcPath => {
    if (!document.querySelector(`script[src="${srcPath}"]`)) {
      const s = document.createElement("script");
      s.src = srcPath;
      document.head.appendChild(s);
    }
  });
  if (window.wtShopDecoInit) return;
  window.wtShopDecoInit = true;

  // 1. Ensure Shop is in the Sidebar More menu and Admin panel is ONLY visible to admins/owners
  let adminChecked = false;
  async function wireMoreMenu() {
    const menu = document.getElementById("sbmenu");
    if (!menu) return;
    if (!document.getElementById("sbshop")) {
      const s = document.createElement("a");
      s.className = "it"; s.id = "sbshop"; s.href = "/shop";
      s.innerHTML = '<span class="ms">storefront</span>Shop';
      const dev = menu.querySelector('a[href="/developer"]');
      if (dev) menu.insertBefore(s, dev);
      else menu.insertBefore(s, menu.firstChild);
    }

    if (adminChecked) return;
    adminChecked = true;
    const adm = document.getElementById("sbadmin");
    try {
      const client = window.sb || (window.supabase?.createClient && window.WT_CONFIG
        ? window.supabase.createClient(WT_CONFIG.SUPABASE_URL, WT_CONFIG.SUPABASE_ANON_KEY)
        : (window.supabase?.createClient ? window.supabase.createClient() : null));
      const sess = client ? (await client.auth.getSession())?.data?.session : null;
      const tok = sess?.access_token;
      const uid = sess?.user?.id;
      if (!tok || !uid) { if (adm) adm.classList.add("hidden"); return; }

      let role = null;
      try {
        const r = await fetch("/api/admin/me", { headers: { Authorization: "Bearer " + tok } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j?.data?.role) role = j.data.role;
      } catch {}

      if (!role) {
        try {
          const r2 = await fetch("/api/profiles/" + encodeURIComponent(uid) + "/badge");
          const j2 = await r2.json().catch(() => ({}));
          role = j2?.data?.role || j2?.role || null;
        } catch {}
      }

      if (["moderator", "admin", "co_owner", "owner"].includes(role)) {
        if (adm) adm.classList.remove("hidden");
        else {
          const a = document.createElement("a");
          a.className = "it"; a.id = "sbadmin"; a.href = "/admin";
          a.innerHTML = '<span class="ms">admin_panel_settings</span>Admin panel';
          menu.insertBefore(a, menu.firstChild);
        }
      } else if (adm) {
        adm.classList.add("hidden");
      }
    } catch {
      if (adm) adm.classList.add("hidden");
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireMoreMenu);
  else wireMoreMenu();
  setTimeout(wireMoreMenu, 250);

  // 2. Tabbed Admin Tools (Storage, Other, Resets & Danger) + Moderator UI Guard on /admin
  const isAdminPage = location.pathname === "/admin" || location.pathname === "/admin/" || (document.body.dataset.page || "") === "admin";
  if (isAdminPage) {
    async function getAdminToken() {
      const client = window.sb || (window.supabase?.createClient && window.WT_CONFIG
        ? window.supabase.createClient(WT_CONFIG.SUPABASE_URL, WT_CONFIG.SUPABASE_ANON_KEY)
        : (window.supabase?.createClient ? window.supabase.createClient() : null));
      return client ? (await client.auth.getSession())?.data?.session?.access_token : null;
    }

    function applyModeratorUiGuard(role) {
      if (role !== "moderator") return;
      const hideBlocked = () => {
        document.querySelectorAll("button, a").forEach(el => {
          if (el.closest("#wtAdminToolsWrap")) return;
          const txt = (el.textContent || "").trim().toLowerCase();
          if (
            /\b(make admin|remove admin|make mod|remove mod|temp role|reset password|set password|delete account|delete user|send announcement|announce|admin log)\b/.test(txt) ||
            txt === "log" || txt === "logs" || txt === "applications"
          ) {
            el.style.display = "none";
          }
        });
      };
      hideBlocked();
      const obs = new MutationObserver(hideBlocked);
      obs.observe(document.body, { childList: true, subtree: true });
    }

    async function mountAdminTools() {
      if (document.getElementById("wtAdminToolsWrap")) return;
      const app = document.getElementById("app") || document.body;
      const tok = await getAdminToken().catch(() => null);
      if (!tok) return;

      let role = null;
      try {
        const r = await fetch("/api/admin/me", { headers: { Authorization: "Bearer " + tok } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j?.data?.role) role = j.data.role;
      } catch {}
      if (!["moderator", "admin", "co_owner", "owner"].includes(role)) return;

      applyModeratorUiGuard(role);

      if (!document.getElementById("wt-admin-tabs-css")) {
        const st = document.createElement("style");
        st.id = "wt-admin-tabs-css";
        st.textContent = `
          #wtAdminToolsWrap{display:flex;flex-direction:column;gap:12px;margin:14px 0}
          #wtAdminToolsWrap input,#wtAdminToolsWrap select,#wtAdminToolsWrap textarea{margin-bottom:0}
          .wt-adm-tabbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 12px;border-radius:var(--r-xl,20px);background:var(--card,#1e1d24);border:1px solid rgba(255,255,255,.08)}
          .wt-adm-tabbar .wt-adm-lbl{font-size:12px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted,#aaa);margin-right:4px}
          .wt-adm-tab{border:0;border-radius:999px;padding:8px 15px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;background:var(--surface,#2b2930);color:var(--text,#fff);transition:background .15s,color .15s}
          .wt-adm-tab.active{background:var(--primary,#d0bcff);color:var(--on-primary,#381e72)}
          .wt-adm-tab.danger.active{background:#e11d48;color:#fff}
          .wt-adm-pane{display:none;flex-direction:column;gap:14px}
          .wt-adm-pane.open{display:flex}
        `;
        document.head.appendChild(st);
      }

      const wrap = document.createElement("div");
      wrap.id = "wtAdminToolsWrap";

      const tabBar = document.createElement("div");
      tabBar.className = "wt-adm-tabbar";
      tabBar.innerHTML = `<span class="wt-adm-lbl">Tools</span>`;

      const panes = {};
      const buttons = {};
      let activeTab = null;

      function addTab(id, label, icon, extraClass = "") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `wt-adm-tab ${extraClass}`.trim();
        btn.dataset.wtTab = id;
        btn.innerHTML = `<span class="ms" style="font-size:17px">${icon}</span>${label}`;
        btn.onclick = () => {
          const next = activeTab === id ? null : id;
          activeTab = next;
          Object.keys(panes).forEach(k => {
            panes[k].classList.toggle("open", k === activeTab);
            buttons[k].classList.toggle("active", k === activeTab);
          });
          if (activeTab === "storage") loadVideoStats();
          if (activeTab === "resets" && role === "owner") {
            refreshEcoStatus();
            loadRoster();
          }
        };
        tabBar.appendChild(btn);
        buttons[id] = btn;

        const pane = document.createElement("div");
        pane.className = "wt-adm-pane";
        pane.id = `wtAdmPane_${id}`;
        panes[id] = pane;
        return pane;
      }

      wrap.appendChild(tabBar);

      /* ==================== TAB 1: STORAGE (Video Limit Warnings & Storage Cleanup) ==================== */
      const storagePane = addTab("storage", "Storage", "cloud_queue");
      const vidCard = document.createElement("div");
      vidCard.id = "wtVideoLimitCard";
      vidCard.className = "card";
      vidCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px;border:1px solid rgba(56,189,248,.35)";
      vidCard.innerHTML = `
        <b style="font-size:17px;display:flex;align-items:center;gap:8px">
          <span class="ms fill" style="color:#38bdf8">video_library</span>Video Limit Warnings & Storage Cleanup
        </b>
        <div id="wtVidSummary" style="font-size:13px;color:var(--muted)">Loading upload stats...</div>
        ${role === "owner" ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <label style="font-size:13px">Auto-warn threshold:</label>
          <input type="number" id="wtVidLimInput" min="5" max="1000" value="50" style="width:100px;background:var(--surface);border:0;border-radius:999px;padding:8px 12px;color:var(--text);font:inherit">
          <button type="button" class="btn tonal sm" id="wtVidLimBtn">Save Limit</button>
        </div>` : ""}
        <div id="wtTopUploaders" style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto;font-size:13px"></div>
        <div id="wtVidHint" style="font-size:13px"></div>`;
      storagePane.appendChild(vidCard);

      async function loadVideoStats() {
        const sumEl = vidCard.querySelector("#wtVidSummary");
        const listEl = vidCard.querySelector("#wtTopUploaders");
        try {
          const t = await getAdminToken();
          const r = await fetch("/api/admin/video-stats", { headers: { Authorization: "Bearer " + t } });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || j.error) throw new Error(j.error?.message || "Failed");
          const d = j.data || {};
          sumEl.textContent = `Total videos: ${Number(d.totalVideos || 0).toLocaleString()} • Auto-warning triggers at ${d.videoLimit || 50} videos per user.`;
          const limInp = vidCard.querySelector("#wtVidLimInput");
          if (limInp) limInp.value = d.videoLimit || 50;
          const rows = d.topUploaders || [];
          if (!rows.length) { listEl.innerHTML = '<span style="color:var(--muted)">No videos uploaded yet.</span>'; return; }
          listEl.innerHTML = rows.map(u => `
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border-radius:12px;background:var(--surface)">
              <b>@${String(u.username || "?").replace(/</g, "&lt;")}</b>
              <span style="padding:2px 8px;border-radius:999px;background:${Number(u.video_count) >= (d.videoLimit || 50) ? '#e11d48' : 'rgba(255,255,255,.12)'};color:#fff;font-size:12px">${u.video_count} videos</span>
              <span style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn tonal sm wt-warn-up" data-uid="${u.id}">Warn</button>
                ${role === "owner" ? `
                <button type="button" class="btn tonal sm wt-trim-up" data-uid="${u.id}" data-keep="25">Keep 25</button>
                <button type="button" class="btn sm wt-purge-up" data-uid="${u.id}" style="background:#e11d48;color:#fff">Delete All</button>` : ""}
              </span>
            </div>`).join("");

          listEl.querySelectorAll(".wt-warn-up").forEach(btn => {
            btn.onclick = async () => {
              const hint = vidCard.querySelector("#wtVidHint");
              try {
                const tok2 = await getAdminToken();
                const resp = await fetch("/api/admin/warn-uploader", {
                  method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok2 },
                  body: JSON.stringify({ userId: btn.dataset.uid })
                });
                const resj = await resp.json().catch(() => ({}));
                if (!resp.ok || resj.error) throw new Error(resj.error?.message || "Failed");
                hint.style.color = "var(--ok, #34d399)";
                hint.textContent = `Sent video-limit warning DM to @${resj.data.username} (${resj.data.count} videos).`;
              } catch (e) { hint.style.color = "var(--bad, #fb7185)"; hint.textContent = e.message; }
            };
          });
          listEl.querySelectorAll(".wt-trim-up, .wt-purge-up").forEach(btn => {
            btn.onclick = async () => {
              const keepCount = Number(btn.dataset.keep || 0);
              const labelTxt = keepCount > 0 ? `keep only their newest ${keepCount} videos and delete the rest` : "DELETE ALL videos from this user";
              if (!confirm(`Are you sure you want to ${labelTxt}?`)) return;
              const hint = vidCard.querySelector("#wtVidHint");
              try {
                const tok2 = await getAdminToken();
                const resp = await fetch("/api/admin/purge-user-videos", {
                  method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok2 },
                  body: JSON.stringify({ userId: btn.dataset.uid, keepCount, notifyUser: true })
                });
                const resj = await resp.json().catch(() => ({}));
                if (!resp.ok || resj.error) throw new Error(resj.error?.message || "Failed");
                hint.style.color = "var(--ok, #34d399)";
                hint.textContent = `Deleted ${resj.data.deletedCount} video(s) from DB + storage (${resj.data.remaining} remaining).`;
                loadVideoStats();
              } catch (e) { hint.style.color = "var(--bad, #fb7185)"; hint.textContent = e.message; }
            };
          });
        } catch (e) { sumEl.textContent = e.message; }
      }

      const limBtn = vidCard.querySelector("#wtVidLimBtn");
      if (limBtn) {
        limBtn.onclick = async () => {
          const hint = vidCard.querySelector("#wtVidHint");
          const limitVal = Number(vidCard.querySelector("#wtVidLimInput").value || 50);
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/video-limit", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
              body: JSON.stringify({ limit: limitVal })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Failed");
            hint.style.color = "var(--ok, #34d399)";
            hint.textContent = `Auto-warning limit updated to ${j.data.videoLimit} videos.`;
            loadVideoStats();
          } catch (e) { hint.style.color = "var(--bad, #fb7185)"; hint.textContent = e.message; }
        };
      }

      /* ==================== TAB 2: OTHER (Assign Staff Roles, Give Yourself Tok Coins, Send Announcements) ==================== */
      if (["admin", "co_owner", "owner"].includes(role)) {
        const otherPane = addTab("other", "Other", "tune");

        // Assign Staff Roles (Owner & Co-Owner)
        if (["owner", "co_owner"].includes(role)) {
          const roleCard = document.createElement("div");
          roleCard.id = "wtStaffRolesCard";
          roleCard.className = "card";
          roleCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px;border:1px solid rgba(168,85,247,.35)";
          roleCard.innerHTML = `
            <b style="font-size:17px;display:flex;align-items:center;gap:8px">
              <span class="ms fill" style="color:#c084fc">shield_person</span>Assign Staff Roles (Permanent or Temporary)
            </b>
            <div style="font-size:13px;color:var(--muted)">${role === "owner" ? "Assign permanent or temporary Moderators, Admins, or 1 Co-Owner (max 1 Co-Owner at a time)." : "Assign permanent or temporary Moderators or Admins (all actions are logged)."}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <input type="text" id="wtRoleUser" placeholder="@username" style="flex:1;min-width:150px;width:auto;margin:0;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
              <select id="wtRoleSel" style="width:auto;margin:0;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
                <option value="moderator">Moderator</option>
                <option value="admin">Admin</option>
                ${role === "owner" ? '<option value="co_owner">Co-Owner (Max 1)</option>' : ''}
                <option value="user">Regular User (Demote)</option>
              </select>
              <select id="wtRoleDur" style="width:auto;margin:0;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit" title="How long the role lasts">
                <option value="0">Permanent</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                <option value="360">6 hours</option>
                <option value="1440">24 hours</option>
                <option value="4320">3 days</option>
                <option value="10080">7 days</option>
                <option value="custom">Custom minutes…</option>
              </select>
              <input type="number" id="wtRoleCustomMins" min="1" max="525600" placeholder="Minutes" style="display:none;width:110px;margin:0;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
              <button type="button" class="btn primary sm" id="wtRoleSaveBtn">Set Role</button>
            </div>
            <div id="wtRoleHint" style="font-size:13px"></div>`;
          otherPane.appendChild(roleCard);

          const roleSelEl = roleCard.querySelector("#wtRoleSel");
          const durSelEl = roleCard.querySelector("#wtRoleDur");
          const customMinsEl = roleCard.querySelector("#wtRoleCustomMins");
          const syncDurVis = () => {
            const isDemote = roleSelEl.value === "user";
            durSelEl.style.display = isDemote ? "none" : "";
            customMinsEl.style.display = (!isDemote && durSelEl.value === "custom") ? "" : "none";
          };
          roleSelEl.onchange = syncDurVis;
          durSelEl.onchange = syncDurVis;

          roleCard.querySelector("#wtRoleSaveBtn").onclick = async () => {
            const username = roleCard.querySelector("#wtRoleUser").value.trim();
            const targetRole = roleSelEl.value;
            const hint = roleCard.querySelector("#wtRoleHint");
            if (!username) { hint.style.color = "var(--bad, #fb7185)"; hint.textContent = "Enter a @username."; return; }
            let durationMinutes = 0;
            if (targetRole !== "user") {
              if (durSelEl.value === "custom") {
                durationMinutes = Math.round(Number(customMinsEl.value));
                if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 525600) {
                  hint.style.color = "var(--bad, #fb7185)";
                  hint.textContent = "Enter a custom duration between 1 and 525,600 minutes.";
                  return;
                }
              } else {
                durationMinutes = Number(durSelEl.value) || 0;
              }
            }
            hint.style.color = "var(--muted)"; hint.textContent = "Updating role...";
            try {
              const t = await getAdminToken();
              const r = await fetch("/api/admin/set-role", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
                body: JSON.stringify({ username, role: targetRole, durationMinutes })
              });
              const j = await r.json().catch(() => ({}));
              if (!r.ok || j.error) throw new Error(j.error?.message || "Failed to update role");
              hint.style.color = "var(--ok, #34d399)";
              const expTxt = j.data?.role_expires_at ? ` (temporary, expires ${new Date(j.data.role_expires_at).toLocaleString()})` : "";
              hint.textContent = `Saved! Updated @${j.data.username} to ${j.data.role}${expTxt}.`;
              if (typeof window.wtLoadUsers === "function") window.wtLoadUsers();
            } catch (e) {
              hint.style.color = "var(--bad, #fb7185)";
              hint.textContent = e.message;
            }
          };
        }

        // Give Yourself Tok Coins (Admin, Co-Owner, Owner)
        const coinCard = document.createElement("div");
        coinCard.id = "wtAdminCoinsCard";
        coinCard.className = "card";
        coinCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px";
        coinCard.innerHTML = `
          <b style="font-size:17px;display:flex;align-items:center;gap:8px">
            <span class="ms fill" style="color:var(--primary)">monetization_on</span>Give Yourself Tok Coins
          </b>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn tonal sm wt-qcoin" data-amt="50">+50</button>
            <button type="button" class="btn tonal sm wt-qcoin" data-amt="100">+100</button>
            <button type="button" class="btn tonal sm wt-qcoin" data-amt="500">+500</button>
            <button type="button" class="btn tonal sm wt-qcoin" data-amt="1000">+1,000</button>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <input type="number" id="admCoinAmt" min="1" max="1000000000" placeholder="Custom amount (e.g. 500)" style="flex:1;min-width:160px;width:auto;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
            <button type="button" class="btn primary sm" id="admCoinBtn">Give Myself Coins</button>
          </div>
          <div id="admCoinHint" style="font-size:13px"></div>`;
        otherPane.appendChild(coinCard);

        async function grantSelfCoins(amt) {
          const hint = coinCard.querySelector("#admCoinHint");
          try {
            const t = await getAdminToken();
            if (!t) throw new Error("Sign in required.");
            const r = await fetch("/api/admin/tok-coins", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
              body: JSON.stringify({ amount: amt })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Failed");
            hint.style.color = "var(--ok, #34d399)";
            hint.textContent = `Added ${Number(amt).toLocaleString()} Tok Coins! New balance: ${Number(j.data?.balance || 0).toLocaleString()}`;
          } catch (e) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = e.message;
          }
        }
        coinCard.querySelector("#admCoinBtn").onclick = () => grantSelfCoins(Number(coinCard.querySelector("#admCoinAmt").value || 0));
        coinCard.querySelectorAll(".wt-qcoin").forEach(btn => {
          btn.onclick = () => grantSelfCoins(Number(btn.dataset.amt || 0));
        });

        // Send Announcements (Admin, Co-Owner, Owner)
        const annCard = document.createElement("div");
        annCard.id = "wtAdminAnnounceCard";
        annCard.className = "card";
        annCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px";
        annCard.innerHTML = `
          <b style="font-size:17px;display:flex;align-items:center;gap:8px">
            <span class="ms fill" style="color:var(--primary)">campaign</span>Send Announcements
          </b>
          <div style="font-size:13px;color:var(--muted)">Send a @notifications message to all active Web Tok users.</div>
          <textarea id="wtAnnBody" rows="3" maxlength="1000" placeholder="Write your announcement..." style="width:100%;box-sizing:border-box;background:var(--surface);border:0;border-radius:14px;padding:10px 14px;color:var(--text);font:inherit;resize:vertical"></textarea>
          <div style="display:flex;gap:10px;align-items:center;justify-content:flex-end">
            <span id="wtAnnHint" style="font-size:13px;margin-right:auto"></span>
            <button type="button" class="btn primary sm" id="wtAnnBtn">Send Announcement</button>
          </div>`;
        otherPane.appendChild(annCard);

        annCard.querySelector("#wtAnnBtn").onclick = async () => {
          const message = annCard.querySelector("#wtAnnBody").value.trim();
          const hint = annCard.querySelector("#wtAnnHint");
          if (!message) { hint.style.color = "var(--bad, #fb7185)"; hint.textContent = "Write an announcement first."; return; }
          if (!confirm("Send this announcement to all Web Tok users?")) return;
          hint.style.color = "var(--muted)"; hint.textContent = "Sending...";
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/announce", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
              body: JSON.stringify({ message })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Failed to send");
            annCard.querySelector("#wtAnnBody").value = "";
            hint.style.color = "var(--ok, #34d399)";
            hint.textContent = `Announcement sent to ${j.data?.sentCount || 0} user(s).`;
          } catch (e) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = e.message;
          }
        };
      }

      /* ==================== TAB 3: RESETS & DANGER (Owner Only: Economy Reset, Remove Admins, Delete Everyone) ==================== */
      let refreshEcoStatus = () => {};
      let loadRoster = () => {};

      if (role === "owner") {
        const resetsPane = addTab("resets", "Resets & Danger", "warning", "danger");

        // Economy Reset (0 - 100 Tok Coins)
        const ecoCard = document.createElement("div");
        ecoCard.id = "wtOwnerEcoCard";
        ecoCard.className = "card";
        ecoCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px;border:1px solid rgba(251,113,133,.35)";
        ecoCard.innerHTML = `
          <b style="font-size:17px;display:flex;align-items:center;gap:8px">
            <span class="ms fill" style="color:#fb7185">restart_alt</span>Economy Reset (Owner Only)
          </b>
          <div style="font-size:13px;color:var(--muted)" id="wtEcoStatus">Resets every user's Tok Coin balance to a starting amount between 0 and 100 (owned items & frames stay safe).</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn tonal sm wt-qeco" data-base="0">0 Coins</button>
            <button type="button" class="btn tonal sm wt-qeco" data-base="50">50 Coins</button>
            <button type="button" class="btn tonal sm wt-qeco" data-base="100">100 Coins</button>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <input type="number" id="wtEcoBase" min="0" max="100" value="100" placeholder="0 to 100" style="width:140px;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer">
              <input type="checkbox" id="wtEcoNotify" checked> Notify all users via @notifications
            </label>
            <button type="button" class="btn sm" id="wtEcoBtn" style="background:#e11d48;color:#fff;margin-left:auto">Reset Everyone's Coins</button>
          </div>
          <div id="wtEcoHint" style="font-size:13px"></div>`;
        resetsPane.appendChild(ecoCard);

        ecoCard.querySelectorAll(".wt-qeco").forEach(b => {
          b.onclick = () => { ecoCard.querySelector("#wtEcoBase").value = b.dataset.base; };
        });

        refreshEcoStatus = async function () {
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/economy-status", { headers: { Authorization: "Bearer " + t } });
            const j = await r.json().catch(() => ({}));
            if (r.ok && j?.data?.reset_at) {
              ecoCard.querySelector("#wtEcoStatus").textContent =
                `Last reset: ${new Date(j.data.reset_at).toLocaleString()} (starting balance: ${j.data.base_coins} Tok Coins). Owned items stay safe.`;
            }
          } catch {}
        };

        ecoCard.querySelector("#wtEcoBtn").onclick = async () => {
          const baseCoins = Math.floor(Number(ecoCard.querySelector("#wtEcoBase").value));
          const notifyUsers = !!ecoCard.querySelector("#wtEcoNotify").checked;
          const hint = ecoCard.querySelector("#wtEcoHint");
          if (!Number.isFinite(baseCoins) || baseCoins < 0 || baseCoins > 100) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = "Enter a starting balance between 0 and 100.";
            return;
          }
          if (!confirm(`Reset EVERY user's Tok Coin balance to ${baseCoins} Tok Coins?`)) return;
          hint.style.color = "var(--muted)";
          hint.textContent = "Resetting economy...";
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/economy-reset", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
              body: JSON.stringify({ baseCoins, notifyUsers })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Reset failed");
            hint.style.color = "var(--ok, #34d399)";
            hint.textContent = `Economy reset complete! Everyone now starts at ${j.data.baseCoins} Tok Coins${notifyUsers ? ` (${j.data.notifiedCount} users notified).` : "."}`;
            refreshEcoStatus();
          } catch (e) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = e.message;
          }
        };

        // Remove Some or All Admins & Notify to Re-Apply
        const rmCard = document.createElement("div");
        rmCard.id = "wtOwnerAdminsCard";
        rmCard.className = "card";
        rmCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px;border:1px solid rgba(251,191,36,.35)";
        rmCard.innerHTML = `
          <b style="font-size:17px;display:flex;align-items:center;gap:8px">
            <span class="ms fill" style="color:#fbbf24">group_remove</span>Remove Admins & Notify to Re-Apply (Owner Only)
          </b>
          <div style="font-size:13px;color:var(--muted)">Removed staff automatically receive a @notifications DM with your reason and a link to re-apply on the Admin Form (/admin).</div>
          <textarea id="wtRmReason" rows="2" style="width:100%;box-sizing:border-box;background:var(--surface);border:0;border-radius:14px;padding:10px 14px;color:var(--text);font:inherit;resize:vertical">We are resetting the Web Tok admin team and economy. Please re-apply on the Admin Form if you'd like to rejoin.</textarea>
          <div id="wtAdminRoster" style="display:flex;flex-direction:column;gap:6px;max-height:190px;overflow:auto;padding:4px 0;font-size:13px">Loading current staff...</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn tonal sm" id="wtRmSelBtn">Remove Selected & Notify</button>
            <button type="button" class="btn sm" id="wtRmAllBtn" style="background:#d97706;color:#fff">Remove ALL Staff & Notify</button>
          </div>
          <div id="wtRmHint" style="font-size:13px"></div>`;
        resetsPane.appendChild(rmCard);

        loadRoster = async function () {
          const box = rmCard.querySelector("#wtAdminRoster");
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/admins", { headers: { Authorization: "Bearer " + t } });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Failed to load staff");
            const list = j.data || [];
            if (!list.length) {
              box.innerHTML = '<span style="color:var(--muted)">No current staff (only Owner).</span>';
              return;
            }
            box.innerHTML = list.map(a => `
              <label style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:var(--surface);cursor:pointer;flex-wrap:wrap">
                <input type="checkbox" class="wt-adm-chk" value="${a.id}">
                <b>@${String(a.username || "?").replace(/</g, "&lt;")}</b>
                <span style="padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.12);font-size:11px">${String(a.role || "admin").replace(/</g, "&lt;")}</span>
                ${a.role_expires_at ? `<span style="padding:2px 7px;border-radius:999px;background:rgba(168,85,247,.25);font-size:11px">Temp · ends ${new Date(a.role_expires_at).toLocaleString()}</span>` : ""}
                <span style="color:var(--muted);font-size:12px">${String(a.email || "").replace(/</g, "&lt;")}</span>
              </label>`).join("");
          } catch (e) {
            box.textContent = e.message;
          }
        };

        async function runAdminRemoval(removeAll) {
          const hint = rmCard.querySelector("#wtRmHint");
          const reason = rmCard.querySelector("#wtRmReason").value.trim();
          const userIds = removeAll ? [] : [...rmCard.querySelectorAll(".wt-adm-chk:checked")].map(x => x.value);
          if (!removeAll && !userIds.length) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = "Check at least one staff member to remove, or click Remove ALL Staff.";
            return;
          }
          const msg = removeAll
            ? "Remove ALL staff (Co-Owner, Admins, Moderators) and notify each of them to re-apply on the Admin Form?"
            : `Remove ${userIds.length} selected staff member(s) and notify them to re-apply on the Admin Form?`;
          if (!confirm(msg)) return;
          hint.style.color = "var(--muted)";
          hint.textContent = "Removing staff and sending notifications...";
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/remove-admins", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
              body: JSON.stringify({ removeAll, userIds, reason })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Removal failed");
            hint.style.color = "var(--ok, #34d399)";
            hint.textContent = `Removed and notified ${j.data?.removedCount || 0} staff member(s).`;
            loadRoster();
            if (typeof window.wtLoadUsers === "function") window.wtLoadUsers();
          } catch (e) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = e.message;
          }
        }

        rmCard.querySelector("#wtRmSelBtn").onclick = () => runAdminRemoval(false);
        rmCard.querySelector("#wtRmAllBtn").onclick = () => runAdminRemoval(true);

        // Danger Zone: Delete Everyone / Wipe All Videos
        const wipeCard = document.createElement("div");
        wipeCard.id = "wtOwnerWipeCard";
        wipeCard.className = "card";
        wipeCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px;border:1px solid rgba(225,29,72,.55)";
        wipeCard.innerHTML = `
          <b style="font-size:17px;display:flex;align-items:center;gap:8px">
            <span class="ms fill" style="color:#e11d48">delete_forever</span>Danger Zone: Delete Everyone / Wipe Storage (Owner Only)
          </b>
          <div style="font-size:13px;color:var(--muted)">Type <b>DELETE EVERYONE</b> to confirm. Staff accounts (Owner, Co-Owner, Admins, Moderators) are always preserved.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="wtWipeMode" style="width:auto;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
              <option value="videos_only">Delete ALL Videos (Keep User Accounts)</option>
              <option value="accounts_and_videos">Delete ALL Non-Staff Accounts & Their Videos</option>
            </select>
            <input type="text" id="wtWipeConfirm" placeholder='Type "DELETE EVERYONE"' style="flex:1;min-width:170px;width:auto;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
            <button type="button" class="btn sm" id="wtWipeBtn" style="background:#be123c;color:#fff">Execute Wipe</button>
          </div>
          <div id="wtWipeHint" style="font-size:13px"></div>`;
        resetsPane.appendChild(wipeCard);

        wipeCard.querySelector("#wtWipeBtn").onclick = async () => {
          const mode = wipeCard.querySelector("#wtWipeMode").value;
          const confirmText = wipeCard.querySelector("#wtWipeConfirm").value.trim();
          const hint = wipeCard.querySelector("#wtWipeHint");
          if (confirmText !== "DELETE EVERYONE") {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = 'Type "DELETE EVERYONE" exactly to confirm.';
            return;
          }
          if (!confirm(`FINAL WARNING: Run "${mode === "videos_only" ? "Delete ALL Videos" : "Delete ALL Non-Staff Accounts & Videos"}"? This cannot be undone.`)) return;
          hint.style.color = "var(--muted)";
          hint.textContent = "Running wipe and cleaning storage...";
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/delete-everyone", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
              body: JSON.stringify({ mode, confirmText })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Wipe failed");
            hint.style.color = "var(--ok, #34d399)";
            hint.textContent = `Wipe complete: deleted ${j.data.deletedUsers} account(s) and ${j.data.deletedVideos} video(s).`;
            loadVideoStats();
          } catch (e) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = e.message;
          }
        };
      }

      Object.values(panes).forEach(pane => wrap.appendChild(pane));
      app.insertBefore(wrap, app.firstChild);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAdminTools);
    else mountAdminTools();
    setTimeout(mountAdminTools, 350);
  }

  // 3. Top-right Tok Coins balance chip on /profile
  const coinsChip = document.getElementById("profCoinsChip");
  if (coinsChip && typeof sb !== "undefined") {
    sb.auth.getSession().then(async ({ data }) => {
      const tok = data?.session?.access_token;
      if (!tok) return;
      try {
        const r = await fetch("/api/shop/me", { headers: { Authorization: "Bearer " + tok } });
        const j = await r.json();
        if (r.ok && j?.data) {
          const bal = document.getElementById("profCoinsBal");
          if (bal) bal.textContent = Number(j.data.balance || 0).toLocaleString();
          coinsChip.classList.remove("hidden");
        }
      } catch {}
    }).catch(() => {});
  }

  // 4. Render equipped Profile Frames, Christmas Snow/Lights/Snowman, Video Banners & Avatar Decorations across Profile, Comments, Videos, and Messages
  const SANTA_HAT_SVG_HTML = `<svg viewBox="0 0 120 90" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;overflow:visible">
    <path d="M18 68 C26 24, 62 10, 92 34 C99 39, 104 48, 106 58 C88 46, 70 46, 54 68 Z" fill="#dc2626"/>
    <path d="M22 66 C34 32, 62 20, 88 38" fill="none" stroke="#b91c1c" stroke-width="5" stroke-linecap="round" opacity=".55"/>
    <circle cx="105" cy="58" r="11" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
    <rect x="12" y="60" width="84" height="18" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
  </svg>`;

  const SNOWMAN_SVG_HTML = `<svg viewBox="0 0 90 112" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block">
    <ellipse cx="45" cy="104" rx="30" ry="6" fill="rgba(15,23,42,.22)"/>
    <circle cx="45" cy="82" r="22" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <circle cx="45" cy="53" r="15" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <circle cx="45" cy="31" r="11" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <line x1="30" y1="53" x2="12" y2="41" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <line x1="18" y1="45" x2="14" y2="36" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
    <line x1="60" y1="53" x2="78" y2="41" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <line x1="72" y1="45" x2="76" y2="36" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
    <circle cx="45" cy="49" r="2.2" fill="#0f172a"/><circle cx="45" cy="57" r="2.2" fill="#0f172a"/><circle cx="45" cy="75" r="2.5" fill="#0f172a"/>
    <rect x="33" y="39" width="24" height="6" rx="3" fill="#dc2626"/>
    <path d="M51 43 L57 55 L50 56 L46 44 Z" fill="#dc2626"/>
    <circle cx="41" cy="29" r="1.7" fill="#0f172a"/><circle cx="49" cy="29" r="1.7" fill="#0f172a"/>
    <polygon points="45,31 57,34 45,36" fill="#f97316"/>
    <path d="M40 36 Q45 39 50 36" fill="none" stroke="#0f172a" stroke-width="1.5" stroke-linecap="round"/>
    <rect x="32" y="18" width="26" height="4" rx="2" fill="#1e293b"/>
    <rect x="36" y="6" width="18" height="13" rx="2" fill="#1e293b"/>
    <rect x="36" y="15" width="18" height="3" fill="#dc2626"/>
  </svg>`;

  const SNOW_DRIFT_SVG_HTML = `<svg viewBox="0 0 600 62" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M0 32 Q65 8 135 28 T285 24 T445 20 T600 28 L600 62 L0 62 Z" fill="#e2e8f0" opacity=".88"/>
    <path d="M0 40 Q85 16 175 36 T355 30 T510 34 T600 24 L600 62 L0 62 Z" fill="#f8fafc"/>
    <path d="M0 48 Q110 30 220 46 T460 40 T600 46 L600 62 L0 62 Z" fill="#ffffff"/>
    <circle cx="52" cy="14" r="3" fill="#fff" opacity=".85"/><circle cx="148" cy="10" r="2.5" fill="#fff" opacity=".8"/>
    <circle cx="242" cy="16" r="3" fill="#fff" opacity=".9"/><circle cx="338" cy="9" r="2.2" fill="#fff" opacity=".8"/>
    <circle cx="426" cy="15" r="3" fill="#fff" opacity=".85"/><circle cx="515" cy="11" r="2.5" fill="#fff" opacity=".85"/>
  </svg>`;

  function buildLightsBorderHtml() {
    const colors = ["#ef4444", "#22c55e", "#facc15", "#38bdf8", "#ec4899"];
    const bulbs = [];
    for (let i = 0; i < 14; i++) {
      const p = (i + 0.5) * (100 / 14);
      const c1 = colors[i % colors.length], c2 = colors[(i + 2) % colors.length];
      bulbs.push(`<i class="wt-xbulb" style="top:3px;left:${p.toFixed(1)}%;--c:${c1};animation-delay:${(i*0.18).toFixed(2)}s"></i>`);
      bulbs.push(`<i class="wt-xbulb" style="bottom:3px;left:${p.toFixed(1)}%;--c:${c2};animation-delay:${((i+1)*0.18).toFixed(2)}s"></i>`);
    }
    for (let i = 0; i < 5; i++) {
      const p = (i + 0.5) * (100 / 5);
      const c1 = colors[(i + 1) % colors.length], c2 = colors[(i + 3) % colors.length];
      bulbs.push(`<i class="wt-xbulb" style="left:3px;top:${p.toFixed(1)}%;--c:${c1};animation-delay:${(i*0.22).toFixed(2)}s"></i>`);
      bulbs.push(`<i class="wt-xbulb" style="right:3px;top:${p.toFixed(1)}%;--c:${c2};animation-delay:${((i+2)*0.22).toFixed(2)}s"></i>`);
    }
    return bulbs.join("");
  }

  function avatarRingGradient(av) {
    if (!av) return "";
    if (av.style === "christmas") return "conic-gradient(#dc2626,#ffffff,#16a34a,#facc15,#dc2626,#ffffff,#16a34a,#dc2626)";
    if (av.style === "turkey") return "conic-gradient(#d97706,#dc2626,#f59e0b,#78350f,#ea580c,#d97706)";
    if (av.style === "capri") return "conic-gradient(#ff1744,#00e676,#0b0a10,#ff1744,#00e676,#ff1744)";
    if (av.style === "prism") return "conic-gradient(#d0bcff,#ff9ed2,#ffd58a,#a8dab5,#8ab4f8,#d0bcff)";
    if (av.style === "cyber") return "linear-gradient(135deg,#00e5ff,#ff4081)";
    return `linear-gradient(135deg, ${av.color || "var(--primary)"}, var(--accent, #ffd8e4))`;
  }

  function injectDecoCss() {
    if (document.getElementById("wt-deco-css")) return;
    const st = document.createElement("style");
    st.id = "wt-deco-css";
    st.textContent = `
      .wt-pfp-wrap{position:relative;display:inline-grid;place-items:center;flex-shrink:0;overflow:visible}
      .wt-pfp-ring{position:absolute;inset:-8px;clip-path:var(--m3-cookie-7);pointer-events:none;z-index:0}
      .wt-pfp-ring.round{clip-path:none;border-radius:50%;inset:-3px}
      .wt-pfp-wrap .pfp,.wt-pfp-wrap .av,.wt-pfp-wrap .mini-av,.wt-pfp-wrap .wt-av-inner{position:relative;z-index:1}
      .wt-pfp-over{position:absolute;inset:-12px;width:calc(100% + 24px);height:calc(100% + 24px);object-fit:contain;pointer-events:none;z-index:2}
      .wt-pfp-sprite{position:absolute;bottom:-8px;right:-10px;height:48px;width:auto;object-fit:contain;pointer-events:none;z-index:3;filter:drop-shadow(0 4px 10px #0006)}
      .wt-pfp-hat{position:absolute;top:-30%;left:50%;transform:translateX(-46%) rotate(8deg);width:86%;height:68%;pointer-events:none;z-index:4;filter:drop-shadow(0 3px 6px #0005)}
      .wt-pfp-badge{position:absolute;bottom:-4px;right:-4px;width:32px;height:32px;clip-path:var(--m3-cookie-4);display:grid;place-items:center;z-index:3;box-shadow:0 3px 10px #0004}
      .wt-pfp-wrap.mini .wt-pfp-ring{inset:-3px;clip-path:none;border-radius:50%}
      .wt-pfp-wrap.mini .wt-pfp-hat{top:-38%;width:98%;height:78%}
      .wt-pfp-wrap.mini .wt-pfp-sprite{height:18px;bottom:-4px;right:-5px}
      .wt-pfp-wrap.mini .wt-pfp-badge{width:14px;height:14px;bottom:-3px;right:-3px}
      .wt-pfp-wrap.mini .wt-pfp-badge .ms{font-size:10px!important}
      .wt-card-deco-tag{display:inline-flex;align-items:center;gap:5px;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;margin-left:auto}
      .wt-card-deco-img{position:absolute;top:12px;right:14px;width:44px;height:44px;border-radius:14px;object-fit:cover;box-shadow:0 4px 14px #0003;pointer-events:none}
      .wt-card-leaves-bottom{position:absolute;left:0;right:0;bottom:0;height:32px;pointer-events:none;overflow:hidden;border-radius:0 0 28px 28px;z-index:2;display:flex;align-items:flex-end}
      .wt-card-leaves-bottom svg{width:100%;height:32px;display:block}
      .wt-card-snow-bottom{position:absolute;left:0;right:0;bottom:0;height:56px;pointer-events:none;overflow:hidden;border-radius:0 0 28px 28px;z-index:2;display:flex;align-items:flex-end}
      .wt-card-snow-bottom svg{width:100%;height:56px;display:block}
      .wt-card-snowman{position:absolute;right:14px;bottom:8px;width:64px;height:80px;pointer-events:none;z-index:4;filter:drop-shadow(0 4px 10px rgba(0,0,0,.35))}
      .wt-card-xlights{position:absolute;inset:0;pointer-events:none;z-index:5;border-radius:inherit;overflow:visible}
      .wt-xbulb{position:absolute;width:9px;height:9px;border-radius:50%;background:var(--c,#ef4444);box-shadow:0 0 8px 2px var(--c,#ef4444);transform:translate(-50%,-50%);animation:wtXmasTwinkle 1.6s ease-in-out infinite alternate}
      @keyframes wtXmasTwinkle{0%{opacity:.55;transform:translate(-50%,-50%) scale(.85)}100%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}}
      .wt-vid-banner.christmas,.wt-xmas-banner{background:linear-gradient(90deg,#991b1b,#14532d,#991b1b)!important;color:#fff!important;border:1px solid rgba(250,204,21,.55)!important;position:relative;overflow:hidden}
      .wt-xmas-wire{display:flex;align-items:center;gap:6px;margin-left:6px}
      .wt-xmas-dot{width:7px;height:7px;border-radius:50%;display:inline-block;background:var(--c,#ef4444);box-shadow:0 0 6px var(--c,#ef4444);animation:wtXmasTwinkle 1.4s ease-in-out infinite alternate}
    `;
    document.head.appendChild(st);
  }

  function renderAvatarDecoOnEl(el, av, isMini) {
    if (!el || !av) return;
    if (el.dataset.wtDecoApplied === String(av.item_id || av.id || av.style || "1")) return;
    injectDecoCss();
    el.dataset.wtDecoApplied = String(av.item_id || av.id || av.style || "1");
    el.classList.add("wt-av-inner");

    let wrap = el.parentElement;
    if (!wrap || !wrap.classList.contains("wt-pfp-wrap")) {
      wrap = document.createElement("div");
      wrap.className = "wt-pfp-wrap" + (isMini ? " mini" : "");
      if (el.parentNode) {
        el.parentNode.insertBefore(wrap, el);
        wrap.appendChild(el);
      }
    } else {
      wrap.querySelectorAll(".wt-pfp-ring,.wt-pfp-over,.wt-pfp-sprite,.wt-pfp-hat,.wt-pfp-badge").forEach(n => n.remove());
    }

    const ring = document.createElement("div");
    ring.className = "wt-pfp-ring" + (isMini ? " round" : "");
    ring.style.background = avatarRingGradient(av);
    wrap.appendChild(ring);

    if (av.style === "christmas") {
      const hat = document.createElement("div");
      hat.className = "wt-pfp-hat";
      hat.innerHTML = SANTA_HAT_SVG_HTML;
      wrap.appendChild(hat);
    } else if (av.image_url) {
      const im = document.createElement("img");
      im.className = "wt-pfp-over";
      im.src = av.image_url;
      im.alt = av.name || "";
      wrap.appendChild(im);
    } else if (av.sprite) {
      const sp = document.createElement("img");
      sp.className = "wt-pfp-sprite";
      sp.src = av.sprite;
      sp.alt = av.name || "Decoration";
      wrap.appendChild(sp);
    } else {
      const bd = document.createElement("div");
      bd.className = "wt-pfp-badge";
      bd.style.background = av.color || "var(--primary)";
      bd.style.color = "#16121e";
      bd.innerHTML = `<span class="ms fill" style="font-size:16px">${av.icon || "auto_awesome"}</span>`;
      wrap.appendChild(bd);
    }
  }
  window.wtRenderAvatarDeco = renderAvatarDecoOnEl;

  function applyProfileDecos(data) {
    const pfp = document.getElementById("p-pfp");
    const card = document.querySelector(".profile-card");
    if (!pfp || !card) return;
    injectDecoCss();

    if (data?.avatar) {
      renderAvatarDecoOnEl(pfp, data.avatar, false);
    }

    const pr = data?.profile;
    if (pr) {
      card.style.position = "relative";
      card.querySelectorAll(".wt-card-leaves-bottom,.wt-card-snow-bottom,.wt-card-snowman,.wt-card-xlights").forEach(n => n.remove());
      if (pr.style === "christmas") {
        card.style.boxShadow = "0 0 0 3px #16a34a, 0 0 26px rgba(220,38,38,.35)";
        card.style.paddingBottom = "68px";
        const snowBar = document.createElement("div");
        snowBar.className = "wt-card-snow-bottom";
        snowBar.innerHTML = SNOW_DRIFT_SVG_HTML;
        card.appendChild(snowBar);

        const snowman = document.createElement("div");
        snowman.className = "wt-card-snowman";
        snowman.innerHTML = SNOWMAN_SVG_HTML;
        card.appendChild(snowman);

        const lights = document.createElement("div");
        lights.className = "wt-card-xlights";
        lights.innerHTML = buildLightsBorderHtml();
        card.appendChild(lights);
      } else if (pr.style === "turkey") {
        card.style.boxShadow = "0 0 0 3px #d97706, 0 10px 30px #b4530944";
        card.style.paddingBottom = "38px";
        const leavesBar = document.createElement("div");
        leavesBar.className = "wt-card-leaves-bottom";
        leavesBar.innerHTML = `<svg viewBox="0 0 400 32" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 30 C16 14,28 12,32 24 C24 30,18 32,12 30Z" fill="#dc2626"/>
          <path d="M44 31 C48 16,60 15,66 28 C58 32,50 32,44 31Z" fill="#ea580c"/>
          <path d="M78 30 C84 12,96 14,100 26 C92 31,84 32,78 30Z" fill="#f59e0b"/>
          <path d="M116 31 C122 15,134 15,140 28 C132 32,122 32,116 31Z" fill="#b45309"/>
          <path d="M154 30 C160 12,172 13,178 27 C170 31,160 32,154 30Z" fill="#dc2626"/>
          <path d="M192 31 C198 15,212 14,218 28 C210 32,200 32,192 31Z" fill="#ea580c"/>
          <path d="M232 30 C238 12,250 14,256 27 C248 31,238 32,232 30Z" fill="#f59e0b"/>
          <path d="M270 31 C276 15,288 14,294 28 C286 32,276 32,270 31Z" fill="#b45309"/>
          <path d="M308 30 C314 13,326 14,332 27 C324 31,314 32,308 30Z" fill="#dc2626"/>
          <path d="M346 31 C352 15,364 14,370 28 C362 32,352 32,346 31Z" fill="#ea580c"/>
          <path d="M376 30 C382 15,392 16,396 29 C388 32,382 32,376 30Z" fill="#f59e0b"/>
        </svg>`;
        card.appendChild(leavesBar);
      } else if (pr.style === "capri") {
        card.style.boxShadow = "0 0 0 3px #ff1744, 0 0 28px #00e67644";
      } else {
        card.style.boxShadow = `0 0 0 3px ${pr.color || "var(--primary)"}, 0 10px 30px #0003`;
      }
      if (pr.image_url) {
        const im = document.createElement("img");
        im.className = "wt-card-deco-img";
        im.src = pr.image_url;
        im.alt = pr.name || "";
        card.appendChild(im);
      } else {
        const names = card.querySelector(".p-names");
        if (names && !names.querySelector(".wt-card-deco-tag")) {
          const tag = document.createElement("span");
          tag.className = "wt-card-deco-tag";
          tag.style.background = pr.style === "christmas"
            ? "linear-gradient(135deg,#dc2626,#16a34a)"
            : pr.style === "turkey"
            ? "linear-gradient(135deg,#b45309,#dc2626)"
            : pr.style === "capri"
            ? "linear-gradient(135deg,#ff1744,#00e676)"
            : (pr.color || "var(--primary)");
          tag.style.color = (pr.style === "christmas" || pr.style === "turkey" || pr.style === "capri") ? "#fff" : "#16121e";
          tag.innerHTML = pr.sprite && pr.style !== "christmas"
            ? `<img src="${pr.sprite}" alt="" style="height:18px;width:auto"> ${pr.name}`
            : `<span class="ms fill" style="font-size:14px">${pr.icon || "auto_awesome"}</span>${pr.name}`;
          names.appendChild(tag);
        }
      }
    }
  }

  if (document.getElementById("p-pfp")) {
    let tries = 0;
    const poll = setInterval(async () => {
      tries++;
      if (typeof targetId !== "undefined" && targetId) {
        clearInterval(poll);
        try {
          const r = await fetch("/api/shop/equipped?userId=" + encodeURIComponent(targetId));
          const j = await r.json();
          if (j?.data) applyProfileDecos(j.data);
        } catch {}
      } else if (tries > 40) clearInterval(poll);
    }, 150);
  }

  // 5. Global Avatar Decorations on Comments, Videos (/scroll), and Messages (/messages) + Christmas Video Banner Lights
  const decoById = new Map();
  const decoByUser = new Map();
  const fetchedIds = new Set();
  const fetchedUsers = new Set();
  let scanTimer = null;

  function collectAvatarTargets() {
    const targets = [];
    // Explicit data-wt-uid / data-wt-user elements (Messages & any tagged avatars)
    document.querySelectorAll("[data-wt-uid],[data-wt-user]").forEach(el => {
      if (el.dataset.wtDecoApplied) return;
      targets.push({ el, uid: el.dataset.wtUid || "", uname: (el.dataset.wtUser || "").replace(/^@+/, "").toLowerCase() });
    });

    // Video creator avatars & comment avatars (via nearby /profile?u= or /profile?id= links or @username)
    document.querySelectorAll('a[href*="/profile?"]').forEach(a => {
      const href = a.getAttribute("href") || "";
      const uMatch = /[?&]u=([^&#]+)/.exec(href);
      const idMatch = /[?&]id=([^&#]+)/.exec(href);
      const uname = uMatch ? decodeURIComponent(uMatch[1]).replace(/^@+/, "").toLowerCase() : "";
      const uid = idMatch ? decodeURIComponent(idMatch[1]) : "";
      if (!uname && !uid) return;
      const av = a.querySelector(".mini-av,.av,.v-av,.c-av,.cmt-av,.creator-av,.gc-av")
        || a.closest(".cmt,.c-row,.comment,.slide-meta,.v-author,.author,.meta,.act-card")?.querySelector(".mini-av,.av,.v-av,.c-av,.cmt-av,.creator-av,.act-av");
      if (av && !av.dataset.wtDecoApplied && av.id !== "p-pfp") {
        targets.push({ el: av, uid, uname });
      }
    });

    // Enhance any Christmas video banners with glowing string of lights
    document.querySelectorAll(".wt-vid-banner,[data-banner-style='christmas']").forEach(bn => {
      if (bn.dataset.wtXmasEnhanced) return;
      const txt = (bn.textContent || "").toLowerCase();
      if (bn.dataset.bannerStyle === "christmas" || bn.classList.contains("christmas") || txt.includes("christmas lights")) {
        bn.dataset.wtXmasEnhanced = "1";
        bn.classList.add("wt-xmas-banner");
        injectDecoCss();
        const wire = document.createElement("span");
        wire.className = "wt-xmas-wire";
        const cols = ["#ef4444", "#22c55e", "#facc15", "#38bdf8", "#ec4899"];
        wire.innerHTML = cols.map((c, i) => `<i class="wt-xmas-dot" style="--c:${c};animation-delay:${(i*0.2).toFixed(2)}s"></i>`).join("");
        bn.appendChild(wire);
      }
    });

    return targets;
  }

  async function scanAndDecorateAvatars() {
    const targets = collectAvatarTargets();
    if (!targets.length) return;
    const needIds = [];
    const needUsers = [];
    targets.forEach(t => {
      if (t.uid && !fetchedIds.has(t.uid)) { fetchedIds.add(t.uid); needIds.push(t.uid); }
      if (t.uname && !fetchedUsers.has(t.uname)) { fetchedUsers.add(t.uname); needUsers.push(t.uname); }
    });
    if (needIds.length || needUsers.length) {
      try {
        const qs = [];
        if (needIds.length) qs.push("ids=" + encodeURIComponent(needIds.slice(0, 100).join(",")));
        if (needUsers.length) qs.push("usernames=" + encodeURIComponent(needUsers.slice(0, 100).join(",")));
        const r = await fetch("/api/shop/equipped-batch?" + qs.join("&"));
        const j = await r.json().catch(() => ({}));
        if (r.ok && j?.data) {
          Object.entries(j.data.byId || {}).forEach(([k, v]) => decoById.set(k, v));
          Object.entries(j.data.byUsername || {}).forEach(([k, v]) => decoByUser.set(k, v));
        }
      } catch {}
    }
    targets.forEach(t => {
      const av = (t.uid && decoById.get(t.uid)) || (t.uname && decoByUser.get(t.uname)) || null;
      if (av) renderAvatarDecoOnEl(t.el, av, true);
    });
  }

  function scheduleAvatarScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scanAndDecorateAvatars, 240);
  }
  window.wtDecorateAvatars = scheduleAvatarScan;

  if (!isAdminPage) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scheduleAvatarScan);
    else scheduleAvatarScan();
    setTimeout(scheduleAvatarScan, 600);
    const avObs = new MutationObserver(scheduleAvatarScan);
    avObs.observe(document.body, { childList: true, subtree: true });
  }
})();
