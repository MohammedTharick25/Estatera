const Visit = require("../../../models/Visit");
exports.create = (data) => new Visit(data).save();
exports.update = (id, update) => Visit.findByIdAndUpdate(id, update, { returnDocument: "after", runValidators: true });
exports.findAll = () => Visit.find().populate("propertyId", "title location").sort({ createdAt: -1 });
exports.removeMany = (query) => Visit.deleteMany(query);
exports.findByUser = (userId) => Visit.find({ userId }).populate({ path: "propertyId", select: "title location images" }).sort({ createdAt: -1 });
// Owner-scoped, state-gated, write-once: only the visitor can review, only after the visit, and only once.
exports.saveFeedbackForOwner = (id, userId, feedback) =>
  Visit.findOneAndUpdate(
    { _id: id, userId, status: { $in: ["visited", "purchased"] }, "feedback.rating": null },
    { $set: { feedback } },
    { returnDocument: "after", runValidators: true },
  );
