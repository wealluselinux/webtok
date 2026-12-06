/* Sign in with Web Tok — Embeddable SDK for third-party websites
   Usage:
     <div id="webtok-btn"></div>
     <script src="https://www.webtok.work.gd/sdk/webtok-signin.js"></script>
     <script>
       WebTokSignIn.renderButton("#webtok-btn", {
         clientId: "wt_app_...",
         onSuccess: (user, token) => console.log(user, token)
       });
     </script>
*/
(function (global) {
  const scriptEl = document.currentScript || document.querySelector('script[src*="webtok-signin.js"]');
  let BASE = "https://www.webtok.work.gd";
  try {
    if (scriptEl && scriptEl.src) BASE = new URL(scriptEl.src).origin;
  } catch {}

  function openSignIn(opts) {
    const clientId = String(opts?.clientId || "").trim();
    if (!clientId) throw new Error("WebTokSignIn: clientId is required.");
    const onSuccess = typeof opts?.onSuccess === "function" ? opts.onSuccess : () => {};
    const onError = typeof opts?.onError === "function" ? opts.onError : () => {};

    const w = 440, h = 610;
    const left = Math.max(0, Math.round((screen.width - w) / 2));
    const top = Math.max(0, Math.round((screen.height - h) / 2));
    const url = `${BASE}/oauth/webtok?client_id=${encodeURIComponent(clientId)}&origin=${encodeURIComponent(location.origin)}`;
    const pop = window.open(url, "webtok_signin", `width=${w},height=${h},left=${left},top=${top},popup=yes`);
    if (!pop) {
      onError(new Error("Popup blocked. Allow popups to sign in with Web Tok."));
      return;
    }

    const onMsg = (ev) => {
      if (ev.origin !== BASE) return;
      const d = ev.data || {};
      if (d.type === "webtok_auth" && d.token && d.user) {
        cleanup();
        onSuccess(d.user, d.token);
      } else if (d.type === "webtok_auth_error") {
        cleanup();
        onError(new Error(d.error || "Sign in with Web Tok failed."));
      }
    };
    const poll = setInterval(() => {
      if (pop.closed) cleanup();
    }, 500);
    function cleanup() {
      window.removeEventListener("message", onMsg);
      clearInterval(poll);
    }
    window.addEventListener("message", onMsg);
  }

  function renderButton(target, opts) {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (!el) return;
    const label = String(opts?.text || "Sign in with Web Tok");
    const theme = opts?.theme === "light" ? "light" : "purple";
    const bg = theme === "light" ? "#f6f1fc" : "#6750a4";
    const fg = theme === "light" ? "#1d192b" : "#ffffff";
    const border = theme === "light" ? "1.5px solid #d0bcff" : "1.5px solid transparent";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText = `display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:11px 22px;border-radius:999px;border:${border};background:${bg};color:${fg};font:700 14px/1.2 "Google Sans",Roboto,system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(103,80,164,.25);transition:transform .12s,filter .15s`;
    btn.innerHTML = `<img src="${BASE}/images/logo.png" alt="" width="20" height="20" style="border-radius:50%;object-fit:cover"><span>${label.replace(/[<>&"]/g, "")}</span>`;
    btn.onmouseenter = () => { btn.style.filter = "brightness(1.06)"; };
    btn.onmouseleave = () => { btn.style.filter = ""; };
    btn.onclick = () => openSignIn(opts);
    el.innerHTML = "";
    el.appendChild(btn);
  }

  global.WebTokSignIn = { open: openSignIn, renderButton };
})(window);
