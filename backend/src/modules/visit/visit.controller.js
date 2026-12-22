const service = require("./visit.service");
const notifications = require("../notification/notification.service");
const fail = (res, err) => (err?.status && err.status < 500
  ? res.status(err.status).json({ error: err.message })
  : (console.error("Visit request failed:", err?.message), res.status(err?.name === "ValidationError" || err?.name === "CastError" ? 400 : 500).json({ error: err?.name === "ValidationError" || err?.name === "CastError" ? "Please check the details you entered." : "Unable to process the visit request." })));
exports.create = async (req, res) => { try { const visit = await service.create(req.body, req.auth); req.app.get("io").to("admins").emit("admin_notification", { message: `New visit request from ${visit.name}`, type: "new_visit", visitId: visit._id }); res.status(201).json(visit); } catch (err) { fail(res, err); } };
exports.updateStatus = async (req, res) => {
  try {
    const visit = await service.updateStatus(req.params.id, req.body);
    if (!visit) return res.status(404).json({ error: "Visit not found." });
    if (req.body.notifyUser !== false) {
      const appointment = visit.scheduledFor ? new Date(visit.scheduledFor).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : null;
      const messages = {
        pending: { title: "Visit request is pending", message: "Your visit request is being reviewed by our team." },
        scheduled: { title: "Visit scheduled", message: appointment ? `Your property visit is scheduled for ${appointment}.` : "Your property visit has been scheduled." },
        visited: { title: "Visit completed", message: "Your property visit has been marked as completed. We hope it was a valuable experience." },
        cancelled: { title: "Visit cancelled", message: "Your property visit has been cancelled. Please contact us if you would like to arrange another time." },
        purchased: { title: "Welcome to your new property", message: "Congratulations — your property purchase has been confirmed." },
      };
      const update = messages[visit.status] || { title: "Visit status updated", message: `Your visit status is now ${visit.status}.` };
      await notifications.createAndEmit(req.app, {
        userId: visit.userId,
        type: visit.status === "purchased" ? "purchase_confirmed" : "visit",
        title: update.title,
        message: update.message,
        link: "/profile",
        eventAt: visit.status === "scheduled" ? visit.scheduledFor || null : null,
      });
    }
    res.json(visit);
  } catch (err) { fail(res, err); }
};
exports.getAdminVisits = async (_req, res) => { try { res.json(await service.getAdminVisits()); } catch (err) { fail(res, err); } };
exports.getUserVisits = async (req, res) => { try { res.json(await service.getUserVisits(req.params.userId)); } catch (err) { fail(res, err); } };
exports.saveFeedback = async (req, res) => { try { res.json(await service.saveFeedback(req.params.id, req.auth.id, req.body)); } catch (err) { fail(res, err); } };
