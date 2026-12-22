const service = require("./auth.service");
const notifications = require("../notification/notification.service");

const deviceLabelOf = (body) => (typeof body?.deviceLabel === "string" ? body.deviceLabel.trim().slice(0, 120) : "");

exports.signup = async (req, res) => {
  try {
    const result = await service.signup(req.body);
    if (result.error) return res.status(result.status).json({ error: result.error });
    await notifications.createAndEmit(req.app, { userId: result.user._id, type: "account", title: "Welcome to Estatera", message: "Your private property account is ready.", link: "/profile" });
    return res.status(201).json({ message: "User created successfully" });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ error: "An account with this email address already exists." });
    console.error("Signup failed:", err.message);
    return res.status(500).json({ error: "Unable to create your account. Please try again." });
  }
};

exports.login = async (req, res) => {
  try {
    const deviceLabel = deviceLabelOf(req.body);
    const result = await service.login(req.body, { userAgent: req.get("user-agent"), ip: req.ip, deviceLabel });
    if (result.error) return res.status(result.status).json({ error: result.error });
    await notifications.createAndEmit(req.app, { userId: result.user.id, type: "security", title: "New sign-in", message: `Your account was signed in from ${deviceLabel || "a new device"}.`, link: "/profile" });
    return res.json(result);
  } catch (err) {
    console.error("Login failed:", err.message); // never echo internal error text to the client
    return res.status(500).json({ error: "Unable to sign in. Please try again." });
  }
};

exports.requestPasswordReset = async (req, res) => {
  try {
    const result = await service.requestPasswordReset(req.body?.email);
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result);
  } catch (err) {
    console.error("Password reset email failed:", err.response?.status, err.response?.data || err.message);
    return res.status(500).json({ error: "Unable to send a verification code. Please try again." });
  }
};

exports.verifyPasswordResetOtp = async (req, res) => {
  try {
    const result = await service.verifyPasswordResetOtp(req.body?.email, req.body?.otp);
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result);
  } catch (_) { return res.status(500).json({ error: "Unable to verify the code. Please try again." }); }
};

exports.resetPassword = async (req, res) => {
  try {
    const result = await service.resetPassword(req.body?.resetToken, req.body?.password, req.body?.confirmPassword);
    if (result.error) return res.status(result.status).json({ error: result.error });
    await notifications.createAndEmit(req.app, { userId: result.userId, type: "security", title: "Password reset completed", message: "Your password was reset successfully. If this was not you, contact support immediately.", link: "/login" });
    return res.json({ message: result.message });
  } catch (_) { return res.status(500).json({ error: "Unable to reset your password. Please try again." }); }
};

exports.changePassword = async (req, res) => {
  try {
    const result = await service.changePassword(req.auth.id, req.body?.currentPassword, req.body?.password, req.body?.confirmPassword, req.auth.sessionId);
    if (result.error) return res.status(result.status).json({ error: result.error });
    await notifications.createAndEmit(req.app, { userId: req.auth.id, type: "security", title: "Password changed", message: "Your account password was changed successfully.", link: "/profile" });
    return res.json(result);
  } catch (_) { return res.status(500).json({ error: "Unable to change password. Please try again." }); }
};

exports.listSessions = async (req, res) => {
  try { return res.json({ sessions: await service.listSessions(req.auth.id), currentSessionId: req.auth.sessionId || null }); }
  catch (_) { return res.status(500).json({ error: "Unable to load sessions." }); }
};

exports.revokeSession = async (req, res) => {
  try {
    const result = await service.revokeSession(req.auth.id, req.params.sessionId, req.auth.sessionId);
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result);
  } catch (_) { return res.status(500).json({ error: "Unable to sign out the session." }); }
};

exports.revokeOtherSessions = async (req, res) => {
  try {
    const result = await service.revokeOtherSessions(req.auth.id, req.auth.sessionId);
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result);
  } catch (_) { return res.status(500).json({ error: "Unable to sign out sessions." }); }
};
