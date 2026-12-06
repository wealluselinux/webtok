/* Profile Settings: Link / view / unlink Google & TikTok accounts + Developer Portal link */
(function () {
  const C = window.WT_CONFIG || {};
  const acctSec = document.getElementById("st-sec-account");
  if (!acctSec) return;

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  async function getToken() {
    try {
      const { data } = await sb.auth.getSession();
      return data?.session?.access_token || "";
    } catch { return ""; }
  }

  if (!document.getElementById("st-google-css")) {
    const st = document.createElement("style");
    st.id = "st-google-css";
    st.textContent = `
      .st-g-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--surface);padding:14px 16px;border-radius:var(--r-lg,18px);margin-bottom:12px}
      .st-g-info{display:flex;align-items:center;gap:12px;min-width:0}
      .st-g-badge{width:38px;height:38px;border-radius:50%;background:var(--card);display:grid;place-items:center;flex-shrink:0}
      .st-g-email{font-size:14px;font-weight:700;color:var(--text);word-break:break-all}
      .st-g-meta{font-size:12px;color:var(--muted);margin-top:2px}
      .st-g-pill{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:color-mix(in srgb,#2e7d4f 18%,var(--surface));color:#2e7d4f}
      @media(prefers-color-scheme:dark){.st-g-pill{color:#8fd5a6}}
      .st-g-slot{margin:10px 0 4px;min-height:44px;display:flex;align-items:center}
      .st-g-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
      .st-tt-input-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}
      .st-tt-input-row input{flex:1;min-width:180px;padding:12px 16px;border-radius:var(--r-lg,18px);border:2px solid transparent;background:var(--surface);color:var(--text);font:inherit}
      .st-tt-input-row input:focus{outline:0;border-color:var(--primary)}
      .st-tt-codebox{background:var(--surface);border-radius:var(--r-lg,18px);padding:14px 16px;margin-top:10px}
      .st-tt-coderow{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--card);padding:8px 12px;border-radius:14px;margin:8px 0 10px}
      .st-tt-coderow code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;font-weight:700;letter-spacing:.6px;color:var(--text)}
    `;
    document.head.appendChild(st);
  }

  /* ==================== 1) GOOGLE ACCOUNT CARD ==================== */
  let refreshGoogleStatus = () => {};
  if (C.GOOGLE_CLIENT_ID && !document.getElementById("st-google-card")) {
    let gisInited = false;
    let linkedState = { linked: false, email: null, name: null };
    let showSwitchPicker = false;

    const card = document.createElement("div");
    card.className = "st-card";
    card.id = "st-google-card";
    card.innerHTML = `
      <h3>Google Account</h3>
      <p class="st-sub" id="st-g-sub">Link your Google account so you can sign in to Web Tok with one click.</p>
      <div id="st-g-body"></div>
      <div class="st-g-slot" id="st-g-btn-slot" style="display:none"></div>
      <div class="hint" id="st-g-hint"></div>
    `;
    acctSec.appendChild(card);

    const gSvg = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

    function setGHint(msg, bad = false) {
      const el = document.getElementById("st-g-hint");
      if (!el) return;
      el.textContent = msg || "";
      el.className = bad ? "hint bad" : "hint";
    }

    function ensureGisScript() {
      if (window.google?.accounts?.id) return Promise.resolve(true);
      return new Promise(resolve => {
        let s = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
        if (!s) {
          s = document.createElement("script");
          s.src = "https://accounts.google.com/gsi/client";
          s.async = true;
          s.defer = true;
          document.head.appendChild(s);
        }
        let tries = 40;
        const tick = () => {
          if (window.google?.accounts?.id) return resolve(true);
          if (--tries <= 0) return resolve(false);
          setTimeout(tick, 150);
        };
        tick();
      });
    }

    async function onGoogleCredential(resp) {
      const cred = resp && resp.credential;
      if (!cred) return;
      setGHint("Linking Google account…");
      try {
        const tok = await getToken();
        if (!tok) throw new Error("Please sign in again.");
        const r = await fetch("/api/account/google/link", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
          body: JSON.stringify({ credential: cred })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.error) throw new Error(j.error?.message || "Could not link Google account.");
        linkedState = j.data || { linked: true };
        showSwitchPicker = false;
        renderGoogleCard();
        setGHint("Google account linked!");
      } catch (e) {
        setGHint(e?.message || "Could not link Google account.", true);
      }
    }

    async function renderGoogleButton() {
      const slot = document.getElementById("st-g-btn-slot");
      if (!slot) return;
      slot.style.display = "flex";
      slot.innerHTML = "";
      const ok = await ensureGisScript();
      if (!ok) {
        setGHint("Could not load Google Sign-In script.", true);
        return;
      }
      if (!gisInited) {
        google.accounts.id.initialize({
          client_id: C.GOOGLE_CLIENT_ID,
          callback: onGoogleCredential
        });
        gisInited = true;
      }
      const dark = document.documentElement.dataset.theme === "dark" ||
        (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      google.accounts.id.renderButton(slot, {
        theme: dark ? "filled_black" : "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width: 280
      });
    }

    function renderGoogleCard() {
      const body = document.getElementById("st-g-body");
      const slot = document.getElementById("st-g-btn-slot");
      const sub = document.getElementById("st-g-sub");
      if (!body || !slot) return;

      if (linkedState.linked) {
        sub.textContent = "Your Google account is linked. You can sign in anytime using Continue with Google.";
        body.innerHTML = `
          <div class="st-g-row">
            <div class="st-g-info">
              <div class="st-g-badge">${gSvg}</div>
              <div style="min-width:0">
                <div class="st-g-email">${esc(linkedState.email)}</div>
                <div class="st-g-meta">${linkedState.name ? esc(linkedState.name) + " · " : ""}Google Sign-In enabled</div>
              </div>
            </div>
            <span class="st-g-pill">● Linked</span>
          </div>
          <div class="st-g-actions">
            <button type="button" class="btn tonal sm" id="st-g-switch">${showSwitchPicker ? "Cancel switch" : "Switch Google account"}</button>
            <button type="button" class="btn sm" id="st-g-unlink">Unlink</button>
          </div>
        `;
        document.getElementById("st-g-switch").onclick = () => {
          showSwitchPicker = !showSwitchPicker;
          setGHint("");
          renderGoogleCard();
        };
        document.getElementById("st-g-unlink").onclick = async () => {
          const ok = typeof wtConfirm === "function"
            ? await wtConfirm({ title: "Unlink Google account?", message: "You will still be able to sign in with your email and password.", confirmText: "Unlink" })
            : confirm("Unlink your Google account?");
          if (!ok) return;
          setGHint("Unlinking…");
          try {
            const tok = await getToken();
            const r = await fetch("/api/account/google/unlink", {
              method: "POST",
              headers: { Authorization: "Bearer " + tok }
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Could not unlink Google account.");
            linkedState = { linked: false, email: null, name: null };
            showSwitchPicker = false;
            renderGoogleCard();
            setGHint("Google account unlinked.");
          } catch (e) {
            setGHint(e?.message || "Could not unlink Google account.", true);
          }
        };
        if (showSwitchPicker) renderGoogleButton();
        else { slot.style.display = "none"; slot.innerHTML = ""; }
      } else {
        sub.textContent = "Link your Google account so you can sign in to Web Tok with one click.";
        body.innerHTML = "";
        renderGoogleButton();
      }
    }

    refreshGoogleStatus = async function () {
      setGHint("");
      showSwitchPicker = false;
      try {
        const tok = await getToken();
        if (!tok) return;
        const r = await fetch("/api/account/google", { headers: { Authorization: "Bearer " + tok } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.data) {
          linkedState = j.data;
          renderGoogleCard();
        }
      } catch {}
    };
  }

  /* ==================== 2) TIKTOK ACCOUNT CARD ==================== */
  let refreshTikTokStatus = () => {};
  if (!document.getElementById("st-tiktok-card")) {
    let ttLinked = { linked: false, handle: null, nickname: null };
    let ttSwitchMode = false;
    let ttPending = null;

    const ttCard = document.createElement("div");
    ttCard.className = "st-card";
    ttCard.id = "st-tiktok-card";
    ttCard.innerHTML = `
      <h3>TikTok Account</h3>
      <p class="st-sub" id="st-tt-sub">Link your TikTok account without changing your Web Tok profile. You'll be able to sign back in anytime using TikTok bio verification.</p>
      <div id="st-tt-body"></div>
      <div class="hint" id="st-tt-hint"></div>
    `;
    acctSec.appendChild(ttCard);

    function setTtHint(msg, bad = false) {
      const el = document.getElementById("st-tt-hint");
      if (!el) return;
      el.textContent = msg || "";
      el.className = bad ? "hint bad" : "hint";
    }

    function renderTikTokCard() {
      const body = document.getElementById("st-tt-body");
      const sub = document.getElementById("st-tt-sub");
      if (!body) return;

      let html = "";
      if (ttLinked.linked) {
        sub.textContent = "Your TikTok account is linked. You can sign in to Web Tok anytime with TikTok bio verification without changing your profile.";
        html += `
          <div class="st-g-row">
            <div class="st-g-info">
              <div class="st-g-badge"><span class="ms" style="font-size:20px;color:var(--primary)">music_note</span></div>
              <div style="min-width:0">
                <div class="st-g-email">@${esc(ttLinked.handle)}</div>
                <div class="st-g-meta">${ttLinked.nickname ? esc(ttLinked.nickname) + " · " : ""}TikTok Sign-In enabled</div>
              </div>
            </div>
            <span class="st-g-pill">● Linked</span>
          </div>
          <div class="st-g-actions">
            <button type="button" class="btn tonal sm" id="st-tt-switch">${ttSwitchMode ? "Cancel switch" : "Switch TikTok account"}</button>
            <button type="button" class="btn sm" id="st-tt-unlink">Unlink</button>
          </div>
        `;
      } else {
        sub.textContent = "Link your TikTok account without changing your Web Tok profile. You'll be able to sign back in anytime using TikTok bio verification.";
      }

      if (!ttLinked.linked || ttSwitchMode) {
        html += `
          <div class="st-tt-input-row">
            <input type="text" id="st-tt-handle-in" placeholder="@username or tiktok.com/@username" value="${ttPending ? esc("@" + ttPending.handle) : ""}">
            <button type="button" class="btn primary sm" id="st-tt-start">Get verify code</button>
          </div>
        `;
        if (ttPending) {
          html += `
            <div class="st-tt-codebox">
              <div style="font-size:13px;font-weight:700;color:var(--primary)">Verify @${esc(ttPending.handle)}</div>
              <p style="font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.45">Add this code anywhere in your TikTok bio temporarily, save it on TikTok, then click <b>Verify &amp; link</b>. Your Web Tok profile won't be changed, and you can delete the code from TikTok right after.</p>
              <div class="st-tt-coderow">
                <code id="st-tt-code-val">${esc(ttPending.verifyCode)}</code>
                <button type="button" class="btn tonal sm" id="st-tt-copy">Copy</button>
              </div>
              <button type="button" class="btn primary sm" id="st-tt-verify" style="width:100%">Verify &amp; link TikTok</button>
            </div>
          `;
        }
      }

      body.innerHTML = html;

      document.getElementById("st-tt-switch")?.addEventListener("click", () => {
        ttSwitchMode = !ttSwitchMode;
        if (!ttSwitchMode) ttPending = null;
        setTtHint("");
        renderTikTokCard();
      });

      document.getElementById("st-tt-unlink")?.addEventListener("click", async () => {
        const ok = typeof wtConfirm === "function"
          ? await wtConfirm({ title: "Unlink TikTok account?", message: "You will still be able to sign in with your email, password, or Google account.", confirmText: "Unlink" })
          : confirm("Unlink your TikTok account?");
        if (!ok) return;
        setTtHint("Unlinking…");
        try {
          const tok = await getToken();
          const r = await fetch("/api/account/tiktok/unlink", { method: "POST", headers: { Authorization: "Bearer " + tok } });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || j.error) throw new Error(j.error?.message || "Could not unlink TikTok account.");
          ttLinked = { linked: false, handle: null, nickname: null };
          ttSwitchMode = false;
          ttPending = null;
          renderTikTokCard();
          setTtHint("TikTok account unlinked.");
        } catch (e) {
          setTtHint(e?.message || "Could not unlink TikTok account.", true);
        }
      });

      document.getElementById("st-tt-start")?.addEventListener("click", async () => {
        const handle = (document.getElementById("st-tt-handle-in")?.value || "").trim();
        if (!handle) return setTtHint("Enter your TikTok username first.", true);
        const btn = document.getElementById("st-tt-start");
        btn.disabled = true;
        setTtHint("Looking up TikTok account…");
        try {
          const tok = await getToken();
          if (!tok) throw new Error("Please sign in again.");
          const r = await fetch("/api/account/tiktok/start", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
            body: JSON.stringify({ handle })
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || j.error || !j.data) throw new Error(j.error?.message || "Could not find that TikTok account.");
          ttPending = j.data;
          renderTikTokCard();
          setTtHint("Add the code to your TikTok bio, save, then tap Verify & link.");
        } catch (e) {
          setTtHint(e?.message || "Could not look up TikTok account.", true);
          btn.disabled = false;
        }
      });

      document.getElementById("st-tt-copy")?.addEventListener("click", async () => {
        const txt = (document.getElementById("st-tt-code-val")?.textContent || "").trim();
        const btn = document.getElementById("st-tt-copy");
        try {
          await navigator.clipboard.writeText(txt);
          btn.textContent = "Copied!";
          setTimeout(() => { btn.textContent = "Copy"; }, 1800);
        } catch {}
      });

      document.getElementById("st-tt-verify")?.addEventListener("click", async () => {
        if (!ttPending?.verifyToken) return;
        const btn = document.getElementById("st-tt-verify");
        btn.disabled = true;
        setTtHint("Checking your TikTok bio…");
        try {
          const tok = await getToken();
          const r = await fetch("/api/account/tiktok/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
            body: JSON.stringify({ verifyToken: ttPending.verifyToken })
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || j.error || !j.data?.linked) throw new Error(j.error?.message || "Code not found in your TikTok bio yet.");
          ttLinked = j.data;
          ttSwitchMode = false;
          ttPending = null;
          renderTikTokCard();
          setTtHint("TikTok account linked! You can remove the code from your TikTok bio now.");
        } catch (e) {
          setTtHint(e?.message || "Could not verify TikTok bio.", true);
          btn.disabled = false;
        }
      });
    }

    refreshTikTokStatus = async function () {
      setTtHint("");
      ttSwitchMode = false;
      ttPending = null;
      try {
        const tok = await getToken();
        if (!tok) return;
        const r = await fetch("/api/account/tiktok", { headers: { Authorization: "Bearer " + tok } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.data) {
          ttLinked = j.data;
          renderTikTokCard();
        }
      } catch {}
    };
  }

  /* ==================== 3) DEVELOPER PORTAL CARD ==================== */
  if (!document.getElementById("st-dev-card")) {
    const devCard = document.createElement("div");
    devCard.className = "st-card";
    devCard.id = "st-dev-card";
    devCard.innerHTML = `
      <h3>Developer Account</h3>
      <p class="st-sub">Apply for a Web Tok Developer account to get MCP API keys and embed <b>Sign in with Web Tok</b> on your own websites.</p>
      <a class="btn tonal sm" href="/dev"><span class="ms" style="font-size:18px">code</span>Open Developer Portal</a>
    `;
    acctSec.appendChild(devCard);
  }

  // Keep cross-site Sign in with Web Tok SSO cookie synced
  getToken().then(tok => {
    if (tok) fetch("/api/oauth/cookie", { method: "POST", headers: { Authorization: "Bearer " + tok }, credentials: "include" }).catch(() => {});
  });

  function refreshAll() {
    refreshGoogleStatus();
    refreshTikTokStatus();
  }

  document.getElementById("btn-settings")?.addEventListener("click", () => {
    setTimeout(refreshAll, 60);
  });
  document.querySelector('.st-nav-btn[data-sec="account"]')?.addEventListener("click", () => {
    refreshAll();
  });
})();
