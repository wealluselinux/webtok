/* PC Look Mode (Windows 11 Dark Mode & Nocturnal Shell Hyprland + Quickshell) on /computer with Multi-Tab Fake Browser (Web Tok Browser / Firefox / Edge / Chrome), OS-native Settings & Admin Panel */
(function initPcLook() {
  const page = document.body.dataset.page || "";
  function loadCfg() {
    try {
      return {
        enabled: false,
        style: "nocturnal",
        light: false,
        glass: true,
        wpMode: "default",
        customWp: "",
        fakeBrowser: false,
        allBrowsers: false,
        winBrowser: "edge",
        nocBrowser: "firefox",
        proxyEnabled: true,
        proxyMode: "builtin",
        proxyRelay: "",
        wtBrWp: "",
        wtBrPreset: "purple",
        wtBrAccent: "#d0bcff",
        wtBrShortcuts: true,
        ...JSON.parse(localStorage.getItem("wt_pc_look") || "{}")
      };
    } catch {
      return { enabled: false, style: "nocturnal", light: false, glass: true, wpMode: "default", customWp: "", fakeBrowser: false, allBrowsers: false, winBrowser: "edge", nocBrowser: "firefox", proxyEnabled: true, proxyMode: "builtin", proxyRelay: "", wtBrWp: "", wtBrPreset: "purple", wtBrAccent: "#d0bcff", wtBrShortcuts: true };
    }
  }
  function saveCfg(next) {
    localStorage.setItem("wt_pc_look", JSON.stringify(next));
  }
  function getSb() {
    if (typeof sb !== "undefined" && sb) return sb;
    if (window.sb) return window.sb;
    if (window.supabase?.createClient && window.WEBTOK_CONFIG?.SUPABASE_URL) {
      return window.supabase.createClient(window.WEBTOK_CONFIG.SUPABASE_URL, window.WEBTOK_CONFIG.SUPABASE_ANON_KEY);
    }
    return null;
  }
  function goToLogin() {
    try {
      const last = Number(sessionStorage.getItem("wt_pc_login_ts") || "0");
      if (Date.now() - last < 5000) return false;
      sessionStorage.setItem("wt_pc_login_ts", String(Date.now()));
    } catch {}
    location.replace("/login?next=" + encodeURIComponent("/computer"));
    return true;
  }

  let cfg = loadCfg();
  if (page === "landing") {
    if (cfg.enabled) location.replace("/computer");
    return;
  }
  if (page !== "computer") return;

  const BROWSER_LOGOS = {
    webtok: "/images/logo.png",
    firefox: "/images/firefox.svg",
    edge: "/images/edge.svg",
    chrome: "/images/chrome.svg"
  };
  const BROWSER_NAMES = {
    webtok: "Web Tok Browser",
    firefox: "Firefox",
    edge: "Microsoft Edge",
    chrome: "Google Chrome"
  };
  let sessionBrowser = null;

  const BUILTIN_APPS = [
    { id: "webtok", name: "Web Tok", sub: "For You & Feed", logo: "/images/logo.png", href: "/scroll#fyp", color: "#60cdff" },
    { id: "wp_settings", name: "Settings", sub: "Home, Wallpaper & Apps", icon: "settings", action: () => openDesktopSettings("home"), color: "#60cdff" }
  ];

  const QUOTES = [
    "Stay focused. Keep building.",
    "Hyprland + Quickshell · Nebula Desktop",
    "Less noise, more signal.",
    "Everything runs right inside Web Tok."
  ];

  let quoteIdx = 0;
  let activeWs = 1;
  let curAppHref = "";
  let profileWallpaper = "";
  let customApps = [];
  let authToken = null;
  let isAdminUser = false;
  let userDisplayName = "Web Tok User";
  let userHandle = "user";
  let activeSettingsTab = "home";
  let editingAppId = null;

  // Multi-tab browser state
  let brTabs = [];
  let activeTabId = null;
  let tabSeq = 1;

  try {
    const t = JSON.parse(localStorage.getItem("wt_theme") || "{}");
    if (t.wallpaper) profileWallpaper = t.wallpaper;
  } catch {}

  const isNoc = (cfg.style || "nocturnal") === "nocturnal";

  const st = document.createElement("style");
  st.textContent = `
    body[data-page="computer"]{overflow:hidden!important;height:100dvh!important;margin:0;padding:0}
    #wt-pc{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;font-family:"Segoe UI Variable","Segoe UI","Google Sans",system-ui,sans-serif;user-select:none;overflow:hidden;background-size:cover;background-position:center;background-repeat:no-repeat}
    #wt-pc.nocturnal{
      font-family:"JetBrains Mono","Fira Code","Google Sans",monospace;
      background-image:url("/images/wall0.png"), radial-gradient(circle at 22% 18%,#2a214a 0%,#12131a 55%,#090a10 100%);
      color:#e6e1ff;
    }
    #wt-pc.nocturnal.daylight{
      background-image:url("/images/wall0.png"), radial-gradient(circle at 22% 18%,#e3dbff 0%,#f3f1fa 55%,#e8e4f6 100%);
      color:#181924;
    }
    #wt-pc.win11{
      background-image:url("/images/win11.jpg"), url("/images/win11.png"), radial-gradient(circle at 54% 48%,#1d4ed8 0%,#0b1938 42%,#040711 100%);
      color:#f3f3f3;
    }

    .pc-stage{position:relative;flex:1;min-height:0;padding:16px;display:flex;gap:16px;overflow:hidden}
    .pc-icons{display:flex;flex-direction:column;flex-wrap:wrap;align-content:flex-start;gap:6px;max-height:100%;z-index:2}
    .pc-ico{width:80px;padding:8px 4px;border-radius:6px;display:flex;flex-direction:column;align-items:center;gap:5px;text-align:center;color:inherit;text-decoration:none;cursor:pointer;border:1px solid transparent;background:transparent;font:inherit;transition:background .12s,border-color .12s}
    .pc-ico:hover{background:rgba(255,255,255,.11);border-color:rgba(255,255,255,.14)}
    .pc-ico-box{width:44px;height:44px;border-radius:10px;display:grid;place-items:center;background:rgba(24,24,28,.55);backdrop-filter:blur(10px);box-shadow:0 4px 12px #0005;overflow:hidden}
    #wt-pc.win11 .pc-ico-box{background:transparent;backdrop-filter:none;box-shadow:none}
    .pc-ico-box img{width:34px;height:34px;object-fit:contain;border-radius:7px}
    .pc-ico span.lbl{font-size:11.5px;line-height:1.2;font-weight:500;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.9);max-width:74px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

    /* Windows */
    .pc-win{flex:1;min-width:0;display:flex;flex-direction:column;overflow:hidden;backdrop-filter:blur(24px);box-shadow:0 22px 60px rgba(0,0,0,.58);transition:opacity .18s,transform .18s}
    .pc-win.hidden-win{display:none!important}
    .pc-win.max-win{position:fixed;inset:0 0 48px 0;z-index:28;border-radius:0!important}
    #wt-pc.nocturnal .pc-win.max-win{inset:62px 12px 68px 12px;border-radius:14px!important}
    #wt-pc.win11 .pc-win{background:rgba(32,32,32,.92);border:1px solid rgba(255,255,255,.09);border-radius:8px}
    #wt-pc.nocturnal .pc-win{background:rgba(16,18,28,.56);border:1.5px solid rgba(165,243,252,.35);border-radius:16px}
    #wt-pc.nocturnal.daylight .pc-win{background:rgba(243,241,250,.84);border:1.5px solid #7c5dfa}

    .pc-titlebar{height:34px;padding:0 0 0 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(255,255,255,.07);flex:none;background:rgba(24,24,24,.65)}
    #wt-pc.nocturnal .pc-titlebar{height:40px;padding:0 14px;background:transparent;border-bottom-color:rgba(255,255,255,.08)}
    .pc-wtitle{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:500;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pc-wbtns{display:flex;align-items:stretch;flex:none;height:100%}
    .pc-wbtn{width:44px;height:100%;border:0;background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;font-size:15px;text-decoration:none;transition:background .12s}
    #wt-pc.nocturnal .pc-wbtn{width:28px;height:28px;border-radius:7px;align-self:center;margin-left:4px}
    .pc-wbtn:hover{background:rgba(255,255,255,.1)}
    .pc-wbtn.close:hover{background:#c42b1c;color:#fff}

    /* Fake Browser Chrome (Chrome / Edge / Firefox / Web Tok Browser) */
    .pc-br-head{display:none;flex-direction:column;flex:none;color:#f3f4f6}
    .pc-win.is-browser .pc-titlebar{display:none}
    .pc-win.is-browser .pc-br-head{display:flex}

    .pc-br-tabs{height:40px;display:flex;align-items:flex-end;justify-content:space-between;padding:0 0 0 8px;gap:6px}
    .pc-br-tabrow{display:flex;align-items:flex-end;gap:4px;min-width:0;flex:1;height:100%;padding-top:6px;overflow-x:auto;scrollbar-width:none}
    .pc-br-tab{height:33px;max-width:210px;min-width:110px;padding:0 10px;display:flex;align-items:center;gap:8px;font-size:12px;font-weight:500;cursor:pointer;position:relative;opacity:.75;transition:background .12s,opacity .12s;flex:0 1 190px;border:0;color:inherit;font-family:inherit;background:transparent}
    .pc-br-tab:hover{background:rgba(255,255,255,.07);opacity:.95}
    .pc-br-tab.active{opacity:1}
    .pc-br-tab span.t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
    .pc-br-tclose{width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font-size:13px;opacity:.7;flex:none}
    .pc-br-tclose:hover{background:rgba(255,255,255,.18);opacity:1}
    .pc-br-plus{width:28px;height:28px;margin-bottom:3px;border-radius:50%;border:0;background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;opacity:.85;flex:none}
    .pc-br-plus:hover{background:rgba(255,255,255,.14);opacity:1}

    .pc-br-nav{height:40px;padding:0 10px;display:flex;align-items:center;gap:6px}
    .pc-br-nbtn{width:28px;height:28px;border-radius:50%;border:0;background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;opacity:.85;text-decoration:none;flex:none}
    .pc-br-nbtn:hover{background:rgba(255,255,255,.11);opacity:1}
    .pc-br-omnibox{flex:1;min-width:0;height:30px;border-radius:999px;display:flex;align-items:center;gap:8px;padding:0 12px}
    .pc-br-omnibox input{flex:1;min-width:0;border:0;background:transparent;color:inherit;font:inherit;font-size:12.5px;outline:0}
    .pc-br-rtools{display:flex;align-items:center;gap:4px;flex:none}

    .pc-br-bms{height:30px;padding:0 10px;display:flex;align-items:center;gap:4px;overflow-x:auto;border-bottom:1px solid rgba(255,255,255,.08)}
    .pc-br-bm{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;border:0;background:transparent;color:inherit;font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap;flex:none;opacity:.88}
    .pc-br-bm:hover,.pc-br-bm.active{background:rgba(255,255,255,.14);opacity:1}
    .pc-br-bm img{width:14px;height:14px;object-fit:contain;border-radius:3px}

    /* Google Chrome */
    .pc-win.br-chrome .pc-br-head{background:#202124}
    .pc-win.br-chrome .pc-br-tab{border-radius:10px 10px 0 0}
    .pc-win.br-chrome .pc-br-tab.active{background:#35363a}
    .pc-win.br-chrome .pc-br-nav{background:#35363a}
    .pc-win.br-chrome .pc-br-omnibox{background:#202124;border:1px solid rgba(255,255,255,.08)}
    .pc-win.br-chrome .pc-br-bms{background:#35363a}

    /* Microsoft Edge */
    .pc-win.br-edge .pc-br-head{background:#1b1c1e}
    .pc-win.br-edge .pc-br-tab{border-radius:6px 6px 0 0;height:34px}
    .pc-win.br-edge .pc-br-tab.active{background:#2d2f33;border-top:2px solid #0078d4}
    .pc-win.br-edge .pc-br-nav{background:#2d2f33}
    .pc-win.br-edge .pc-br-omnibox{background:#1f2124;border-radius:6px;border:1px solid rgba(255,255,255,.14)}
    .pc-win.br-edge .pc-br-bms{background:#26282c}

    /* Mozilla Firefox */
    .pc-win.br-firefox .pc-br-head{background:#1c1b22}
    .pc-win.br-firefox .pc-br-tabs{padding-bottom:3px;align-items:center}
    .pc-win.br-firefox .pc-br-tab{border-radius:8px;height:30px;padding-top:0}
    .pc-win.br-firefox .pc-br-tab.active{background:#42414d;box-shadow:inset 0 0 0 1px rgba(167,139,250,.45)}
    .pc-win.br-firefox .pc-br-nav{background:#2b2a33}
    .pc-win.br-firefox .pc-br-omnibox{background:#1c1b22;border-radius:8px;border:1px solid rgba(255,255,255,.14)}
    .pc-win.br-firefox .pc-br-bms{background:#2b2a33}

    /* Web Tok Browser (Purple Theme) */
    .pc-win.br-webtok .pc-br-head{background:#160e26}
    .pc-win.br-webtok .pc-br-tab{border-radius:10px 10px 0 0}
    .pc-win.br-webtok .pc-br-tab.active{background:#2a1b47;border-top:2px solid var(--wt-br-accent,#d0bcff)}
    .pc-win.br-webtok .pc-br-nav{background:#23163b}
    .pc-win.br-webtok .pc-br-omnibox{background:#140c24;border:1px solid rgba(208,188,255,.32)}
    .pc-win.br-webtok .pc-br-bms{background:#1c1230}

    /* Proxy Terminal Log (right side) */
    .pc-px-term{position:absolute;top:10px;right:10px;width:min(350px,44%);max-height:calc(100% - 20px);background:rgba(9,11,16,.93);backdrop-filter:blur(12px);border:1px solid rgba(96,205,255,.38);border-radius:10px;color:#e2e8f0;font-family:"JetBrains Mono","Fira Code",monospace;font-size:11px;line-height:1.45;display:none;flex-direction:column;z-index:15;box-shadow:0 12px 32px rgba(0,0,0,.6);overflow:hidden;transition:opacity .25s}
    .pc-px-term.show{display:flex;opacity:1}
    .pc-px-term.err{border-color:rgba(251,113,133,.7)}
    .pc-px-term-hd{padding:6px 10px;background:rgba(255,255,255,.06);display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:10.5px;letter-spacing:.4px;border-bottom:1px solid rgba(255,255,255,.08)}
    .pc-px-term-body{padding:8px 10px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;user-select:text;word-break:break-word}
    .pc-px-line.ok{color:#34d399}
    .pc-px-line.warn{color:#fbbf24}
    .pc-px-line.err{color:#fb7185}
    .pc-px-line.info{color:#7dd3fc}

    /* Browser Content & New Tab Pages */
    .pc-iframe-wrap{flex:1;min-height:0;background:#0e0d14;display:flex;position:relative}
    .pc-iframe{width:100%;height:100%;border:0;flex:1}
    .pc-iframe.hidden-frame{display:none!important}
    .pc-br-ntp{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;padding:28px;gap:24px;overflow-y:auto;text-align:center}
    .pc-br-ntp.show{display:flex}

    .pc-br-ntp.ntp-chrome{background:#202124;color:#e8eaed}
    .pc-br-ntp.ntp-edge{background:linear-gradient(180deg,#0f2942 0%,#124e66 55%,#0b1e2e 100%);color:#fff}
    .pc-br-ntp.ntp-firefox{background:radial-gradient(circle at 20% 20%,#4c1d95 0%,#2e1065 45%,#0f0720 100%);color:#f5f3ff}
    .pc-br-ntp.ntp-webtok{background:radial-gradient(circle at 20% 20%,#5b21b6 0%,#2e1065 48%,#11091f 100%);color:#f3e8ff;background-size:cover;background-position:center}
    .wt-ntp-bar{position:absolute;top:14px;right:14px;display:flex;gap:8px;z-index:2}
    .wt-ntp-pill{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;border:1px solid rgba(208,188,255,.32);background:rgba(22,14,38,.72);backdrop-filter:blur(10px);color:#f3e8ff;font:inherit;font-size:12px;font-weight:600;cursor:pointer}
    .wt-ntp-pill:hover{background:rgba(42,27,71,.9)}

    .ntp-search{width:min(92%,540px);height:44px;border-radius:999px;background:#fff;color:#111827;display:flex;align-items:center;gap:10px;padding:0 16px;box-shadow:0 8px 28px rgba(0,0,0,.35)}
    .ntp-chrome .ntp-search{background:#303134;color:#e8eaed;border:1px solid rgba(255,255,255,.12)}
    .ntp-search input{flex:1;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;outline:0}
    .ntp-grid{display:flex;flex-wrap:wrap;justify-content:center;gap:14px;max-width:620px}
    .ntp-tile{width:92px;padding:12px 8px;border-radius:12px;border:0;background:rgba(255,255,255,.12);backdrop-filter:blur(10px);color:inherit;font:inherit;font-size:12px;font-weight:500;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:8px;transition:transform .14s,background .14s}
    .ntp-tile:hover{transform:translateY(-2px);background:rgba(255,255,255,.2)}
    .ntp-tile-ico{width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.16);display:grid;place-items:center;overflow:hidden}
    .ntp-tile-ico img{width:26px;height:26px;object-fit:contain;border-radius:5px}

    .pc-btn{display:inline-flex;align-items:center;gap:7px;padding:8px 16px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.07);color:inherit;text-decoration:none;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;transition:background .12s}
    .pc-btn:hover{background:rgba(255,255,255,.13)}
    .pc-btn.p{background:#60cdff;color:#000;border-color:transparent}
    .pc-btn:disabled{opacity:.5;cursor:default}
    #wt-pc.nocturnal .pc-btn.p{background:#7dd3fc;color:#0f172a;border-radius:10px}

    .pc-dot{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px #22c55e33}

    /* Shared Settings Inputs & Lists */
    .pcs-lbl{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#60cdff}
    #wt-pc.nocturnal .pcs-lbl{color:#7dd3fc}
    .pcs-seg{display:flex;gap:6px;background:rgba(255,255,255,.06);padding:4px;border-radius:8px}
    .pcs-seg button{flex:1;border:0;background:transparent;color:inherit;opacity:.75;font:inherit;font-size:12px;font-weight:600;padding:8px;border-radius:6px;cursor:pointer}
    .pcs-seg button.on{background:#60cdff;color:#000;opacity:1}
    #wt-pc.nocturnal .pcs-seg button.on{background:#7dd3fc;color:#0f172a}
    .pcs-in{width:100%;padding:9px 12px;border-radius:6px;border:1px solid rgba(255,255,255,.14);background:rgba(0,0,0,.22);color:inherit;font:inherit;font-size:12.5px;outline:0}
    .pca-list{display:flex;flex-direction:column;gap:8px}
    .pca-row{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);font-size:12.5px}
    .pca-row-top{display:flex;align-items:center;justify-content:space-between;gap:10px}

    /* Windows 11 Dark Mode Settings Layout */
    .w11s-wrap{flex:1;min-height:0;display:flex;overflow:hidden}
    .w11s-side{width:236px;flex:none;padding:14px 12px;display:flex;flex-direction:column;gap:10px;border-right:1px solid rgba(255,255,255,.06);background:rgba(24,24,24,.45)}
    .w11s-user{display:flex;align-items:center;gap:10px;padding:6px 8px}
    .w11s-av{width:38px;height:38px;border-radius:50%;background:#60cdff22;color:#60cdff;display:grid;place-items:center;flex:none}
    .w11s-nav{display:flex;flex-direction:column;gap:3px}
    .w11s-nb{display:flex;align-items:center;gap:11px;padding:9px 12px;border-radius:6px;border:0;background:transparent;color:inherit;font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;text-align:left;position:relative}
    .w11s-nb:hover{background:rgba(255,255,255,.06)}
    .w11s-nb.on{background:rgba(255,255,255,.09);font-weight:600}
    .w11s-nb.on::before{content:"";position:absolute;left:0;top:9px;bottom:9px;width:3px;border-radius:99px;background:#60cdff}
    .w11s-main{flex:1;min-width:0;overflow-y:auto;padding:24px 28px;display:flex;flex-direction:column;gap:18px}
    .w11s-dev{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-bottom:6px}
    .w11s-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .w11s-card{background:rgba(44,44,44,.72);border:1px solid rgba(255,255,255,.07);border-radius:8px;padding:16px;display:flex;flex-direction:column;gap:10px}
    .w11s-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:6px;border:0;background:rgba(255,255,255,.04);color:inherit;font:inherit;font-size:12.5px;cursor:pointer;text-align:left}
    .w11s-row:hover{background:rgba(255,255,255,.09)}
    .w11s-wpthumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .w11s-wpth{height:56px;border-radius:6px;border:2px solid rgba(255,255,255,.12);background-size:cover;background-position:center;cursor:pointer;display:flex;align-items:flex-end;padding:4px 6px;font-size:10.5px;font-weight:600;color:#fff;text-shadow:0 1px 3px #000}
    .w11s-wpth.on{border-color:#60cdff}

    /* Nocturnal Shell Settings Layout */
    .nocs-wrap{flex:1;min-height:0;display:flex;overflow:hidden}
    .nocs-rail{width:64px;flex:none;padding:14px 10px;display:flex;flex-direction:column;align-items:center;gap:10px;border-right:1px solid rgba(255,255,255,.1);background:rgba(14,16,24,.38)}
    .nocs-rb{width:42px;height:42px;border-radius:12px;border:0;background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;transition:background .15s,color .15s}
    .nocs-rb:hover{background:rgba(255,255,255,.1)}
    .nocs-rb.on{background:#a5f3fc;color:#0f172a}
    .nocs-main{flex:1;min-width:0;overflow-y:auto;padding:20px 24px;display:flex;flex-direction:column;gap:14px}
    .nocs-hero{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:18px 20px;display:flex;align-items:center;gap:18px}
    .nocs-moon{width:76px;height:76px;border-radius:50%;border:2px solid #67e8f9;display:grid;place-items:center;color:#67e8f9;box-shadow:0 0 24px rgba(103,232,249,.22);flex:none}
    .nocs-bento{display:grid;grid-template-columns:1fr 1.2fr;gap:14px}
    .nocs-col{display:flex;flex-direction:column;gap:12px}
    .nocs-box{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.11);border-radius:14px;padding:16px}
    .nocs-tgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .nocs-tile{padding:14px 10px;border-radius:14px;border:1.5px solid rgba(103,232,249,.55);background:rgba(255,255,255,.04);color:inherit;font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;transition:background .15s}
    .nocs-tile:hover{background:rgba(103,232,249,.14)}
    .nocs-tile.on{background:rgba(103,232,249,.18);border-color:#67e8f9}

    /* Nocturnal Top Bar & Widgets */
    .noc-bar{height:44px;margin:10px 14px 0;padding:0 12px;border-radius:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:rgba(18,19,26,.78);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.14);flex:none;z-index:30}
    #wt-pc.nocturnal.daylight .noc-bar{background:rgba(243,241,250,.84);border-color:rgba(0,0,0,.1)}
    .noc-grp{display:flex;align-items:center;gap:8px}
    .noc-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:10px;background:rgba(255,255,255,.08);font-size:12px;font-weight:700;cursor:pointer;border:0;color:inherit;font-family:inherit;text-decoration:none}
    .noc-pill:hover{background:rgba(201,184,255,.22)}
    .noc-ws{display:flex;gap:4px}
    .noc-ws button{width:26px;height:26px;border-radius:8px;border:0;background:transparent;color:inherit;font:inherit;font-size:11px;font-weight:800;cursor:pointer;opacity:.6}
    .noc-ws button.on{background:#c9b8ff;color:#12131a;opacity:1}

    .noc-widgets{width:268px;flex:none;display:flex;flex-direction:column;gap:12px}
    .noc-wcard{background:rgba(18,19,26,.72);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px}
    #wt-pc.nocturnal.daylight .noc-wcard{background:rgba(243,241,250,.84);border-color:rgba(0,0,0,.1)}
    .noc-qgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .noc-qbtn{padding:10px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.07);color:inherit;font:inherit;font-size:11px;font-weight:700;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px}
    .noc-qbtn.on{border-color:#c9b8ff;background:rgba(201,184,255,.22)}

    .noc-dock-wrap{display:flex;justify-content:center;padding:0 14px 12px;flex:none;z-index:30}
    .noc-dock{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:18px;background:rgba(18,19,26,.78);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.15);max-width:95vw;overflow-x:auto}
    #wt-pc.nocturnal.daylight .noc-dock{background:rgba(243,241,250,.86);border-color:rgba(0,0,0,.12)}
    .noc-dock button{width:42px;height:42px;flex:none;border-radius:12px;border:0;background:rgba(255,255,255,.08);color:inherit;display:grid;place-items:center;cursor:pointer;transition:transform .15s,background .15s}
    .noc-dock button:hover{transform:translateY(-3px) scale(1.06);background:rgba(201,184,255,.28)}
    .noc-dock button img{width:26px;height:26px;object-fit:contain;border-radius:6px}

    /* Windows 11 Dark Taskbar, Start Menu & Calendar/Notifications Flyout */
    .w11-bar{height:48px;padding:0 12px;background:rgba(28,28,28,.82);backdrop-filter:blur(32px) saturate(140%);border-top:1px solid rgba(255,255,255,.08);display:grid;grid-template-columns:1fr auto 1fr;align-items:center;flex:none;z-index:30}
    .w11-center{display:flex;align-items:center;gap:4px;overflow-x:auto}
    .w11-tbtn{width:40px;height:40px;flex:none;border-radius:6px;border:0;background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;position:relative;transition:background .12s}
    .w11-tbtn:hover,.w11-tbtn.active{background:rgba(255,255,255,.09)}
    .w11-tbtn.active::after{content:"";position:absolute;bottom:2px;width:16px;height:3px;border-radius:99px;background:#60cdff}
    .w11-tray{justify-self:end;display:flex;align-items:center;gap:4px;font-size:11.5px;font-weight:400}
    .w11-tray-btn{padding:6px 10px;border-radius:6px;border:0;background:transparent;color:inherit;display:flex;align-items:center;gap:8px;cursor:pointer;font:inherit}
    .w11-tray-btn:hover{background:rgba(255,255,255,.09)}

    .w11-start{position:fixed;bottom:58px;left:50%;transform:translateX(-50%);width:min(94vw,540px);background:rgba(32,32,32,.9);backdrop-filter:blur(40px) saturate(150%);border:1px solid rgba(255,255,255,.1);border-radius:8px;box-shadow:0 24px 64px rgba(0,0,0,.65);z-index:40;display:none;flex-direction:column;overflow:hidden}
    .w11-start.open{display:flex}
    .w11-start-in{padding:24px 26px 18px;display:flex;flex-direction:column;gap:18px}
    .w11-search{width:100%;padding:9px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.1);border-bottom:2px solid #60cdff;background:rgba(20,20,20,.85);color:#fff;font:inherit;font-size:13px;outline:0}
    .w11-sec-h{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:600}
    .w11-sgrid{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
    .w11-tile{padding:10px 4px;border-radius:6px;border:0;background:transparent;color:inherit;display:flex;flex-direction:column;align-items:center;gap:6px;cursor:pointer;font:inherit;font-size:11.5px;text-align:center}
    .w11-tile:hover{background:rgba(255,255,255,.08)}
    .w11-rec{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .w11-rec-it{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:6px;border:0;background:transparent;color:inherit;cursor:pointer;text-align:left;font:inherit}
    .w11-rec-it:hover{background:rgba(255,255,255,.08)}
    .w11-start-foot{background:rgba(22,22,22,.75);border-top:1px solid rgba(255,255,255,.07);padding:12px 26px;display:flex;justify-content:space-between;align-items:center;font-size:12.5px}

    .w11-fly{position:fixed;bottom:58px;right:12px;width:min(92vw,336px);display:none;flex-direction:column;gap:10px;z-index:40}
    .w11-fly.open{display:flex}
    .w11-card{background:rgba(32,32,32,.9);backdrop-filter:blur(36px);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:14px;box-shadow:0 16px 44px rgba(0,0,0,.55)}
    .w11-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:11.5px;margin-top:8px}
    .w11-cal-d{height:30px;display:grid;place-items:center;border-radius:50%}
    .w11-cal-d.today{background:#60cdff;color:#000;font-weight:700}

    @media(max-width:900px){
      .noc-widgets,.pc-icons{display:none}
      .w11-sgrid{grid-template-columns:repeat(3,1fr)}
      .w11-rec,.w11s-grid,.nocs-bento{grid-template-columns:1fr}
      .w11s-wrap,.nocs-wrap{flex-direction:column}
      .w11s-side,.nocs-rail{width:100%;flex-direction:row;border-right:0;border-bottom:1px solid rgba(255,255,255,.08);overflow-x:auto}
      .w11s-nav{flex-direction:row}
    }
  `;
  document.head.appendChild(st);

  const root = document.createElement("div");
  root.id = "wt-pc";
  root.className = isNoc
    ? "nocturnal" + (cfg.light ? " daylight" : "") + (cfg.glass !== false ? " glass" : "")
    : "win11";

  function applyWallpaper() {
    root.style.backgroundImage = "";
    if (cfg.wpMode === "profile" && profileWallpaper) {
      const wp = profileWallpaper.trim();
      root.style.backgroundImage = (wp.startsWith("url(") || wp.includes("gradient")) ? wp : `url("${wp}")`;
    } else if (cfg.wpMode === "custom" && cfg.customWp) {
      const wp = cfg.customWp.trim();
      root.style.backgroundImage = (wp.startsWith("url(") || wp.includes("gradient")) ? wp : `url("${wp}")`;
    }
  }
  applyWallpaper();

  function activeBrowserType() {
    if (sessionBrowser && BROWSER_LOGOS[sessionBrowser]) return sessionBrowser;
    const picked = isNoc ? (cfg.nocBrowser || "firefox") : (cfg.winBrowser || "edge");
    return BROWSER_LOGOS[picked] ? picked : (isNoc ? "firefox" : "edge");
  }

  function makeBrowserShortcut(brType, idOverride = "fake_browser") {
    const brName = BROWSER_NAMES[brType] || "Web Tok Browser";
    return {
      id: idOverride,
      name: brName,
      sub: brType === "webtok" ? "Purple Proxy Browser" : "Web Browser",
      logo: BROWSER_LOGOS[brType],
      color: brType === "webtok" ? "#d0bcff" : "#60cdff",
      action: () => {
        w11Start?.classList.remove("open");
        w11Fly?.classList.remove("open");
        settingsWin?.classList.add("hidden-win");
        sessionBrowser = brType;
        if (!brTabs.length) {
          openNewTab(brType === "webtok" ? null : BUILTIN_APPS[0]);
        } else {
          appWin?.classList.remove("hidden-win");
          renderBrowserTabs();
          applyBrowserChrome();
          renderNtp();
          syncActiveTabView();
          renderAppLists();
        }
      }
    };
  }

  function getBrowserApp() {
    return makeBrowserShortcut(activeBrowserType(), "fake_browser");
  }

  function allBrowserShortcuts() {
    return ["webtok", "firefox", "edge", "chrome"].map(t => makeBrowserShortcut(t, "br_" + t));
  }

  function browserApps() {
    const customMapped = customApps.map(a => ({
      id: "c_" + a.id,
      dbId: a.id,
      name: a.name,
      sub: a.url,
      logo: a.logo_url || "",
      href: a.url,
      color: "#60cdff",
      isCustom: true
    }));
    const list = [BUILTIN_APPS[0], ...customMapped];
    if (isAdminUser) {
      list.push({ id: "admin_panel", name: "Admin Panel", sub: "Moderation & Users", icon: "admin_panel_settings", href: "/admin", color: "#fbbf24" });
    }
    return list;
  }

  function allApps() {
    if (cfg.allBrowsers) {
      return cfg.fakeBrowser
        ? [...allBrowserShortcuts(), BUILTIN_APPS[1]]
        : [...allBrowserShortcuts(), ...browserApps(), BUILTIN_APPS[1]];
    }
    if (cfg.fakeBrowser || sessionBrowser) {
      return [getBrowserApp(), BUILTIN_APPS[1]];
    }
    return [...browserApps(), BUILTIN_APPS[1]];
  }

  function iconMedia(a, sz = 32) {
    return a.logo
      ? `<img src="${a.logo}" alt="${a.name}" style="width:${sz}px;height:${sz}px;object-fit:contain;border-radius:7px" onerror="this.src='/images/logo.png'">`
      : `<span class="ms fill" style="font-size:${Math.round(sz * 0.85)}px;color:${a.color}">${a.icon || "language"}</span>`;
  }

  const appWinHtml = `
    <div class="pc-win hidden-win" id="pcAppWin">
      <div class="pc-titlebar">
        <div class="pc-wtitle">
          <img id="pcAppWinLogo" src="/images/logo.png" alt="" width="16" height="16" style="border-radius:4px">
          <span id="pcAppTitle">Web Tok</span>
        </div>
        <div class="pc-wbtns">
          <button type="button" class="pc-wbtn" id="pcAppReload" title="Reload"><span class="ms" style="font-size:15px">refresh</span></button>
          <a class="pc-wbtn" id="pcAppPop" href="/scroll#fyp" target="_blank" title="Open full page"><span class="ms" style="font-size:15px">open_in_new</span></a>
          <button type="button" class="pc-wbtn" id="pcAppMin" title="Minimize"><span class="ms" style="font-size:15px">remove</span></button>
          <button type="button" class="pc-wbtn" id="pcAppMax" title="Maximize"><span class="ms" style="font-size:15px">crop_square</span></button>
          <button type="button" class="pc-wbtn close" id="pcAppClose" title="Close"><span class="ms" style="font-size:15px">close</span></button>
        </div>
      </div>

      <div class="pc-br-head">
        <div class="pc-br-tabs">
          <div class="pc-br-tabrow" id="pcBrTabRow"></div>
          <div class="pc-wbtns">
            <button type="button" class="pc-wbtn" id="pcBrMin" title="Minimize"><span class="ms" style="font-size:15px">remove</span></button>
            <button type="button" class="pc-wbtn" id="pcBrMax" title="Maximize"><span class="ms" style="font-size:15px">crop_square</span></button>
            <button type="button" class="pc-wbtn close" id="pcBrClose" title="Close"><span class="ms" style="font-size:15px">close</span></button>
          </div>
        </div>
        <div class="pc-br-nav">
          <button type="button" class="pc-br-nbtn" id="pcBrBack" title="Back"><span class="ms" style="font-size:17px">arrow_back</span></button>
          <button type="button" class="pc-br-nbtn" id="pcBrFwd" title="Forward"><span class="ms" style="font-size:17px">arrow_forward</span></button>
          <button type="button" class="pc-br-nbtn" id="pcBrReload" title="Reload"><span class="ms" style="font-size:17px">refresh</span></button>
          <div class="pc-br-omnibox">
            <img id="pcBrOmniIcon" src="/images/edge.svg" alt="" width="15" height="15" style="border-radius:3px">
            <input type="text" id="pcBrUrl" spellcheck="false" placeholder="Search or enter web address" aria-label="Address bar">
          </div>
          <div class="pc-br-rtools">
            <button type="button" class="pc-br-nbtn" id="pcBrProxyBtn" title="Toggle Web Tok Proxy (bypass blocks)" style="width:auto;padding:0 8px;gap:4px;font-size:11.5px;font-weight:700"><span class="ms" style="font-size:15px">vpn_lock</span><span>Proxy</span></button>
            <button type="button" class="pc-br-nbtn" id="pcBrLogsBtn" title="Recent Proxy Logs &amp; Status" style="width:auto;padding:0 7px;gap:4px;font-size:11.5px;font-weight:700"><span class="ms" style="font-size:15px">receipt_long</span><span>Logs</span></button>
            <button type="button" class="pc-br-nbtn" id="pcBrProxyCfg" title="Configure Spare Chromebook / Custom Relay"><span class="ms" style="font-size:16px">tune</span></button>
            <a class="pc-br-nbtn" id="pcBrPop" href="/scroll#fyp" target="_blank" title="Open in real tab"><span class="ms" style="font-size:17px">open_in_new</span></a>
            <button type="button" class="pc-br-nbtn" id="pcBrNtpBtn" title="New Tab"><span class="ms" style="font-size:17px">add_box</span></button>
            <button type="button" class="pc-br-nbtn" data-app="wp_settings" title="Browser Settings"><span class="ms" style="font-size:17px">more_vert</span></button>
          </div>
        </div>
        <div class="pc-br-bms" id="pcBrBookmarks"></div>
      </div>

      <div class="pc-iframe-wrap" id="pcFrameHost">
        <iframe class="pc-iframe" id="pcAppFrame" allow="autoplay; microphone; camera; fullscreen; clipboard-write"></iframe>
        <div class="pc-br-ntp" id="pcBrNtp"></div>
        <div class="pc-px-term" id="pcPxTerm">
          <div class="pc-px-term-hd">
            <span id="pcPxTermTitle">PROXY LOG</span>
            <button type="button" id="pcPxTermClose" style="background:none;border:0;color:inherit;cursor:pointer;font-size:13px;padding:0 2px">✕</button>
          </div>
          <div class="pc-px-term-body" id="pcPxTermBody"></div>
        </div>
      </div>
    </div>`;

  const wpFormHtml = `
    <div style="display:flex;flex-direction:column;gap:12px">
      <div class="pcs-lbl">Wallpaper Source</div>
      <div class="pcs-seg" id="pcsWpSeg">
        <button type="button" data-wp="default">OS Default</button>
        <button type="button" data-wp="profile">Use Profile Wallpaper</button>
        <button type="button" data-wp="custom">Custom URL</button>
      </div>
      <div id="pcsProfNote" style="font-size:12px;opacity:.75"></div>
      <div id="pcsCustRow" style="display:none;gap:8px;align-items:center">
        <input type="text" class="pcs-in" id="pcsCustIn" placeholder="Paste image URL (https://…)">
        <button type="button" class="pc-btn p" id="pcsCustSave">Apply</button>
      </div>
    </div>`;

  const fakeBrowserCardHtml = `
    <div style="display:flex;flex-direction:column;gap:10px">
      <div class="pcs-lbl">Fake Browser</div>
      <div style="font-size:12px;opacity:.78">Replaces Web Tok, your saved apps, and Admin Panel on the desktop with a multi-tab browser and your apps pinned as bookmarks.</div>
      <div class="pcs-seg" id="pcsFbSeg">
        <button type="button" data-fb="off">Off (Desktop Icons)</button>
        <button type="button" data-fb="on">On (Browser)</button>
      </div>
      <div id="pcsWinBrWrap" style="display:flex;flex-direction:column;gap:6px">
        <div class="pcs-lbl">${isNoc ? "Default Browser (Nocturnal Shell)" : "Windows 11 Default Browser"}</div>
        <div class="pcs-seg" id="pcsWbSeg" style="flex-wrap:wrap">
          <button type="button" data-wb="webtok">Web Tok Browser</button>
          <button type="button" data-wb="firefox">Firefox</button>
          <button type="button" data-wb="edge">Edge</button>
          <button type="button" data-wb="chrome">Chrome</button>
        </div>
      </div>
      <div class="pcs-lbl" style="margin-top:4px">All Browsers on All Desktops</div>
      <div style="font-size:12px;opacity:.78">Show Web Tok Browser, Firefox, Edge, and Chrome together on both Windows 11 and Nocturnal Shell desktops.</div>
      <div class="pcs-seg" id="pcsAllBrSeg">
        <button type="button" data-ab="off">Default Only</button>
        <button type="button" data-ab="on">Show All Browsers</button>
      </div>
    </div>`;

  const proxyCardHtml = `
    <div style="display:flex;flex-direction:column;gap:10px">
      <div class="pcs-lbl">Web Proxy &amp; Relays</div>
      <div style="font-size:12px;opacity:.78">Automatically routes external sites through Web Tok so school extensions like Linewize only see <code>webtok.onrender.com</code>.</div>
      <div class="pcs-seg" id="pcsPxSeg">
        <button type="button" data-px="on">On (Auto Web Tok)</button>
        <button type="button" data-px="off">Off (Direct)</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">
        <div class="pcs-lbl">Proxy Server</div>
        <select class="pcs-in" id="pcsPxMode" style="cursor:pointer">
          <option value="builtin">Web Tok Built-in (Auto + Fallbacks)</option>
          <option value="corsproxy">Backup Proxy 1 (CorsProxy)</option>
          <option value="allorigins">Backup Proxy 2 (AllOrigins)</option>
          <option value="codetabs">Backup Proxy 3 (CodeTabs)</option>
          <option value="relay">Spare Chromebook / Custom Relay</option>
        </select>
      </div>
      <div id="pcsPxRelayWrap" style="display:flex;flex-direction:column;gap:8px">
        <input type="url" class="pcs-in" id="pcsPxRelayIn" placeholder="Optional Relay URL (e.g. https://xxxx.trycloudflare.com)">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="pc-btn p" id="pcsPxSave">Save Proxy</button>
          <button type="button" class="pc-btn" id="pcsPxReset">Use Web Tok Built-in</button>
        </div>
        <details style="font-size:11.5px;opacity:.82;background:rgba(255,255,255,.05);padding:8px 10px;border-radius:8px">
          <summary style="cursor:pointer;font-weight:700">How to run a relay on your spare Chromebook</summary>
          <pre style="white-space:pre-wrap;font-size:10.5px;margin:6px 0 0;user-select:all">node -e "require('http').createServer(async(q,s)=>{const u=new URL(q.url,'http://x').searchParams.get('url');if(!u)return s.end('ok');const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0'}});s.writeHead(r.status,{'Content-Type':r.headers.get('content-type')||'text/html'});s.end(Buffer.from(await r.arrayBuffer()))}).listen(8787)"</pre>
          <div style="margin-top:4px">Expose port 8787 with <code>cloudflared tunnel --url http://localhost:8787</code> and paste the URL above.</div>
        </details>
      </div>
    </div>`;

  const appsFormHtml = `
    <div style="display:flex;flex-direction:column;gap:12px">
      <div class="pcs-lbl">Add New App</div>
      <input type="text" class="pcs-in" id="pcaName" maxlength="40" placeholder="App name (e.g. Wikipedia)">
      <input type="text" class="pcs-in" id="pcaUrl" placeholder="Website URL (https://example.com)">
      <input type="text" class="pcs-in" id="pcaLogo" placeholder="Logo URL (optional — auto-fetched if blank)">
      <div id="pcaHint" style="font-size:12px;min-height:18px;color:#cbd5e1"></div>
      <button type="button" class="pc-btn p" id="pcaAddBtn" style="align-self:flex-start"><span class="ms" style="font-size:17px">add</span>Add App</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:6px">
      <div class="pcs-lbl">Saved Apps</div>
      <div class="pca-list" id="pcaList"></div>
    </div>`;

  const settingsWinHtml = isNoc ? `
    <div class="pc-win hidden-win" id="pcSettingsWin">
      <div class="pc-titlebar">
        <div class="pc-wtitle"><span class="ms fill" style="font-size:17px;color:#67e8f9">settings</span><span id="nocSetTitle">Home</span></div>
        <div class="pc-wbtns">
          <button type="button" class="pc-wbtn" id="pcSetMin" title="Minimize"><span class="ms" style="font-size:15px">remove</span></button>
          <button type="button" class="pc-wbtn" id="pcSetMax" title="Maximize"><span class="ms" style="font-size:15px">crop_square</span></button>
          <button type="button" class="pc-wbtn close" id="pcSetClose" title="Close"><span class="ms" style="font-size:15px">close</span></button>
        </div>
      </div>
      <div class="nocs-wrap">
        <nav class="nocs-rail">
          <button type="button" class="nocs-rb on" data-stab="home" title="Home"><span class="ms fill">home</span></button>
          <button type="button" class="nocs-rb" data-stab="wp" title="Wallpaper &amp; Theme"><span class="ms fill">palette</span></button>
          <button type="button" class="nocs-rb" data-stab="apps" title="Apps"><span class="ms fill">apps</span></button>
          <button type="button" class="nocs-rb" data-stab="system" title="System &amp; Browser"><span class="ms fill">tune</span></button>
        </nav>
        <div class="nocs-main" id="pcsPaneHome">
          <div class="nocs-hero">
            <div class="nocs-moon"><span class="ms fill" style="font-size:38px">dark_mode</span></div>
            <div>
              <div style="font-size:20px;font-weight:700;letter-spacing:.4px" id="nocSetUser">@USER</div>
              <div style="font-size:12.5px;color:#67e8f9;margin-top:2px">Nocturnal Shell v1.2.9 (Nebula)</div>
              <div style="font-size:12px;opacity:.7;margin-top:4px">Web Tok Computer Mode · Online</div>
            </div>
          </div>
          <div class="nocs-bento">
            <div class="nocs-col">
              <div class="nocs-box" style="display:flex;align-items:center;gap:12px">
                <img src="/images/logo.png" alt="" width="40" height="40" style="border-radius:10px">
                <div><b style="display:block;font-size:13.5px">Web Tok Desktop</b><small style="opacity:.7" id="nocSetAppCount">0 custom apps pinned</small></div>
              </div>
              <div class="nocs-box" style="display:flex;align-items:baseline;justify-content:space-between;gap:12px">
                <div style="font-size:34px;font-weight:700" id="nocSetClock">--:--</div>
                <div style="text-align:right;font-size:12px"><div style="color:#67e8f9;font-weight:700" id="nocSetDay">Day</div><div style="opacity:.75" id="nocSetDate">Date</div></div>
              </div>
            </div>
            <div class="nocs-tgrid">
              <button type="button" class="nocs-tile ${cfg.light ? "" : "on"}" id="nocSetDayTog"><span class="ms">dark_mode</span><span>${cfg.light ? "Daylight" : "Nocturnal"}</span></button>
              <button type="button" class="nocs-tile ${cfg.glass !== false ? "on" : ""}" id="nocSetGlassTog"><span class="ms">water_drop</span><span>Liquid Glass</span></button>
              <button type="button" class="nocs-tile ${cfg.fakeBrowser ? "on" : ""}" id="nocSetFbTog"><span class="ms">public</span><span>Firefox Browser</span></button>
              <button type="button" class="nocs-tile" data-jump="apps"><span class="ms">apps</span><span>Apps</span></button>
              <button type="button" class="nocs-tile" id="nocSetWinBtn"><span class="ms">window</span><span>Windows 11</span></button>
              <button type="button" class="nocs-tile" id="pcsExitBtn" style="border-color:rgba(244,114,182,.6);color:#f472b6"><span class="ms">power_settings_new</span><span>Exit PC</span></button>
            </div>
          </div>
        </div>
        <div class="nocs-main" id="pcsPaneWp" style="display:none">
          <h2 style="margin:0;font-size:19px">Wallpaper &amp; Theme</h2>
          <div class="nocs-box">${wpFormHtml}</div>
        </div>
        <div class="nocs-main" id="pcsPaneApps" style="display:none">
          <h2 style="margin:0;font-size:19px">App Settings</h2>
          <div class="nocs-box">${appsFormHtml}</div>
        </div>
        <div class="nocs-main" id="pcsPaneSys" style="display:none">
          <h2 style="margin:0;font-size:19px">System &amp; Browser</h2>
          <div class="nocs-box">${fakeBrowserCardHtml}</div>
          <div class="nocs-box">${proxyCardHtml}</div>
          <div class="nocs-box" style="display:flex;flex-direction:column;gap:14px">
            <div class="pcs-lbl">Desktop Style</div>
            <div class="pcs-seg" id="pcsStyleSeg">
              <button type="button" data-st="win11">Windows 11</button>
              <button type="button" data-st="nocturnal">Nocturnal Shell</button>
            </div>
            <div><button type="button" class="pc-btn" id="pcsExitBtn2" style="color:#f472b6"><span class="ms" style="font-size:17px">power_settings_new</span>Exit Computer Mode</button></div>
          </div>
        </div>
      </div>
    </div>` : `
    <div class="pc-win hidden-win" id="pcSettingsWin">
      <div class="pc-titlebar">
        <div class="pc-wtitle"><span class="ms fill" style="font-size:16px;color:#60cdff">settings</span><span>Settings</span></div>
        <div class="pc-wbtns">
          <button type="button" class="pc-wbtn" id="pcSetMin" title="Minimize"><span class="ms" style="font-size:15px">remove</span></button>
          <button type="button" class="pc-wbtn" id="pcSetMax" title="Maximize"><span class="ms" style="font-size:15px">crop_square</span></button>
          <button type="button" class="pc-wbtn close" id="pcSetClose" title="Close"><span class="ms" style="font-size:15px">close</span></button>
        </div>
      </div>
      <div class="w11s-wrap">
        <aside class="w11s-side">
          <div class="w11s-user">
            <div class="w11s-av"><span class="ms fill" style="font-size:22px">account_circle</span></div>
            <div style="min-width:0"><b style="display:block;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" id="w11SetUser">Web Tok User</b><small style="opacity:.65;font-size:11px" id="w11SetHandle">Signed in</small></div>
          </div>
          <nav class="w11s-nav">
            <button type="button" class="w11s-nb on" data-stab="home"><span class="ms fill" style="font-size:18px;color:#60cdff">home</span>Home</button>
            <button type="button" class="w11s-nb" data-stab="wp"><span class="ms fill" style="font-size:18px;color:#c084fc">brush</span>Personalization</button>
            <button type="button" class="w11s-nb" data-stab="apps"><span class="ms fill" style="font-size:18px;color:#34d399">apps</span>Apps</button>
            <button type="button" class="w11s-nb" data-stab="system"><span class="ms fill" style="font-size:18px;color:#60cdff">laptop_windows</span>System &amp; Browser</button>
          </nav>
        </aside>
        <div class="w11s-main" id="pcsPaneHome">
          <h2 style="margin:0;font-size:22px;font-weight:600">Home</h2>
          <div class="w11s-dev">
            <div style="display:flex;align-items:center;gap:14px">
              <div id="w11SetPrev" style="width:78px;height:48px;border-radius:6px;border:2px solid rgba(255,255,255,.18);background-size:cover;background-position:center;background-image:url('/images/win11.jpg')"></div>
              <div><b style="font-size:14px;display:block">WebTok-PC</b><small style="opacity:.7;font-size:12px">Windows 11 Dark Mode</small></div>
            </div>
            <div style="display:flex;gap:18px;font-size:12px;opacity:.85">
              <span style="display:flex;align-items:center;gap:6px"><span class="ms" style="font-size:16px;color:#60cdff">wifi</span>Connected</span>
              <span style="display:flex;align-items:center;gap:6px"><span class="ms" style="font-size:16px;color:#34d399">verified</span>Web Tok</span>
            </div>
          </div>
          <div class="w11s-grid">
            <div class="w11s-card">
              <b style="font-size:13.5px">Recommended settings</b>
              <button type="button" class="w11s-row" data-jump="wp"><span>Wallpaper &amp; Background</span><span class="ms" style="font-size:16px">chevron_right</span></button>
              <button type="button" class="w11s-row" data-jump="apps"><span>Installed Apps &amp; Add App</span><span class="ms" style="font-size:16px">chevron_right</span></button>
              <button type="button" class="w11s-row" data-jump="system"><span>Fake Browser (Edge / Chrome)</span><span class="ms" style="font-size:16px">chevron_right</span></button>
            </div>
            <div class="w11s-card">
              <b style="font-size:13.5px">Personalize your device</b>
              <div class="w11s-wpthumbs" id="w11WpThumbs">
                <button type="button" class="w11s-wpth" data-qwp="default" style="background-image:url('/images/win11.jpg')">Default</button>
                <button type="button" class="w11s-wpth" data-qwp="profile" style="background:linear-gradient(135deg,#3b82f6,#8b5cf6)">Profile</button>
                <button type="button" class="w11s-wpth" data-qwp="custom" style="background:linear-gradient(135deg,#1f2937,#0f172a)">Custom</button>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;opacity:.8">
                <span>Desktop style</span>
                <button type="button" class="pc-btn" data-jump="system" style="padding:4px 10px;font-size:11.5px">Windows 11</button>
              </div>
            </div>
          </div>
        </div>
        <div class="w11s-main" id="pcsPaneWp" style="display:none">
          <h2 style="margin:0;font-size:22px;font-weight:600">Personalization</h2>
          <div class="w11s-card">${wpFormHtml}</div>
        </div>
        <div class="w11s-main" id="pcsPaneApps" style="display:none">
          <h2 style="margin:0;font-size:22px;font-weight:600">Apps</h2>
          <div class="w11s-card">${appsFormHtml}</div>
        </div>
        <div class="w11s-main" id="pcsPaneSys" style="display:none">
          <h2 style="margin:0;font-size:22px;font-weight:600">System &amp; Browser</h2>
          <div class="w11s-card">${fakeBrowserCardHtml}</div>
          <div class="w11s-card">${proxyCardHtml}</div>
          <div class="w11s-card">
            <div class="pcs-lbl">Desktop Style</div>
            <div class="pcs-seg" id="pcsStyleSeg">
              <button type="button" data-st="win11">Windows 11</button>
              <button type="button" data-st="nocturnal">Nocturnal Shell</button>
            </div>
            <div style="margin-top:6px"><button type="button" class="pc-btn" id="pcsExitBtn" style="color:#f472b6"><span class="ms" style="font-size:17px">power_settings_new</span>Exit Computer Mode</button></div>
          </div>
        </div>
      </div>
    </div>`;

  function buildCalGrid() {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth(), today = now.getDate();
    const first = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const hdr = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(d => `<div style="opacity:.6;font-weight:600">${d}</div>`).join("");
    let cells = "";
    for (let i = 0; i < first; i++) cells += `<div></div>`;
    for (let d = 1; d <= days; d++) cells += `<div class="w11-cal-d ${d === today ? "today" : ""}">${d}</div>`;
    return hdr + cells;
  }

  if (isNoc) {
    root.innerHTML = `
      <header class="noc-bar">
        <div class="noc-grp">
          <button type="button" class="noc-pill" id="pcLogoEgg" title="Web Tok">
            <img src="/images/logo.png" alt="" width="18" height="18" style="border-radius:4px">
            <span>Nebula</span>
          </button>
          <div class="noc-ws" id="nocWs">
            <button type="button" class="on" data-ws="1">1</button>
            <button type="button" data-ws="2">2</button>
            <button type="button" data-ws="3">3</button>
            <button type="button" data-ws="4">4</button>
          </div>
        </div>
        <div class="noc-pill" id="pcClock">--:--</div>
        <div class="noc-grp">
          <span class="noc-pill"><span class="ms" style="font-size:15px">wifi</span>Online</span>
          <button type="button" class="noc-pill" id="pcAuthPill" title="Web Tok Account">Sign in</button>
          <button type="button" class="noc-pill" data-app="wp_settings" title="Settings"><span class="ms" style="font-size:16px">settings</span>Settings</button>
        </div>
      </header>
      <div class="pc-stage">
        <div class="pc-icons" id="pcDesktopIcons"></div>
        ${appWinHtml}
        ${settingsWinHtml}
        <aside class="noc-widgets" style="margin-left:auto">
          <div class="noc-wcard">
            <div style="font-size:28px;font-weight:700;color:#c9b8ff" id="nocBigTime">--:--</div>
            <div style="font-size:12px;opacity:.75" id="nocBigDate">Loading date…</div>
          </div>
          <div class="noc-wcard">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:12px;text-transform:uppercase;letter-spacing:.7px;color:#c9b8ff">Daily Quote</strong>
              <button type="button" class="noc-pill" id="nocNextQ" style="padding:3px 8px;font-size:11px">Next</button>
            </div>
            <p id="nocQuote" style="margin:0;font-size:12px;line-height:1.45;opacity:.85"></p>
          </div>
          <div class="noc-wcard">
            <strong style="font-size:12px;text-transform:uppercase;letter-spacing:.7px;color:#c9b8ff">Quick Controls</strong>
            <div class="noc-qgrid">
              <button type="button" class="noc-qbtn ${cfg.light ? "on" : ""}" id="nocDayBtn"><span class="ms" style="font-size:18px">${cfg.light ? "light_mode" : "dark_mode"}</span>${cfg.light ? "Daylight" : "Nocturnal"}</button>
              <button type="button" class="noc-qbtn ${cfg.glass !== false ? "on" : ""}" id="nocGlassBtn"><span class="ms" style="font-size:18px">blur_on</span>Liquid Glass</button>
              <button type="button" class="noc-qbtn" data-app="wp_settings"><span class="ms" style="font-size:18px">settings</span>Settings</button>
              <button type="button" class="noc-qbtn" id="nocSwitchWin"><span class="ms" style="font-size:18px">window</span>Windows 11</button>
            </div>
          </div>
        </aside>
      </div>
      <div class="noc-dock-wrap">
        <nav class="noc-dock" id="nocDock"></nav>
      </div>`;
  } else {
    root.innerHTML = `
      <div class="pc-stage">
        <div class="pc-icons" id="pcDesktopIcons"></div>
        ${appWinHtml}
        ${settingsWinHtml}
      </div>

      <div class="w11-start" id="w11Start">
        <div class="w11-start-in">
          <input type="text" class="w11-search" id="w11Search" placeholder="Type here to search">
          <div class="w11-sec-h"><span>Pinned</span><button type="button" class="pc-btn" id="w11SwitchNoc" style="padding:4px 10px;font-size:11px">Nocturnal Shell</button></div>
          <div class="w11-sgrid" id="w11StartGrid"></div>
          <div class="w11-sec-h"><span>Recommended</span><span style="font-size:11px;opacity:.65" id="w11StatsTxt">Web Tok</span></div>
          <div class="w11-rec">
            <button type="button" class="w11-rec-it" data-app="webtok">
              <img src="/images/logo.png" alt="" width="28" height="28" style="border-radius:6px">
              <div><b style="display:block;font-size:12px">Web Tok</b><small style="opacity:.65;font-size:11px">For You Feed</small></div>
            </button>
            <button type="button" class="w11-rec-it" id="w11OpenAppsTab">
              <span class="ms fill" style="font-size:26px;color:#34d399">apps</span>
              <div><b style="display:block;font-size:12px">App Settings</b><small style="opacity:.65;font-size:11px">Add, edit &amp; delete apps</small></div>
            </button>
          </div>
        </div>
        <div class="w11-start-foot">
          <button type="button" class="w11-tray-btn" id="w11UserBtn" style="padding:4px 8px">
            <span class="ms fill" style="font-size:22px;color:#60cdff">account_circle</span><span id="w11UserLbl">Sign in</span>
          </button>
          <button type="button" class="pc-wbtn" id="w11PowerBtn" title="Exit Computer Mode" style="width:32px;height:32px;border-radius:6px"><span class="ms" style="font-size:18px">power_settings_new</span></button>
        </div>
      </div>

      <div class="w11-fly" id="w11Fly">
        <div class="w11-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <b style="font-size:12.5px">Notifications</b>
            <span style="font-size:11px;opacity:.65" id="w11FlyStats">Online</span>
          </div>
          <div style="font-size:12px;opacity:.8">Web Tok is running in Windows 11 Dark Mode. Open Settings to manage wallpaper, browser mode, and custom apps.</div>
        </div>
        <div class="w11-card">
          <div style="font-size:12.5px;font-weight:600" id="w11CalHead">${new Date().toLocaleDateString([], { month: "long", year: "numeric" })}</div>
          <div class="w11-cal-grid">${buildCalGrid()}</div>
        </div>
      </div>

      <footer class="w11-bar">
        <div style="display:flex;align-items:center;gap:8px;font-size:12px;opacity:.85">
          <span class="pc-dot"></span><span id="w11OnlineBar">Web Tok</span>
        </div>
        <div class="w11-center" id="w11TaskCenter"></div>
        <div class="w11-tray">
          <div style="display:flex;align-items:center;gap:6px;padding:0 6px;opacity:.9">
            <span class="ms" style="font-size:16px">wifi</span>
            <span class="ms" style="font-size:16px">volume_up</span>
            <span class="ms" style="font-size:16px">battery_full</span>
          </div>
          <button type="button" class="w11-tray-btn" id="w11TrayClock" title="Calendar &amp; Notifications">
            <span id="pcClock" style="text-align:right;line-height:1.2">--:--</span>
          </button>
        </div>
      </footer>`;
  }

  document.body.appendChild(root);

  const appWin = root.querySelector("#pcAppWin");
  const settingsWin = root.querySelector("#pcSettingsWin");
  const appFrame = root.querySelector("#pcAppFrame");
  const frameHost = root.querySelector("#pcFrameHost");
  const brNtp = root.querySelector("#pcBrNtp");
  const w11Start = root.querySelector("#w11Start");
  const w11Fly = root.querySelector("#w11Fly");

  function getTabFrame(tabId) {
    return frameHost?.querySelector(`iframe[data-tab-id="${tabId}"]`);
  }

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
            return;
          }
          const txt = (doc.body.innerText || "").trim();
          const media = doc.querySelectorAll("img,video,canvas,svg,iframe,input,button,a").length;
          if (/^(Proxy could not load|Empty response from|Proxy error)/i.test(txt)) {
            pxTerm?.classList.add("err");
            pxLog(`! upstream error — keeping log open`, "err");
            recordProxyResult(rawUrl, lastUsedMode, false, txt.slice(0, 60), lastTraceList);
            return;
          }
          if (!txt.length && media === 0) {
            pxTerm?.classList.add("err");
            pxLog(`! blank / black screen detected (0 text, 0 elements)`, "err");
            pxLog(`> site may block proxy JS — try CorsProxy/AllOrigins or Spare Chromebook Relay in Settings`, "warn");
            recordProxyResult(rawUrl, lastUsedMode, false, "Blank / black screen", lastTraceList);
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

  function ensureTabFrame(tab) {
    if (!frameHost || tab.isNewTab) return null;
    const targetSrc = toProxyUrl(tab.href);
    let fr = getTabFrame(tab.id);
    if (!fr) {
      fr = document.createElement("iframe");
      fr.className = "pc-iframe";
      fr.dataset.tabId = tab.id;
      fr.setAttribute("allow", "autoplay; microphone; camera; fullscreen; clipboard-write");
      startProxyTerminal(tab.href);
      attachProxyFrameCheck(fr, tab.href);
      fr.src = targetSrc;
      frameHost.insertBefore(fr, brNtp);
    } else if (fr.getAttribute("src") !== targetSrc) {
      startProxyTerminal(tab.href);
      attachProxyFrameCheck(fr, tab.href);
      fr.src = targetSrc;
    }
    return fr;
  }

  function renderNtp() {
    if (!brNtp) return;
    const brType = activeBrowserType();
    brNtp.className = "pc-br-ntp show ntp-" + brType;
    brNtp.style.backgroundImage = "";
    brNtp.style.background = "";
    if (brType === "webtok") {
      const presetMap = {
        purple: "radial-gradient(circle at 20% 20%,#5b21b6 0%,#2e1065 48%,#11091f 100%)",
        orchid: "radial-gradient(circle at 80% 15%,#9333ea 0%,#3b0764 52%,#090414 100%)",
        midnight: "linear-gradient(145deg,#1e1b4b 0%,#311042 55%,#090714 100%)"
      };
      if (cfg.wtBrWp) {
        brNtp.style.backgroundImage = `linear-gradient(rgba(17,9,31,.42),rgba(17,9,31,.58)),url("${cfg.wtBrWp.replace(/"/g, "%22")}")`;
      } else if (cfg.wtBrPreset === "desktop") {
        const dwp = root.style.backgroundImage;
        if (dwp && dwp !== "none") brNtp.style.backgroundImage = `linear-gradient(rgba(17,9,31,.35),rgba(17,9,31,.55)),${dwp}`;
      } else if (presetMap[cfg.wtBrPreset]) {
        brNtp.style.background = presetMap[cfg.wtBrPreset];
      }
    }
    const brLogo = BROWSER_LOGOS[brType];
    const placeholder = brType === "webtok"
      ? "Search Google or enter a site (Web Tok Proxy)"
      : (brType === "firefox"
        ? "Search with Google or enter address"
        : (brType === "edge" ? "Search the web or enter URL" : "Search Google or type a URL"));
    const apps = browserApps();
    const showShort = brType !== "webtok" || cfg.wtBrShortcuts !== false;
    brNtp.innerHTML = `
      ${brType === "webtok" ? `
        <div class="wt-ntp-bar">
          <button type="button" class="wt-ntp-pill" id="wtNtpLogsBtn"><span class="ms" style="font-size:15px">receipt_long</span>Proxy Logs</button>
          <button type="button" class="wt-ntp-pill" id="wtNtpCustBtn"><span class="ms" style="font-size:15px">palette</span>Customize</button>
        </div>` : ""}
      <img src="${brLogo}" alt="" width="64" height="64" style="border-radius:14px;filter:drop-shadow(0 8px 20px rgba(0,0,0,.35))">
      ${brType === "webtok" ? `<div style="font-size:20px;font-weight:800;letter-spacing:-.3px;margin-top:-12px;color:${cfg.wtBrAccent || "#d0bcff"}">Web Tok Browser</div>` : ""}
      <div class="ntp-search" style="${brType === "webtok" ? "background:rgba(22,14,38,.85);color:#f3e8ff;border:1px solid rgba(208,188,255,.35)" : ""}">
        <span class="ms" style="font-size:20px;opacity:.65">search</span>
        <input type="text" id="pcNtpInput" placeholder="${placeholder}" spellcheck="false">
      </div>
      ${showShort ? `<div class="ntp-grid">
        ${apps.map(a => `
          <button type="button" class="ntp-tile" data-app="${a.id}">
            <div class="ntp-tile-ico">${iconMedia(a, 24)}</div>
            <span style="max-width:78px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.name.replace(/</g, "&lt;")}</span>
          </button>`).join("")}
      </div>` : ""}`;
    brNtp.querySelector("#pcNtpInput")?.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      navigateActiveTab(e.target.value);
    });
    brNtp.querySelector("#wtNtpCustBtn")?.addEventListener("click", openWebTokBrowserCustomizeModal);
    brNtp.querySelector("#wtNtpLogsBtn")?.addEventListener("click", openProxyLogsModal);
  }

  function renderBrowserTabs() {
    const tabRow = root.querySelector("#pcBrTabRow");
    if (!tabRow) return;
    tabRow.innerHTML = brTabs.map(t => `
      <button type="button" class="pc-br-tab ${t.id === activeTabId ? "active" : ""}" data-tab-sel="${t.id}" title="${t.title.replace(/"/g, "&quot;")}">
        <img src="${t.logo || BROWSER_LOGOS[activeBrowserType()]}" alt="" width="15" height="15" style="border-radius:3px;object-fit:contain;flex:none" onerror="this.src='/images/logo.png'">
        <span class="t">${t.title.replace(/</g, "&lt;")}</span>
        <span class="ms pc-br-tclose" data-tab-close="${t.id}" title="Close tab">close</span>
      </button>`).join("") +
      `<button type="button" class="pc-br-plus" id="pcBrNewTab" title="New Tab"><span class="ms" style="font-size:17px">add</span></button>`;

    tabRow.querySelector("#pcBrNewTab")?.addEventListener("click", () => openNewTab());
    tabRow.querySelectorAll("[data-tab-close]").forEach(btn => {
      btn.addEventListener("click", e => {
        e.stopPropagation();
        closeTab(btn.dataset.tabClose);
      });
    });
    tabRow.querySelectorAll("[data-tab-sel]").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tabSel));
    });
  }

  function syncActiveTabView() {
    if (!cfg.fakeBrowser && !sessionBrowser) {
      brNtp?.classList.remove("show");
      frameHost?.querySelectorAll("iframe[data-tab-id]").forEach(f => f.classList.add("hidden-frame"));
      if (appFrame) appFrame.classList.remove("hidden-frame");
      return;
    }
    if (appFrame) appFrame.classList.add("hidden-frame");
    const tab = brTabs.find(t => t.id === activeTabId);
    frameHost?.querySelectorAll("iframe[data-tab-id]").forEach(f => f.classList.add("hidden-frame"));
    if (!tab) {
      brNtp?.classList.remove("show");
      return;
    }
    curAppHref = tab.href || "";
    const urlIn = root.querySelector("#pcBrUrl");
    if (urlIn) {
      urlIn.value = tab.isNewTab ? "" : (tab.href.startsWith("/") ? location.origin + tab.href : tab.href);
    }
    const bpop = root.querySelector("#pcBrPop");
    if (bpop) bpop.href = tab.href || "/scroll#fyp";

    if (tab.isNewTab) {
      hideProxyTerminal();
      renderNtp();
    } else {
      brNtp?.classList.remove("show");
      const fr = ensureTabFrame(tab);
      if (fr) fr.classList.remove("hidden-frame");
    }
    renderBrowserTabs();
    applyBrowserChrome();
  }

  function switchTab(id) {
    activeTabId = id;
    syncActiveTabView();
  }

  function openNewTab(app = null) {
    const id = "t_" + (tabSeq++);
    const brLogo = BROWSER_LOGOS[activeBrowserType()];
    const tab = app
      ? { id, title: app.name, href: app.href, logo: app.logo || "/images/logo.png", isNewTab: false }
      : { id, title: "New Tab", href: "", logo: brLogo, isNewTab: true };
    brTabs.push(tab);
    activeTabId = id;
    appWin?.classList.remove("hidden-win");
    syncActiveTabView();
    renderAppLists();
  }

  function closeTab(id) {
    const idx = brTabs.findIndex(t => t.id === id);
    if (idx === -1) return;
    getTabFrame(id)?.remove();
    brTabs.splice(idx, 1);
    if (!brTabs.length) {
      activeTabId = null;
      curAppHref = "";
      appWin?.classList.add("hidden-win");
      appWin?.classList.remove("max-win");
      renderAppLists();
      return;
    }
    if (activeTabId === id) {
      activeTabId = brTabs[Math.min(idx, brTabs.length - 1)].id;
    }
    syncActiveTabView();
  }

  function navigateActiveTab(rawVal) {
    let val = String(rawVal || "").trim();
    if (!val) return;
    if (!/^https?:\/\//i.test(val) && !val.startsWith("/")) {
      val = val.includes(".") && !val.includes(" ")
        ? "https://" + val
        : "https://www.google.com/search?q=" + encodeURIComponent(val);
    }
    if (!cfg.fakeBrowser && !sessionBrowser) {
      curAppHref = val;
      startProxyTerminal(val);
      if (appFrame) {
        attachProxyFrameCheck(appFrame, val);
        appFrame.src = toProxyUrl(val);
      }
      return;
    }
    let tab = brTabs.find(t => t.id === activeTabId);
    if (!tab) {
      openNewTab({ name: val, href: val, logo: BROWSER_LOGOS[activeBrowserType()] });
      return;
    }
    tab.href = val;
    tab.isNewTab = false;
    try { tab.title = val.startsWith("/") ? "Web Tok" : new URL(val).hostname; } catch { tab.title = val; }
    syncActiveTabView();
  }

  function applyBrowserChrome() {
    if (!appWin) return;
    appWin.classList.remove("is-browser", "br-webtok", "br-firefox", "br-edge", "br-chrome");
    const brType = activeBrowserType();
    appWin.style.setProperty("--wt-br-accent", cfg.wtBrAccent || "#d0bcff");
    if (cfg.fakeBrowser || sessionBrowser) {
      appWin.classList.add("is-browser", "br-" + brType);
    }
    const omniIco = root.querySelector("#pcBrOmniIcon");
    if (omniIco) omniIco.src = BROWSER_LOGOS[brType];
    updateProxyBtnUI();
    const bms = root.querySelector("#pcBrBookmarks");
    if (bms) {
      const bmApps = browserApps().filter(a => a.href);
      bms.innerHTML = bmApps.map(a => {
        const ico = a.logo
          ? `<img src="${a.logo}" alt="" onerror="this.src='/images/logo.png'">`
          : `<span class="ms fill" style="font-size:14px;color:${a.color}">${a.icon || "language"}</span>`;
        return `<button type="button" class="pc-br-bm ${curAppHref === a.href ? "active" : ""}" data-app="${a.id}" title="${a.name.replace(/"/g, "&quot;")}">${ico}<span>${a.name.replace(/</g, "&lt;")}</span></button>`;
      }).join("");
    }
  }

  function openInWindow(app) {
    if (!app) return;
    if (app.action) { app.action(); return; }
    w11Start?.classList.remove("open");
    w11Fly?.classList.remove("open");
    settingsWin?.classList.add("hidden-win");

    if (cfg.fakeBrowser || sessionBrowser) {
      const curTab = brTabs.find(t => t.id === activeTabId);
      if (curTab && curTab.isNewTab) {
        curTab.isNewTab = false;
        curTab.title = app.name;
        curTab.href = app.href;
        curTab.logo = app.logo || "/images/logo.png";
        appWin?.classList.remove("hidden-win");
        syncActiveTabView();
      } else {
        const existing = brTabs.find(t => !t.isNewTab && t.href === app.href);
        if (existing) {
          activeTabId = existing.id;
          appWin?.classList.remove("hidden-win");
          syncActiveTabView();
        } else {
          openNewTab(app);
        }
      }
      renderAppLists();
      return;
    }

    curAppHref = app.href;
    root.querySelector("#pcAppTitle").textContent = app.name;
    const wl = root.querySelector("#pcAppWinLogo");
    if (wl) wl.src = app.logo || "/images/logo.png";
    const pop = root.querySelector("#pcAppPop");
    if (pop) pop.href = app.href;
    const targetAppSrc = toProxyUrl(app.href);
    if (appFrame && appFrame.getAttribute("src") !== targetAppSrc) {
      startProxyTerminal(app.href);
      attachProxyFrameCheck(appFrame, app.href);
      appFrame.src = targetAppSrc;
    }
    appWin?.classList.remove("hidden-win");
    syncActiveTabView();
    renderAppLists();
  }

  function renderAppLists() {
    const apps = allApps();
    const iconsEl = root.querySelector("#pcDesktopIcons");
    if (iconsEl) {
      iconsEl.innerHTML = apps.map(a =>
        `<button type="button" class="pc-ico" data-app="${a.id}"><div class="pc-ico-box">${iconMedia(a, 34)}</div><span class="lbl">${a.name.replace(/</g, "&lt;")}</span></button>`
      ).join("");
    }
    const startGrid = root.querySelector("#w11StartGrid");
    if (startGrid) {
      startGrid.innerHTML = apps.map(a =>
        `<button type="button" class="w11-tile" data-app="${a.id}">${iconMedia(a, 30)}<span>${a.name.replace(/</g, "&lt;")}</span></button>`
      ).join("");
    }
    const nocDock = root.querySelector("#nocDock");
    if (nocDock) {
      nocDock.innerHTML = apps.map(a =>
        `<button type="button" data-app="${a.id}" title="${a.name.replace(/"/g, "&quot;")}">${iconMedia(a, 26)}</button>`
      ).join("");
    }
    const w11Center = root.querySelector("#w11TaskCenter");
    if (w11Center) {
      const setOpen = settingsWin && !settingsWin.classList.contains("hidden-win");
      const appOpen = appWin && !appWin.classList.contains("hidden-win");
      w11Center.innerHTML = `
        <button type="button" class="w11-tbtn" id="w11StartBtn" title="Start">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="#60cdff"><rect x="2" y="2" width="9" height="9" rx="1"/><rect x="13" y="2" width="9" height="9" rx="1"/><rect x="2" y="13" width="9" height="9" rx="1"/><rect x="13" y="13" width="9" height="9" rx="1"/></svg>
        </button>
        <button type="button" class="w11-tbtn" id="w11SearchBtn" title="Search"><span class="ms" style="font-size:20px">search</span></button>
        ${apps.map(a => {
          const isAct = a.id === "wp_settings"
            ? setOpen
            : (a.id === "fake_browser" ? appOpen : (appOpen && curAppHref && curAppHref === a.href));
          return `<button type="button" class="w11-tbtn ${isAct ? "active" : ""}" data-app="${a.id}" title="${a.name.replace(/"/g, "&quot;")}">${iconMedia(a, 22)}</button>`;
        }).join("")}`;
      w11Center.querySelector("#w11StartBtn")?.addEventListener("click", e => {
        e.stopPropagation();
        w11Fly?.classList.remove("open");
        w11Start?.classList.toggle("open");
      });
      w11Center.querySelector("#w11SearchBtn")?.addEventListener("click", e => {
        e.stopPropagation();
        w11Fly?.classList.remove("open");
        w11Start?.classList.add("open");
        root.querySelector("#w11Search")?.focus();
      });
    }
    applyBrowserChrome();
  }
  renderAppLists();

  // Delegated click for all [data-app] buttons (desktop, dock, start menu, bookmarks, and NTP shortcuts)
  root.addEventListener("click", e => {
    const btn = e.target.closest("[data-app]");
    if (!btn) return;
    const id = btn.dataset.app;
    const app = allApps().find(a => a.id === id) || browserApps().find(a => a.id === id);
    if (app) openInWindow(app);
  });

  function paintSettingsWindow() {
    root.querySelectorAll("[data-stab]").forEach(b => b.classList.toggle("on", b.dataset.stab === activeSettingsTab));
    const titles = { home: "Home", wp: "Wallpaper & Theme", apps: "Apps", system: "System & Browser" };
    const nt = root.querySelector("#nocSetTitle");
    if (nt) nt.textContent = titles[activeSettingsTab] || "Settings";

    const pHome = root.querySelector("#pcsPaneHome");
    const pWp = root.querySelector("#pcsPaneWp");
    const pApps = root.querySelector("#pcsPaneApps");
    const pSys = root.querySelector("#pcsPaneSys");
    if (pHome) pHome.style.display = activeSettingsTab === "home" ? "flex" : "none";
    if (pWp) pWp.style.display = activeSettingsTab === "wp" ? "flex" : "none";
    if (pApps) pApps.style.display = activeSettingsTab === "apps" ? "flex" : "none";
    if (pSys) pSys.style.display = activeSettingsTab === "system" ? "flex" : "none";

    root.querySelectorAll("#pcsWpSeg button").forEach(b => b.classList.toggle("on", b.dataset.wp === (cfg.wpMode || "default")));
    root.querySelectorAll("#pcsStyleSeg button").forEach(b => b.classList.toggle("on", b.dataset.st === (cfg.style || "nocturnal")));
    root.querySelectorAll("#pcsFbSeg button").forEach(b => b.classList.toggle("on", b.dataset.fb === (cfg.fakeBrowser ? "on" : "off")));
    const curBrChoice = isNoc ? (cfg.nocBrowser || "firefox") : (cfg.winBrowser || "edge");
    root.querySelectorAll("#pcsWbSeg button").forEach(b => b.classList.toggle("on", b.dataset.wb === curBrChoice));
    root.querySelectorAll("#pcsAllBrSeg button").forEach(b => b.classList.toggle("on", b.dataset.ab === (cfg.allBrowsers ? "on" : "off")));
    root.querySelectorAll("#pcsPxSeg button").forEach(b => b.classList.toggle("on", b.dataset.px === (cfg.proxyEnabled ? "on" : "off")));
    const pxModeSel = root.querySelector("#pcsPxMode");
    if (pxModeSel) pxModeSel.value = cfg.proxyMode || "builtin";
    const pxRelayIn = root.querySelector("#pcsPxRelayIn");
    if (pxRelayIn) pxRelayIn.value = cfg.proxyRelay || "";
    root.querySelectorAll("#w11WpThumbs [data-qwp]").forEach(b => b.classList.toggle("on", b.dataset.qwp === (cfg.wpMode || "default")));

    const wbWrap = root.querySelector("#pcsWinBrWrap");
    if (wbWrap) wbWrap.style.display = (cfg.fakeBrowser || cfg.allBrowsers) ? "flex" : "none";
    const nocFb = root.querySelector("#nocSetFbTog");
    if (nocFb) nocFb.classList.toggle("on", !!cfg.fakeBrowser);

    const custRow = root.querySelector("#pcsCustRow");
    if (custRow) custRow.style.display = cfg.wpMode === "custom" ? "flex" : "none";
    const custIn = root.querySelector("#pcsCustIn");
    if (custIn) custIn.value = cfg.customWp || "";
    const profNote = root.querySelector("#pcsProfNote");
    if (profNote) {
      profNote.textContent = profileWallpaper
        ? "Profile wallpaper detected and ready."
        : "No profile wallpaper set yet (set one in My Profile → Theme & settings).";
    }

    const wu = root.querySelector("#w11SetUser"), wh = root.querySelector("#w11SetHandle");
    if (wu) wu.textContent = userDisplayName;
    if (wh) wh.textContent = "@" + userHandle;
    const nu = root.querySelector("#nocSetUser"), nac = root.querySelector("#nocSetAppCount");
    if (nu) nu.textContent = `${userHandle.toUpperCase()}@WEBTOK`;
    if (nac) nac.textContent = `${customApps.length} custom app${customApps.length === 1 ? "" : "s"} pinned`;

    paintSavedAppsList();
  }

  function paintSavedAppsList() {
    const list = root.querySelector("#pcaList");
    if (!list) return;
    if (!customApps.length) {
      list.innerHTML = `<div style="font-size:12px;opacity:.65">No custom apps saved yet. Add one above!</div>`;
      return;
    }
    list.innerHTML = customApps.map(a => {
      const isEditing = editingAppId === a.id;
      return `
        <div class="pca-row" data-row="${a.id}">
          <div class="pca-row-top">
            <div style="display:flex;align-items:center;gap:10px;min-width:0">
              <img src="${a.logo_url || "/images/logo.png"}" alt="" width="24" height="24" style="border-radius:5px;object-fit:contain;flex:none" onerror="this.src='/images/logo.png'">
              <div style="min-width:0">
                <b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.name.replace(/</g, "&lt;")}</b>
                <small style="display:block;opacity:.65;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.url.replace(/</g, "&lt;")}</small>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex:none">
              <button type="button" class="pc-btn" data-edit="${a.id}" style="padding:5px 10px;font-size:11.5px">${isEditing ? "Close" : "Edit"}</button>
              <button type="button" class="pc-btn" data-del="${a.id}" style="padding:5px 10px;font-size:11.5px;color:#fb7185">Delete</button>
            </div>
          </div>
          ${isEditing ? `
            <div style="display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)">
              <input type="text" class="pcs-in" data-ename="${a.id}" maxlength="40" value="${a.name.replace(/"/g, "&quot;")}" placeholder="App name">
              <input type="text" class="pcs-in" data-eurl="${a.id}" value="${a.url.replace(/"/g, "&quot;")}" placeholder="Website URL">
              <input type="text" class="pcs-in" data-elogo="${a.id}" value="${(a.logo_url || "").replace(/"/g, "&quot;")}" placeholder="Logo URL (optional)">
              <div style="display:flex;gap:8px">
                <button type="button" class="pc-btn p" data-save="${a.id}" style="padding:6px 14px;font-size:12px">Save</button>
                <button type="button" class="pc-btn" data-cancel="${a.id}" style="padding:6px 14px;font-size:12px">Cancel</button>
              </div>
            </div>` : ""}
        </div>`;
    }).join("");

    list.querySelectorAll("[data-edit]").forEach(b => {
      b.onclick = () => {
        editingAppId = editingAppId === b.dataset.edit ? null : b.dataset.edit;
        paintSavedAppsList();
      };
    });
    list.querySelectorAll("[data-cancel]").forEach(b => {
      b.onclick = () => { editingAppId = null; paintSavedAppsList(); };
    });
    list.querySelectorAll("[data-save]").forEach(b => {
      b.onclick = async () => {
        const id = b.dataset.save;
        const hint = root.querySelector("#pcaHint");
        const name = list.querySelector(`[data-ename="${id}"]`)?.value.trim();
        const url = list.querySelector(`[data-eurl="${id}"]`)?.value.trim();
        const logoUrl = list.querySelector(`[data-elogo="${id}"]`)?.value.trim();
        if (!authToken) { goToLogin(); return; }
        b.disabled = true;
        try {
          const r = await fetch("/api/computer/apps/" + encodeURIComponent(id), {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + authToken },
            body: JSON.stringify({ name, url, logoUrl })
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || j.error) throw new Error(j.error?.message || "Could not update app.");
          customApps = customApps.map(x => x.id === id ? j.data : x);
          editingAppId = null;
          hint.style.color = "#34d399";
          hint.textContent = `Updated "${j.data.name}"!`;
          renderAppLists();
          paintSavedAppsList();
        } catch (err) {
          hint.style.color = "#fb7185";
          hint.textContent = err.message;
        } finally {
          b.disabled = false;
        }
      };
    });
    list.querySelectorAll("[data-del]").forEach(b => {
      b.onclick = async () => {
        const id = b.dataset.del;
        if (!authToken) { goToLogin(); return; }
        await fetch("/api/computer/apps/" + encodeURIComponent(id), {
          method: "DELETE",
          headers: { Authorization: "Bearer " + authToken }
        }).catch(() => {});
        customApps = customApps.filter(x => x.id !== id);
        if (editingAppId === id) editingAppId = null;
        renderAppLists();
        paintSavedAppsList();
      };
    });
  }

  function openDesktopSettings(tab = "home") {
    w11Start?.classList.remove("open");
    w11Fly?.classList.remove("open");
    appWin?.classList.add("hidden-win");
    activeSettingsTab = tab;
    settingsWin?.classList.remove("hidden-win");
    paintSettingsWindow();
    renderAppLists();
  }

  // Wire Settings window controls
  root.querySelectorAll("[data-stab]").forEach(b => {
    b.onclick = () => { activeSettingsTab = b.dataset.stab; paintSettingsWindow(); };
  });
  root.querySelectorAll("[data-jump]").forEach(b => {
    b.onclick = () => { activeSettingsTab = b.dataset.jump; paintSettingsWindow(); };
  });
  root.querySelector("#w11WpThumbs")?.addEventListener("click", e => {
    const b = e.target.closest("[data-qwp]"); if (!b) return;
    cfg.wpMode = b.dataset.qwp;
    saveCfg(cfg);
    applyWallpaper();
    if (cfg.wpMode === "custom") activeSettingsTab = "wp";
    paintSettingsWindow();
  });
  root.querySelector("#pcSetMin")?.addEventListener("click", () => { settingsWin?.classList.add("hidden-win"); renderAppLists(); });
  root.querySelector("#pcSetMax")?.addEventListener("click", () => settingsWin?.classList.toggle("max-win"));
  root.querySelector("#pcSetClose")?.addEventListener("click", () => {
    settingsWin?.classList.add("hidden-win");
    settingsWin?.classList.remove("max-win");
    renderAppLists();
  });
  root.querySelector("#pcsWpSeg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cfg.wpMode = b.dataset.wp;
    saveCfg(cfg);
    applyWallpaper();
    paintSettingsWindow();
  });
  root.querySelector("#pcsFbSeg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cfg.fakeBrowser = b.dataset.fb === "on";
    saveCfg(cfg);
    renderAppLists();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#pcsWbSeg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (isNoc) cfg.nocBrowser = b.dataset.wb;
    else cfg.winBrowser = b.dataset.wb;
    sessionBrowser = null;
    saveCfg(cfg);
    renderAppLists();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#pcsAllBrSeg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cfg.allBrowsers = b.dataset.ab === "on";
    saveCfg(cfg);
    renderAppLists();
    paintSettingsWindow();
  });
  root.querySelector("#pcsPxSeg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cfg.proxyEnabled = b.dataset.px === "on";
    saveCfg(cfg);
    updateProxyBtnUI();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#pcsPxMode")?.addEventListener("change", e => {
    cfg.proxyMode = e.target.value || "builtin";
    cfg.proxyEnabled = true;
    saveCfg(cfg);
    updateProxyBtnUI();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#pcsPxSave")?.addEventListener("click", () => {
    cfg.proxyRelay = (root.querySelector("#pcsPxRelayIn")?.value || "").trim().replace(/\/+$/, "");
    if (cfg.proxyRelay && cfg.proxyMode === "builtin") cfg.proxyMode = "relay";
    cfg.proxyEnabled = true;
    saveCfg(cfg);
    updateProxyBtnUI();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#pcsPxReset")?.addEventListener("click", () => {
    cfg.proxyMode = "builtin";
    cfg.proxyRelay = "";
    cfg.proxyEnabled = true;
    saveCfg(cfg);
    updateProxyBtnUI();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#nocSetFbTog")?.addEventListener("click", () => {
    cfg.fakeBrowser = !cfg.fakeBrowser;
    saveCfg(cfg);
    renderAppLists();
    syncActiveTabView();
    paintSettingsWindow();
  });
  root.querySelector("#pcsCustSave")?.addEventListener("click", () => {
    cfg.wpMode = "custom";
    cfg.customWp = root.querySelector("#pcsCustIn").value.trim();
    saveCfg(cfg);
    applyWallpaper();
    paintSettingsWindow();
  });
  root.querySelector("#pcsStyleSeg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cfg.style = b.dataset.st;
    saveCfg(cfg);
    location.reload();
  });
  root.querySelectorAll("#pcsExitBtn, #pcsExitBtn2").forEach(b => {
    b.addEventListener("click", () => { cfg.enabled = false; saveCfg(cfg); location.href = "/"; });
  });
  root.querySelector("#nocSetDayTog")?.addEventListener("click", () => {
    cfg.light = !cfg.light; saveCfg(cfg); location.reload();
  });
  root.querySelector("#nocSetGlassTog")?.addEventListener("click", () => {
    cfg.glass = !(cfg.glass !== false); saveCfg(cfg);
    root.classList.toggle("glass", cfg.glass);
    root.querySelector("#nocGlassBtn")?.classList.toggle("on", cfg.glass);
    root.querySelector("#nocSetGlassTog")?.classList.toggle("on", cfg.glass);
  });
  root.querySelector("#nocSetWinBtn")?.addEventListener("click", () => {
    cfg.style = "win11"; saveCfg(cfg); location.reload();
  });
  root.querySelector("#w11OpenAppsTab")?.addEventListener("click", () => openDesktopSettings("apps"));

  root.querySelector("#pcaAddBtn")?.addEventListener("click", async () => {
    const name = root.querySelector("#pcaName").value.trim();
    const url = root.querySelector("#pcaUrl").value.trim();
    const logoUrl = root.querySelector("#pcaLogo").value.trim();
    const hint = root.querySelector("#pcaHint");
    const btn = root.querySelector("#pcaAddBtn");
    if (!authToken) {
      location.href = "/login?next=" + encodeURIComponent("/computer");
      return;
    }
    if (!name || !url) {
      hint.style.color = "#fb7185";
      hint.textContent = "Enter both an app name and a URL.";
      return;
    }
    btn.disabled = true;
    hint.style.color = "#60cdff";
    hint.textContent = "Adding app…";
    try {
      const r = await fetch("/api/computer/apps", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + authToken },
        body: JSON.stringify({ name, url, logoUrl })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error?.message || "Could not add app.");
      customApps.push(j.data);
      root.querySelector("#pcaName").value = "";
      root.querySelector("#pcaUrl").value = "";
      root.querySelector("#pcaLogo").value = "";
      hint.style.color = "#34d399";
      hint.textContent = `Added "${j.data.name}"!`;
      renderAppLists();
      paintSavedAppsList();
    } catch (err) {
      hint.style.color = "#fb7185";
      hint.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  root.querySelector("#pcAuthPill")?.addEventListener("click", () => {
    if (!authToken) location.href = "/login?next=" + encodeURIComponent("/computer");
  });
  root.querySelector("#w11UserBtn")?.addEventListener("click", () => {
    if (!authToken) location.href = "/login?next=" + encodeURIComponent("/computer");
  });

  // App Window & Fake Browser controls
  const activeFrame = () => {
    if ((cfg.fakeBrowser || sessionBrowser) && activeTabId) return getTabFrame(activeTabId);
    return appFrame;
  };
  const reloadApp = () => {
    const f = activeFrame();
    if (f && curAppHref) f.src = curAppHref;
  };
  const maxApp = () => appWin?.classList.toggle("max-win");
  const minApp = () => { appWin?.classList.add("hidden-win"); renderAppLists(); };
  const closeApp = () => {
    hideProxyTerminal();
    if (appFrame) appFrame.src = "about:blank";
    frameHost?.querySelectorAll("iframe[data-tab-id]").forEach(f => f.remove());
    brTabs = [];
    activeTabId = null;
    sessionBrowser = null;
    curAppHref = "";
    appWin?.classList.add("hidden-win");
    appWin?.classList.remove("max-win");
    renderAppLists();
  };
  root.querySelector("#pcAppReload")?.addEventListener("click", reloadApp);
  root.querySelector("#pcBrReload")?.addEventListener("click", reloadApp);
  root.querySelector("#pcAppMax")?.addEventListener("click", maxApp);
  root.querySelector("#pcBrMax")?.addEventListener("click", maxApp);
  root.querySelector("#pcAppMin")?.addEventListener("click", minApp);
  root.querySelector("#pcBrMin")?.addEventListener("click", minApp);
  root.querySelector("#pcAppClose")?.addEventListener("click", closeApp);
  root.querySelector("#pcBrClose")?.addEventListener("click", closeApp);
  root.querySelector("#pcBrNtpBtn")?.addEventListener("click", () => openNewTab());
  root.querySelector("#pcBrProxyBtn")?.addEventListener("click", () => {
    cfg.proxyEnabled = !cfg.proxyEnabled;
    saveCfg(cfg);
    updateProxyBtnUI();
    syncActiveTabView();
  });
  root.querySelector("#pcBrProxyCfg")?.addEventListener("click", openProxyRelayModal);
  root.querySelector("#pcBrLogsBtn")?.addEventListener("click", openProxyLogsModal);
  updateProxyBtnUI();
  root.querySelector("#pcBrBack")?.addEventListener("click", () => { try { activeFrame()?.contentWindow?.history.back(); } catch {} });
  root.querySelector("#pcBrFwd")?.addEventListener("click", () => { try { activeFrame()?.contentWindow?.history.forward(); } catch {} });
  root.querySelector("#pcBrUrl")?.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    navigateActiveTab(e.target.value);
  });

  root.querySelector("#w11TrayClock")?.addEventListener("click", e => {
    e.stopPropagation();
    w11Start?.classList.remove("open");
    w11Fly?.classList.toggle("open");
  });
  document.addEventListener("click", e => {
    if (w11Start && !w11Start.contains(e.target) && !e.target.closest("#w11StartBtn,#w11SearchBtn")) w11Start.classList.remove("open");
    if (w11Fly && !w11Fly.contains(e.target) && !e.target.closest("#w11TrayClock")) w11Fly.classList.remove("open");
  });
  root.querySelector("#w11SwitchNoc")?.addEventListener("click", () => {
    cfg.style = "nocturnal"; saveCfg(cfg); location.reload();
  });
  root.querySelector("#w11PowerBtn")?.addEventListener("click", () => {
    cfg.enabled = false; saveCfg(cfg); location.href = "/";
  });

  root.querySelector("#nocWs")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    activeWs = Number(b.dataset.ws || 1);
    root.querySelectorAll("#nocWs button").forEach(x => x.classList.toggle("on", Number(x.dataset.ws) === activeWs));
  });
  root.querySelector("#nocDayBtn")?.addEventListener("click", () => {
    cfg.light = !cfg.light; saveCfg(cfg); location.reload();
  });
  root.querySelector("#nocGlassBtn")?.addEventListener("click", () => {
    cfg.glass = !(cfg.glass !== false); saveCfg(cfg);
    root.classList.toggle("glass", cfg.glass);
    root.querySelector("#nocGlassBtn")?.classList.toggle("on", cfg.glass);
  });
  root.querySelector("#nocSwitchWin")?.addEventListener("click", () => {
    cfg.style = "win11"; saveCfg(cfg); location.reload();
  });

  const renderQuote = () => {
    const q = root.querySelector("#nocQuote");
    if (q) q.textContent = QUOTES[quoteIdx % QUOTES.length];
  };
  renderQuote();
  root.querySelector("#nocNextQ")?.addEventListener("click", () => { quoteIdx = (quoteIdx + 1) % QUOTES.length; renderQuote(); });

  function tickClock() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const time24 = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const dateStr = now.toLocaleDateString([], { month: "numeric", day: "numeric", year: "numeric" });
    const shortDate = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    const clk = root.querySelector("#pcClock");
    if (clk) clk.innerHTML = isNoc ? `${shortDate} · ${timeStr}` : `${timeStr}<br><span style="opacity:.85;font-size:11px">${dateStr}</span>`;
    const bt = root.querySelector("#nocBigTime"), bd = root.querySelector("#nocBigDate");
    if (bt) bt.textContent = timeStr;
    if (bd) bd.textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    const sc = root.querySelector("#nocSetClock"), sd = root.querySelector("#nocSetDay"), sdt = root.querySelector("#nocSetDate");
    if (sc) sc.textContent = time24;
    if (sd) sd.textContent = now.toLocaleDateString([], { weekday: "long" });
    if (sdt) sdt.textContent = now.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  }
  tickClock();
  setInterval(tickClock, 15000);

  async function syncUserSession() {
    try {
      const client = getSb();
      if (!client?.auth?.getSession) return false;
      const { data } = await client.auth.getSession();
      authToken = data?.session?.access_token || null;
      if (!authToken) return false;
      try { sessionStorage.removeItem("wt_pc_login_ts"); } catch {}

      const ar = await fetch("/api/computer/apps", { headers: { Authorization: "Bearer " + authToken } });
      const aj = await ar.json().catch(() => ({}));
      if (ar.ok) {
        if (Array.isArray(aj?.data)) customApps = aj.data;
        isAdminUser = !!aj?.isAdmin;
      }
      if (data?.session?.user?.id) {
        const { data: prof } = await client.from("profiles").select("username,display_name,theme").eq("id", data.session.user.id).maybeSingle();
        userHandle = prof?.username || (data.session.user.email || "user").split("@")[0];
        userDisplayName = prof?.display_name || `@${userHandle}`;
        const ul = root.querySelector("#w11UserLbl");
        if (ul) ul.textContent = userDisplayName;
        const ap = root.querySelector("#pcAuthPill");
        if (ap) ap.textContent = userDisplayName;
        let rt = prof?.theme;
        if (typeof rt === "string") { try { rt = JSON.parse(rt); } catch { rt = null; } }
        if (rt?.wallpaper) {
          profileWallpaper = rt.wallpaper;
          applyWallpaper();
        }
      }
      renderAppLists();
      paintSettingsWindow();
      return true;
    } catch {
      return false;
    }
  }

  (async () => {
    const isSignedIn = await syncUserSession();
    if (!isSignedIn) {
      if (goToLogin()) return;
    }
    try {
      const r = await fetch("/api/stats/users");
      const j = await r.json().catch(() => ({}));
      if (r.ok && j?.data) {
        const on = Number(j.data.onlineUsers || 0).toLocaleString();
        const tot = Number(j.data.totalUsers || 0).toLocaleString();
        const wb = root.querySelector("#w11OnlineBar");
        const fs = root.querySelector("#w11FlyStats");
        const stTxt = root.querySelector("#w11StatsTxt");
        if (wb) wb.textContent = `${on} online`;
        if (fs) fs.textContent = `${on} online · ${tot} users`;
        if (stTxt) stTxt.textContent = `${on} online`;
      }
    } catch {}
  })();
})();
