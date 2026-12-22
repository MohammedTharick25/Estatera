const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const users = require("./auth.repository");
const { sendPasswordResetOtp } = require("../../../utils/emailService");
const { JWT_SIGN_OPTIONS } = require("../../middleware/auth");

const BCRYPT_ROUNDS = 12;
const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_RULES = "Password must be 8-72 characters and include uppercase, lowercase, and a number.";
const GENERIC_RESET_MESSAGE = "If an account exists for that email address, a verification code has been sent.";

const asString = (value) => (typeof value === "string" ? value : "");
const normalizeEmail = (value) => asString(value).trim().toLowerCase();
const isValidEmail = (email) => email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const safeEqualHex = (a, b) => {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
// bcrypt only reads the first 72 bytes, so longer passwords are rejected rather than silently truncated.
const validatePassword = (password) =>
  typeof password === "string" &&
  password.length >= 8 &&
  Buffer.byteLength(password) <= 72 &&
  /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password);

// Compared against when the account does not exist so response time does not reveal it.
let dummyHashPromise;
const getDummyHash = () => (dummyHashPromise ??= bcrypt.hash("estatera-timing-equaliser", BCRYPT_ROUNDS));

exports.signup = async ({ name, email, password } = {}) => {
  const cleanName = asString(name).trim();
  const cleanEmail = normalizeEmail(email);
  if (!cleanName || cleanName.length > 100) return { error: "Enter your name (100 characters or fewer).", status: 400 };
  if (!isValidEmail(cleanEmail)) return { error: "Enter a valid email address.", status: 400 };
  if (!validatePassword(password)) return { error: PASSWORD_RULES, status: 400 };
  const user = await users.create({ name: cleanName, email: cleanEmail, password: await bcrypt.hash(password, BCRYPT_ROUNDS) });
  return { user };
};

exports.login = async ({ email, password } = {}, device = {}) => {
  const invalid = { error: "Invalid email or password.", status: 401 };
  const cleanEmail = normalizeEmail(email);
  const user = isValidEmail(cleanEmail) ? await users.findByEmail(cleanEmail) : null;
  const passwordOk = typeof password === "string" && password.length > 0
    ? await bcrypt.compare(password, user?.password || (await getDummyHash()))
    : false;
  if (!user || !passwordOk) return invalid;
  // Only reveal "suspended" to someone who proved they know the password.
  if (user.isBlocked) return { error: "Your account has been suspended. Please contact the administrator for support.", status: 403 };

  const sessionId = crypto.randomBytes(24).toString("hex");
  user.sessions = [
    ...(user.sessions || []),
    {
      sessionId,
      userAgent: String(device.userAgent || "Unknown device").slice(0, 250),
      deviceLabel: String(device.deviceLabel || "").slice(0, 120),
      ip: String(device.ip || "").slice(0, 64),
      createdAt: new Date(),
      lastActiveAt: new Date(),
    },
  ].slice(-10);
  await user.save();
  return {
    token: jwt.sign({ id: user._id, role: user.role, name: user.name, sessionId }, process.env.JWT_SECRET, JWT_SIGN_OPTIONS),
    user: { name: user.name, role: user.role, id: user._id, _id: user._id, email: user.email, image: user.image, language: user.language || "en" },
  };
};

exports.requestPasswordReset = async (email) => {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) return { error: "Enter a valid email address.", status: 400 };
  const user = await users.findForPasswordReset(cleanEmail);
  // Same answer whether or not the account exists, is blocked, or is inside the cooldown window.
  if (!user || user.isBlocked) return { message: GENERIC_RESET_MESSAGE };
  const elapsed = user.passwordResetLastSentAt ? Date.now() - user.passwordResetLastSentAt.getTime() : OTP_COOLDOWN_MS;
  if (elapsed < OTP_COOLDOWN_MS) return { message: GENERIC_RESET_MESSAGE };

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.passwordResetOtpHash = sha256(otp);
  user.passwordResetOtpExpires = new Date(Date.now() + OTP_TTL_MS);
  user.passwordResetSessionId = null;
  user.passwordResetLastSentAt = new Date();
  user.passwordResetAttempts = 0;
  await user.save();
  await sendPasswordResetOtp(user, otp);
  return { message: GENERIC_RESET_MESSAGE };
};

exports.verifyPasswordResetOtp = async (email, otp) => {
  const failure = { error: "The verification code is incorrect or has expired.", status: 400 };
  const cleanEmail = normalizeEmail(email);
  const code = asString(otp).trim();
  if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(code)) return failure;

  const user = await users.findForPasswordReset(cleanEmail);
  if (!user || !user.passwordResetOtpHash || !user.passwordResetOtpExpires || user.passwordResetOtpExpires < new Date()) return failure;

  // Burn an attempt *before* comparing so a six-digit code cannot be brute-forced.
  const reserved = await users.reserveOtpAttempt(user._id, MAX_OTP_ATTEMPTS);
  if (!reserved) {
    await users.clearOtp(user._id);
    return { error: "Too many incorrect attempts. Please request a new code.", status: 429 };
  }
  if (!safeEqualHex(sha256(code), reserved.passwordResetOtpHash)) return failure;

  const sessionId = crypto.randomBytes(24).toString("hex");
  await users.updateById(user._id, { passwordResetSessionId: sessionId, passwordResetOtpHash: null, passwordResetOtpExpires: null, passwordResetAttempts: 0 });
  return { resetToken: jwt.sign({ id: user._id, purpose: "password-reset", sessionId }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: "10m" }) };
};

exports.resetPassword = async (resetToken, password, confirmPassword) => {
  if (password !== confirmPassword) return { error: "Passwords do not match.", status: 400 };
  if (!validatePassword(password)) return { error: PASSWORD_RULES, status: 400 };
  try {
    const payload = jwt.verify(asString(resetToken), process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (payload.purpose !== "password-reset") throw new Error("Invalid reset token");
    const user = await users.findById(payload.id);
    if (!user || !user.passwordResetSessionId || user.passwordResetSessionId !== payload.sessionId) return { error: "This password reset session is no longer valid.", status: 400 };
    user.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
    user.passwordResetOtpHash = null; user.passwordResetOtpExpires = null; user.passwordResetSessionId = null;
    user.passwordResetLastSentAt = null; user.passwordResetAttempts = 0;
    user.sessions = []; // a reset means the old credential may be compromised: sign out everywhere
    await user.save();
    return { message: "Your password has been reset successfully.", userId: user._id };
  } catch (_) { return { error: "This password reset session is invalid or expired.", status: 400 }; }
};

exports.changePassword = async (userId, currentPassword, password, confirmPassword, currentSessionId) => {
  if (typeof currentPassword !== "string" || !currentPassword) return { error: "Enter your current password.", status: 400 };
  if (password !== confirmPassword) return { error: "New passwords do not match.", status: 400 };
  if (!validatePassword(password)) return { error: PASSWORD_RULES, status: 400 };
  const user = await users.findById(userId);
  if (!user) return { error: "User not found.", status: 404 };
  if (!(await bcrypt.compare(currentPassword, user.password))) return { error: "Your current password is incorrect.", status: 400 };
  if (await bcrypt.compare(password, user.password)) return { error: "Choose a new password that is different from your current password.", status: 400 };
  user.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
  user.passwordResetOtpHash = null; user.passwordResetOtpExpires = null; user.passwordResetSessionId = null;
  user.passwordResetLastSentAt = null; user.passwordResetAttempts = 0;
  if (currentSessionId) user.sessions = user.sessions.filter((session) => session.sessionId === currentSessionId);
  await user.save();
  return { message: "Your password was changed successfully." };
};

exports.listSessions = async (userId) => {
  const user = await users.findSessions(userId);
  return (user?.sessions || []).sort((a, b) => new Date(b.lastActiveAt) - new Date(a.lastActiveAt));
};
exports.revokeSession = async (userId, sessionId, currentSessionId) => {
  if (sessionId === currentSessionId) return { error: "Use Sign out on this device to end the current session.", status: 400 };
  const user = await users.findById(userId); if (!user) return { error: "User not found.", status: 404 };
  const before = user.sessions.length; user.sessions = user.sessions.filter((session) => session.sessionId !== sessionId);
  if (before === user.sessions.length) return { error: "Session not found.", status: 404 };
  await user.save(); return { message: "Session signed out." };
};
exports.revokeOtherSessions = async (userId, currentSessionId) => {
  const user = await users.findById(userId); if (!user) return { error: "User not found.", status: 404 };
  user.sessions = user.sessions.filter((session) => session.sessionId === currentSessionId); await user.save();
  return { message: "All other sessions were signed out." };
};
