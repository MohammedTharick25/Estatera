const router = require("express").Router();
const controller = require("./auth.controller");
const { requireAuth } = require("../../middleware/auth");
const { limiters } = require("../../middleware/security");

// Public endpoints are rate limited per IP (and per email where it matters).
router.post("/signup", limiters.signup, controller.signup);
router.post("/login", limiters.login, controller.login);
router.post("/forgot-password", limiters.otpRequest, controller.requestPasswordReset);
router.post("/verify-reset-otp", limiters.otpVerify, controller.verifyPasswordResetOtp);
router.post("/reset-password", limiters.otpVerify, controller.resetPassword);

// Authenticated.
router.post("/change-password", requireAuth, controller.changePassword);
router.get("/sessions", requireAuth, controller.listSessions);
router.delete("/sessions/:sessionId", requireAuth, controller.revokeSession);
router.post("/sessions/revoke-others", requireAuth, controller.revokeOtherSessions);

module.exports = router;
