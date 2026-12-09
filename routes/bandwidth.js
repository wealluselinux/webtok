/* Lightweight response settings for Web Tok — caching disabled for HTML/JS/CSS/API so updates apply immediately without force-reloading. */
module.exports = function mountBandwidthOptimizer(app) {
  if (!app || app._wtBandwidthMounted) return;
  app._wtBandwidthMounted = true;

  // Compact JSON (no indentation) and hide X-Powered-By header
  app.set("json spaces", 0);
  app.disable("x-powered-by");

  const STATIC_MEDIA_RE = /\.(?:woff2|woff|ttf|otf|png|jpe?g|webp|gif|svg|ico|mp3|ogg|wav)$/i;

  app.use((req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD") {
      const p = req.path || "";
      if (!STATIC_MEDIA_RE.test(p) && !p.startsWith("/api/media/")) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
      }
    }
    next();
  });
};
