window.WT_PC_CSS = `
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

    /* Fake Browser Chrome (Chrome / Edge / Firefox) */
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
    .pc-br-ntp{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:flex-start;padding:36px 24px 48px;gap:20px;overflow-y:auto;text-align:center}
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
    .ntp-sections{width:min(100%,860px);display:flex;flex-direction:column;gap:18px;margin-top:8px;text-align:left}
    .ntp-sec{display:flex;flex-direction:column;gap:10px}
    .ntp-sec-title{font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:.7px;opacity:.78;padding-left:4px}
    .ntp-sug-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:10px}
    .ntp-sug-tile{padding:11px 8px;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.09);backdrop-filter:blur(8px);color:inherit;font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:7px;transition:transform .14s,background .14s,border-color .14s;text-align:center}
    .ntp-sug-tile:hover{transform:translateY(-2px);background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.22)}
    .ntp-sug-ico{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;font-weight:800;font-size:15px;color:#fff;box-shadow:0 4px 12px rgba(0,0,0,.28)}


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
