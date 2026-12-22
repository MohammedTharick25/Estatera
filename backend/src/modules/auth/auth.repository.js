const User = require("../../../models/User");

// Callers must pass a plain string: never hand a request-body value straight to a query,
// or `{ "$ne": null }` style operator injection becomes possible.
exports.findByEmail = (email) => User.findOne({ email: String(email) });
exports.create = (data) => new User(data).save();
exports.findForPasswordReset = (email) => User.findOne({ email: String(email).toLowerCase() });
exports.findById = (id) => User.findById(id);
exports.findSessions = (id) => User.findById(id).select("sessions");
exports.updateById = (id, set) => User.findByIdAndUpdate(id, { $set: set });

/**
 * Atomically reserves one OTP guess. Resolves to the pre-increment document, or null when the
 * attempt budget is spent. Atomic so parallel requests cannot exceed the limit.
 * `$not: { $gte }` also matches documents created before the counter existed.
 */
exports.reserveOtpAttempt = (id, max) =>
  User.findOneAndUpdate(
    { _id: id, passwordResetOtpHash: { $ne: null }, passwordResetAttempts: { $not: { $gte: max } } },
    { $inc: { passwordResetAttempts: 1 } },
    { returnDocument: "before" },
  );
exports.clearOtp = (id) =>
  User.findByIdAndUpdate(id, { $set: { passwordResetOtpHash: null, passwordResetOtpExpires: null, passwordResetSessionId: null, passwordResetAttempts: 0 } });
