/* Profile Settings: Link / view / unlink Google account */
(function () {
  const C = window.WT_CONFIG || {};
  if (!C.GOOGLE_CLIENT_ID) return;
  const acctSec = document.getElementById("st-sec-account");
  if (!acctSec || document.getElementById("st-google-card")) return;

  let gisLoaded = false;
  let gisInited = false;
  let linkedState = { linked: false, email: null, name: null };
  let showSwitchPicker = false;

  // Inject styles scoped to the Google Account card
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
    `;
    document.head.appendChild(st);
  }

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

  async function getToken() {
    try {
      const { data } = await sb.auth.getSession();
      return data?.session?.access_token || "";
    } catch { return ""; }
  }

  function ensureGisScript() {
    if (window.google?.accounts?.id) { gisLoaded = true; return Promise.resolve(true); }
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
        if (window.google?.accounts?.id) { gisLoaded = true; return resolve(true); }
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
      renderCard();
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

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderCard() {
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
        renderCard();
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
          renderCard();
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

  async function refreshGoogleStatus() {
    setGHint("");
    showSwitchPicker = false;
    try {
      const tok = await getToken();
      if (!tok) return;
      const r = await fetch("/api/account/google", { headers: { Authorization: "Bearer " + tok } });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.data) {
        linkedState = j.data;
        renderCard();
      }
    } catch {}
  }

  document.getElementById("btn-settings")?.addEventListener("click", () => {
    setTimeout(refreshGoogleStatus, 60);
  });
  document.querySelector('.st-nav-btn[data-sec="account"]')?.addEventListener("click", () => {
    refreshGoogleStatus();
  });
})();
