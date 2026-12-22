const repository = require("./visit.repository");
const Visit = require("../../../models/Visit");
const notifications = require("../notification/notification.service");
const Listing = require("../../../models/Listings");

const OBJECT_ID = /^[a-f\d]{24}$/i;
const VISIT_STATUSES = ["pending", "scheduled", "visited", "purchased", "cancelled"];
const httpError = (status, message) => Object.assign(new Error(message), { status });
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// `auth` is the verified identity from requireAuth. The visitor is *never* taken from the request body,
// otherwise any signed-in user could file visits (and trigger notifications) as someone else.
exports.create = async (body = {}, auth) => {
  if (!OBJECT_ID.test(String(body.propertyId))) throw httpError(400, "Select a valid property.");
  const available = await Listing.exists({ _id: body.propertyId, isArchived: { $ne: true }, lifecycle: { $nin: ["draft", "archived"] } });
  if (!available) throw httpError(404, "This property is no longer available.");
  return repository.create({
    propertyId: body.propertyId,
    userId: auth.id,
    name: text(body.name, 100),
    email: text(body.email, 254),
    phone: text(body.phone, 30),
    message: text(body.message, 1000),
  });
};

exports.updateStatus = (id, { status, scheduledFor, adminNote, assignedAgent } = {}) => {
  if (!VISIT_STATUSES.includes(status)) throw httpError(400, "Invalid visit status.");
  const update = { status };
  if (scheduledFor !== undefined) {
    const date = scheduledFor ? new Date(scheduledFor) : null;
    if (date && Number.isNaN(date.getTime())) throw httpError(400, "Invalid appointment date.");
    update.scheduledFor = date;
  }
  if (adminNote !== undefined) update.adminNote = text(adminNote, 1000);
  if (assignedAgent !== undefined) update.assignedAgent = text(assignedAgent, 80);
  if (status === "purchased") update.purchaseConfirmedAt = new Date();
  return repository.update(id, update);
};
exports.getAdminVisits = async () => { const visits = await repository.findAll(); const orphanIds = visits.filter((visit) => !visit.propertyId).map((visit) => visit._id); if (orphanIds.length) await repository.removeMany({ _id: { $in: orphanIds } }); return visits.filter((visit) => visit.propertyId); };
exports.getUserVisits = async (userId) => (await repository.findByUser(userId)).filter((visit) => visit.propertyId !== null);
exports.saveFeedback = async (id, userId, { rating, comment } = {}) => {
  const score = Number(rating);
  if (!Number.isInteger(score) || score < 1 || score > 5) throw httpError(400, "Choose a rating from 1 to 5.");
  const visit = await repository.saveFeedbackForOwner(id, userId, { rating: score, comment: text(comment, 1000), submittedAt: new Date() });
  if (!visit) throw httpError(404, "Feedback is only available once, after your completed visit.");
  return visit;
};
exports.sendUpcomingReminders = async (app) => {
  const now = new Date(); const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const visits = await Visit.find({ status: "scheduled", scheduledFor: { $gte: now, $lte: cutoff }, reminderSentAt: null }).populate("propertyId", "title");
  await Promise.all(visits.map(async (visit) => {
    await notifications.createAndEmit(app, { userId: visit.userId, type: "visit_reminder", title: "Visit reminder", message: `Your viewing for ${visit.propertyId?.title || "the property"} is within 24 hours.`, link: "/profile", eventAt: visit.scheduledFor });
    visit.reminderSentAt = new Date(); await visit.save();
  }));
};
