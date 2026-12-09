/* Authenticated Developer Dashboard API (/api/dev-panel/*): Logs, Events, Metrics, Compute Specs, Editable .env Environment, Restart, & Shell */
const os = require("os");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { exec } = require("child_process");

const DEFAULT_PANEL_HASH = "34a470ddebcb1ea7a1cdc07d4b923babaea4687adefd74b672b2cd2fd76ec12d";

module.exports = function mountDevPanel({ app, run, wrap, nowIso }) {
  const logs = [];
  const events = [];
  let reqCount = 0;
  let errCount = 0;
  const startedAt = new Date().toISOString();
  const envFilePath = path.join(process.cwd(), ".env");

  function pushLog(level, msg) {
    const clean = String(msg || "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").slice(0, 320);
    if (!clean) return;
    logs.push({ ts: new Date().toISOString(), level, msg: clean });
    if (logs.length > 250) logs.shift();
  }

  function pushEvent(type, detail) {
    events.unshift({ ts: new Date().toISOString(), type, detail: String(detail || "").slice(0, 300) });
    if (events.length > 100) events.pop();
  }

  pushEvent("server_start", `WebTok Node ${process.version} started on ${os.hostname()}`);

  if (!console._wtDevPanelHooked) {
    console._wtDevPanelHooked = true;
    for (const [lvl, fnName] of [["info", "log"], ["warn", "warn"], ["error", "error"]]) {
      const orig = console[fnName].bind(console);
      console[fnName] = (...args) => {
        try {
          const text = args.map(a => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
          pushLog(lvl, text);
        } catch {}
        return orig(...args);
      };
    }
  }

  app.use((req, res, next) => {
    if (!req.path.startsWith("/api/dev-panel")) {
      reqCount++;
      res.on("finish", () => {
        if (res.statusCode >= 500) errCount++;
      });
    }
    next();
  });

  /* ---------- .env File Parser & Writer ---------- */
  function readDotEnvMap() {
    const map = new Map();
    if (!fs.existsSync(envFilePath)) return map;
    const raw = fs.readFileSync(envFilePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      let v = trimmed.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) map.set(k, v);
    }
    return map;
  }

  function formatEnvLine(key, val) {
    const s = String(val ?? "").replace(/\r?\n/g, "\\n");
    const needsQuotes = /[\s#"']/.test(s);
    return needsQuotes ? `${key}="${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : `${key}=${s}`;
  }

  function writeDotEnvKey(key, value) {
    let lines = [];
    if (fs.existsSync(envFilePath)) {
      lines = fs.readFileSync(envFilePath, "utf8").split(/\r?\n/);
    }
    let replaced = false;
    const keyRe = new RegExp(`^\\s*${key}\\s*=`);
    const nextLines = lines.map(line => {
      if (!replaced && keyRe.test(line)) {
        replaced = true;
        return formatEnvLine(key, value);
      }
      return line;
    });
    if (!replaced) {
      if (nextLines.length && nextLines[nextLines.length - 1].trim() !== "") {
        // append cleanly
      }
      nextLines.push(formatEnvLine(key, value));
    }
    fs.writeFileSync(envFilePath, nextLines.join("\n").replace(/\n+$/, "\n"), "utf8");
    process.env[key] = String(value ?? "");
  }

  function deleteDotEnvKey(key) {
    if (fs.existsSync(envFilePath)) {
      const lines = fs.readFileSync(envFilePath, "utf8").split(/\r?\n/);
      const keyRe = new RegExp(`^\\s*${key}\\s*=`);
      const kept = lines.filter(line => !keyRe.test(line));
      fs.writeFileSync(envFilePath, kept.join("\n").replace(/\n+$/, "\n"), "utf8");
    }
    delete process.env[key];
  }

  function timingSafeEq(a, b) {
    const ba = Buffer.from(String(a || ""), "utf8");
    const bb = Buffer.from(String(b || ""), "utf8");
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  }

  function setCors(res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Cache-Control", "no-store");
  }

  function authPanel(req, res, next) {
    setCors(res);
    if (req.method === "OPTIONS") return res.status(204).end();
    const expectedHash = (process.env.PANEL_ACCESS_HASH || DEFAULT_PANEL_HASH).trim();
    const got = String(req.headers.authorization || "");
    if (!timingSafeEq(got, "Bearer " + expectedHash)) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }
    next();
  }

  app.options("/api/dev-panel/*", authPanel);
  app.use("/api/dev-panel", authPanel);

  // 1. Logs
  app.get("/api/dev-panel/logs", (_req, res) => {
    res.json({ ok: true, logs: logs.slice(-200) });
  });

  // 2. Events
  app.get("/api/dev-panel/events", wrap(async () => {
    let adminRows = [];
    try {
      adminRows = await run(`
        SELECT l.action, l.detail, l.created_at, p.username
        FROM admin_log l LEFT JOIN profiles p ON p.id = l.admin_id
        ORDER BY l.created_at DESC LIMIT 30`);
    } catch {}
    const merged = [
      ...events,
      ...adminRows.map(r => ({
        ts: r.created_at,
        type: r.action || "admin",
        detail: `${r.detail || ""}${r.username ? ` (by @${r.username})` : ""}`
      }))
    ].sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || ""))).slice(0, 60);
    return { ok: true, events: merged };
  }));

  // 3. Metrics
  app.get("/api/dev-panel/metrics", wrap(async () => {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const load = os.loadavg();
    let counts = { users: 0, videos: 0, comments: 0, messages: 0 };
    try {
      const [u, v, c, m] = await Promise.all([
        run("SELECT COUNT(*) n FROM users WHERE role != 'system'"),
        run("SELECT COUNT(*) n FROM videos"),
        run("SELECT COUNT(*) n FROM comments"),
        run("SELECT COUNT(*) n FROM messages")
      ]);
      counts = {
        users: Number(u[0]?.n || 0),
        videos: Number(v[0]?.n || 0),
        comments: Number(c[0]?.n || 0),
        messages: Number(m[0]?.n || 0)
      };
    } catch {}
    return {
      ok: true,
      startedAt,
      uptimeSec: Math.round(process.uptime()),
      sysUptimeSec: Math.round(os.uptime()),
      reqCount,
      errCount,
      loadAvg: load.map(n => Number(n.toFixed(2))),
      rssMb: Math.round(mem.rss / 1048576),
      heapUsedMb: Math.round(mem.heapUsed / 1048576),
      sysUsedMb: Math.round(usedMem / 1048576),
      sysTotalMb: Math.round(totalMem / 1048576),
      sysMemPct: Math.round((usedMem / totalMem) * 100),
      counts
    };
  }));

  // 4. Compute / Hardware Specs
  app.get("/api/dev-panel/compute", (_req, res) => {
    const cpus = os.cpus() || [];
    exec("df -h / | tail -n 1", { timeout: 3000 }, (_err, stdout) => {
      const diskParts = String(stdout || "").trim().split(/\s+/);
      const disk = diskParts.length >= 5
        ? { size: diskParts[1], used: diskParts[2], avail: diskParts[3], pct: diskParts[4] }
        : null;
      res.json({
        ok: true,
        hostname: os.hostname(),
        platform: os.platform(),
        release: os.release(),
        arch: os.arch(),
        nodeVersion: process.version,
        cpuModel: cpus[0]?.model || "Unknown CPU",
        cpuCores: cpus.length,
        totalRamGb: Number((os.totalmem() / 1073741824).toFixed(2)),
        freeRamGb: Number((os.freemem() / 1073741824).toFixed(2)),
        cwd: process.cwd(),
        disk
      });
    });
  });

  // 5. Editable Environment Variables (.env + system)
  app.get("/api/dev-panel/env", (_req, res) => {
    const SENSITIVE_RE = /(SECRET|TOKEN|KEY|PASS|AUTH|CREDENTIAL|PRIVATE)/i;
    const dotEnv = readDotEnvMap();
    const allKeys = [...new Set([...dotEnv.keys(), ...Object.keys(process.env)])].sort();
    const vars = allKeys.map(k => {
      const inDotEnv = dotEnv.has(k);
      const raw = String(inDotEnv ? dotEnv.get(k) : (process.env[k] || ""));
      const isSecret = SENSITIVE_RE.test(k);
      const preview = isSecret
        ? (raw.length > 6 ? raw.slice(0, 3) + "••••••••" + raw.slice(-3) : "••••••••")
        : raw.slice(0, 140);
      return { key: k, value: preview, secret: isSecret, editable: inDotEnv, source: inDotEnv ? ".env" : "system", length: raw.length };
    });
    res.json({ ok: true, count: vars.length, envFile: envFilePath, vars });
  });

  app.post("/api/dev-panel/env/reveal", (req, res) => {
    const key = String(req.body?.key || "").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,80}$/.test(key)) return res.status(400).json({ ok: false, error: "Invalid variable name" });
    const dotEnv = readDotEnvMap();
    const val = dotEnv.has(key) ? dotEnv.get(key) : (process.env[key] ?? "");
    res.json({ ok: true, key, value: String(val) });
  });

  app.post("/api/dev-panel/env/set", (req, res) => {
    const key = String(req.body?.key || "").trim();
    const value = String(req.body?.value ?? "");
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,80}$/.test(key)) {
      return res.status(400).json({ ok: false, error: "Variable name must use letters, numbers, and underscores only." });
    }
    try {
      writeDotEnvKey(key, value);
      pushEvent("env_set", `Updated .env variable ${key}`);
      res.json({ ok: true, key });
    } catch (e) {
      res.status(500).json({ ok: false, error: e?.message || "Could not write .env" });
    }
  });

  app.post("/api/dev-panel/env/delete", (req, res) => {
    const key = String(req.body?.key || "").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,80}$/.test(key)) {
      return res.status(400).json({ ok: false, error: "Invalid variable name" });
    }
    try {
      deleteDotEnvKey(key);
      pushEvent("env_delete", `Removed .env variable ${key}`);
      res.json({ ok: true, key });
    } catch (e) {
      res.status(500).json({ ok: false, error: e?.message || "Could not update .env" });
    }
  });

  app.post("/api/dev-panel/restart", (_req, res) => {
    pushEvent("server_restart", "Manual restart triggered from Developer Dashboard");
    res.json({ ok: true, message: "Restarting WebTok server..." });
    setTimeout(() => process.exit(0), 300);
  });

  // 6. Interactive Shell
  app.post("/api/dev-panel/shell", (req, res) => {
    const cmd = String(req.body?.cmd || "").trim();
    if (!cmd) return res.status(400).json({ ok: false, error: "Empty command" });
    if (cmd.length > 500) return res.status(400).json({ ok: false, error: "Command too long" });
    pushEvent("shell_cmd", cmd);
    exec(cmd, { cwd: process.cwd(), timeout: 15000, maxBuffer: 256 * 1024 }, (err, stdout, stderr) => {
      res.json({
        ok: true,
        cmd,
        cwd: process.cwd(),
        exitCode: err && typeof err.code === "number" ? err.code : (err ? 1 : 0),
        stdout: String(stdout || "").slice(0, 20000),
        stderr: String(stderr || (err && !stdout ? err.message : "")).slice(0, 8000)
      });
    });
  });
};
