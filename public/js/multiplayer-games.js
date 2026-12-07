/* Web Tok Multiplayer Arena: Lobby & Matchmaking (Search for Player / Play vs Bot / Invite Friend)
   Games: Chess (1v1 + AI Bot), Turbo Racing (3-lap live race + AI Bot), Connect 4 (1v1 + AI Bot) */
(function () {
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $id = id => document.getElementById(id);

  const MP_GAMES = [
    { key: "chess", title: "Chess", icon: "chess", badge: "1v1 · Bot · Friends", desc: "Classic strategy chess with legal move hints, check detection, online matchmaking, AI bot, and friend invites." },
    { key: "racing", title: "Turbo Racing", icon: "directions_car", badge: "Live Race · Bot", desc: "3-lap neon highway race! Dodge traffic, hit turbo boost pads, and beat your opponent or the AI racer." },
    { key: "connect4", title: "Connect 4", icon: "grid_view", badge: "1v1 · Bot · Friends", desc: "Drop discs into the 7×6 board and connect four in a row before your opponent does." }
  ];

  // Inject M3 Multiplayer styles
  const style = document.createElement("style");
  style.textContent = `
    #mpDlg{width:min(96vw,780px);max-width:96vw;max-height:94dvh;border:0;border-radius:28px;padding:0;background:var(--md-sys-color-surface-container,var(--bg));color:var(--text);margin:auto;box-shadow:0 24px 64px rgba(0,0,0,.45);overflow:hidden}
    #mpDlg::backdrop{background:rgba(0,0,0,.62);backdrop-filter:blur(4px)}
    .mp-in{padding:20px 22px;display:flex;flex-direction:column;gap:14px;max-height:94dvh;overflow-y:auto}
    .mp-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .mp-head h2{margin:0;font-size:21px;font-weight:700;display:flex;align-items:center;gap:8px}
    .mp-lobby{background:var(--md-sys-color-surface-container-low,var(--surface));border-radius:24px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center}
    .mp-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
    .mp-status-pill{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:9999px;background:var(--md-sys-color-secondary-container,var(--card));color:var(--md-sys-color-on-secondary-container,var(--primary));font-size:13px;font-weight:700}
    .mp-players{display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--md-sys-color-surface-container-low,var(--surface));padding:10px 14px;border-radius:18px;flex-wrap:wrap}
    .mp-pl{display:flex;align-items:center;gap:8px;font-weight:700;font-size:13.5px}
    .mp-pl.turn{color:var(--primary)}
    .mp-dot{width:10px;height:10px;border-radius:50%;background:var(--muted)}
    .mp-pl.turn .mp-dot{background:var(--primary);box-shadow:0 0 0 4px color-mix(in srgb,var(--primary) 28%,transparent)}
    /* Chess Board */
    .ch-board{width:min(100%,460px);aspect-ratio:1;margin:0 auto;display:grid;grid-template-columns:repeat(8,1fr);border-radius:18px;overflow:hidden;border:3px solid var(--md-sys-color-outline-variant,var(--card));user-select:none}
    .ch-sq{position:relative;display:grid;place-items:center;font-size:clamp(24px,6vw,42px);line-height:1;cursor:pointer;transition:background .12s}
    .ch-sq.l{background:#f0e7f8}
    .ch-sq.d{background:#7e659e}
    .ch-sq.sel{box-shadow:inset 0 0 0 4px #fbbf24}
    .ch-sq.last{background-image:linear-gradient(rgba(251,191,36,.32),rgba(251,191,36,.32))}
    .ch-sq.chk{background-image:linear-gradient(rgba(239,68,68,.55),rgba(239,68,68,.55))}
    .ch-sq.mv::after{content:"";width:28%;height:28%;border-radius:50%;background:rgba(20,18,24,.35);position:absolute}
    .ch-sq.cap::after{content:"";inset:4px;border-radius:50%;border:4px solid rgba(239,68,68,.7);position:absolute}
    .ch-w{color:#ffffff;text-shadow:0 1px 3px rgba(0,0,0,.78)}
    .ch-b{color:#181224;text-shadow:0 1px 2px rgba(255,255,255,.35)}
    /* Connect 4 */
    .c4-board{width:min(100%,460px);margin:0 auto;background:var(--md-sys-color-primary-container,#4f378b);padding:10px;border-radius:22px;display:grid;grid-template-columns:repeat(7,1fr);gap:8px}
    .c4-cell{aspect-ratio:1;border-radius:50%;background:var(--md-sys-color-surface,#141218);cursor:pointer;transition:transform .16s var(--md-sys-motion-spring-spatial,ease),background .16s}
    .c4-cell.p0{background:#f472b6;box-shadow:inset 0 -4px 0 rgba(0,0,0,.22)}
    .c4-cell.p1{background:#fbbf24;box-shadow:inset 0 -4px 0 rgba(0,0,0,.22)}
    .c4-cell.win{box-shadow:0 0 0 4px #fff, 0 0 18px #fff}
    /* Racing */
    .rc-canvas{width:min(100%,480px);aspect-ratio:3/4;max-height:60dvh;display:block;margin:0 auto;border-radius:20px;background:#0e0b16;touch-action:none}
    .rc-pad{display:flex;gap:10px;justify-content:center}
    .rc-pad button{min-width:64px;min-height:48px;border-radius:9999px;border:0;background:var(--md-sys-color-surface-container-high,var(--surface));color:var(--text);font:inherit;font-weight:700;cursor:pointer}
    .mp-inv-list{width:100%;max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;text-align:left}
    .mp-inv-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:16px;background:var(--md-sys-color-surface-container,var(--card))}
  `;
  document.head.appendChild(style);

  let token = "", me = null, ws = null;
  let curGame = null; // "chess" | "racing" | "connect4"
  let mode = "lobby"; // "lobby" | "searching" | "private_wait" | "playing"
  let vsBot = false;
  let room = null;
  let mySide = 0; // 0 = White / P1, 1 = Black / P2
  let activeCleanup = null;

  function stopActiveGame() {
    if (typeof activeCleanup === "function") { try { activeCleanup(); } catch {} activeCleanup = null; }
  }

  async function ensureAuth() {
    if (token && me) return true;
    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.access_token) {
        token = data.session.access_token;
        me = data.session.user;
        return true;
      }
    } catch {}
    return false;
  }

  function connectWs() {
    if (!token) return Promise.reject(new Error("Sign in to play online multiplayer."));
    if (ws && ws.readyState === 1) return Promise.resolve(ws);
    return new Promise((resolve, reject) => {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${location.host}/ws/games?token=${encodeURIComponent(token)}`);
      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new Error("Could not connect to multiplayer server."));
      ws.onmessage = ev => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        handleWsMessage(msg);
      };
      ws.onclose = () => { ws = null; };
    });
  }

  function wsSend(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function handleWsMessage(msg) {
    if (msg.type === "searching") {
      mode = "searching";
      renderDialog();
    } else if (msg.type === "private_created") {
      room = msg.room;
      mySide = msg.mySide || 0;
      mode = "private_wait";
      renderDialog();
      loadFriendsForInvite();
    } else if (msg.type === "match_found" || msg.type === "rematch_start") {
      room = msg.room;
      curGame = room.game;
      mySide = msg.mySide;
      vsBot = false;
      mode = "playing";
      renderDialog();
    } else if (msg.type === "game_move" && typeof window._wtMpOnMove === "function") {
      window._wtMpOnMove(msg.move);
    } else if (msg.type === "opponent_left") {
      const st = $id("mpMatchStatus");
      if (st) st.textContent = "Opponent left the match.";
    } else if (msg.type === "rematch_requested") {
      const st = $id("mpMatchStatus");
      if (st) st.textContent = `${msg.from || "Opponent"} wants a rematch! Click Rematch to accept.`;
    } else if (msg.type === "room_error") {
      if (window.wtAlert) wtAlert({ title: "Match Lobby", message: msg.message || "Could not join match." });
      else alert(msg.message || "Could not join match.");
      mode = "lobby";
      renderDialog();
    }
  }

  function openMpModal(gameKey) {
    stopActiveGame();
    curGame = gameKey;
    mode = "lobby";
    vsBot = false;
    room = null;
    const dlg = $id("mpDlg");
    if (!dlg.open) dlg.showModal();
    renderDialog();
  }

  function closeMpModal() {
    stopActiveGame();
    wsSend({ type: "cancel_search" });
    wsSend({ type: "leave_room" });
    room = null;
    mode = "lobby";
    $id("mpDlg")?.close();
  }

  async function startSearch() {
    const ok = await ensureAuth();
    if (!ok) { location.href = "/login"; return; }
    try {
      await connectWs();
      wsSend({ type: "find_match", game: curGame });
    } catch (e) { alert(e.message); }
  }

  function startBotMatch() {
    stopActiveGame();
    wsSend({ type: "cancel_search" });
    wsSend({ type: "leave_room" });
    vsBot = true;
    mySide = 0;
    room = {
      id: "bot",
      game: curGame,
      players: [
        { id: me?.id || "me", display_name: me?.user_metadata?.display_name || "You", side: 0 },
        { id: "bot", display_name: "Web Tok Bot", side: 1 }
      ]
    };
    mode = "playing";
    renderDialog();
  }

  async function startPrivateInvite() {
    const ok = await ensureAuth();
    if (!ok) { location.href = "/login"; return; }
    try {
      await connectWs();
      wsSend({ type: "create_private", game: curGame });
    } catch (e) { alert(e.message); }
  }

  async function loadFriendsForInvite() {
    const box = $id("mpInvFriends");
    if (!box || !room || !me) return;
    try {
      const [a, b] = await Promise.all([
        sb.from("follows").select("following_id").eq("follower_id", me.id),
        sb.from("follows").select("follower_id").eq("following_id", me.id)
      ]);
      const mine = new Set((a.data || []).map(r => r.following_id));
      const fids = (b.data || []).map(r => r.follower_id).filter(id => mine.has(id));
      const friends = fids.length
        ? (await sb.from("profiles").select("id,username,display_name,avatar_url").in("id", fids)).data || []
        : [];
      if (!friends.length) {
        box.innerHTML = '<div style="font-size:13px;color:var(--muted);text-align:center;padding:8px">No mutual friends yet — copy the invite link below or play with a Bot!</div>';
        return;
      }
      box.innerHTML = "";
      friends.forEach(f => {
        const row = document.createElement("div");
        row.className = "mp-inv-row";
        row.innerHTML = `<div><b>${esc(f.display_name || f.username)}</b> <small style="color:var(--muted)">@${esc(f.username)}</small></div>
          <button type="button" class="btn sm primary">Send Invite</button>`;
        const btn = row.querySelector("button");
        btn.onclick = async () => {
          btn.disabled = true; btn.textContent = "Sending…";
          try {
            const r = await fetch("/api/games/invite", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({ recipientId: f.id, roomId: room.id, game: curGame })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.error) throw new Error(j.error?.message || "Failed");
            btn.textContent = "Invited!";
            btn.className = "btn sm tonal";
          } catch (e) {
            btn.disabled = false; btn.textContent = "Retry"; btn.title = e.message;
          }
        };
        box.appendChild(row);
      });
    } catch {
      box.innerHTML = '<div style="font-size:13px;color:var(--bad)">Could not load friends.</div>';
    }
  }

  function renderDialog() {
    stopActiveGame();
    window._wtMpOnMove = null;
    const dlg = $id("mpDlg");
    const meta = MP_GAMES.find(g => g.key === curGame) || MP_GAMES[0];

    if (mode === "lobby") {
      dlg.innerHTML = `<div class="mp-in">
        <div class="mp-head">
          <h2><span class="ms fill" style="color:var(--primary)">${esc(meta.icon)}</span>${esc(meta.title)} Lobby</h2>
          <button type="button" class="btn icon" id="mpCloseBtn"><span class="ms">close</span></button>
        </div>
        <div class="mp-lobby">
          <span class="ms fill" style="font-size:48px;color:var(--primary)">${esc(meta.icon)}</span>
          <div style="font-size:18px;font-weight:700">Ready to play ${esc(meta.title)}?</div>
          <p style="margin:0;color:var(--muted);max-width:420px;font-size:14px">${esc(meta.desc)}</p>
          <div class="mp-actions">
            <button type="button" class="btn primary" id="mpBtnSearch"><span class="ms" style="font-size:18px">person_search</span>Search for Player</button>
            <button type="button" class="btn tonal" id="mpBtnBot"><span class="ms" style="font-size:18px">smart_toy</span>Play with a Bot</button>
            <button type="button" class="btn tonal" id="mpBtnInvite"><span class="ms" style="font-size:18px">person_add</span>Invite a Friend</button>
          </div>
        </div>
      </div>`;
      dlg.querySelector("#mpCloseBtn").onclick = closeMpModal;
      dlg.querySelector("#mpBtnSearch").onclick = startSearch;
      dlg.querySelector("#mpBtnBot").onclick = startBotMatch;
      dlg.querySelector("#mpBtnInvite").onclick = startPrivateInvite;
      return;
    }

    if (mode === "searching") {
      dlg.innerHTML = `<div class="mp-in">
        <div class="mp-head">
          <h2><span class="ms fill" style="color:var(--primary)">${esc(meta.icon)}</span>${esc(meta.title)} · Matchmaking</h2>
          <button type="button" class="btn icon" id="mpCloseBtn"><span class="ms">close</span></button>
        </div>
        <div class="mp-lobby">
          <div class="mp-status-pill"><span class="ms" style="font-size:18px">radar</span>Searching for another player…</div>
          <div class="m3-wave" style="margin:6px 0"><svg viewBox="0 0 160 14" width="160" height="14" fill="none"><path d="M0 7 Q10 1 20 7 T40 7 T60 7 T80 7 T100 7 T120 7 T140 7 T160 7" stroke="var(--primary)" stroke-width="3.2" stroke-linecap="round"/></svg></div>
          <p style="margin:0;color:var(--muted);font-size:13.5px;max-width:420px">If nobody else is searching right now, you can jump straight into a match against a Bot or invite a friend!</p>
          <div class="mp-actions">
            <button type="button" class="btn primary" id="mpBtnBot"><span class="ms" style="font-size:18px">smart_toy</span>Play with a Bot</button>
            <button type="button" class="btn tonal" id="mpBtnInvite"><span class="ms" style="font-size:18px">person_add</span>Invite a Friend</button>
            <button type="button" class="btn sm" id="mpBtnCancel">Cancel</button>
          </div>
        </div>
      </div>`;
      dlg.querySelector("#mpCloseBtn").onclick = closeMpModal;
      dlg.querySelector("#mpBtnBot").onclick = startBotMatch;
      dlg.querySelector("#mpBtnInvite").onclick = startPrivateInvite;
      dlg.querySelector("#mpBtnCancel").onclick = () => { wsSend({ type: "cancel_search" }); mode = "lobby"; renderDialog(); };
      return;
    }

    if (mode === "private_wait") {
      const link = `${location.origin}/games#mp=${encodeURIComponent(room.id)}`;
      dlg.innerHTML = `<div class="mp-in">
        <div class="mp-head">
          <h2><span class="ms fill" style="color:var(--primary)">${esc(meta.icon)}</span>Invite a Friend · ${esc(meta.title)}</h2>
          <button type="button" class="btn icon" id="mpCloseBtn"><span class="ms">close</span></button>
        </div>
        <div class="mp-lobby" style="align-items:stretch">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="mp-status-pill"><span class="ms" style="font-size:16px">hourglass_top</span>Waiting for friend to join…</span>
            <button type="button" class="btn sm tonal" id="mpCopyLink">Copy Match Link</button>
          </div>
          <div class="mp-inv-list" id="mpInvFriends"><div style="color:var(--muted);font-size:13px">Loading your friends…</div></div>
          <div class="mp-actions">
            <button type="button" class="btn tonal" id="mpBtnBot"><span class="ms" style="font-size:18px">smart_toy</span>Play with a Bot instead</button>
            <button type="button" class="btn sm" id="mpBtnBack">Back</button>
          </div>
        </div>
      </div>`;
      dlg.querySelector("#mpCloseBtn").onclick = closeMpModal;
      dlg.querySelector("#mpBtnBot").onclick = startBotMatch;
      dlg.querySelector("#mpBtnBack").onclick = () => { wsSend({ type: "leave_room" }); mode = "lobby"; renderDialog(); };
      dlg.querySelector("#mpCopyLink").onclick = async () => {
        try { await navigator.clipboard.writeText(link); dlg.querySelector("#mpCopyLink").textContent = "Copied!"; } catch { alert(link); }
      };
      return;
    }

    // Playing state
    const p0 = room.players.find(p => p.side === 0) || { display_name: "Player 1" };
    const p1 = room.players.find(p => p.side === 1) || { display_name: "Player 2" };
    dlg.innerHTML = `<div class="mp-in">
      <div class="mp-head">
        <h2><span class="ms fill" style="color:var(--primary)">${esc(meta.icon)}</span>${esc(meta.title)}</h2>
        <div style="display:flex;gap:8px;align-items:center">
          <button type="button" class="btn sm tonal" id="mpRematchBtn"><span class="ms" style="font-size:16px">refresh</span>Rematch</button>
          <button type="button" class="btn icon" id="mpCloseBtn"><span class="ms">close</span></button>
        </div>
      </div>
      <div class="mp-players">
        <div class="mp-pl" id="mpP0"><span class="mp-dot"></span><span>${esc(p0.display_name)}${mySide === 0 ? " (You)" : ""}</span></div>
        <div id="mpMatchStatus" style="font-size:13px;font-weight:700;color:var(--primary)">Match live</div>
        <div class="mp-pl" id="mpP1"><span>${esc(p1.display_name)}${mySide === 1 ? " (You)" : ""}</span><span class="mp-dot"></span></div>
      </div>
      <div id="mpStage"></div>
    </div>`;
    dlg.querySelector("#mpCloseBtn").onclick = closeMpModal;
    dlg.querySelector("#mpRematchBtn").onclick = () => {
      if (vsBot) startBotMatch();
      else { wsSend({ type: "rematch" }); $id("mpMatchStatus").textContent = "Rematch requested…"; }
    };

    if (curGame === "chess") mountChess($id("mpStage"));
    else if (curGame === "racing") mountRacing($id("mpStage"));
    else if (curGame === "connect4") mountConnect4($id("mpStage"));
  }

  /* ==================== GAME 1: CHESS (1v1 & AI BOT) ==================== */
  function mountChess(stage) {
    const UNICODE = { P: "♙", N: "♘", B: "♗", R: "♖", Q: "♕", K: "♔", p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
    const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
    const initBoard = () => [
      ["r", "n", "b", "q", "k", "b", "n", "r"],
      ["p", "p", "p", "p", "p", "p", "p", "p"],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      ["P", "P", "P", "P", "P", "P", "P", "P"],
      ["R", "N", "B", "Q", "K", "B", "N", "R"]
    ];
    let board = initBoard(), turn = 0; // 0=White(UPPER), 1=Black(lower)
    let selected = null, legalMoves = [], lastMove = null, gameOver = false;
    const isWhite = p => p && p === p.toUpperCase();
    const sideOf = p => (p ? (isWhite(p) ? 0 : 1) : -1);
    const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const cloneB = b => b.map(row => row.slice());

    function pseudoMoves(b, r, c) {
      const p = b[r][c]; if (!p) return [];
      const s = sideOf(p), t = p.toLowerCase(), out = [];
      const push = (nr, nc) => {
        if (!inB(nr, nc)) return false;
        const target = b[nr][nc];
        if (!target) { out.push([nr, nc]); return true; }
        if (sideOf(target) !== s) out.push([nr, nc]);
        return false;
      };
      if (t === "p") {
        const dir = s === 0 ? -1 : 1, startR = s === 0 ? 6 : 1;
        if (inB(r + dir, c) && !b[r + dir][c]) {
          out.push([r + dir, c]);
          if (r === startR && !b[r + 2 * dir][c]) out.push([r + 2 * dir, c]);
        }
        for (const dc of [-1, 1]) {
          if (inB(r + dir, c + dc) && b[r + dir][c + dc] && sideOf(b[r + dir][c + dc]) !== s) out.push([r + dir, c + dc]);
        }
      } else if (t === "n") {
        for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) push(r + dr, c + dc);
      } else if (t === "k") {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) push(r + dr, c + dc);
      } else {
        const dirs = t === "b" ? [[-1,-1],[-1,1],[1,-1],[1,1]]
          : t === "r" ? [[-1,0],[1,0],[0,-1],[0,1]]
          : [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
        for (const [dr, dc] of dirs) {
          for (let step = 1; step < 8; step++) if (!push(r + dr * step, c + dc * step)) break;
        }
      }
      return out;
    }

    function isInCheck(b, s) {
      let kr = -1, kc = -1;
      const kChar = s === 0 ? "K" : "k";
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === kChar) { kr = r; kc = c; }
      if (kr < 0) return true;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (b[r][c] && sideOf(b[r][c]) !== s) {
            if (pseudoMoves(b, r, c).some(([mr, mc]) => mr === kr && mc === kc)) return true;
          }
        }
      }
      return false;
    }

    function applyMove(b, fr, fc, tr, tc) {
      const nb = cloneB(b);
      let piece = nb[fr][fc];
      nb[fr][fc] = null;
      if (piece === "P" && tr === 0) piece = "Q";
      if (piece === "p" && tr === 7) piece = "q";
      nb[tr][tc] = piece;
      return nb;
    }

    function getLegalMoves(b, r, c) {
      const s = sideOf(b[r][c]);
      return pseudoMoves(b, r, c).filter(([tr, tc]) => !isInCheck(applyMove(b, r, c, tr, tc), s));
    }

    function allLegalMoves(b, s) {
      const list = [];
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        if (sideOf(b[r][c]) === s) {
          for (const [tr, tc] of getLegalMoves(b, r, c)) list.push({ fr: r, fc: c, tr, tc });
        }
      }
      return list;
    }

    function evalBoard(b) {
      let score = 0;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c]; if (!p) continue;
        const centerBonus = (r >= 2 && r <= 5 && c >= 2 && c <= 5) ? 15 : 0;
        const v = (VAL[p.toLowerCase()] || 0) + centerBonus;
        score += isWhite(p) ? -v : v; // Positive favors Black (bot)
      }
      return score;
    }

    function botTurn() {
      if (gameOver || !vsBot || turn !== 1) return;
      const moves = allLegalMoves(board, 1);
      if (!moves.length) return;
      let best = moves[0], bestScore = -1e9;
      for (const m of moves) {
        const b1 = applyMove(board, m.fr, m.fc, m.tr, m.tc);
        // 1-ply lookahead against player's best reply
        const replies = allLegalMoves(b1, 0);
        let sc;
        if (!replies.length) sc = isInCheck(b1, 0) ? 999999 : 0;
        else {
          let worstReply = 1e9;
          for (const rm of replies) {
            const b2 = applyMove(b1, rm.fr, rm.fc, rm.tr, rm.tc);
            const ev = evalBoard(b2);
            if (ev < worstReply) worstReply = ev;
          }
          sc = worstReply + Math.random() * 12;
        }
        if (sc > bestScore) { bestScore = sc; best = m; }
      }
      commitMove(best.fr, best.fc, best.tr, best.tc, false);
    }

    function commitMove(fr, fc, tr, tc, emit) {
      board = applyMove(board, fr, fc, tr, tc);
      lastMove = { fr, fc, tr, tc };
      selected = null; legalMoves = [];
      turn = turn === 0 ? 1 : 0;
      if (emit && !vsBot) wsSend({ type: "game_move", move: { fr, fc, tr, tc } });

      const nextMoves = allLegalMoves(board, turn);
      const inChk = isInCheck(board, turn);
      if (!nextMoves.length) {
        gameOver = true;
        $id("mpMatchStatus").textContent = inChk ? `Checkmate! ${turn === 0 ? "Black" : "White"} wins!` : "Stalemate — Draw!";
      } else {
        $id("mpMatchStatus").textContent = inChk
          ? `${turn === 0 ? "White" : "Black"} is in Check!`
          : (turn === mySide ? "Your turn" : (vsBot ? "Bot thinking…" : "Opponent's turn"));
      }
      render();
      if (!gameOver && vsBot && turn === 1) setTimeout(botTurn, 380);
    }

    window._wtMpOnMove = mv => {
      if (mv && typeof mv.fr === "number") commitMove(mv.fr, mv.fc, mv.tr, mv.tc, false);
    };

    stage.innerHTML = `<div class="ch-board" id="chBoard"></div>`;
    function render() {
      $id("mpP0")?.classList.toggle("turn", turn === 0 && !gameOver);
      $id("mpP1")?.classList.toggle("turn", turn === 1 && !gameOver);
      const el = $id("chBoard"); if (!el) return;
      el.innerHTML = "";
      const flip = mySide === 1;
      const wChk = isInCheck(board, 0), bChk = isInCheck(board, 1);
      for (let vi = 0; vi < 64; vi++) {
        const vr = Math.floor(vi / 8), vc = vi % 8;
        const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc;
        const p = board[r][c];
        const sq = document.createElement("div");
        const isLegal = legalMoves.some(([mr, mc]) => mr === r && mc === c);
        const isLast = lastMove && ((lastMove.fr === r && lastMove.fc === c) || (lastMove.tr === r && lastMove.tc === c));
        const isChkSq = (p === "K" && wChk) || (p === "k" && bChk);
        sq.className = "ch-sq " + ((r + c) % 2 === 0 ? "l" : "d")
          + (selected && selected[0] === r && selected[1] === c ? " sel" : "")
          + (isLast ? " last" : "")
          + (isChkSq ? " chk" : "")
          + (isLegal ? (p ? " cap" : " mv") : "");
        if (p) sq.innerHTML = `<span class="${isWhite(p) ? "ch-w" : "ch-b"}">${UNICODE[p]}</span>`;
        sq.onclick = () => {
          if (gameOver || turn !== mySide) return;
          if (selected && isLegal) { commitMove(selected[0], selected[1], r, c, true); return; }
          if (p && sideOf(p) === mySide) {
            selected = [r, c];
            legalMoves = getLegalMoves(board, r, c);
          } else {
            selected = null; legalMoves = [];
          }
          render();
        };
        el.appendChild(sq);
      }
    }
    $id("mpMatchStatus").textContent = mySide === 0 ? "Your turn (White)" : "Opponent's turn (White)";
    render();
  }

  /* ==================== GAME 2: TURBO RACING (LIVE 1v1 & AI BOT) ==================== */
  function mountRacing(stage) {
    stage.innerHTML = `<canvas class="rc-canvas" id="rcCanvas" width="360" height="480"></canvas>
      <div class="rc-pad" style="margin-top:10px">
        <button type="button" id="rcLeft">◀ Left</button>
        <button type="button" id="rcBoost" style="background:var(--primary);color:var(--on-primary)">⚡ Boost</button>
        <button type="button" id="rcRight">Right ▶</button>
      </div>`;
    const cv = $id("rcCanvas"), ctx = cv.getContext("2d");
    const FINISH_DIST = 3600; // 3 laps * 1200
    let myX = mySide === 0 ? 120 : 240, myDist = 0, mySpeed = 4.5, boost = 100;
    let oppX = mySide === 0 ? 240 : 120, oppDist = 0, oppSpeed = 4.5;
    let keys = { l: false, r: false, b: false }, finished = false, lastNet = 0, rafId = 0;

    // Deterministic shared obstacles so both players race the same course
    const obstacles = [];
    for (let d = 320; d < FINISH_DIST; d += 210) {
      const lane = ((d * 17) % 3);
      obstacles.push({ x: 85 + lane * 95, dist: d, w: 34, h: 52 });
    }

    const onKey = (down, e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.l = down;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.r = down;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") keys.b = down;
    };
    const kd = e => onKey(true, e), ku = e => onKey(false, e);
    addEventListener("keydown", kd); addEventListener("keyup", ku);
    const bindHold = (id, k) => {
      const b = $id(id); if (!b) return;
      b.onpointerdown = () => { keys[k] = true; };
      b.onpointerup = b.onpointerleave = () => { keys[k] = false; };
    };
    bindHold("rcLeft", "l"); bindHold("rcRight", "r"); bindHold("rcBoost", "b");

    window._wtMpOnMove = mv => {
      if (!mv) return;
      if (typeof mv.x === "number") oppX = mv.x;
      if (typeof mv.dist === "number") oppDist = mv.dist;
      if (mv.won && !finished) {
        finished = true;
        $id("mpMatchStatus").textContent = "Opponent crossed the finish line first!";
      }
    };

    function loop() {
      if (!finished) {
        if (keys.l) myX = Math.max(58, myX - 4.8);
        if (keys.r) myX = Math.min(302, myX + 4.8);
        if (keys.b && boost > 0) { mySpeed = Math.min(9.5, mySpeed + 0.25); boost = Math.max(0, boost - 1.4); }
        else { mySpeed += (5.2 - mySpeed) * 0.06; boost = Math.min(100, boost + 0.35); }
        myDist += mySpeed;

        for (const o of obstacles) {
          if (Math.abs(o.dist - myDist) < 34 && Math.abs(o.x - myX) < 28) {
            mySpeed = 2.0;
          }
        }

        if (vsBot) {
          oppSpeed = 5.3 + Math.sin(oppDist / 180) * 1.1;
          oppDist += oppSpeed;
          const ahead = obstacles.find(o => o.dist > oppDist && o.dist - oppDist < 130 && Math.abs(o.x - oppX) < 36);
          if (ahead) oppX += ahead.x > 180 ? -3.5 : 3.5;
          oppX = Math.max(64, Math.min(296, oppX));
          if (oppDist >= FINISH_DIST && !finished) {
            finished = true;
            $id("mpMatchStatus").textContent = "Web Tok Bot won the race!";
          }
        }

        if (myDist >= FINISH_DIST && !finished) {
          finished = true;
          $id("mpMatchStatus").textContent = "🏆 You won the race!";
          if (!vsBot) wsSend({ type: "game_move", move: { x: myX, dist: myDist, won: true } });
        }

        const now = performance.now();
        if (!vsBot && now - lastNet > 65) {
          lastNet = now;
          wsSend({ type: "game_move", move: { x: Math.round(myX), dist: Math.round(myDist) } });
        }
      }

      // Draw highway
      ctx.fillStyle = "#141218";
      ctx.fillRect(0, 0, 360, 480);
      ctx.fillStyle = "#241f30";
      ctx.fillRect(42, 0, 276, 480);
      ctx.strokeStyle = "#d0bcff";
      ctx.lineWidth = 4;
      ctx.strokeRect(42, -4, 276, 488);

      // Lane dashes
      const offset = myDist % 48;
      ctx.fillStyle = "rgba(255,255,255,.28)";
      for (let y = -48 + offset; y < 480; y += 48) {
        ctx.fillRect(134, y, 4, 24);
        ctx.fillRect(222, y, 4, 24);
      }

      // Finish line
      const finY = 360 - (FINISH_DIST - myDist);
      if (finY > -40 && finY < 500) {
        for (let i = 0; i < 12; i++) {
          ctx.fillStyle = i % 2 ? "#fff" : "#000";
          ctx.fillRect(42 + i * 23, finY, 23, 14);
        }
      }

      // Obstacles
      ctx.fillStyle = "#ef4444";
      for (const o of obstacles) {
        const y = 360 - (o.dist - myDist);
        if (y > -60 && y < 520) {
          ctx.beginPath(); ctx.roundRect(o.x - 16, y - 24, 32, 48, 8); ctx.fill();
        }
      }

      // Opponent car
      const oppY = 360 - (oppDist - myDist);
      if (oppY > -60 && oppY < 520) {
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.roundRect(oppX - 16, oppY - 24, 32, 48, 10); ctx.fill();
      }

      // My car
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.roundRect(myX - 16, 360 - 24, 32, 48, 10); ctx.fill();

      // HUD
      const lap = Math.min(3, Math.floor(myDist / 1200) + 1);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 14px system-ui";
      ctx.fillText(`Lap ${lap}/3 · ${Math.round(mySpeed * 24)} mph`, 14, 24);
      ctx.fillStyle = "rgba(255,255,255,.2)";
      ctx.fillRect(230, 12, 114, 12);
      ctx.fillStyle = "#d0bcff";
      ctx.fillRect(230, 12, Math.round(1.14 * boost), 12);

      rafId = requestAnimationFrame(loop);
    }

    $id("mpMatchStatus").textContent = "Race! Use ◀ ▶ & Boost (Arrow keys / WASD)";
    rafId = requestAnimationFrame(loop);
    activeCleanup = () => { cancelAnimationFrame(rafId); removeEventListener("keydown", kd); removeEventListener("keyup", ku); };
  }

  /* ==================== GAME 3: CONNECT 4 (1v1 & AI BOT) ==================== */
  function mountConnect4(stage) {
    const ROWS = 6, COLS = 7;
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
    let turn = 0, gameOver = false, winCells = [];

    function dropRow(c) {
      for (let r = ROWS - 1; r >= 0; r--) if (grid[r][c] === -1) return r;
      return -1;
    }
    function checkWin(s) {
      const dirs = [[0,1],[1,0],[1,1],[1,-1]];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== s) continue;
        for (const [dr, dc] of dirs) {
          const line = [[r, c]];
          for (let k = 1; k < 4; k++) {
            const nr = r + dr * k, nc = c + dc * k;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && grid[nr][nc] === s) line.push([nr, nc]);
          }
          if (line.length === 4) return line;
        }
      }
      return null;
    }

    function playCol(c, emit) {
      const r = dropRow(c);
      if (r < 0 || gameOver) return;
      grid[r][c] = turn;
      if (emit && !vsBot) wsSend({ type: "game_move", move: { col: c } });
      const w = checkWin(turn);
      if (w) {
        gameOver = true; winCells = w;
        $id("mpMatchStatus").textContent = turn === mySide ? "🎉 You win Connect 4!" : `${vsBot ? "Web Tok Bot" : "Opponent"} wins!`;
      } else if (grid[0].every(v => v !== -1)) {
        gameOver = true;
        $id("mpMatchStatus").textContent = "Draw game!";
      } else {
        turn = turn === 0 ? 1 : 0;
        $id("mpMatchStatus").textContent = turn === mySide ? "Your turn" : (vsBot ? "Bot thinking…" : "Opponent's turn");
      }
      render();
      if (!gameOver && vsBot && turn === 1) setTimeout(botMove, 360);
    }

    function botMove() {
      const valid = [];
      for (let c = 0; c < COLS; c++) if (dropRow(c) >= 0) valid.push(c);
      if (!valid.length) return;
      // 1. Win if possible, 2. Block player win, 3. Prefer center
      for (const s of [1, 0]) {
        for (const c of valid) {
          const r = dropRow(c); grid[r][c] = s;
          const ok = !!checkWin(s); grid[r][c] = -1;
          if (ok) { playCol(c, false); return; }
        }
      }
      valid.sort((a, b) => Math.abs(3 - a) - Math.abs(3 - b));
      playCol(valid[0], false);
    }

    window._wtMpOnMove = mv => { if (mv && typeof mv.col === "number") playCol(mv.col, false); };

    stage.innerHTML = `<div class="c4-board" id="c4Board"></div>`;
    function render() {
      $id("mpP0")?.classList.toggle("turn", turn === 0 && !gameOver);
      $id("mpP1")?.classList.toggle("turn", turn === 1 && !gameOver);
      const b = $id("c4Board"); if (!b) return;
      b.innerHTML = "";
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const cell = document.createElement("div");
        const isWin = winCells.some(([wr, wc]) => wr === r && wc === c);
        cell.className = "c4-cell" + (grid[r][c] === 0 ? " p0" : grid[r][c] === 1 ? " p1" : "") + (isWin ? " win" : "");
        cell.onclick = () => { if (!gameOver && turn === mySide) playCol(c, true); };
        b.appendChild(cell);
      }
    }
    $id("mpMatchStatus").textContent = mySide === 0 ? "Your turn" : "Opponent's turn";
    render();
  }

  /* ---------- Mount Multiplayer Arena Grid on /games ---------- */
  function mountArena() {
    const grid = $id("mpGrid");
    if (!grid) return;
    grid.innerHTML = "";
    MP_GAMES.forEach(g => {
      const card = document.createElement("div");
      card.className = "g-card";
      card.innerHTML = `
        <div class="g-top">
          <div class="g-ic"><span class="ms fill">${esc(g.icon)}</span></div>
          <div class="g-meta"><b>${esc(g.title)}</b><small>Online Multiplayer</small></div>
        </div>
        <div class="g-desc">${esc(g.desc)}</div>
        <div class="g-foot">
          <span class="g-badge">${esc(g.badge)}</span>
          <button type="button" class="btn primary sm">Play Lobby</button>
        </div>`;
      card.querySelector("button").onclick = () => openMpModal(g.key);
      grid.appendChild(card);
    });

    // Auto-join from Messages Game Invite link (/games#mp=ROOMID)
    if (location.hash.startsWith("#mp=")) {
      const rid = decodeURIComponent(location.hash.slice(4)).trim();
      history.replaceState(null, "", "/games");
      if (rid) {
        (async () => {
          const ok = await ensureAuth();
          if (!ok) { location.href = "/login"; return; }
          try {
            $id("mpDlg").showModal();
            curGame = "chess";
            mode = "searching";
            renderDialog();
            await connectWs();
            wsSend({ type: "join_room", roomId: rid });
          } catch (e) { alert(e.message); }
        })();
      }
    }
  }

  mountArena();
})();
