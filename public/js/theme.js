/* Material You theme + wallpaper + security alerts + Capri Pet, Gravity, Spin Shapes & Layout Prefs loader */
function hexToHsl(hex) {
  let r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b);
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min, l = (max+min)/2;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [Math.round(h*360), Math.round(s*100)];
}
function applyTheme(t) {
  if (!t) { try { t = JSON.parse(localStorage.getItem("wt_theme") || "{}"); } catch { t = {}; } }
  const root = document.documentElement;
  const sysDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = t.mode === "dark" ? true : t.mode === "light" ? false : sysDark;
  root.dataset.theme = isDark ? "dark" : "light";
  if (t.color || t.mode) {
    const [h, s] = hexToHsl(t.color || "#6750a4");
    const sat = Math.min(Math.max(s, 22), 58);
    const set = (k, v) => root.style.setProperty(k, v);
    if (isDark) {
      set("--bg", `hsl(${h}, ${Math.round(sat*0.35)}%, 7%)`);
      set("--surface", `hsl(${h}, ${Math.round(sat*0.4)}%, 13%)`);
      set("--card", `hsl(${h}, ${Math.round(sat*0.4)}%, 17%)`);
      set("--primary", `hsl(${h}, ${Math.min(sat+18,80)}%, 80%)`);
      set("--on-primary", `hsl(${h}, ${sat}%, 20%)`);
      set("--text", `hsl(${h}, 24%, 90%)`);
      set("--muted", `hsl(${h}, 18%, 76%)`);
      set("--accent", `hsl(${(h+45)%360}, 40%, 30%)`);
      set("--md-sys-color-primary", `hsl(${h}, ${Math.min(sat+18,80)}%, 80%)`);
      set("--md-sys-color-on-primary", `hsl(${h}, ${sat}%, 20%)`);
      set("--md-sys-color-primary-container", `hsl(${h}, ${Math.round(sat*0.85)}%, 30%)`);
      set("--md-sys-color-on-primary-container", `hsl(${h}, 90%, 90%)`);
      set("--md-sys-color-secondary-container", `hsl(${h}, ${Math.round(sat*0.45)}%, 26%)`);
      set("--md-sys-color-on-secondary-container", `hsl(${h}, 60%, 90%)`);
      set("--md-sys-color-tertiary-container", `hsl(${(h+45)%360}, 40%, 30%)`);
      set("--md-sys-color-on-tertiary-container", `hsl(${(h+45)%360}, 85%, 90%)`);
      set("--md-sys-color-surface", `hsl(${h}, ${Math.round(sat*0.35)}%, 7%)`);
      set("--md-sys-color-surface-container-lowest", `hsl(${h}, ${Math.round(sat*0.35)}%, 5%)`);
      set("--md-sys-color-surface-container-low", `hsl(${h}, ${Math.round(sat*0.38)}%, 10%)`);
      set("--md-sys-color-surface-container", `hsl(${h}, ${Math.round(sat*0.4)}%, 13%)`);
      set("--md-sys-color-surface-container-high", `hsl(${h}, ${Math.round(sat*0.4)}%, 17%)`);
      set("--md-sys-color-surface-container-highest", `hsl(${h}, ${Math.round(sat*0.4)}%, 22%)`);
      set("--md-sys-color-on-surface", `hsl(${h}, 24%, 90%)`);
      set("--md-sys-color-on-surface-variant", `hsl(${h}, 18%, 76%)`);
      set("--md-sys-color-outline", `hsl(${h}, 14%, 58%)`);
      set("--md-sys-color-outline-variant", `hsl(${h}, 18%, 28%)`);
    } else {
      set("--bg", `hsl(${h}, ${Math.round(sat*0.5)}%, 98%)`);
      set("--surface", `hsl(${h}, ${Math.round(sat*0.55)}%, 94%)`);
      set("--card", `hsl(${h}, ${Math.round(sat*0.55)}%, 92%)`);
      set("--primary", `hsl(${h}, ${sat}%, 40%)`);
      set("--on-primary", "#ffffff");
      set("--text", `hsl(${h}, 28%, 12%)`);
      set("--muted", `hsl(${h}, 16%, 32%)`);
      set("--accent", `hsl(${(h+45)%360}, 85%, 88%)`);
      set("--md-sys-color-primary", `hsl(${h}, ${sat}%, 40%)`);
      set("--md-sys-color-on-primary", "#ffffff");
      set("--md-sys-color-primary-container", `hsl(${h}, 90%, 90%)`);
      set("--md-sys-color-on-primary-container", `hsl(${h}, 85%, 18%)`);
      set("--md-sys-color-secondary-container", `hsl(${h}, ${Math.round(sat*0.6)}%, 90%)`);
      set("--md-sys-color-on-secondary-container", `hsl(${h}, 45%, 16%)`);
      set("--md-sys-color-tertiary-container", `hsl(${(h+45)%360}, 85%, 88%)`);
      set("--md-sys-color-on-tertiary-container", `hsl(${(h+45)%360}, 65%, 18%)`);
      set("--md-sys-color-surface", `hsl(${h}, ${Math.round(sat*0.5)}%, 98%)`);
      set("--md-sys-color-surface-container-lowest", "#ffffff");
      set("--md-sys-color-surface-container-low", `hsl(${h}, ${Math.round(sat*0.55)}%, 96%)`);
      set("--md-sys-color-surface-container", `hsl(${h}, ${Math.round(sat*0.55)}%, 94%)`);
      set("--md-sys-color-surface-container-high", `hsl(${h}, ${Math.round(sat*0.55)}%, 92%)`);
      set("--md-sys-color-surface-container-highest", `hsl(${h}, ${Math.round(sat*0.52)}%, 89%)`);
      set("--md-sys-color-on-surface", `hsl(${h}, 28%, 12%)`);
      set("--md-sys-color-on-surface-variant", `hsl(${h}, 16%, 32%)`);
      set("--md-sys-color-outline", `hsl(${h}, 12%, 48%)`);
      set("--md-sys-color-outline-variant", `hsl(${h}, 20%, 80%)`);
    }
  }
  const wp = document.getElementById("wp-layer");
  if (wp) {
    if (t.wallpaper) {
      document.body.classList.add("has-wp");
      wp.style.backgroundImage = t.wallpaper.startsWith("url(") || t.wallpaper.includes("gradient") ? t.wallpaper : `url(${t.wallpaper})`;
    } else {
      document.body.classList.remove("has-wp");
      wp.style.backgroundImage = "";
    }
  }
  if (window.wtApplySpinShapes) window.wtApplySpinShapes(!!t.spinShapes);
  if (window.wtApplyLayoutPrefs) window.wtApplyLayoutPrefs(t);
}
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme());
applyTheme();

function loadSubScript(src, onload) {
  if (document.querySelector(`script[src="${src}"]`)) { if (onload) onload(); return; }
  const s = document.createElement("script");
  s.src = src;
  if (onload) s.onload = onload;
  document.head.appendChild(s);
}
if (!window.wtConfirm) loadSubScript("/js/m3-dialogs.js");
if (["scroll", "home"].includes(document.body.dataset.page || "")) loadSubScript("/js/feed-extras.js");
loadSubScript("/js/capri-pet.js");
loadSubScript("/js/gravity-mode.js");
loadSubScript("/js/spin-shapes.js", () => applyTheme());
loadSubScript("/js/layout-prefs.js", () => applyTheme());
if ((document.body.dataset.page || "") === "landing") loadSubScript("/js/secret-settings.js");

/* ---------- Theme sync + New-device Security Alert ---------- */
(async () => {
  try {
    if (typeof sb === "undefined" || !sb) return;
    const { data } = await sb.auth.getSession();
    const sess = data?.session;
    if (!sess) return;
    const { data: row } = await sb.from("profiles").select("theme").eq("id", sess.user.id).maybeSingle();
    if (row?.theme && Object.keys(row.theme).length) {
      try { localStorage.setItem("wt_theme", JSON.stringify(row.theme)); } catch {}
      applyTheme(row.theme);
    }
    fetch("/api/security/login-check", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + sess.access_token },
      body: JSON.stringify({ ua: navigator.userAgent.slice(0, 120) })
    }).then(r => r.json()).then(j => {
      if (j?.data?.isNewDevice && window.wtAlert) {
        wtAlert({ title: "New login detected", message: "Your account was just signed in from a new device or browser. If this wasn't you, change your password in Theme & settings.", icon: "security" });
      }
    }).catch(() => {});
  } catch {}
})();

/* ---------- Accessible Arrow-Key & PageUp/PageDown Scrolling ---------- */
if (!window.wtArrowScrollInit) {
  window.wtArrowScrollInit = true;
  const isScrollable = el => {
    if (!el || el === document || el === window) return false;
    const st = getComputedStyle(el);
    return /(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 2;
  };
  document.addEventListener("keydown", e => {
    if (!["ArrowDown", "ArrowUp", "PageDown", "PageUp"].includes(e.key)) return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const ae = document.activeElement;
    if (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return;
    const dir = (e.key === "ArrowDown" || e.key === "PageDown") ? 1 : -1;
    const openDlg = [...document.querySelectorAll("dialog[open]")].pop();
    let target = null;
    if (openDlg) {
      target = [...openDlg.querySelectorAll("*")].find(isScrollable) || (isScrollable(openDlg) ? openDlg : null);
    } else {
      let cur = ae;
      while (cur && cur !== document.body) {
        if (isScrollable(cur)) { target = cur; break; }
        cur = cur.parentElement;
      }
      if (!target) {
        const feed = document.getElementById("feed");
        if (feed && isScrollable(feed)) return; // feed has its own snap scrolling
        const candidates = ["#msgs", "#fl", ".up-body", "#sb", "main", "#app"]
          .map(sel => document.querySelector(sel))
          .filter(isScrollable);
        target = candidates[0] || (document.scrollingElement && document.scrollingElement.scrollHeight > window.innerHeight + 2 ? document.scrollingElement : null);
      }
    }
    if (!target) return;
    const step = (e.key === "PageDown" || e.key === "PageUp")
      ? Math.max(180, Math.round(target.clientHeight * 0.8))
      : 120;
    target.scrollBy({ top: dir * step, behavior: "smooth" });
    e.preventDefault();
  });
}