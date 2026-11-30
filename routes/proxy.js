/* /computer Built-in Web Proxy (Auto-Fallback + Backup Proxies + Spare Chromebook Relay + Full JS/CSS Support) */
const TT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function isPrivateHost(host) {
  const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  return !h || h === "localhost" || h === "127.0.0.1" || h === "::1" || h.startsWith("10.")
    || h.startsWith("192.168.") || h.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    || h.endsWith(".local") || h.endsWith(".internal");
}

async function fetchViaProxyMode(targetStr, mode, relay, baseOpts) {
  const opts = { ...baseOpts, signal: AbortSignal.timeout(mode === "relay" ? 15000 : 7500) };
  if (mode === "relay" && relay) {
    const sep = relay.includes("?") ? "&" : "?";
    return fetch(`${relay}${sep}url=${encodeURIComponent(targetStr)}`, opts);
  }
  if (mode === "allorigins") {
    return fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetStr)}`, { ...opts, method: "GET", body: undefined });
  }
  if (mode === "corsproxy") {
    return fetch(`https://corsproxy.io/?url=${encodeURIComponent(targetStr)}`, opts);
  }
  if (mode === "codetabs") {
    return fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetStr)}`, { ...opts, method: "GET", body: undefined });
  }
  return fetch(targetStr, opts);
}

module.exports = function mountProxy({ app, limit }) {
  app.all("/api/pc/proxy", limit(240, 60000), async (req, res) => {
    try {
      const rawUrl = String(req.query.url || "").trim();
      const relay = String(req.query.relay || "").trim();
      const reqMode = String(req.query.mode || (relay ? "relay" : "builtin")).trim().toLowerCase();
      let target;
      try { target = new URL(rawUrl); } catch { return res.status(400).send("Invalid proxy URL."); }
      if (!["http:", "https:"].includes(target.protocol) || isPrivateHost(target.hostname)) {
        return res.status(403).send("Blocked or unsupported proxy target.");
      }

      if (relay) {
        let rParsed;
        try { rParsed = new URL(relay); } catch { return res.status(400).send("Invalid relay URL."); }
        if (!["http:", "https:"].includes(rParsed.protocol) || isPrivateHost(rParsed.hostname)) {
          return res.status(403).send("Invalid relay host.");
        }
      }

      const hdrs = {
        "User-Agent": TT_UA,
        "Accept": req.headers.accept || "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Origin": target.origin,
        "Referer": target.toString()
      };
      if (req.headers["x-requested-with"]) hdrs["X-Requested-With"] = String(req.headers["x-requested-with"]);
      if (req.headers["x-csrf-token"]) hdrs["X-CSRF-Token"] = String(req.headers["x-csrf-token"]);

      const method = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? req.method : "GET";
      const fetchOpts = {
        method,
        headers: hdrs,
        redirect: "follow"
      };
      if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && req.body !== undefined) {
        const reqCt = String(req.headers["content-type"] || "");
        if (typeof req.body === "string") {
          fetchOpts.body = req.body;
        } else if (Buffer.isBuffer(req.body)) {
          fetchOpts.body = req.body;
        } else if (reqCt.includes("application/x-www-form-urlencoded")) {
          fetchOpts.body = new URLSearchParams(req.body).toString();
        } else if (Object.keys(req.body || {}).length > 0) {
          fetchOpts.body = JSON.stringify(req.body);
        }
        if (reqCt) hdrs["Content-Type"] = reqCt;
      }

      const candidates = reqMode === "relay" && relay
        ? ["relay", "builtin", "corsproxy", "allorigins"]
        : reqMode === "corsproxy"
          ? ["corsproxy", "builtin", "allorigins", "codetabs"]
          : reqMode === "allorigins"
            ? ["allorigins", "builtin", "corsproxy", "codetabs"]
            : reqMode === "codetabs"
              ? ["codetabs", "builtin", "corsproxy", "allorigins"]
              : ["builtin", "corsproxy", "allorigins", "codetabs"];

      const trace = [];
      const addTrace = m => { if (trace.length < 20) trace.push(m); };
      addTrace(`[proxy] target: ${target.hostname}`);
      addTrace(`[proxy] trying primary: ${candidates[0]}${relay ? " (" + relay + ")" : ""}`);

      let upstream = null;
      let usedMode = reqMode;
      let lastErr = "";
      const primary = candidates[0];
      try {
        const r = await fetchViaProxyMode(target.toString(), primary, relay, fetchOpts);
        if (r && r.status < 400) {
          upstream = r;
          usedMode = primary;
          addTrace(`[${primary}] HTTP ${r.status} OK`);
        } else {
          lastErr = `${primary}: HTTP ${r ? r.status : "?"}`;
          addTrace(`[${primary}] failed (HTTP ${r ? r.status : "?"})`);
          upstream = r;
        }
      } catch (err) {
        lastErr = `${primary}: ${err?.name === "TimeoutError" ? "timed out" : (err?.message || "failed")}`;
        addTrace(`[${primary}] ${err?.name === "TimeoutError" ? "timed out (7.5s)" : (err?.message || "failed")}`);
      }

      if (!upstream || upstream.status >= 400) {
        const backups = candidates.slice(1);
        addTrace(`[fallback] racing backups: ${backups.join(", ")}`);
        try {
          const best = await Promise.any(backups.map(async m => {
            const r = await fetchViaProxyMode(target.toString(), m, relay, fetchOpts);
            if (!r || r.status >= 400) throw new Error(`${m}: HTTP ${r ? r.status : "?"}`);
            return { r, m };
          }));
          upstream = best.r;
          usedMode = best.m;
          addTrace(`[${usedMode}] HTTP ${upstream.status} OK`);
        } catch (aggErr) {
          const errs = Array.isArray(aggErr?.errors) ? aggErr.errors.map(e => e.message).join("; ") : "";
          if (errs) lastErr = `${lastErr}; ${errs}`;
          addTrace(`[fallback] all backups failed`);
        }
      }

      const sendErrHtml = (title, msg) => res.status(502).type("html").send(
        `<body style="background:#0e0d14;color:#e6e0e9;font-family:system-ui,sans-serif;padding:28px"><h2>${title}</h2><p>${msg}</p><p>Try switching to a Backup Proxy or your Spare Chromebook Relay in <b>Settings → System &amp; Browser</b>.</p><script>try{window.parent.postMessage({type:"wt-proxy-trace",trace:${JSON.stringify(trace)}},"*");window.parent.postMessage({type:"wt-proxy-error",message:${JSON.stringify(msg)}},"*")}catch{}</script></body>`
      );

      if (!upstream) {
        return sendErrHtml("Proxy could not load this site", lastErr || "Connection failed");
      }

      let ct = String(upstream.headers.get("content-type") || "application/octet-stream");
      const finalUrl = (usedMode === "builtin" && upstream.url && upstream.url.startsWith("http")) ? upstream.url : target.toString();
      const modeParam = reqMode && reqMode !== "builtin" ? `&mode=${encodeURIComponent(reqMode)}` : "";
      const relayParam = relay ? `&relay=${encodeURIComponent(relay)}` : "";

      const isGenericCt = /text\/plain|octet-stream/i.test(ct);
      const isCss = /text\/css/i.test(ct) || (isGenericCt && /\.css(\?|#|$)/i.test(finalUrl));
      const isJs = /(javascript|ecmascript)/i.test(ct) || (isGenericCt && /\.(m?js)(\?|#|$)/i.test(finalUrl));
      const isHtml = /text\/html|application\/xhtml\+xml/i.test(ct);
      if (isCss && !/text\/css/i.test(ct)) ct = "text/css; charset=utf-8";
      else if (isJs && !/(javascript|ecmascript)/i.test(ct)) ct = "application/javascript; charset=utf-8";
      else if (isGenericCt && /\.svg(\?|#|$)/i.test(finalUrl)) ct = "image/svg+xml";

      const mkProxy = u => {
        try {
          const s = String(u || "").trim();
          if (!s || s.startsWith("data:") || s.startsWith("blob:") || s.startsWith("javascript:") || s.startsWith("#") || s.includes("/api/pc/proxy?url=")) return u;
          const abs = new URL(s, finalUrl).toString();
          if (!/^https?:\/\//i.test(abs)) return u;
          return `/api/pc/proxy?url=${encodeURIComponent(abs)}${modeParam}${relayParam}`;
        } catch { return u; }
      };

      const rewriteCss = cssText => String(cssText || "")
        .replace(/@import\s+(?:url\(\s*(['"]?)([^)'"\s]+)\1\s*\)|(['"])([^'"]+)\3)/gi, (m, q1, u1, q2, u2) => {
          const targetU = u1 || u2;
          return `@import url("${mkProxy(targetU)}")`;
        })
        .replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (m, q, u) => `url(${q}${mkProxy(u)}${q})`);

      const rewriteSrcset = val => String(val || "").split(",").map(part => {
        const t = part.trim();
        if (!t) return part;
        const sp = t.split(/\s+/);
        sp[0] = mkProxy(sp[0]);
        return sp.join(" ");
      }).join(", ");

      const rewriteJs = jsText => String(jsText || "")
        .replace(/((?:^|[;\n{}\s])(?:import|export)\b[^;\n]*?\bfrom\s*|^\s*import\s+)(['"])((?:https?:\/\/|\.\.?\/|\/)[^'"]+)\2/gm, (m, pre, q, u) => `${pre}${q}${mkProxy(u)}${q}`)
        .replace(/(\bimport\s*\(\s*)(['"])((?:https?:\/\/|\.\.?\/|\/)[^'"]+)\2(\s*\))/g, (m, pre, q, u, post) => `${pre}${q}${mkProxy(u)}${q}${post}`);

      res.status(upstream.status);
      res.setHeader("Content-Type", ct);
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

      if (isHtml) {
        let html = await upstream.text();
        if (!html || !html.trim()) {
          addTrace(`[${usedMode}] empty HTML body (status ${upstream.status})`);
          return sendErrHtml(`Empty response from ${target.hostname}`, `Site returned an empty page (HTTP ${upstream.status} via ${usedMode}).`);
        }
        addTrace(`[${usedMode}] rewriting HTML, CSS & JS (${html.length} chars)`);
        const hook = `<script>
(() => {
  try {
    window.parent.postMessage({ type: "wt-proxy-trace", trace: ${JSON.stringify(trace)}, usedMode: ${JSON.stringify(usedMode)} }, "*");
  } catch {}
  const MODE = ${JSON.stringify(modeParam)};
  const RELAY = ${JSON.stringify(relayParam)};
  let BASE = ${JSON.stringify(finalUrl)};
  const OWN_ORIGIN = location.origin;
  const unwrap = u => {
    try {
      const s = String(u == null ? "" : u).trim();
      if (!s) return s;
      if (s.includes("/api/pc/proxy?url=")) {
        const raw = s.split("url=")[1].split("&")[0];
        return decodeURIComponent(raw);
      }
      if (s.startsWith(OWN_ORIGIN + "/")) return new URL(s.slice(OWN_ORIGIN.length), BASE).toString();
      return s;
    } catch { return u; }
  };
  const px = u => {
    try {
      let s = String(u == null ? "" : u).trim();
      if (!s || s.startsWith("data:") || s.startsWith("blob:") || s.startsWith("javascript:") || s.startsWith("mailto:") || s.startsWith("tel:") || s.startsWith("#")) return s;
      if (s.includes("/api/pc/proxy?url=")) return s;
      if (s.startsWith(OWN_ORIGIN + "/")) s = s.slice(OWN_ORIGIN.length);
      const abs = new URL(s, BASE).toString();
      if (!/^https?:\\/\\//i.test(abs)) return s;
      return "/api/pc/proxy?url=" + encodeURIComponent(abs) + MODE + RELAY;
    } catch { return u; }
  };
  const pxCss = txt => String(txt || "").replace(/url\\(\\s*(['"]?)([^)'"]+)\\1\\s*\\)/gi, (m, q, u) => "url(" + q + px(u) + q + ")");
  const pxSrcset = v => String(v || "").split(",").map(p => { const t = p.trim(); if (!t) return p; const a = t.split(/\\s+/); a[0] = px(a[0]); return a.join(" "); }).join(", ");

  const wrapProp = (Proto, prop, fn, unFn) => {
    try {
      const d = Proto && Object.getOwnPropertyDescriptor(Proto, prop);
      if (!d || !d.set || !d.get) return;
      Object.defineProperty(Proto, prop, {
        configurable: true,
        enumerable: d.enumerable,
        get() {
          const val = d.get.call(this);
          return unFn && typeof val === "string" ? unFn(val) : val;
        },
        set(v) { return d.set.call(this, typeof v === "string" ? fn(v) : v); }
      });
    } catch {}
  };
  wrapProp(window.HTMLScriptElement?.prototype, "src", px, unwrap);
  wrapProp(window.HTMLLinkElement?.prototype, "href", px, unwrap);
  wrapProp(window.HTMLImageElement?.prototype, "src", px, unwrap);
  wrapProp(window.HTMLImageElement?.prototype, "srcset", pxSrcset);
  wrapProp(window.HTMLSourceElement?.prototype, "src", px, unwrap);
  wrapProp(window.HTMLSourceElement?.prototype, "srcset", pxSrcset);
  wrapProp(window.HTMLIFrameElement?.prototype, "src", px, unwrap);
  wrapProp(window.HTMLMediaElement?.prototype, "src", px, unwrap);
  wrapProp(window.HTMLEmbedElement?.prototype, "src", px, unwrap);
  wrapProp(window.HTMLObjectElement?.prototype, "data", px, unwrap);
  wrapProp(window.HTMLFormElement?.prototype, "action", px, unwrap);
  wrapProp(window.HTMLAnchorElement?.prototype, "href", px, unwrap);

  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);
  history.pushState = (st, t, u) => { try { if (u) BASE = new URL(unwrap(u), BASE).toString(); return origPush(st, t, u ? px(u) : u); } catch {} };
  history.replaceState = (st, t, u) => { try { if (u) BASE = new URL(unwrap(u), BASE).toString(); return origReplace(st, t, u ? px(u) : u); } catch {} };
  if (window.navigation && window.navigation.addEventListener) {
    window.navigation.addEventListener("navigate", e => {
      try {
        const dest = e.destination && e.destination.url;
        if (!dest || e.destination.sameDocument || e.hashChange || e.navigationType === "reload") return;
        if (dest.includes("/api/pc/proxy?url=") || dest.startsWith("about:") || dest.startsWith("javascript:") || dest.startsWith("blob:") || dest.startsWith("data:")) return;
        e.preventDefault();
        location.href = px(dest);
      } catch {}
    });
  }

  const origFetch = window.fetch;
  window.fetch = function(input, init) {
    try {
      if (typeof input === "string") input = px(input);
      else if (input instanceof URL) input = px(input.toString());
      else if (input && input.url) input = new Request(px(input.url), input);
    } catch {}
    return origFetch.call(this, input, init);
  };
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(m, u, ...rest) {
    return origOpen.call(this, m, px(u), ...rest);
  };
  if (navigator.sendBeacon) {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (u, data) => origBeacon(px(u), data);
  }
  if (window.EventSource) {
    const OrigES = window.EventSource;
    window.EventSource = function(u, cfg) { return new OrigES(px(u), cfg); };
    window.EventSource.prototype = OrigES.prototype;
  }
  if (window.Worker) {
    const OrigW = window.Worker;
    window.Worker = function(u, opts) { return new OrigW(typeof u === "string" ? px(u) : u, opts); };
    window.Worker.prototype = OrigW.prototype;
  }
  const origWinOpen = window.open;
  window.open = function(u, target, feat) { return origWinOpen.call(this, u ? px(u) : u, target, feat); };

  if (window.CSSStyleSheet?.prototype?.insertRule) {
    const origInsertRule = CSSStyleSheet.prototype.insertRule;
    CSSStyleSheet.prototype.insertRule = function(rule, idx) {
      return origInsertRule.call(this, pxCss(rule), idx);
    };
  }

  const origSetAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(k, v) {
    const key = String(k || "");
    if (typeof v === "string") {
      if (/^(src|href|action|poster|data-src|formaction)$/i.test(key)) v = px(v);
      else if (/^srcset$/i.test(key)) v = pxSrcset(v);
      else if (/^style$/i.test(key)) v = pxCss(v);
      else if (/^(integrity|nonce)$/i.test(key)) return;
    }
    return origSetAttr.call(this, k, v);
  };

  document.addEventListener("click", e => {
    if (e.defaultPrevented) return;
    const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    const h = a.getAttribute("href");
    if (!h || h.startsWith("#") || h.startsWith("javascript:")) return;
    e.preventDefault();
    location.href = px(h);
  }, false);

  document.addEventListener("submit", e => {
    if (e.defaultPrevented) return;
    const f = e.target;
    if (!f || f.tagName !== "FORM") return;
    const act = f.getAttribute("action") || BASE;
    const meth = String(f.getAttribute("method") || "GET").toUpperCase();
    if (meth === "GET") {
      e.preventDefault();
      try {
        const u = new URL(act.includes("/api/pc/proxy?url=") ? decodeURIComponent(act.split("url=")[1].split("&")[0]) : act, BASE);
        const fd = new FormData(f);
        for (const [k, val] of fd.entries()) { if (typeof val === "string") u.searchParams.set(k, val); }
        location.href = px(u.toString());
      } catch {}
    } else {
      f.setAttribute("action", px(act));
    }
  }, false);
})();
</script>`;
        // Mask <script>...</script> bodies so HTML attribute regexes never corrupt inline JS strings
        const scripts = [];
        html = html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
          const cleanOpen = open
            .replace(/\s+(?:integrity|crossorigin|nonce)=([\"'])[^\"']*\1/gi, "")
            .replace(/\bsrc=([\"'])([^\"']+)\1/gi, (sm, q, u) => `src=${q}${mkProxy(u)}${q}`);
          const idx = scripts.push(`${cleanOpen}${rewriteJs(body)}${close}`) - 1;
          return `<!--WT_SCRIPT_${idx}-->`;
        });
        html = html.replace(/<base\b[^>]*>/gi, "");
        html = html.replace(/(<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*?url=)([^"';\s>]+)/gi, (m, pre, u) => `${pre}${mkProxy(u)}`);
        html = html.replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, "");
        html = html.replace(/\s+(?:integrity|crossorigin|nonce)=([\"'])[^\"']*\1/gi, "");
        html = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, open, body, close) => `${open}${rewriteCss(body)}${close}`);
        html = html.replace(/\sstyle=([\"'])([\s\S]*?)\1/gi, (m, q, val) => ` style=${q}${rewriteCss(val)}${q}`);
        html = html.replace(/\ssrcset=([\"'])([^\"']+)\1/gi, (m, q, val) => ` srcset=${q}${rewriteSrcset(val)}${q}`);
        html = html.replace(/\b(src|href|action|poster|data-src|formaction)=([\"'])([^\"']+)\2/gi, (m, attr, q, u) => `${attr}=${q}${mkProxy(u)}${q}`);
        html = html.replace(/<!--WT_SCRIPT_(\d+)-->/g, (m, i) => scripts[Number(i)] || "");
        if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, m => m + "\n" + hook);
        else html = hook + html;
        return res.send(html);
      }

      if (isCss) {
        const css = rewriteCss(await upstream.text());
        return res.send(css);
      }

      if (isJs) {
        const js = rewriteJs(await upstream.text());
        return res.send(js);
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (e) {
      return res.status(502).type("html").send(`<body style="background:#0e0d14;color:#e6e0e9;font-family:system-ui,sans-serif;padding:28px"><h2>Proxy error</h2><p>${e?.message || "Failed to load site"}</p></body>`);
    }
  });
};
