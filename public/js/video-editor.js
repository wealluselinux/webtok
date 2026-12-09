/* WebTok Studio: CapCut-style Video & Photo Editor (Free Pro Features) + Auto-Templates (Sparta Remix 2408, Beat Drop, Slideshow, Glitch Hype) */
(function () {
  if (window.openWebTokStudio) return;

  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const FILTERS = [
    { id: "none", label: "None", css: "none" },
    { id: "vibrant", label: "Vibrant", css: "saturate(1.55) contrast(1.1)" },
    { id: "cinema", label: "Cinema", css: "contrast(1.18) saturate(0.85) sepia(0.14)" },
    { id: "vhs", label: "Retro VHS", css: "contrast(1.22) saturate(1.3) hue-rotate(-10deg) sepia(0.18)" },
    { id: "bw", label: "B&W", css: "grayscale(1) contrast(1.25)" },
    { id: "warm", label: "Warm", css: "sepia(0.28) saturate(1.35) brightness(1.04)" },
    { id: "cool", label: "Cool", css: "hue-rotate(18deg) saturate(1.15) brightness(1.02)" },
    { id: "high", label: "Punchy", css: "contrast(1.42) saturate(1.3)" },
    { id: "invert", label: "Invert", css: "invert(1) hue-rotate(180deg)" }
  ];

  const TRANSITIONS = [
    { id: "none", label: "None" },
    { id: "fade", label: "Fade" },
    { id: "flash", label: "Beat Flash" },
    { id: "zoom_in", label: "Zoom In" },
    { id: "zoom_out", label: "Zoom Out" },
    { id: "slide_left", label: "Slide Left" },
    { id: "slide_right", label: "Slide Right" },
    { id: "spin", label: "Spin" },
    { id: "glitch", label: "Glitch" }
  ];

  const FONTS = [
    { id: "impact", label: "Bold Impact", css: "900 {s}px Impact, 'Arial Black', system-ui, sans-serif" },
    { id: "modern", label: "Modern Sans", css: "800 {s}px 'Google Sans', system-ui, sans-serif" },
    { id: "neon", label: "Neon Glow", css: "800 {s}px 'Trebuchet MS', system-ui, sans-serif" },
    { id: "mono", label: "Typewriter", css: "700 {s}px ui-monospace, 'Courier New', monospace" },
    { id: "serif", label: "Classic Serif", css: "800 {s}px Georgia, serif" }
  ];

  const TEMPLATES = [
    {
      id: "sparta_2408",
      name: "Sparta Remix (2408)",
      badge: "HOT",
      desc: "Classic 140 BPM Sparta Remix 2408 — auto beat-chopped flips, zoom hits, flash drops & synth beat for any video or photo!",
      icon: "graphic_eq",
      color: "#e11d48"
    },
    {
      id: "beat_drop",
      name: "Beat Drop Edit",
      badge: "PRO FREE",
      desc: "Fast rhythmic zoom & flash cuts synced to a punchy bass beat. Great for 1+ clips or photos.",
      icon: "bolt",
      color: "#7c3aed"
    },
    {
      id: "photo_story",
      name: "Cinematic Slideshow",
      badge: "EASY",
      desc: "Smooth fades, slow Ken Burns zoom, and clean title overlay for photos or clips.",
      icon: "auto_awesome_motion",
      color: "#0284c7"
    },
    {
      id: "glitch_hype",
      name: "Glitch Hype Intro",
      badge: "PRO FREE",
      desc: "High-energy RGB glitch, camera shake, spin transitions & neon hype text.",
      icon: "blur_on",
      color: "#059669"
    }
  ];

  window.WEBTOK_TEMPLATES = TEMPLATES;

  /* ---------- Web Audio Synth Beat Generator (Sparta Remix 2408 + Beat Drop) ---------- */
  function createSynthBeatPlayer(ctx, dest, style, durationSec) {
    if (!ctx || !dest || !style || style === "none") return () => {};
    const bpm = style === "sparta_2408" ? 140 : 128;
    const stepDur = 60 / bpm / 2; // 8th note
    const totalSteps = Math.ceil(durationSec / stepDur);
    const startAt = ctx.currentTime + 0.04;
    const nodes = [];

    // Classic Sparta Remix melody pattern (MIDI notes, 0 = rest)
    const spartaNotes = [
      57, 57, 60, 57, 64, 57, 62, 60,
      57, 57, 60, 57, 67, 64, 62, 60,
      53, 53, 57, 53, 60, 53, 59, 57,
      55, 55, 59, 55, 62, 59, 57, 55
    ];
    const dropNotes = [
      45, 0, 45, 48, 0, 45, 52, 50,
      43, 0, 43, 47, 0, 43, 50, 48
    ];

    const midiToHz = m => 440 * Math.pow(2, (m - 69) / 12);

    for (let i = 0; i < totalSteps; i++) {
      const t = startAt + i * stepDur;
      // Kick on beats (0, 2, 4, 6...)
      if (i % 2 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(style === "sparta_2408" ? 165 : 140, t);
        osc.frequency.exponentialRampToValueAtTime(38, t + 0.12);
        g.gain.setValueAtTime(0.55, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(g); g.connect(dest);
        osc.start(t); osc.stop(t + 0.17);
        nodes.push(osc);
      }
      // Snare / clap on offbeats (2, 6, 10...)
      if (i % 4 === 2) {
        const bufSize = Math.floor(ctx.sampleRate * 0.1);
        const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let k = 0; k < bufSize; k++) data[k] = (Math.random() * 2 - 1) * (1 - k / bufSize);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 950;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        src.connect(hp); hp.connect(g); g.connect(dest);
        src.start(t);
        nodes.push(src);
      }
      // Synth lead / bass
      const seq = style === "sparta_2408" ? spartaNotes : dropNotes;
      const note = seq[i % seq.length];
      if (note > 0) {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = style === "sparta_2408" ? "sawtooth" : "square";
        osc.frequency.setValueAtTime(midiToHz(note), t);
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(style === "sparta_2408" ? 2200 : 1400, t);
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 0.92);
        osc.connect(flt); flt.connect(g); g.connect(dest);
        osc.start(t); osc.stop(t + stepDur * 0.95);
        nodes.push(osc);
      }
    }

    return () => {
      nodes.forEach(n => { try { n.stop(); } catch {} });
    };
  }

  /* ---------- Media Loader Helpers ---------- */
  function loadMediaClip(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const isImg = /^image\//i.test(file.type);
      if (isImg) {
        const img = new Image();
        img.onload = () => resolve({
          id: crypto.randomUUID(),
          type: "image",
          name: file.name,
          file,
          url,
          el: img,
          width: img.naturalWidth || 720,
          height: img.naturalHeight || 720,
          sourceDuration: 3.0,
          trimStart: 0,
          trimEnd: 3.0,
          speed: 1,
          flipH: false,
          zoom: 1,
          transition: "fade",
          filter: "none"
        });
        img.onerror = () => reject(new Error("Could not load image " + file.name));
        img.src = url;
      } else {
        const vid = document.createElement("video");
        vid.preload = "auto";
        vid.muted = true;
        vid.playsInline = true;
        vid.crossOrigin = "anonymous";
        vid.onloadedmetadata = () => {
          const dur = Math.max(0.4, Math.min(120, isFinite(vid.duration) ? vid.duration : 5));
          resolve({
            id: crypto.randomUUID(),
            type: "video",
            name: file.name,
            file,
            url,
            el: vid,
            width: vid.videoWidth || 720,
            height: vid.videoHeight || 1280,
            sourceDuration: dur,
            trimStart: 0,
            trimEnd: dur,
            speed: 1,
            flipH: false,
            zoom: 1,
            transition: "none",
            filter: "none"
          });
        };
        vid.onerror = () => reject(new Error("Could not load video " + file.name));
        vid.src = url;
      }
    });
  }

  function cloneClip(c, overrides = {}) {
    let el = c.el;
    if (c.type === "video") {
      const v = document.createElement("video");
      v.preload = "auto"; v.muted = true; v.playsInline = true; v.src = c.url;
      el = v;
    }
    return { ...c, id: crypto.randomUUID(), el, ...overrides };
  }

  function clipDuration(c) {
    const raw = Math.max(0.15, (c.trimEnd || c.sourceDuration || 3) - (c.trimStart || 0));
    return Math.max(0.15, raw / (c.speed || 1));
  }

  /* ---------- Inject Studio CSS Once ---------- */
  let cssInjected = false;
  function ensureStudioCss() {
    if (cssInjected) return;
    cssInjected = true;
    const st = document.createElement("style");
    st.textContent = `
      .wts-overlay{position:fixed;inset:0;z-index:10050;background:#0e0c14;color:#f3edf7;display:flex;flex-direction:column;font-family:"Google Sans",Roboto,system-ui,sans-serif;overflow:hidden}
      .wts-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;background:#171420;border-bottom:1px solid #2b2638;flex-wrap:wrap}
      .wts-top-l,.wts-top-r{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .wts-btn{border:0;border-radius:999px;padding:7px 14px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;background:#262134;color:#f3edf7;display:inline-flex;align-items:center;gap:5px;transition:background .15s,transform .12s}
      .wts-btn:hover{background:#342d47}
      .wts-btn:active{transform:scale(.97)}
      .wts-btn.pri{background:#d0bcff;color:#381e72}
      .wts-btn.pri:hover{background:#e2d4ff}
      .wts-btn.red{background:#e11d48;color:#fff}
      .wts-btn.on{background:#6750a4;color:#fff}
      .wts-btn:disabled{opacity:.45;cursor:not-allowed}
      .wts-main{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 330px;min-height:0;overflow:hidden}
      @media(max-width:900px){.wts-main{grid-template-columns:1fr;grid-template-rows:minmax(220px,1fr) 260px}}
      .wts-stage-col{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;background:#09070d;position:relative;min-height:0;gap:10px}
      .wts-canvas-wrap{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;position:relative}
      .wts-canvas{max-width:100%;max-height:100%;border-radius:16px;background:#000;box-shadow:0 12px 40px rgba(0,0,0,.6);cursor:grab}
      .wts-canvas:active{cursor:grabbing}
      .wts-playbar{display:flex;align-items:center;gap:10px;width:min(540px,100%);background:#171420;padding:7px 14px;border-radius:999px}
      .wts-playbar input[type=range]{flex:1;accent-color:#d0bcff}
      .wts-side{background:#171420;border-left:1px solid #2b2638;display:flex;flex-direction:column;min-height:0;overflow:hidden}
      .wts-tabs{display:flex;gap:4px;padding:8px;border-bottom:1px solid #2b2638;overflow-x:auto}
      .wts-tab{flex:1;border:0;border-radius:999px;padding:7px 10px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:transparent;color:#b4abc5;white-space:nowrap}
      .wts-tab.on{background:#2e2740;color:#fff}
      .wts-pane{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
      .wts-sec{background:#211d2d;border-radius:16px;padding:11px 12px;display:flex;flex-direction:column;gap:8px}
      .wts-sec label{font-size:11.5px;font-weight:700;color:#c7bfd6;display:flex;flex-direction:column;gap:4px}
      .wts-sec input[type=text],.wts-sec select,.wts-sec input[type=number]{background:#14111c;border:1px solid #352f47;border-radius:12px;padding:7px 10px;color:#fff;font:inherit;font-size:13px;outline:0}
      .wts-chips{display:flex;gap:6px;flex-wrap:wrap}
      .wts-chip{border:0;border-radius:999px;padding:5px 10px;font:inherit;font-size:11.5px;font-weight:700;background:#14111c;color:#d6cfe4;cursor:pointer}
      .wts-chip.on{background:#d0bcff;color:#381e72}
      .wts-timeline{background:#14111c;border-top:1px solid #2b2638;padding:10px 14px 12px;display:flex;flex-direction:column;gap:8px;max-height:195px;overflow-y:auto}
      .wts-track-row{display:flex;align-items:center;gap:8px;overflow-x:auto;padding-bottom:2px}
      .wts-track-lbl{font-size:11px;font-weight:800;color:#9c92b0;width:54px;flex-shrink:0;text-transform:uppercase}
      .wts-clip{padding:7px 11px;border-radius:12px;background:#2a233b;border:2px solid transparent;cursor:pointer;display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;white-space:nowrap;flex-shrink:0}
      .wts-clip.sel{border-color:#d0bcff;background:#3a2f56}
      .wts-clip.txt{background:#1f3347}
      .wts-clip.txt.sel{border-color:#38bdf8;background:#264461}
      .wts-tpl-card{background:#211d2d;border:1px solid #352f47;border-radius:16px;padding:11px 12px;cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:border-color .15s,transform .12s}
      .wts-tpl-card:hover{border-color:#d0bcff;transform:translateY(-1px)}
      .wts-exp-modal{position:absolute;inset:0;background:rgba(10,8,16,.86);z-index:20;display:flex;align-items:center;justify-content:center;padding:20px}
      .wts-exp-box{background:#1c1828;border-radius:24px;padding:24px;width:min(380px,92vw);text-align:center;display:flex;flex-direction:column;gap:12px}
      .wts-prog-track{height:10px;border-radius:999px;background:#2f2940;overflow:hidden}
      .wts-prog-fill{height:100%;width:0%;background:#d0bcff;transition:width .15s}
    `;
    document.head.appendChild(st);
  }

  /* ---------- Main Studio Opener ---------- */
  window.openWebTokStudio = async function ({ initialFiles = [], initialTemplate = null, singlePhotoMode = false, onExport } = {}) {
    ensureStudioCss();

    const state = {
      aspect: "portrait", // portrait 9:16 | landscape 16:9 | square 1:1
      clips: [],
      texts: [],
      selectedClipId: null,
      selectedTextId: null,
      activeTab: initialTemplate ? "templates" : "edit", // edit | text | fx | templates | audio
      globalFilter: "none",
      fx: { beatZoom: false, shake: false, vignette: false, chroma: false },
      beatStyle: "none", // none | sparta_2408 | beat_drop
      bgAudioFile: null,
      bgAudioUrl: "",
      bgAudioVol: 0.9,
      clipAudioVol: 1.0,
      playing: false,
      currentTime: 0,
      exporting: false,
      templateName: null
    };

    const getCanvasDims = () => {
      if (state.aspect === "landscape") return { w: 1280, h: 720 };
      if (state.aspect === "square") return { w: 960, h: 960 };
      return { w: 720, h: 1280 };
    };

    const getTotalDuration = () => {
      const sum = state.clips.reduce((acc, c) => acc + clipDuration(c), 0);
      return Math.max(0.5, sum);
    };

    // Build overlay DOM
    const ov = document.createElement("div");
    ov.className = "wts-overlay";
    ov.innerHTML = `
      <div class="wts-top">
        <div class="wts-top-l">
          <button type="button" class="wts-btn" id="wtsClose"><span class="ms" style="font-size:17px">close</span>Close</button>
          <b style="font-size:15px;display:inline-flex;align-items:center;gap:6px"><span class="ms" style="color:#d0bcff">movie_edit</span>WebTok Studio <span style="font-size:10px;background:#6750a4;color:#fff;padding:2px 7px;border-radius:999px">PRO FREE</span></b>
        </div>
        <div class="wts-top-r">
          <button type="button" class="wts-btn on" data-asp="portrait">9:16</button>
          <button type="button" class="wts-btn" data-asp="landscape">16:9</button>
          <button type="button" class="wts-btn" data-asp="square">1:1</button>
          <label class="wts-btn"><span class="ms" style="font-size:17px">add_photo_alternate</span>+ Media<input type="file" id="wtsAddMedia" accept="video/*,image/*" multiple hidden></label>
          <button type="button" class="wts-btn pri" id="wtsExport"><span class="ms" style="font-size:17px">check</span>Export &amp; Use</button>
        </div>
      </div>

      <div class="wts-main">
        <div class="wts-stage-col">
          <div class="wts-canvas-wrap">
            <canvas class="wts-canvas" id="wtsCanvas" width="720" height="1280"></canvas>
          </div>
          <div class="wts-playbar">
            <button type="button" class="wts-btn pri" id="wtsPlay" style="padding:6px 12px"><span class="ms" style="font-size:18px">play_arrow</span></button>
            <input type="range" id="wtsScrub" min="0" max="1000" value="0">
            <span id="wtsTime" style="font-size:12px;font-weight:700;min-width:78px;text-align:right">0:00 / 0:00</span>
          </div>
        </div>

        <aside class="wts-side">
          <div class="wts-tabs">
            <button type="button" class="wts-tab" data-tab="edit">Edit</button>
            <button type="button" class="wts-tab" data-tab="text">Text</button>
            <button type="button" class="wts-tab" data-tab="fx">Pro FX</button>
            <button type="button" class="wts-tab" data-tab="templates">Templates</button>
            <button type="button" class="wts-tab" data-tab="audio">Audio</button>
          </div>
          <div class="wts-pane" id="wtsPane"></div>
        </aside>
      </div>

      <div class="wts-timeline">
        <div class="wts-track-row">
          <span class="wts-track-lbl">Clips</span>
          <div id="wtsClipTrack" style="display:flex;gap:6px;align-items:center"></div>
        </div>
        <div class="wts-track-row">
          <span class="wts-track-lbl">Text</span>
          <div id="wtsTextTrack" style="display:flex;gap:6px;align-items:center"></div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    const canvas = ov.querySelector("#wtsCanvas");
    const ctx = canvas.getContext("2d");
    const scrub = ov.querySelector("#wtsScrub");
    const timeLbl = ov.querySelector("#wtsTime");
    const playBtn = ov.querySelector("#wtsPlay");
    const pane = ov.querySelector("#wtsPane");

    let rafId = null;
    let lastTick = 0;
    let previewAudioCtx = null;
    let stopPreviewBeat = null;
    let previewBgAudio = null;

    function fmtT(s) {
      const m = Math.floor(s / 60);
      const sec = Math.floor(s % 60);
      return `${m}:${sec < 10 ? "0" : ""}${sec}`;
    }

    function stopPlayback() {
      state.playing = false;
      playBtn.innerHTML = '<span class="ms" style="font-size:18px">play_arrow</span>';
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (stopPreviewBeat) { stopPreviewBeat(); stopPreviewBeat = null; }
      if (previewBgAudio) { try { previewBgAudio.pause(); } catch {} }
      state.clips.forEach(c => { if (c.type === "video") try { c.el.pause(); } catch {} });
    }

    /* ---------- Locate active clip at time t ---------- */
    function getClipAtTime(t) {
      let acc = 0;
      for (let i = 0; i < state.clips.length; i++) {
        const c = state.clips[i];
        const d = clipDuration(c);
        if (t < acc + d || i === state.clips.length - 1) {
          return { clip: c, index: i, localT: Math.max(0, Math.min(d, t - acc)), duration: d, startAt: acc };
        }
        acc += d;
      }
      return null;
    }

    /* ---------- Canvas Frame Renderer ---------- */
    function drawCoverOrContain(el, cw, ch, flipH, scaleMult, offsetX, offsetY) {
      const iw = el.videoWidth || el.naturalWidth || cw;
      const ih = el.videoHeight || el.naturalHeight || ch;
      if (!iw || !ih) return;
      const scale = Math.min(cw / iw, ch / ih) * scaleMult;
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.save();
      ctx.translate(cw / 2 + offsetX, ch / 2 + offsetY);
      if (flipH) ctx.scale(-1, 1);
      ctx.drawImage(el, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }

    function renderFrame(t) {
      const { w, h } = getCanvasDims();
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

      ctx.save();
      ctx.filter = "none";
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);

      const info = getClipAtTime(t);
      if (!info) {
        ctx.fillStyle = "#9c92b0";
        ctx.font = "700 28px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Click + Media or choose a Template!", w / 2, h / 2);
        ctx.restore();
        return;
      }

      const { clip, localT, duration } = info;
      const transDur = Math.min(0.42, duration * 0.45);
      const transP = transDur > 0 ? Math.min(1, localT / transDur) : 1;

      // Sync video element time when scrubbing or playing
      if (clip.type === "video") {
        const targetSrcT = Math.min(clip.sourceDuration - 0.05, Math.max(0, clip.trimStart + localT * (clip.speed || 1)));
        if (!state.playing || Math.abs((clip.el.currentTime || 0) - targetSrcT) > 0.28) {
          try { clip.el.currentTime = targetSrcT; } catch {}
        }
        clip.el.playbackRate = clip.speed || 1;
        clip.el.muted = !state.playing || state.clipAudioVol <= 0.01;
        clip.el.volume = Math.min(1, Math.max(0, state.clipAudioVol));
        if (state.playing && clip.el.paused) clip.el.play().catch(() => {});
      }

      // Apply filter
      const fltId = clip.filter && clip.filter !== "none" ? clip.filter : state.globalFilter;
      const fltObj = FILTERS.find(f => f.id === fltId);
      ctx.filter = fltObj ? fltObj.css : "none";

      // Transition transforms
      let scale = clip.zoom || 1;
      let ox = 0, oy = 0, alpha = 1, rot = 0;

      // Subtle Ken Burns zoom on images
      if (clip.type === "image" && clip.kenBurns) {
        scale *= 1 + (localT / Math.max(0.5, duration)) * 0.14;
      }
      // Beat Zoom Pulse FX (140 BPM or 128 BPM)
      if (state.fx.beatZoom) {
        const bpm = state.beatStyle === "sparta_2408" ? 140 : 128;
        const beatPhase = (t * (bpm / 60)) % 1;
        scale *= 1 + Math.pow(1 - beatPhase, 3) * 0.11;
      }
      if (state.fx.shake) {
        ox += Math.sin(t * 48) * 8;
        oy += Math.cos(t * 53) * 6;
      }

      if (clip.transition === "fade" && transP < 1) alpha = transP;
      else if (clip.transition === "zoom_in" && transP < 1) scale *= 0.65 + 0.35 * transP;
      else if (clip.transition === "zoom_out" && transP < 1) scale *= 1.45 - 0.45 * transP;
      else if (clip.transition === "slide_left" && transP < 1) ox += (1 - transP) * w;
      else if (clip.transition === "slide_right" && transP < 1) ox -= (1 - transP) * w;
      else if (clip.transition === "spin" && transP < 1) { rot = (1 - transP) * Math.PI * 0.5; scale *= 0.7 + 0.3 * transP; }
      else if (clip.transition === "glitch" && transP < 1) {
        ox += (Math.random() - 0.5) * 40 * (1 - transP);
        oy += (Math.random() - 0.5) * 20 * (1 - transP);
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      if (rot) {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(rot);
        ctx.translate(-w / 2, -h / 2);
      }
      drawCoverOrContain(clip.el, w, h, !!clip.flipH, scale, ox, oy);
      ctx.restore();

      // Chromatic RGB split FX
      if (state.fx.chroma || (clip.transition === "glitch" && transP < 1)) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.globalCompositeOperation = "screen";
        drawCoverOrContain(clip.el, w, h, !!clip.flipH, scale, ox + 10, oy);
        drawCoverOrContain(clip.el, w, h, !!clip.flipH, scale, ox - 10, oy);
        ctx.restore();
      }

      // Flash transition overlay
      if (clip.transition === "flash" && transP < 0.75) {
        ctx.save();
        ctx.filter = "none";
        ctx.fillStyle = `rgba(255,255,255,${(1 - transP / 0.75) * 0.72})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Vignette FX
      if (state.fx.vignette) {
        ctx.save();
        ctx.filter = "none";
        const gr = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
        gr.addColorStop(0, "rgba(0,0,0,0)");
        gr.addColorStop(1, "rgba(0,0,0,0.62)");
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Text Overlays
      ctx.filter = "none";
      state.texts.forEach(tx => {
        if (t < tx.start || t > tx.end) return;
        const localTxt = t - tx.start;
        const fontDef = FONTS.find(f => f.id === tx.font) || FONTS[0];
        const pxSize = Math.round((tx.size || 52) * (w / 720));
        let sc = 1, a = 1, dy = 0;
        if (tx.anim === "pop" && localTxt < 0.25) sc = 0.4 + 0.6 * (localTxt / 0.25);
        else if (tx.anim === "fade" && localTxt < 0.35) a = localTxt / 0.35;
        else if (tx.anim === "slide_up" && localTxt < 0.3) dy = (1 - localTxt / 0.3) * 45;
        else if (tx.anim === "bounce") dy = -Math.abs(Math.sin(t * 8)) * 14;

        ctx.save();
        ctx.globalAlpha = a;
        const cx = (tx.x ?? 0.5) * w;
        const cy = (tx.y ?? 0.5) * h + dy;
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.font = fontDef.css.replace("{s}", pxSize);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const lines = String(tx.text || "").split("\n");
        const lineH = pxSize * 1.18;
        const maxW = Math.max(...lines.map(l => ctx.measureText(l).width), 40);
        const boxH = lines.length * lineH;

        if (tx.bg && tx.bg !== "transparent") {
          const padX = pxSize * 0.38, padY = pxSize * 0.22;
          ctx.fillStyle = tx.bg;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(-maxW / 2 - padX, -boxH / 2 - padY, maxW + padX * 2, boxH + padY * 2, 16);
          else ctx.rect(-maxW / 2 - padX, -boxH / 2 - padY, maxW + padX * 2, boxH + padY * 2);
          ctx.fill();
        }

        if (tx.font === "neon") {
          ctx.shadowColor = tx.color || "#38bdf8";
          ctx.shadowBlur = 22;
        } else {
          ctx.shadowColor = "rgba(0,0,0,0.75)";
          ctx.shadowBlur = 10;
        }

        lines.forEach((line, li) => {
          const ly = (li - (lines.length - 1) / 2) * lineH;
          if (tx.outline !== false) {
            ctx.lineWidth = Math.max(4, pxSize * 0.11);
            ctx.strokeStyle = "#000";
            ctx.lineJoin = "round";
            ctx.strokeText(line, 0, ly);
          }
          ctx.fillStyle = tx.color || "#ffffff";
          ctx.fillText(line, 0, ly);
        });
        ctx.restore();
      });

      ctx.restore();
    }

    function updateScrubUI() {
      const tot = getTotalDuration();
      scrub.value = Math.round((state.currentTime / tot) * 1000);
      timeLbl.textContent = `${fmtT(state.currentTime)} / ${fmtT(tot)}`;
    }

    function startPlayback() {
      if (!state.clips.length) return;
      stopPlayback();
      const tot = getTotalDuration();
      if (state.currentTime >= tot - 0.05) state.currentTime = 0;
      state.playing = true;
      playBtn.innerHTML = '<span class="ms" style="font-size:18px">pause</span>';
      lastTick = performance.now();

      // Start synth beat if template/audio uses one
      if (state.beatStyle && state.beatStyle !== "none") {
        try {
          previewAudioCtx = previewAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
          if (previewAudioCtx.state === "suspended") previewAudioCtx.resume();
          stopPreviewBeat = createSynthBeatPlayer(previewAudioCtx, previewAudioCtx.destination, state.beatStyle, tot - state.currentTime);
        } catch {}
      }
      if (state.bgAudioUrl) {
        previewBgAudio = previewBgAudio || new Audio();
        previewBgAudio.src = state.bgAudioUrl;
        previewBgAudio.volume = state.bgAudioVol;
        previewBgAudio.currentTime = state.currentTime;
        previewBgAudio.play().catch(() => {});
      }

      const tick = now => {
        if (!state.playing) return;
        const dt = Math.min(0.1, (now - lastTick) / 1000);
        lastTick = now;
        state.currentTime += dt;
        const curTot = getTotalDuration();
        if (state.currentTime >= curTot) {
          state.currentTime = 0;
          stopPlayback();
          renderFrame(0);
          updateScrubUI();
          return;
        }
        renderFrame(state.currentTime);
        updateScrubUI();
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    /* ---------- Auto-Templates Builder (Sparta Remix 2408 + more!) ---------- */
    function applyTemplate(tplId) {
      if (!state.clips.length) {
        if (window.wtAlert) wtAlert({ title: "Add a Video or Photo First", message: "Tap + Media at the top right to pick any video or photo, then apply this template!" });
        return;
      }
      stopPlayback();
      const baseClips = state.clips.slice(0, 8);
      state.templateName = tplId;

      if (tplId === "sparta_2408") {
        // Classic 140 BPM Sparta Remix (2408 Preview) — 16 beat-synced rapid chops!
        const src = baseClips[0];
        const step = 60 / 140; // ~0.428s per beat
        const dur = src.sourceDuration || 3;
        const pattern = [
          { len: step, flip: false, speed: 1.0, trans: "flash", zoom: 1.04 },
          { len: step * 0.5, flip: true, speed: 1.35, trans: "none", zoom: 1.12 },
          { len: step * 0.5, flip: false, speed: 1.35, trans: "none", zoom: 1.05 },
          { len: step, flip: true, speed: 1.15, trans: "zoom_in", zoom: 1.15 },
          { len: step * 0.5, flip: false, speed: 1.45, trans: "none", zoom: 1.08 },
          { len: step * 0.5, flip: true, speed: 1.45, trans: "none", zoom: 1.16 },
          { len: step, flip: false, speed: 1.0, trans: "flash", zoom: 1.05 },
          { len: step, flip: true, speed: 1.25, trans: "glitch", zoom: 1.18 },
          { len: step * 0.5, flip: false, speed: 1.5, trans: "none", zoom: 1.1 },
          { len: step * 0.5, flip: true, speed: 1.5, trans: "none", zoom: 1.2 },
          { len: step, flip: false, speed: 1.1, trans: "zoom_out", zoom: 1.06 },
          { len: step, flip: true, speed: 1.2, trans: "spin", zoom: 1.15 },
          { len: step * 0.5, flip: false, speed: 1.4, trans: "flash", zoom: 1.12 },
          { len: step * 0.5, flip: true, speed: 1.4, trans: "none", zoom: 1.18 },
          { len: step * 2, flip: false, speed: 0.9, trans: "flash", zoom: 1.08 }
        ];
        state.clips = pattern.map((p, i) => {
          const pick = baseClips[i % baseClips.length];
          const sDur = pick.sourceDuration || 3;
          const tStart = pick.type === "video" ? Math.min(Math.max(0, sDur - 0.6), (i * 0.35) % Math.max(0.5, sDur - 0.5)) : 0;
          const tEnd = Math.min(sDur, tStart + p.len * p.speed);
          return cloneClip(pick, {
            trimStart: tStart,
            trimEnd: Math.max(tStart + 0.2, tEnd),
            speed: p.speed,
            flipH: p.flip,
            zoom: p.zoom,
            transition: p.trans,
            filter: i % 4 === 0 ? "high" : i % 4 === 2 ? "vibrant" : "none"
          });
        });
        state.beatStyle = "sparta_2408";
        state.fx = { beatZoom: true, shake: false, vignette: true, chroma: true };
        const tot = getTotalDuration();
        state.texts = [
          { id: crypto.randomUUID(), text: "SPARTA REMIX", font: "impact", size: 62, color: "#ffffff", bg: "#e11d48", outline: true, anim: "pop", start: 0, end: Math.min(2.2, tot), x: 0.5, y: 0.18 },
          { id: crypto.randomUUID(), text: "2408 EDITION", font: "neon", size: 46, color: "#38bdf8", bg: "transparent", outline: true, anim: "bounce", start: Math.min(2.2, tot * 0.35), end: tot, x: 0.5, y: 0.84 }
        ];
      } else if (tplId === "beat_drop") {
        const beat = 60 / 128;
        const expanded = [];
        for (let i = 0; i < Math.max(6, baseClips.length * 2); i++) {
          const pick = baseClips[i % baseClips.length];
          const len = i < 2 ? beat * 2 : beat;
          expanded.push(cloneClip(pick, {
            trimStart: 0,
            trimEnd: Math.min(pick.sourceDuration || 3, len),
            speed: 1,
            flipH: false,
            zoom: i >= 2 ? 1.08 : 1.0,
            transition: i === 2 ? "flash" : (i % 2 === 0 ? "zoom_in" : "slide_left"),
            filter: i >= 2 ? "vibrant" : "cinema"
          }));
        }
        state.clips = expanded;
        state.beatStyle = "beat_drop";
        state.fx = { beatZoom: true, shake: false, vignette: true, chroma: false };
        state.texts = [
          { id: crypto.randomUUID(), text: "WAIT FOR THE DROP", font: "impact", size: 54, color: "#ffffff", bg: "rgba(0,0,0,0.65)", outline: true, anim: "pop", start: 0, end: beat * 3.8, x: 0.5, y: 0.5 }
        ];
      } else if (tplId === "photo_story") {
        state.clips = baseClips.map(c => cloneClip(c, {
          trimStart: 0,
          trimEnd: c.type === "image" ? 2.6 : Math.min(c.sourceDuration, 4.5),
          speed: 1,
          flipH: false,
          zoom: 1,
          kenBurns: true,
          transition: "fade",
          filter: "warm"
        }));
        state.beatStyle = "none";
        state.fx = { beatZoom: false, shake: false, vignette: true, chroma: false };
        state.texts = [
          { id: crypto.randomUUID(), text: "My Story", font: "serif", size: 54, color: "#ffffff", bg: "transparent", outline: true, anim: "fade", start: 0, end: 2.5, x: 0.5, y: 0.8 }
        ];
      } else if (tplId === "glitch_hype") {
        state.clips = baseClips.map((c, i) => cloneClip(c, {
          trimStart: 0,
          trimEnd: Math.min(c.sourceDuration || 3, 2.2),
          speed: 1.15,
          flipH: false,
          zoom: 1.06,
          transition: i % 2 === 0 ? "glitch" : "spin",
          filter: "vhs"
        }));
        state.beatStyle = "beat_drop";
        state.fx = { beatZoom: true, shake: true, vignette: true, chroma: true };
        state.texts = [
          { id: crypto.randomUUID(), text: "HYPE MODE", font: "neon", size: 58, color: "#34d399", bg: "transparent", outline: true, anim: "pop", start: 0, end: getTotalDuration(), x: 0.5, y: 0.2 }
        ];
      }

      state.selectedClipId = state.clips[0]?.id || null;
      state.selectedTextId = state.texts[0]?.id || null;
      state.currentTime = 0;
      renderAll();
      startPlayback();
    }

    /* ---------- Render Timeline & Inspector ---------- */
    function renderTimeline() {
      const ct = ov.querySelector("#wtsClipTrack");
      const tt = ov.querySelector("#wtsTextTrack");
      ct.innerHTML = "";
      state.clips.forEach((c, i) => {
        const el = document.createElement("div");
        el.className = "wts-clip" + (c.id === state.selectedClipId ? " sel" : "");
        el.innerHTML = `<span class="ms" style="font-size:15px">${c.type === "image" ? "image" : "videocam"}</span><span>#${i + 1} (${clipDuration(c).toFixed(1)}s)</span>`;
        el.onclick = () => { state.selectedClipId = c.id; state.activeTab = "edit"; renderAll(); };
        ct.appendChild(el);
      });
      if (!state.clips.length) {
        ct.innerHTML = '<span style="font-size:12px;color:#9c92b0">No clips yet — click + Media</span>';
      }

      tt.innerHTML = "";
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "wts-btn";
      addBtn.style.padding = "5px 10px";
      addBtn.innerHTML = '<span class="ms" style="font-size:15px">title</span>+ Text';
      addBtn.onclick = () => {
        const tot = getTotalDuration();
        const nt = {
          id: crypto.randomUUID(),
          text: "Your Text",
          font: "impact",
          size: 52,
          color: "#ffffff",
          bg: "transparent",
          outline: true,
          anim: "pop",
          start: Math.min(state.currentTime, Math.max(0, tot - 0.5)),
          end: tot,
          x: 0.5,
          y: 0.5
        };
        state.texts.push(nt);
        state.selectedTextId = nt.id;
        state.activeTab = "text";
        renderAll();
      };
      tt.appendChild(addBtn);

      state.texts.forEach(tx => {
        const el = document.createElement("div");
        el.className = "wts-clip txt" + (tx.id === state.selectedTextId ? " sel" : "");
        el.textContent = tx.text.slice(0, 18) || "Text";
        el.onclick = () => { state.selectedTextId = tx.id; state.activeTab = "text"; renderAll(); };
        tt.appendChild(el);
      });
    }

    function renderPane() {
      ov.querySelectorAll(".wts-tab").forEach(b => b.classList.toggle("on", b.dataset.tab === state.activeTab));
      pane.innerHTML = "";

      if (state.activeTab === "edit") {
        const clip = state.clips.find(c => c.id === state.selectedClipId) || state.clips[0];
        if (!clip) {
          pane.innerHTML = '<div class="wts-sec"><span style="font-size:13px;color:#b4abc5">Add a video or image with <b>+ Media</b> above, or jump into <b>Templates</b>!</span></div>';
          return;
        }
        state.selectedClipId = clip.id;
        const idx = state.clips.indexOf(clip);
        const sec = document.createElement("div");
        sec.className = "wts-sec";
        sec.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:13px">Clip #${idx + 1} (${clip.type})</b>
            <div style="display:flex;gap:4px">
              <button type="button" class="wts-btn" id="cMoveL" style="padding:4px 8px" ${idx === 0 ? "disabled" : ""}>◀</button>
              <button type="button" class="wts-btn" id="cMoveR" style="padding:4px 8px" ${idx === state.clips.length - 1 ? "disabled" : ""}>▶</button>
              <button type="button" class="wts-btn" id="cSplit" style="padding:4px 8px" title="Cut/Split clip in half"><span class="ms" style="font-size:15px">content_cut</span>Split</button>
              <button type="button" class="wts-btn red" id="cDel" style="padding:4px 8px"><span class="ms" style="font-size:15px">delete</span></button>
            </div>
          </div>
          <label>Trim Start (sec) <input type="number" id="cTStart" step="0.1" min="0" max="${(clip.sourceDuration - 0.2).toFixed(1)}" value="${(clip.trimStart || 0).toFixed(1)}"></label>
          <label>${clip.type === "image" ? "Display Duration (sec)" : "Trim End (sec)"} <input type="number" id="cTEnd" step="0.1" min="0.2" max="${clip.type === "image" ? "30" : clip.sourceDuration.toFixed(1)}" value="${(clip.trimEnd || 3).toFixed(1)}"></label>
          <label>Speed (${clip.speed || 1}x)
            <div class="wts-chips" id="cSpeeds">
              ${[0.5, 0.75, 1, 1.25, 1.5, 2].map(sp => `<button type="button" class="wts-chip ${clip.speed === sp ? "on" : ""}" data-sp="${sp}">${sp}x</button>`).join("")}
            </div>
          </label>
          <label>Transition In
            <div class="wts-chips" id="cTrans">
              ${TRANSITIONS.map(tr => `<button type="button" class="wts-chip ${clip.transition === tr.id ? "on" : ""}" data-tr="${tr.id}">${tr.label}</button>`).join("")}
            </div>
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
            <button type="button" class="wts-btn ${clip.flipH ? "on" : ""}" id="cFlip"><span class="ms" style="font-size:16px">flip</span>Mirror Flip</button>
            <button type="button" class="wts-btn" id="cDup"><span class="ms" style="font-size:16px">content_copy</span>Duplicate</button>
          </div>`;
        pane.appendChild(sec);

        sec.querySelector("#cMoveL").onclick = () => { if (idx > 0) { [state.clips[idx - 1], state.clips[idx]] = [state.clips[idx], state.clips[idx - 1]]; renderAll(); } };
        sec.querySelector("#cMoveR").onclick = () => { if (idx < state.clips.length - 1) { [state.clips[idx + 1], state.clips[idx]] = [state.clips[idx], state.clips[idx + 1]]; renderAll(); } };
        sec.querySelector("#cSplit").onclick = () => {
          const mid = ((clip.trimStart || 0) + (clip.trimEnd || clip.sourceDuration)) / 2;
          if (mid - (clip.trimStart || 0) < 0.15) return;
          const second = cloneClip(clip, { trimStart: mid, trimEnd: clip.trimEnd });
          clip.trimEnd = mid;
          state.clips.splice(idx + 1, 0, second);
          renderAll();
        };
        sec.querySelector("#cDel").onclick = () => {
          state.clips.splice(idx, 1);
          state.selectedClipId = state.clips[Math.max(0, idx - 1)]?.id || null;
          renderAll();
        };
        sec.querySelector("#cTStart").onchange = e => { clip.trimStart = Math.max(0, Math.min((clip.trimEnd || 3) - 0.15, Number(e.target.value) || 0)); renderAll(); };
        sec.querySelector("#cTEnd").onchange = e => {
          const val = Math.max((clip.trimStart || 0) + 0.2, Number(e.target.value) || 3);
          clip.trimEnd = clip.type === "image" ? Math.min(30, val) : Math.min(clip.sourceDuration, val);
          if (clip.type === "image") clip.sourceDuration = clip.trimEnd;
          renderAll();
        };
        sec.querySelectorAll("[data-sp]").forEach(b => b.onclick = () => { clip.speed = Number(b.dataset.sp); renderAll(); });
        sec.querySelectorAll("[data-tr]").forEach(b => b.onclick = () => { clip.transition = b.dataset.tr; renderAll(); });
        sec.querySelector("#cFlip").onclick = () => { clip.flipH = !clip.flipH; renderAll(); };
        sec.querySelector("#cDup").onclick = () => { state.clips.splice(idx + 1, 0, cloneClip(clip)); renderAll(); };
      } else if (state.activeTab === "text") {
        const tx = state.texts.find(x => x.id === state.selectedTextId) || state.texts[0];
        if (!tx) {
          pane.innerHTML = `<div class="wts-sec"><span style="font-size:13px;color:#b4abc5">Add text overlays to any video or photo! Drag text right on the preview to move it.</span><button type="button" class="wts-btn pri" id="tAddFirst"><span class="ms" style="font-size:17px">title</span>Add Text Overlay</button></div>`;
          pane.querySelector("#tAddFirst").onclick = () => ov.querySelector("#wtsTextTrack button")?.click();
          return;
        }
        state.selectedTextId = tx.id;
        const sec = document.createElement("div");
        sec.className = "wts-sec";
        sec.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:13px">Text Overlay (Drag on preview!)</b>
            <button type="button" class="wts-btn red" id="tDel" style="padding:4px 8px"><span class="ms" style="font-size:15px">delete</span></button>
          </div>
          <label>Text <input type="text" id="tVal" value="${esc(tx.text)}" maxlength="120"></label>
          <label>Font Style
            <select id="tFont">${FONTS.map(f => `<option value="${f.id}" ${tx.font === f.id ? "selected" : ""}>${f.label}</option>`).join("")}</select>
          </label>
          <label>Size (${tx.size}px) <input type="range" id="tSize" min="20" max="110" value="${tx.size || 52}"></label>
          <div style="display:flex;gap:10px;align-items:center">
            <label style="flex:1">Text Color <input type="color" id="tCol" value="${tx.color || "#ffffff"}" style="height:32px;width:100%;border:0;background:transparent"></label>
            <label style="flex:1">Box Pill
              <select id="tBg">
                <option value="transparent" ${tx.bg === "transparent" ? "selected" : ""}>None</option>
                <option value="rgba(0,0,0,0.72)" ${tx.bg === "rgba(0,0,0,0.72)" ? "selected" : ""}>Dark Box</option>
                <option value="#e11d48" ${tx.bg === "#e11d48" ? "selected" : ""}>Red</option>
                <option value="#6750a4" ${tx.bg === "#6750a4" ? "selected" : ""}>Purple</option>
                <option value="#ffffff" ${tx.bg === "#ffffff" ? "selected" : ""}>White</option>
              </select>
            </label>
          </div>
          <label>Animation
            <div class="wts-chips">
              ${[["none", "None"], ["pop", "Pop"], ["fade", "Fade"], ["slide_up", "Slide Up"], ["bounce", "Bounce"]].map(([id, lb]) => `<button type="button" class="wts-chip ${tx.anim === id ? "on" : ""}" data-an="${id}">${lb}</button>`).join("")}
            </div>
          </label>
          <div style="display:flex;gap:8px">
            <label style="flex:1">Start (s) <input type="number" id="tStart" step="0.1" min="0" value="${tx.start.toFixed(1)}"></label>
            <label style="flex:1">End (s) <input type="number" id="tEnd" step="0.1" min="0.1" value="${tx.end.toFixed(1)}"></label>
          </div>`;
        pane.appendChild(sec);
        sec.querySelector("#tVal").oninput = e => { tx.text = e.target.value; renderTimeline(); renderFrame(state.currentTime); };
        sec.querySelector("#tFont").onchange = e => { tx.font = e.target.value; renderFrame(state.currentTime); };
        sec.querySelector("#tSize").oninput = e => { tx.size = Number(e.target.value); renderFrame(state.currentTime); };
        sec.querySelector("#tCol").oninput = e => { tx.color = e.target.value; renderFrame(state.currentTime); };
        sec.querySelector("#tBg").onchange = e => { tx.bg = e.target.value; renderFrame(state.currentTime); };
        sec.querySelectorAll("[data-an]").forEach(b => b.onclick = () => { tx.anim = b.dataset.an; renderPane(); renderFrame(state.currentTime); });
        sec.querySelector("#tStart").onchange = e => { tx.start = Math.max(0, Number(e.target.value) || 0); renderFrame(state.currentTime); };
        sec.querySelector("#tEnd").onchange = e => { tx.end = Math.max(tx.start + 0.1, Number(e.target.value) || getTotalDuration()); renderFrame(state.currentTime); };
        sec.querySelector("#tDel").onclick = () => {
          state.texts = state.texts.filter(x => x.id !== tx.id);
          state.selectedTextId = state.texts[0]?.id || null;
          renderAll();
        };
      } else if (state.activeTab === "fx") {
        const sec = document.createElement("div");
        sec.className = "wts-sec";
        sec.innerHTML = `
          <b style="font-size:13px">Color Filters</b>
          <div class="wts-chips" id="fxFilters">
            ${FILTERS.map(f => `<button type="button" class="wts-chip ${state.globalFilter === f.id ? "on" : ""}" data-f="${f.id}">${f.label}</button>`).join("")}
          </div>
          <b style="font-size:13px;margin-top:8px">Pro Effects (Free!)</b>
          <div class="wts-chips" id="fxToggles">
            <button type="button" class="wts-chip ${state.fx.beatZoom ? "on" : ""}" data-fx="beatZoom">Beat Zoom Pulse</button>
            <button type="button" class="wts-chip ${state.fx.shake ? "on" : ""}" data-fx="shake">Camera Shake</button>
            <button type="button" class="wts-chip ${state.fx.chroma ? "on" : ""}" data-fx="chroma">RGB Chromatic Split</button>
            <button type="button" class="wts-chip ${state.fx.vignette ? "on" : ""}" data-fx="vignette">Cinema Vignette</button>
          </div>`;
        pane.appendChild(sec);
        sec.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { state.globalFilter = b.dataset.f; renderPane(); renderFrame(state.currentTime); });
        sec.querySelectorAll("[data-fx]").forEach(b => b.onclick = () => { state.fx[b.dataset.fx] = !state.fx[b.dataset.fx]; renderPane(); renderFrame(state.currentTime); });
      } else if (state.activeTab === "templates") {
        const info = document.createElement("div");
        info.style.cssText = "font-size:12px;color:#b4abc5;line-height:1.4";
        info.textContent = "Upload any video or photo, then click a Template to auto-build the full edit!";
        pane.appendChild(info);
        TEMPLATES.forEach(tpl => {
          const card = document.createElement("div");
          card.className = "wts-tpl-card";
          card.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <b style="font-size:13.5px;display:inline-flex;align-items:center;gap:6px"><span class="ms" style="color:${tpl.color};font-size:19px">${tpl.icon}</span>${esc(tpl.name)}</b>
              <span style="font-size:10px;font-weight:800;background:${tpl.color};color:#fff;padding:2px 7px;border-radius:999px">${tpl.badge}</span>
            </div>
            <div style="font-size:12px;color:#b4abc5;line-height:1.35">${esc(tpl.desc)}</div>`;
          card.onclick = () => applyTemplate(tpl.id);
          pane.appendChild(card);
        });
      } else if (state.activeTab === "audio") {
        const sec = document.createElement("div");
        sec.className = "wts-sec";
        sec.innerHTML = `
          <b style="font-size:13px">Built-in Synth Beats</b>
          <div class="wts-chips">
            <button type="button" class="wts-chip ${state.beatStyle === "none" ? "on" : ""}" data-beat="none">Off</button>
            <button type="button" class="wts-chip ${state.beatStyle === "sparta_2408" ? "on" : ""}" data-beat="sparta_2408">Sparta Remix 140 BPM</button>
            <button type="button" class="wts-chip ${state.beatStyle === "beat_drop" ? "on" : ""}" data-beat="beat_drop">Beat Drop 128 BPM</button>
          </div>
          <label style="margin-top:6px">Original Video Volume (${Math.round(state.clipAudioVol * 100)}%)
            <input type="range" id="aClipVol" min="0" max="100" value="${Math.round(state.clipAudioVol * 100)}">
          </label>
          <label style="margin-top:6px">Custom Audio Track (MP3/WAV)
            <input type="file" id="aFile" accept="audio/*" style="font-size:12px">
          </label>
          ${state.bgAudioFile ? `<div style="font-size:12px;color:#34d399">Loaded: ${esc(state.bgAudioFile.name)} <button type="button" class="wts-btn" id="aClr" style="padding:3px 8px;margin-left:6px">Remove</button></div>` : ""}`;
        pane.appendChild(sec);
        sec.querySelectorAll("[data-beat]").forEach(b => b.onclick = () => { state.beatStyle = b.dataset.beat; renderPane(); });
        sec.querySelector("#aClipVol").oninput = e => { state.clipAudioVol = Number(e.target.value) / 100; };
        sec.querySelector("#aFile").onchange = e => {
          const f = e.target.files?.[0];
          if (!f) return;
          state.bgAudioFile = f;
          state.bgAudioUrl = URL.createObjectURL(f);
          renderPane();
        };
        const clr = sec.querySelector("#aClr");
        if (clr) clr.onclick = () => { state.bgAudioFile = null; state.bgAudioUrl = ""; renderPane(); };
      }
    }

    function renderAll() {
      renderTimeline();
      renderPane();
      renderFrame(state.currentTime);
      updateScrubUI();
    }

    /* ---------- Drag Text Directly on Canvas ---------- */
    let draggingText = false;
    const canvasToNorm = e => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height))
      };
    };
    canvas.onpointerdown = e => {
      if (!state.texts.length) return;
      const p = canvasToNorm(e);
      // Pick closest active text
      let best = null, bestD = 0.22;
      state.texts.forEach(tx => {
        if (state.currentTime < tx.start || state.currentTime > tx.end) return;
        const d = Math.hypot((tx.x ?? 0.5) - p.x, (tx.y ?? 0.5) - p.y);
        if (d < bestD) { bestD = d; best = tx; }
      });
      if (best) {
        state.selectedTextId = best.id;
        draggingText = true;
        canvas.setPointerCapture(e.pointerId);
        renderTimeline();
        if (state.activeTab === "text") renderPane();
      }
    };
    canvas.onpointermove = e => {
      if (!draggingText) return;
      const tx = state.texts.find(x => x.id === state.selectedTextId);
      if (!tx) return;
      const p = canvasToNorm(e);
      tx.x = p.x; tx.y = p.y;
      renderFrame(state.currentTime);
    };
    canvas.onpointerup = () => { draggingText = false; };

    /* ---------- Export Engine (Instant PNG for single photo, WebM Video + Audio for edits/templates!) ---------- */
    async function exportProject() {
      if (!state.clips.length || state.exporting) return;
      stopPlayback();

      const isSingleStaticPhoto =
        singlePhotoMode &&
        state.clips.length === 1 &&
        state.clips[0].type === "image" &&
        state.beatStyle === "none" &&
        !state.bgAudioFile &&
        !state.fx.beatZoom &&
        !state.fx.shake &&
        state.clips[0].transition === "none";

      if (isSingleStaticPhoto) {
        renderFrame(0);
        const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
        const outFile = new File([blob], "edited-photo.png", { type: "image/png" });
        cleanup();
        if (onExport) onExport({ file: outFile, mediaType: "photo", orientation: state.aspect, templateName: state.templateName });
        return;
      }

      state.exporting = true;
      const expModal = document.createElement("div");
      expModal.className = "wts-exp-modal";
      expModal.innerHTML = `<div class="wts-exp-box">
        <b style="font-size:17px">Rendering your WebTok Studio edit…</b>
        <div style="font-size:13px;color:#b4abc5" id="wtsExpSub">Recording video, transitions, text &amp; audio</div>
        <div class="wts-prog-track"><div class="wts-prog-fill" id="wtsExpFill"></div></div>
        <div style="font-size:13px;font-weight:700;color:#d0bcff" id="wtsExpPct">0%</div>
      </div>`;
      ov.appendChild(expModal);
      const fill = expModal.querySelector("#wtsExpFill");
      const pctEl = expModal.querySelector("#wtsExpPct");

      try {
        const tot = getTotalDuration();
        const stream = canvas.captureStream(30);
        const aCtx = new (window.AudioContext || window.webkitAudioContext)();
        const dest = aCtx.createMediaStreamDestination();
        let stopBeat = null;
        let bgAud = null;

        if (state.beatStyle && state.beatStyle !== "none") {
          stopBeat = createSynthBeatPlayer(aCtx, dest, state.beatStyle, tot);
        }
        if (state.bgAudioUrl) {
          bgAud = new Audio(state.bgAudioUrl);
          bgAud.crossOrigin = "anonymous";
          const srcNode = aCtx.createMediaElementSource(bgAud);
          const g = aCtx.createGain();
          g.gain.value = state.bgAudioVol;
          srcNode.connect(g); g.connect(dest);
          bgAud.play().catch(() => {});
        }
        // Connect audio tracks if any synth/bg audio is present
        if ((state.beatStyle && state.beatStyle !== "none") || state.bgAudioUrl) {
          dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
        }

        const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
          ? "video/webm;codecs=vp9,opus"
          : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
            ? "video/webm;codecs=vp8,opus"
            : "video/webm";
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3500000 });
        const chunks = [];
        rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        const doneP = new Promise(res => { rec.onstop = res; });

        rec.start(200);
        state.playing = true;
        state.currentTime = 0;
        const startPerf = performance.now();

        await new Promise(resolve => {
          const step = now => {
            const elapsed = (now - startPerf) / 1000;
            state.currentTime = Math.min(tot, elapsed);
            renderFrame(state.currentTime);
            const p = Math.min(100, Math.round((state.currentTime / tot) * 100));
            fill.style.width = p + "%";
            pctEl.textContent = p + "%";
            if (elapsed >= tot) { resolve(); return; }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });

        state.playing = false;
        if (stopBeat) stopBeat();
        if (bgAud) try { bgAud.pause(); } catch {}
        rec.stop();
        await doneP;
        try { await aCtx.close(); } catch {}

        const blob = new Blob(chunks, { type: "video/webm" });
        const fname = state.templateName ? `webtok-${state.templateName}.webm` : "webtok-studio-edit.webm";
        const outFile = new File([blob], fname, { type: "video/webm" });
        cleanup();
        if (onExport) onExport({ file: outFile, mediaType: "video", orientation: state.aspect, templateName: state.templateName });
      } catch (err) {
        state.exporting = false;
        expModal.remove();
        if (window.wtAlert) wtAlert({ title: "Export failed", message: err?.message || "Could not export video." });
      }
    }

    function cleanup() {
      stopPlayback();
      if (previewAudioCtx) { try { previewAudioCtx.close(); } catch {} }
      ov.remove();
    }

    /* ---------- Wire Studio Controls ---------- */
    ov.querySelector("#wtsClose").onclick = cleanup;
    ov.querySelector("#wtsPlay").onclick = () => state.playing ? stopPlayback() : startPlayback();
    ov.querySelector("#wtsExport").onclick = exportProject;
    ov.querySelectorAll("[data-asp]").forEach(b => b.onclick = () => {
      state.aspect = b.dataset.asp;
      ov.querySelectorAll("[data-asp]").forEach(x => x.classList.toggle("on", x === b));
      renderFrame(state.currentTime);
    });
    ov.querySelectorAll(".wts-tab").forEach(b => b.onclick = () => {
      state.activeTab = b.dataset.tab;
      renderPane();
    });
    scrub.oninput = () => {
      stopPlayback();
      state.currentTime = (Number(scrub.value) / 1000) * getTotalDuration();
      renderFrame(state.currentTime);
      updateScrubUI();
    };
    ov.querySelector("#wtsAddMedia").onchange = async e => {
      const files = [...(e.target.files || [])];
      for (const f of files) {
        try {
          const clip = await loadMediaClip(f);
          state.clips.push(clip);
          if (!state.selectedClipId) state.selectedClipId = clip.id;
        } catch {}
      }
      e.target.value = "";
      renderAll();
    };

    // Load initial files if passed in
    for (const f of initialFiles) {
      try {
        const clip = await loadMediaClip(f);
        if (singlePhotoMode && clip.type === "image") clip.transition = "none";
        state.clips.push(clip);
      } catch {}
    }
    if (state.clips.length) {
      state.selectedClipId = state.clips[0].id;
      const first = state.clips[0];
      if (first.width > first.height * 1.15) state.aspect = "landscape";
      else if (Math.abs(first.width - first.height) <= first.width * 0.15) state.aspect = "square";
      else state.aspect = "portrait";
      ov.querySelectorAll("[data-asp]").forEach(x => x.classList.toggle("on", x.dataset.asp === state.aspect));
    }

    renderAll();
    if (initialTemplate && state.clips.length) {
      applyTemplate(initialTemplate);
    }
  };
})();
