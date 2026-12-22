const buckets = new Map();

/**
 * Lightweight in-memory sliding-window rate limiter for sensitive endpoints.
 */
function createRateLimiter({ windowMs = 60_000, max = 30, keyFn, message = "Too many requests. Please try again shortly." } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    const key =
      (typeof keyFn === "function" ? keyFn(req) : null) ||
      `${req.userId || req.ip || "anon"}:${req.baseUrl}:${req.route?.path || req.path}`;
    const entry = buckets.get(key) || [];
    const recent = entry.filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({
        success: false,
        message,
        retryAfterSeconds: Math.ceil((windowMs - (now - recent[0])) / 1000),
      });
    }
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > 5000) {
      for (const [k, arr] of buckets.entries()) {
        if (!arr.length || now - arr[arr.length - 1] >= windowMs) {
          buckets.delete(k);
        }
      }
    }
    return next();
  };
}

module.exports = { createRateLimiter };
