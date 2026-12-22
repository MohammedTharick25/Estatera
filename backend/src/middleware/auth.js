const jwt = require("jsonwebtoken");
const User = require("../../models/User");

// Pin the algorithm so a forged `alg: none` / algorithm-confusion token can never verify.
const JWT_VERIFY_OPTIONS = { algorithms: ["HS256"] };
exports.JWT_SIGN_OPTIONS = { algorithm: "HS256", expiresIn: "1d" };

/**
 * Verifies a bearer token and returns the *authoritative* identity from the database.
 *   - rejects password-reset tokens (they carry `purpose`) so they cannot act as sessions
 *   - requires a live session, so logout / "sign out other devices" / blocking take effect at once
 *   - role and blocked state come from the DB, never from the (up to 24h old) token
 * Resolves to { auth } on success or { status, error } on failure.
 */
exports.authenticateToken = async (token) => {
  const invalid = { status: 401, error: "Your session is invalid or expired." };
  if (!token || typeof token !== "string") return { status: 401, error: "Authentication is required." };
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, JWT_VERIFY_OPTIONS);
    if (payload.purpose || !payload.id || !payload.sessionId) return invalid;
    const user = await User.findOne({ _id: payload.id, "sessions.sessionId": payload.sessionId })
      .select("role isBlocked name")
      .lean();
    if (!user) return { status: 401, error: "This session has ended. Please sign in again." };
    if (user.isBlocked) return { status: 403, error: "Your account has been suspended. Please contact the administrator for support." };
    return { auth: { id: String(user._id), role: user.role, name: user.name, sessionId: payload.sessionId } };
  } catch (_) {
    return invalid;
  }
};

exports.requireAuth = async (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  const result = await exports.authenticateToken(token);
  if (result.error) return res.status(result.status).json({ error: result.error });
  req.auth = result.auth;
  return next();
};

exports.requireAdmin = (req, res, next) => {
  if (req.auth?.role !== "admin") return res.status(403).json({ error: "Administrator access is required." });
  next();
};

exports.requireSelfOrAdmin = (getUserId) => (req, res, next) => {
  const requestedUserId = getUserId(req);
  if (req.auth?.role === "admin" || String(req.auth?.id) === String(requestedUserId)) return next();
  return res.status(403).json({ error: "You can only access your own account data." });
};
