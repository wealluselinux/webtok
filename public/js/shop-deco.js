/* Sidebar More-menu links (role-gated Admin panel + Tok Coins Shop), Admin Tok Coins grant UI, Profile Balance Chip, Capri/Turkey/Profile Frames renderer & Big Update loader */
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

      if (role === "admin" || role === "owner") {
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

  // 2. Admin / Owner Tok Coins self-grant + Owner Economy Reset & Admin Removal UI on /admin
  const isAdminPage = location.pathname === "/admin" || location.pathname === "/admin/" || (document.body.dataset.page || "") === "admin";
  if (isAdminPage) {
    async function getAdminToken() {
      const client = window.sb || (window.supabase?.createClient && window.WT_CONFIG
        ? window.supabase.createClient(WT_CONFIG.SUPABASE_URL, WT_CONFIG.SUPABASE_ANON_KEY)
        : (window.supabase?.createClient ? window.supabase.createClient() : null));
      return client ? (await client.auth.getSession())?.data?.session?.access_token : null;
    }

    async function mountAdminTools() {
      if (document.getElementById("wtAdminCoinsCard")) return;
      const app = document.getElementById("app") || document.body;
      const tok = await getAdminToken().catch(() => null);
      if (!tok) return;

      let role = null;
      try {
        const r = await fetch("/api/admin/me", { headers: { Authorization: "Bearer " + tok } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j?.data?.role) role = j.data.role;
      } catch {}
      if (!["admin", "owner"].includes(role)) return;

      const wrap = document.createElement("div");
      wrap.id = "wtAdminToolsWrap";
      wrap.style.cssText = "display:flex;flex-direction:column;gap:14px;margin:16px 0";

      // Card A: Give Yourself Tok Coins (Admin & Owner)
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
          <input type="number" id="admCoinAmt" min="1" max="1000000000" placeholder="Custom amount (e.g. 500)" style="flex:1;min-width:160px;background:var(--surface);border:0;border-radius:999px;padding:10px 14px;color:var(--text);font:inherit">
          <button type="button" class="btn primary sm" id="admCoinBtn">Give Myself Coins</button>
        </div>
        <div id="admCoinHint" style="font-size:13px"></div>`;
      wrap.appendChild(coinCard);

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

      // Owner-only controls: Economy Reset + Remove Some/All Admins & Notify
      if (role === "owner") {
        // Card B: Economy Reset (0 - 100 Tok Coins)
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
        wrap.appendChild(ecoCard);

        ecoCard.querySelectorAll(".wt-qeco").forEach(b => {
          b.onclick = () => { ecoCard.querySelector("#wtEcoBase").value = b.dataset.base; };
        });

        async function refreshEcoStatus() {
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/economy-status", { headers: { Authorization: "Bearer " + t } });
            const j = await r.json().catch(() => ({}));
            if (r.ok && j?.data?.reset_at) {
              ecoCard.querySelector("#wtEcoStatus").textContent =
                `Last reset: ${new Date(j.data.reset_at).toLocaleString()} (starting balance: ${j.data.base_coins} Tok Coins). Owned items stay safe.`;
            }
          } catch {}
        }
        refreshEcoStatus();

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

        // Card C: Remove Some or All Admins & Notify to Re-Apply
        const rmCard = document.createElement("div");
        rmCard.id = "wtOwnerAdminsCard";
        rmCard.className = "card";
        rmCard.style.cssText = "padding:18px;border-radius:var(--r-xl);background:var(--card);display:flex;flex-direction:column;gap:10px;border:1px solid rgba(251,191,36,.35)";
        rmCard.innerHTML = `
          <b style="font-size:17px;display:flex;align-items:center;gap:8px">
            <span class="ms fill" style="color:#fbbf24">group_remove</span>Remove Admins & Notify to Re-Apply (Owner Only)
          </b>
          <div style="font-size:13px;color:var(--muted)">Removed admins automatically receive a @notifications DM with your reason and a link to re-apply on the Admin Form (/admin).</div>
          <textarea id="wtRmReason" rows="2" style="width:100%;box-sizing:border-box;background:var(--surface);border:0;border-radius:14px;padding:10px 14px;color:var(--text);font:inherit;resize:vertical">We are resetting the Web Tok admin team and economy. Please re-apply on the Admin Form if you'd like to rejoin.</textarea>
          <div id="wtAdminRoster" style="display:flex;flex-direction:column;gap:6px;max-height:190px;overflow:auto;padding:4px 0;font-size:13px">Loading current admins...</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn tonal sm" id="wtRmSelBtn">Remove Selected & Notify</button>
            <button type="button" class="btn sm" id="wtRmAllBtn" style="background:#d97706;color:#fff">Remove ALL Admins & Notify</button>
          </div>
          <div id="wtRmHint" style="font-size:13px"></div>`;
        wrap.appendChild(rmCard);

        async function loadRoster() {
          const box = rmCard.querySelector("#wtAdminRoster");
          try {
            const t = await getAdminToken();
            const r = await fetch("/api/admin/admins", { headers: { Authorization: "Bearer " + t } });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Failed to load admins");
            const list = j.data || [];
            if (!list.length) {
              box.innerHTML = '<span style="color:var(--muted)">No current admins (only Owner).</span>';
              return;
            }
            box.innerHTML = list.map(a => `
              <label style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:var(--surface);cursor:pointer">
                <input type="checkbox" class="wt-adm-chk" value="${a.id}">
                <b>@${String(a.username || "?").replace(/</g, "&lt;")}</b>
                <span style="color:var(--muted);font-size:12px">${String(a.email || "").replace(/</g, "&lt;")}</span>
              </label>`).join("");
          } catch (e) {
            box.textContent = e.message;
          }
        }
        loadRoster();

        async function runAdminRemoval(removeAll) {
          const hint = rmCard.querySelector("#wtRmHint");
          const reason = rmCard.querySelector("#wtRmReason").value.trim();
          const userIds = removeAll ? [] : [...rmCard.querySelectorAll(".wt-adm-chk:checked")].map(x => x.value);
          if (!removeAll && !userIds.length) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = "Check at least one admin to remove, or click Remove ALL Admins.";
            return;
          }
          const msg = removeAll
            ? "Remove ALL admins and notify each of them to re-apply on the Admin Form?"
            : `Remove ${userIds.length} selected admin(s) and notify them to re-apply on the Admin Form?`;
          if (!confirm(msg)) return;
          hint.style.color = "var(--muted)";
          hint.textContent = "Removing admins and sending notifications...";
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
            hint.textContent = `Removed and notified ${j.data?.removedCount || 0} admin(s).`;
            loadRoster();
          } catch (e) {
            hint.style.color = "var(--bad, #fb7185)";
            hint.textContent = e.message;
          }
        }

        rmCard.querySelector("#wtRmSelBtn").onclick = () => runAdminRemoval(false);
        rmCard.querySelector("#wtRmAllBtn").onclick = () => runAdminRemoval(true);
      }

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

  // 4. Render equipped Profile Frames & Card Decorations on /profile
  function injectDecoCss() {
    if (document.getElementById("wt-deco-css")) return;
    const st = document.createElement("style");
    st.id = "wt-deco-css";
    st.textContent = `
      .wt-pfp-wrap{position:relative;display:inline-grid;place-items:center;flex-shrink:0}
      .wt-pfp-ring{position:absolute;inset:-8px;clip-path:var(--m3-cookie-7);pointer-events:none;z-index:0}
      .wt-pfp-wrap .pfp{position:relative;z-index:1}
      .wt-pfp-over{position:absolute;inset:-12px;width:calc(100% + 24px);height:calc(100% + 24px);object-fit:contain;pointer-events:none;z-index:2}
      .wt-pfp-sprite{position:absolute;bottom:-8px;right:-10px;height:48px;width:auto;object-fit:contain;pointer-events:none;z-index:3;filter:drop-shadow(0 4px 10px #0006)}
      .wt-pfp-badge{position:absolute;bottom:-4px;right:-4px;width:32px;height:32px;clip-path:var(--m3-cookie-4);display:grid;place-items:center;z-index:3;box-shadow:0 3px 10px #0004}
      .wt-card-deco-tag{display:inline-flex;align-items:center;gap:5px;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;margin-left:auto}
      .wt-card-deco-img{position:absolute;top:12px;right:14px;width:44px;height:44px;border-radius:14px;object-fit:cover;box-shadow:0 4px 14px #0003;pointer-events:none}
      .wt-card-leaves-bottom{position:absolute;left:0;right:0;bottom:0;height:32px;pointer-events:none;overflow:hidden;border-radius:0 0 28px 28px;z-index:2;display:flex;align-items:flex-end}
      .wt-card-leaves-bottom svg{width:100%;height:32px;display:block}
    `;
    document.head.appendChild(st);
  }

  function applyProfileDecos(data) {
    const pfp = document.getElementById("p-pfp");
    const card = document.querySelector(".profile-card");
    if (!pfp || !card) return;
    injectDecoCss();

    const av = data?.avatar;
    if (av) {
      let wrap = pfp.parentElement;
      if (!wrap.classList.contains("wt-pfp-wrap")) {
        wrap = document.createElement("div");
        wrap.className = "wt-pfp-wrap";
        pfp.parentNode.insertBefore(wrap, pfp);
        wrap.appendChild(pfp);
      }
      const ring = document.createElement("div");
      ring.className = "wt-pfp-ring";
      ring.style.background = av.style === "turkey"
        ? "conic-gradient(#d97706,#dc2626,#f59e0b,#78350f,#ea580c,#d97706)"
        : av.style === "capri"
        ? "conic-gradient(#ff1744,#00e676,#0b0a10,#ff1744,#00e676,#ff1744)"
        : av.style === "prism"
        ? "conic-gradient(#d0bcff,#ff9ed2,#ffd58a,#a8dab5,#8ab4f8,#d0bcff)"
        : av.style === "cyber"
        ? "linear-gradient(135deg,#00e5ff,#ff4081)"
        : `linear-gradient(135deg, ${av.color || "var(--primary)"}, var(--accent))`;
      wrap.appendChild(ring);

      if (av.image_url) {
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

    const pr = data?.profile;
    if (pr) {
      card.style.position = "relative";
      if (pr.style === "turkey") {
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
        if (names) {
          const tag = document.createElement("span");
          tag.className = "wt-card-deco-tag";
          tag.style.background = pr.style === "turkey"
            ? "linear-gradient(135deg,#b45309,#dc2626)"
            : pr.style === "capri"
            ? "linear-gradient(135deg,#ff1744,#00e676)"
            : (pr.color || "var(--primary)");
          tag.style.color = (pr.style === "turkey" || pr.style === "capri") ? "#fff" : "#16121e";
          tag.innerHTML = pr.sprite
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
})();
