/**
 * Dependency-free hardening middleware.
 *
 * - securityHeaders: sane defaults for a JSON-only API (helmet-equivalent subset).
 * - rateLimit:       fixed-window limiter with optional per-key (e.g. IP + email) buckets.
 *
 * NOTE: the limiter store is in-memory. It resets on restart and is per-instance.
 * If you scale beyond one instance, pass a shared `store` (Redis) or swap in
 * `express-rate-limit`; the route wiring will not need to change.
 */

const securityHeaders = (req, res, next) => {
  res.removeHeader("X-Powered-By");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  // The API only ever returns JSON, so nothing should ever be rendered from it.
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (req.secure || req.headers["x-forwarded-proto"] === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
};

const normalizeKeyPart = (value) =>
  typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";

/** Key by client IP plus the (normalised) email in the body, so one attacker cannot
 *  lock out a victim across IPs and one IP cannot spray many accounts. */
const ipAndEmailKey = (req) => `${req.ip}|${normalizeKeyPart(req.body?.email)}`;

function rateLimit({
  windowMs = 15 * 60 * 1000,
  max = 100,
  keyGenerator = (req) => req.ip,
  message = "Too many requests. Please try again later.",
  store = new Map(),
} = {}) {
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) if (entry.resetAt <= now) store.delete(key);
  }, Math.min(windowMs, 60 * 1000));
  if (typeof sweep.unref === "function") sweep.unref(); // never keep the process alive

  const middleware = (req, res, next) => {
    const now = Date.now();
    const key = keyGenerator(req);
    let entry = store.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }
    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(Math.ceil((entry.resetAt - now) / 1000)));

    if (entry.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    return next();
  };
  middleware.reset = () => store.clear();
  middleware.stop = () => clearInterval(sweep);
  return middleware;
}

// Pre-configured limiters. Tuned for a small real-estate site: generous for humans, hostile to scripts.
const limiters = {
  global: rateLimit({ windowMs: 15 * 60 * 1000, max: 600 }),
  login: rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyGenerator: ipAndEmailKey, message: "Too many sign-in attempts. Please wait a few minutes and try again." }),
  signup: rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: "Too many sign-up attempts. Please try again later." }),
  otpRequest: rateLimit({ windowMs: 60 * 60 * 1000, max: 5, keyGenerator: ipAndEmailKey, message: "Too many code requests. Please try again later." }),
  otpVerify: rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyGenerator: ipAndEmailKey, message: "Too many verification attempts. Please request a new code." }),
  ai: rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: "AI search limit reached. Please try again shortly." }),
  publicWrite: rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: "Too many submissions. Please try again later." }),
  engagement: rateLimit({ windowMs: 15 * 60 * 1000, max: 120 }),
};

module.exports = { securityHeaders, rateLimit, ipAndEmailKey, limiters };
