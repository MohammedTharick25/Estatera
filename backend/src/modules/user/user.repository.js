const User = require("../../../models/User");
exports.findById = (id) => User.findById(id);
exports.emailInUse = (email, id) => User.exists({ email, _id: { $ne: id } });
exports.findByIdAndUpdate = (id, data) => User.findByIdAndUpdate(id, data, { returnDocument: "after", runValidators: true });
// The admin list never needs credentials, live session ids or password-reset material.
exports.findAll = () => User.find().select("-password -sessions -passwordResetOtpHash -passwordResetOtpExpires -passwordResetSessionId -passwordResetLastSentAt -passwordResetAttempts").sort({ createdAt: -1 });
exports.findFavorites = (id) => User.findById(id).populate("favorites");
exports.deleteById = (id) => User.findByIdAndDelete(id);
