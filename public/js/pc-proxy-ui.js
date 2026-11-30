window.WT_PC_PROXY_UI = function createPcProxyUi(ctx) {
  const { root, cfg, saveCfg, paintSettingsWindow, syncActiveTabView, applyBrowserChrome, renderNtp } = ctx;
  const pxTerm = root.querySelector("#pcPxTerm");
  const pxTermTitle = root.querySelector("#pcPxTermTitle");
  const pxTermBody = root.querySelector("#pcPxTermBody");
  let pxWaitTimer = null, pxCheckTimer = null, pxHideTimer = null, pxStartMs = 0;
  let lastTraceList = [], lastUsedMode = cfg.proxyMode || "builtin", activeLogTarget = "";

  function loadProxyLogs() {
    try { return JSON.parse(localStorage.getItem("wt_pc_proxy_logs") || "[]"); } catch { return []; }
  }
  function saveProxyLogs(arr) {
    try { localStorage.setItem("wt_pc_proxy_logs", JSON.stringify(arr.slice(0, 35))); } catch {}
  }
  function loadProxyHealth() {
    try { return JSON.parse(localStorage.getItem("wt_pc_proxy_health") || "{}"); } catch { return {}; }
  }
  function saveProxyHealth(obj) {
    try { localStorage.setItem("wt_pc_proxy_health", JSON.stringify(obj)); } catch {}
  }
  function recordProxyResult(rawUrl, mode, ok, statusText, traceArr = []) {
    if (!rawUrl) return;
    let host = rawUrl;
    try { host = new URL(rawUrl).hostname; } catch {}
    const logs = loadProxyLogs();
    logs.unshift({
      ts: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      url: rawUrl,
      host,
      mode: mode || cfg.proxyMode || "builtin",
      ok: !!ok,
      statusText: String(statusText || (ok ? "Working" : "Failed")),
      trace: Array.isArray(traceArr) ? traceArr.slice(0, 12) : []
    });
    saveProxyLogs(logs);
    const h = loadProxyHealth();
    const m = mode || cfg.proxyMode || "builtin";
    h[m] = { ok: !!ok, ts: Date.now(), detail: String(statusText || "") };
    saveProxyHealth(h);
  }

  root.querySelector("#pcPxTermClose")?.addEventListener("click", () => {
    pxTerm?.classList.remove("show", "err");
  });

  function pxLog(msg, cls = "") {
    if (!pxTermBody) return;
    const sec = ((Date.now() - pxStartMs) / 1000).toFixed(1).padStart(4, "0");
    const line = document.createElement("div");
    line.className = "pc-px-line " + cls;
    line.textContent = `[${sec}s] ${msg}`;
    pxTermBody.appendChild(line);
    pxTermBody.scrollTop = pxTermBody.scrollHeight;
  }

  function appendRetryProxyBtn() {
    if (!pxTermBody || pxTermBody.querySelector(".pc-px-retry-btn")) return;
    const order = ["builtin", "corsproxy", "allorigins", "codetabs"];
    const cur = cfg.proxyMode || "builtin";
    const nextMode = order[(order.indexOf(cur) + 1) % order.length];
    const labels = { builtin: "Built-in", corsproxy: "CorsProxy", allorigins: "AllOrigins", codetabs: "CodeTabs" };
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pc-px-retry-btn";
    btn.style.cssText = "margin-top:6px;padding:6px 10px;border-radius:7px;border:1px solid rgba(251,191,36,.45);background:rgba(251,191,36,.15);color:#fde68a;font:inherit;font-size:11px;font-weight:700;cursor:pointer;align-self:flex-start";
    btn.textContent = `Retry with ${labels[nextMode] || nextMode}`;
    btn.onclick = () => {
      cfg.proxyMode = nextMode;
      cfg.proxyEnabled = true;
      saveCfg(cfg);
      updateProxyBtnUI();
      paintSettingsWindow();
      syncActiveTabView();
    };
    pxTermBody.appendChild(btn);
    pxTermBody.scrollTop = pxTermBody.scrollHeight;
  }

  function hideProxyTerminal() {
    clearTimeout(pxWaitTimer);
    clearTimeout(pxCheckTimer);
    clearTimeout(pxHideTimer);
    pxTerm?.classList.remove("show", "err");
  }

  function startProxyTerminal(rawUrl) {
    clearTimeout(pxWaitTimer);
    clearTimeout(pxCheckTimer);
    clearTimeout(pxHideTimer);
    if (!pxTerm || !pxTermBody || !/^https?:\/\//i.test(String(rawUrl || "")) || !cfg.proxyEnabled) {
      pxTerm?.classList.remove("show", "err");
      return;
    }
    pxStartMs = Date.now();
    activeLogTarget = rawUrl;
    lastTraceList = [];
    lastUsedMode = cfg.proxyMode || "builtin";
    pxTermBody.innerHTML = "";
    pxTerm.classList.remove("err");
    pxTerm.classList.add("show");
    pxTerm.style.opacity = "1";
    let host = rawUrl;
    try { host = new URL(rawUrl).hostname; } catch {}
    const modeName = {
      builtin: "Web Tok Built-in (Auto + Fallbacks)",
      corsproxy: "Backup Proxy 1 (CorsProxy)",
      allorigins: "Backup Proxy 2 (AllOrigins)",
      codetabs: "Backup Proxy 3 (CodeTabs)",
      relay: cfg.proxyRelay ? `Custom Relay (${cfg.proxyRelay})` : "Custom Relay"
    }[cfg.proxyMode || "builtin"] || "Web Tok Built-in";
    if (pxTermTitle) pxTermTitle.textContent = `PROXY · ${host}`;
    pxLog(`> target: ${rawUrl}`, "info");
    pxLog(`> proxy: ${modeName}`, "info");
    pxLog(`> routing via /api/pc/proxy...`);
    pxWaitTimer = setTimeout(() => {
      pxLog(`> waiting on upstream / racing backups...`, "warn");
    }, 2800);
  }

  function attachProxyFrameCheck(fr, rawUrl) {
    if (!fr || !/^https?:\/\//i.test(String(rawUrl || "")) || !cfg.proxyEnabled) return;
    fr.onload = () => {
      clearTimeout(pxWaitTimer);
      clearTimeout(pxCheckTimer);
      pxLog(`> response received, checking render...`);
      pxCheckTimer = setTimeout(() => {
        try {
          const doc = fr.contentDocument;
          if (!doc || !doc.body) {
            pxTerm?.classList.add("err");
            pxLog(`! blank screen detected (no document body)`, "err");
            pxLog(`> try another Proxy Server in Settings or Spare Chromebook Relay`, "warn");
            recordProxyResult(rawUrl, lastUsedMode, false, "Blank screen (no body)", lastTraceList);
            appendRetryProxyBtn();
            return;
          }
          const txt = (doc.body.innerText || "").trim();
          const media = doc.querySelectorAll("img,video,canvas,svg,iframe,input,button,a").length;
          if (/^(Proxy could not load|Empty response from|Proxy error)/i.test(txt)) {
            pxTerm?.classList.add("err");
            pxLog(`! upstream error — keeping log open`, "err");
            recordProxyResult(rawUrl, lastUsedMode, false, txt.slice(0, 60), lastTraceList);
            appendRetryProxyBtn();
            return;
          }
          if (!txt.length && media === 0) {
            pxTerm?.classList.add("err");
            pxLog(`! blank / black screen detected (0 text, 0 elements)`, "err");
            pxLog(`> site may block proxy JS — try CorsProxy/AllOrigins or Spare Chromebook Relay in Settings`, "warn");
            recordProxyResult(rawUrl, lastUsedMode, false, "Blank / black screen", lastTraceList);
            appendRetryProxyBtn();
            return;
          }
          const title = doc.title ? `"${doc.title.slice(0, 36)}"` : "page";
          pxLog(`✓ rendered ${title} (${txt.length} chars)`, "ok");
          recordProxyResult(rawUrl, lastUsedMode, true, `Rendered ${title}`, lastTraceList);
          pxHideTimer = setTimeout(() => {
            if (pxTerm && !pxTerm.classList.contains("err")) {
              pxTerm.style.opacity = "0";
              setTimeout(() => {
                if (pxTerm && !pxTerm.classList.contains("err")) pxTerm.classList.remove("show");
              }, 260);
            }
          }, 900);
        } catch {
          pxLog(`✓ frame loaded`, "ok");
          pxHideTimer = setTimeout(() => pxTerm?.classList.remove("show"), 900);
        }
      }, 1300);
    };
  }

  window.addEventListener("message", e => {
    const d = e.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "wt-proxy-trace" && Array.isArray(d.trace)) {
      clearTimeout(pxWaitTimer);
      lastTraceList = d.trace.slice();
      if (d.usedMode) lastUsedMode = d.usedMode;
      d.trace.forEach(line => pxLog(String(line), line.includes("OK") ? "ok" : (line.includes("failed") || line.includes("timed out") ? "warn" : "info")));
    } else if (d.type === "wt-proxy-error") {
      clearTimeout(pxWaitTimer);
      clearTimeout(pxCheckTimer);
      pxTerm?.classList.add("show", "err");
      pxLog(`! ${d.message || "Proxy error"}`, "err");
      if (activeLogTarget) recordProxyResult(activeLogTarget, lastUsedMode, false, d.message || "Proxy error", lastTraceList);
      appendRetryProxyBtn();
    }
  });


  function toProxyUrl(href) {
    const s = String(href || "").trim();
    if (!s || s.startsWith("/") || s.startsWith(location.origin) || !cfg.proxyEnabled) return s;
    if (!/^https?:\/\//i.test(s)) return s;
    const mode = String(cfg.proxyMode || "builtin").trim();
    const relay = String(cfg.proxyRelay || "").trim();
    return "/api/pc/proxy?url=" + encodeURIComponent(s)
      + (mode && mode !== "builtin" ? "&mode=" + encodeURIComponent(mode) : "")
      + (relay ? "&relay=" + encodeURIComponent(relay) : "");
  }

  function updateProxyBtnUI() {
    const btn = root.querySelector("#pcBrProxyBtn");
    if (!btn) return;
    btn.style.color = cfg.proxyEnabled ? "#34d399" : "";
    btn.style.background = cfg.proxyEnabled ? "rgba(52,211,153,.14)" : "";
    const modeLabel = {
      builtin: "Web Tok Built-in",
      corsproxy: "CorsProxy",
      allorigins: "AllOrigins",
      codetabs: "CodeTabs",
      relay: cfg.proxyRelay ? `Relay: ${cfg.proxyRelay}` : "Custom Relay"
    }[cfg.proxyMode || "builtin"] || "Web Tok Built-in";
    btn.title = cfg.proxyEnabled ? `Proxy ON (${modeLabel})` : "Proxy OFF (Direct)";
  }

  function openProxyRelayModal() {
    const curRelay = cfg.proxyRelay || "";
    const curMode = cfg.proxyMode || "builtin";
    const dlg = document.createElement("div");
    dlg.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px";
    dlg.innerHTML = `
      <div style="background:var(--card,#1e1b24);color:var(--text,#fff);width:min(520px,95vw);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 50px rgba(0,0,0,.5);font-family:inherit">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b style="font-size:16px">Computer Area Proxy Settings</b>
          <button type="button" id="pxClose" style="background:none;border:0;color:inherit;font-size:18px;cursor:pointer">✕</button>
        </div>
        <div style="font-size:12.5px;opacity:.8;line-height:1.45">
          <b>Auto Web Tok Proxy:</b> Routes external sites through Web Tok so school extensions like Linewize only see <code>webtok.onrender.com</code>. If one proxy fails, Web Tok automatically tries backup proxies.
        </div>
        <select id="pxModeSel" style="width:100%;box-sizing:border-box;padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.15);background:var(--bg,#121016);color:inherit;font:inherit">
          <option value="builtin" ${curMode === "builtin" ? "selected" : ""}>Web Tok Built-in (Auto + Fallbacks)</option>
          <option value="corsproxy" ${curMode === "corsproxy" ? "selected" : ""}>Backup Proxy 1 (CorsProxy)</option>
          <option value="allorigins" ${curMode === "allorigins" ? "selected" : ""}>Backup Proxy 2 (AllOrigins)</option>
          <option value="codetabs" ${curMode === "codetabs" ? "selected" : ""}>Backup Proxy 3 (CodeTabs)</option>
          <option value="relay" ${curMode === "relay" ? "selected" : ""}>Spare Chromebook / Custom Relay</option>
        </select>
        <input type="url" id="pxRelayIn" value="${curRelay.replace(/"/g, "&quot;")}" placeholder="Optional Relay URL (e.g. https://xxxx.trycloudflare.com)" style="width:100%;box-sizing:border-box;padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.15);background:var(--bg,#121016);color:inherit;font:inherit">
        <details style="font-size:12px;opacity:.85;background:rgba(255,255,255,.05);padding:10px;border-radius:12px">
          <summary style="cursor:pointer;font-weight:700">How to run a relay on your spare Chromebook (Node.js)</summary>
          <pre style="white-space:pre-wrap;font-size:11px;margin:8px 0 0;user-select:all">node -e "require('http').createServer(async(q,s)=>{const u=new URL(q.url,'http://x').searchParams.get('url');if(!u)return s.end('ok');const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0'}});s.writeHead(r.status,{'Content-Type':r.headers.get('content-type')||'text/html'});s.end(Buffer.from(await r.arrayBuffer()))}).listen(8787)"</pre>
          <div style="margin-top:6px">Then expose port 8787 with <code>cloudflared tunnel --url http://localhost:8787</code> and paste that URL above.</div>
        </details>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" id="pxClear" style="padding:8px 14px;border-radius:999px;border:0;background:rgba(255,255,255,.1);color:inherit;cursor:pointer">Use Built-in</button>
          <button type="button" id="pxSave" style="padding:8px 16px;border-radius:999px;border:0;background:var(--primary,#60cdff);color:#111;font-weight:700;cursor:pointer">Save</button>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    dlg.querySelector("#pxClose").onclick = () => dlg.remove();
    dlg.onclick = e => { if (e.target === dlg) dlg.remove(); };
    dlg.querySelector("#pxClear").onclick = () => {
      cfg.proxyMode = "builtin";
      cfg.proxyRelay = "";
      cfg.proxyEnabled = true;
      saveCfg(cfg);
      updateProxyBtnUI();
      paintSettingsWindow();
      dlg.remove();
      syncActiveTabView();
    };
    dlg.querySelector("#pxSave").onclick = () => {
      cfg.proxyMode = dlg.querySelector("#pxModeSel").value || "builtin";
      cfg.proxyRelay = dlg.querySelector("#pxRelayIn").value.trim().replace(/\/+$/, "");
      cfg.proxyEnabled = true;
      saveCfg(cfg);
      updateProxyBtnUI();
      paintSettingsWindow();
      dlg.remove();
      syncActiveTabView();
    };
  }

  function openProxyLogsModal() {
    const modeList = [
      { id: "builtin", label: "Web Tok Built-in" },
      { id: "corsproxy", label: "CorsProxy" },
      { id: "allorigins", label: "AllOrigins" },
      { id: "codetabs", label: "CodeTabs" },
      { id: "relay", label: cfg.proxyRelay ? `Relay (${cfg.proxyRelay})` : "Custom Relay" }
    ];
    const dlg = document.createElement("div");
    dlg.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px";
    dlg.innerHTML = `
      <div style="background:#181028;color:#f3e8ff;width:min(600px,95vw);max-height:86vh;border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:12px;border:1px solid rgba(208,188,255,.28);box-shadow:0 24px 60px rgba(0,0,0,.6);font-family:inherit;overflow:hidden">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div style="display:flex;align-items:center;gap:8px">
            <img src="/images/logo.png" width="22" height="22" style="border-radius:5px">
            <b style="font-size:16px">Web Tok Browser · Proxy Logs &amp; Status</b>
          </div>
          <button type="button" id="plClose" style="background:none;border:0;color:inherit;font-size:18px;cursor:pointer">✕</button>
        </div>
        <div id="plHealth" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:8px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">
          <div style="display:flex;gap:8px">
            <button type="button" id="plTestAll" style="padding:7px 14px;border-radius:999px;border:0;background:#d0bcff;color:#1d1033;font:inherit;font-size:12px;font-weight:700;cursor:pointer">Test All Proxies</button>
            <button type="button" id="plClear" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(208,188,255,.25);background:transparent;color:inherit;font:inherit;font-size:12px;font-weight:600;cursor:pointer">Clear Logs</button>
          </div>
          <span id="plTestMsg" style="font-size:11.5px;opacity:.78"></span>
        </div>
        <div id="plList" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px"></div>
      </div>`;
    document.body.appendChild(dlg);

    function paintLogsModal() {
      const h = loadProxyHealth();
      const hEl = dlg.querySelector("#plHealth");
      if (hEl) {
        hEl.innerHTML = modeList.map(m => {
          const rec = h[m.id];
          const badge = !rec
            ? `<span style="color:#94a3b8">● Untested</span>`
            : (rec.ok ? `<span style="color:#34d399">● Working</span>` : `<span style="color:#fb7185">● Failed</span>`);
          return `<div style="background:rgba(255,255,255,.06);border:1px solid rgba(208,188,255,.15);border-radius:10px;padding:8px 10px;font-size:12px">
            <div style="font-weight:700;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m.label}</div>
            <div>${badge}</div>
          </div>`;
        }).join("");
      }
      const logs = loadProxyLogs();
      const lEl = dlg.querySelector("#plList");
      if (lEl) {
        if (!logs.length) {
          lEl.innerHTML = `<div style="font-size:12.5px;opacity:.68;padding:16px;text-align:center">No recent proxy logs yet. Load a site or click <b>Test All Proxies</b>.</div>`;
        } else {
          lEl.innerHTML = logs.map(l => `
            <div style="background:rgba(0,0,0,.28);border:1px solid ${l.ok ? "rgba(52,211,153,.28)" : "rgba(251,113,133,.35)"};border-radius:10px;padding:9px 11px;font-size:12px">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                <b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${String(l.host || l.url).replace(/</g, "&lt;")}</b>
                <span style="flex:none;font-size:11px;font-weight:700;color:${l.ok ? "#34d399" : "#fb7185"}">${l.ok ? "WORKING" : "FAILED"} · ${String(l.mode || "builtin").toUpperCase()}</span>
              </div>
              <div style="font-size:11px;opacity:.75;margin-top:2px">${l.ts} — ${String(l.statusText || "").replace(/</g, "&lt;")}</div>
              ${l.trace?.length ? `<div style="font-family:monospace;font-size:10.5px;opacity:.78;margin-top:5px;white-space:pre-wrap">${l.trace.map(t => String(t).replace(/</g, "&lt;")).join("\n")}</div>` : ""}
            </div>`).join("");
        }
      }
    }
    paintLogsModal();

    dlg.querySelector("#plClose").onclick = () => dlg.remove();
    dlg.onclick = e => { if (e.target === dlg) dlg.remove(); };
    dlg.querySelector("#plClear").onclick = () => {
      saveProxyLogs([]);
      saveProxyHealth({});
      paintLogsModal();
    };
    dlg.querySelector("#plTestAll").onclick = async () => {
      const btn = dlg.querySelector("#plTestAll");
      const msg = dlg.querySelector("#plTestMsg");
      btn.disabled = true;
      msg.textContent = "Testing proxies...";
      for (const m of modeList) {
        if (m.id === "relay" && !cfg.proxyRelay) {
          recordProxyResult("https://example.com", "relay", false, "No relay URL configured");
          continue;
        }
        try {
          const q = `/api/pc/proxy?url=${encodeURIComponent("https://example.com")}&mode=${encodeURIComponent(m.id)}${m.id === "relay" && cfg.proxyRelay ? "&relay=" + encodeURIComponent(cfg.proxyRelay) : ""}`;
          const r = await fetch(q);
          recordProxyResult("https://example.com", m.id, r.ok, r.ok ? `HTTP ${r.status} OK` : `HTTP ${r.status}`);
        } catch (err) {
          recordProxyResult("https://example.com", m.id, false, err?.message || "Failed");
        }
        paintLogsModal();
      }
      msg.textContent = "Done!";
      btn.disabled = false;
    };
  }

  function openWebTokBrowserCustomizeModal() {
    const presets = [
      { id: "purple", name: "Royal Purple", bg: "radial-gradient(circle at 20% 20%,#5b21b6 0%,#2e1065 48%,#11091f 100%)" },
      { id: "orchid", name: "Neon Orchid", bg: "radial-gradient(circle at 80% 15%,#9333ea 0%,#3b0764 52%,#090414 100%)" },
      { id: "midnight", name: "Midnight Violet", bg: "linear-gradient(145deg,#1e1b4b 0%,#311042 55%,#090714 100%)" },
      { id: "desktop", name: "Match Desktop Wallpaper", bg: "" }
    ];
    const dlg = document.createElement("div");
    dlg.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px";
    dlg.innerHTML = `
      <div style="background:#181028;color:#f3e8ff;width:min(480px,95vw);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:12px;border:1px solid rgba(208,188,255,.28);box-shadow:0 24px 60px rgba(0,0,0,.6);font-family:inherit">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div style="display:flex;align-items:center;gap:8px">
            <img src="/images/logo.png" width="22" height="22" style="border-radius:5px">
            <b style="font-size:16px">Customize Web Tok Browser</b>
          </div>
          <button type="button" id="wtcClose" style="background:none;border:0;color:inherit;font-size:18px;cursor:pointer">✕</button>
        </div>
        <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;color:#d0bcff">New Tab Background Preset</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          ${presets.map(p => `<button type="button" data-wtpre="${p.id}" style="padding:9px 10px;border-radius:10px;border:1px solid ${(cfg.wtBrPreset || "purple") === p.id && !cfg.wtBrWp ? "#d0bcff" : "rgba(255,255,255,.14)"};background:${p.bg || "rgba(255,255,255,.08)"};color:#fff;font:inherit;font-size:12px;font-weight:700;cursor:pointer">${p.name}</button>`).join("")}
        </div>
        <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;color:#d0bcff">Custom Wallpaper Image URL</div>
        <div style="display:flex;gap:8px">
          <input type="url" id="wtcWpIn" value="${(cfg.wtBrWp || "").replace(/"/g, "&quot;")}" placeholder="https://example.com/wallpaper.jpg" style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid rgba(208,188,255,.25);background:#100a1c;color:#fff;font:inherit;font-size:12.5px">
          <button type="button" id="wtcWpSave" style="padding:9px 14px;border-radius:10px;border:0;background:#d0bcff;color:#1d1033;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer">Apply</button>
        </div>
        <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;color:#d0bcff">Accent Color</div>
        <div style="display:flex;gap:8px">
          ${["#d0bcff", "#a78bfa", "#f472b6", "#60cdff"].map(c => `<button type="button" data-wtacc="${c}" style="width:32px;height:32px;border-radius:50%;border:2px solid ${(cfg.wtBrAccent || "#d0bcff") === c ? "#fff" : "transparent"};background:${c};cursor:pointer"></button>`).join("")}
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer">
          <input type="checkbox" id="wtcShort" ${cfg.wtBrShortcuts !== false ? "checked" : ""}> Show app shortcuts on New Tab page
        </label>
      </div>`;
    document.body.appendChild(dlg);
    dlg.querySelector("#wtcClose").onclick = () => dlg.remove();
    dlg.onclick = e => { if (e.target === dlg) dlg.remove(); };
    dlg.querySelectorAll("[data-wtpre]").forEach(b => {
      b.onclick = () => {
        cfg.wtBrPreset = b.dataset.wtpre;
        cfg.wtBrWp = "";
        saveCfg(cfg);
        renderNtp();
        dlg.remove();
      };
    });
    dlg.querySelector("#wtcWpSave").onclick = () => {
      cfg.wtBrWp = (dlg.querySelector("#wtcWpIn").value || "").trim();
      saveCfg(cfg);
      renderNtp();
      dlg.remove();
    };
    dlg.querySelectorAll("[data-wtacc]").forEach(b => {
      b.onclick = () => {
        cfg.wtBrAccent = b.dataset.wtacc;
        saveCfg(cfg);
        applyBrowserChrome();
        renderNtp();
        dlg.remove();
      };
    });
    dlg.querySelector("#wtcShort").onchange = e => {
      cfg.wtBrShortcuts = !!e.target.checked;
      saveCfg(cfg);
      renderNtp();
    };
  }

  return { pxTerm, pxLog, hideProxyTerminal, startProxyTerminal, attachProxyFrameCheck, toProxyUrl, updateProxyBtnUI, openProxyRelayModal, openProxyLogsModal, openWebTokBrowserCustomizeModal };
};
