/* Zero-dependency bandwidth & HTML size optimizer for Web Tok (Render free-tier friendly):
   1. Minifies HTML pages in memory, caches strong ETags + pre-compressed br/gzip buffers, and serves 304 Not Modified.
   2. Sets long-term Cache-Control headers on fonts (1 yr), images/stickers (30 d), and JS/CSS (1 hr + SWR).
   3. Disables pretty JSON spacing and caches lightweight public catalog APIs briefly. */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

const htmlCache = new Map(); // filePath -> { mtimeMs, etag, raw, br, gz }

function minifyCss(css) {
  return String(css || "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>~+])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
}

function minifyHtml(html) {
  const blocks = [];
  // Preserve <script>, <pre>, and <textarea> verbatim; minify <style> safely
  let out = String(html || "")
    .replace(/<(script|pre|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi, m => {
      const idx = blocks.push(m) - 1;
      return `\u0000BLK${idx}\u0000`;
    })
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open, body, close) => {
      const idx = blocks.push(open + minifyCss(body) + close) - 1;
      return `\u0000BLK${idx}\u0000`;
    })
    // Strip HTML comments (keep conditional comments if any)
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
    // Collapse whitespace between tags and trim lines
    .replace(/>\s+</g, "><")
    .replace(/\n\s+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return out.replace(/\u0000BLK(\d+)\u0000/g, (_m, i) => blocks[Number(i)] || "");
}

function getMinifiedHtml(filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return null;
  }
  const hit = htmlCache.get(filePath);
  if (hit && hit.mtimeMs === stat.mtimeMs) return hit;

  const src = fs.readFileSync(filePath, "utf8");
  const min = minifyHtml(src);
  const raw = Buffer.from(min, "utf8");
  const etag = `"wt-${crypto.createHash("sha1").update(raw).digest("base64url").slice(0, 16)}"`;
  const gz = zlib.gzipSync(raw, { level: 6 });
  const br = typeof zlib.brotliCompressSync === "function"
    ? zlib.brotliCompressSync(raw, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
      })
    : null;

  const entry = { mtimeMs: stat.mtimeMs, etag, raw, br, gz };
  htmlCache.set(filePath, entry);
  return entry;
}

const FONT_RE = /\.(?:woff2|woff|ttf|otf)$/i;
const MEDIA_STATIC_RE = /\.(?:png|jpe?g|webp|gif|svg|ico|mp3|ogg|wav)$/i;
const ASSET_RE = /\.(?:js|css)$/i;

module.exports = function mountBandwidthOptimizer(app) {
  if (!app || app._wtBandwidthMounted) return;
  app._wtBandwidthMounted = true;

  // Compact JSON (no indentation) and hide X-Powered-By header
  app.set("json spaces", 0);
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    const p = req.path || "";

    // 1. Long-term browser caching for static assets so repeat visits use 0 bytes
    if (req.method === "GET" || req.method === "HEAD") {
      if (FONT_RE.test(p)) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      } else if (MEDIA_STATIC_RE.test(p) || p.startsWith("/stickers/") || p.startsWith("/images/")) {
        res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
      } else if (ASSET_RE.test(p) && p !== "/config.js") {
        res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
      } else if (p === "/api/stickers" || p === "/api/sounds" || p === "/api/shop/items") {
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      }
    }

    // 2. Intercept res.sendFile for HTML pages -> serve minified + pre-compressed + ETag/304
    const origSendFile = res.sendFile.bind(res);
    res.sendFile = function (filePath, options, callback) {
      let opts = options;
      let cb = callback;
      if (typeof opts === "function") {
        cb = opts;
        opts = undefined;
      }
      if (typeof filePath === "string" && /\.html$/i.test(filePath)) {
        const resolved = opts && opts.root ? path.resolve(opts.root, filePath) : path.resolve(filePath);
        const entry = getMinifiedHtml(resolved);
        if (entry) {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("ETag", entry.etag);
          res.setHeader("Vary", "Accept-Encoding");
          if (!res.getHeader("Cache-Control")) {
            res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=86400");
          }
          const inm = String(req.headers["if-none-match"] || "").trim();
          if (inm && (inm === entry.etag || inm === "W/" + entry.etag)) {
            res.status(304).end();
            if (typeof cb === "function") cb();
            return;
          }
          const ae = String(req.headers["accept-encoding"] || "");
          let payload = entry.raw;
          if (entry.br && /\bbr\b/i.test(ae)) {
            res.setHeader("Content-Encoding", "br");
            payload = entry.br;
          } else if (/\bgzip\b/i.test(ae)) {
            res.setHeader("Content-Encoding", "gzip");
            payload = entry.gz;
          }
          res.setHeader("Content-Length", String(payload.length));
          if (req.method === "HEAD") res.end();
          else res.end(payload);
          if (typeof cb === "function") cb();
          return;
        }
      }
      return origSendFile(filePath, options, callback);
    };

    next();
  });
};
