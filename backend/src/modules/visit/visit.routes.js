const router = require("express").Router();
const controller = require("./visit.controller");
const { requireAuth, requireAdmin, requireSelfOrAdmin } = require("../../middleware/auth");
const { limiters } = require("../../middleware/security");

router.post("/", requireAuth, limiters.publicWrite, controller.create);
router.get("/admin", requireAuth, requireAdmin, controller.getAdminVisits);
router.get("/user/:userId", requireAuth, requireSelfOrAdmin((req) => req.params.userId), controller.getUserVisits);
router.patch("/:id/status", requireAuth, requireAdmin, controller.updateStatus);
router.patch("/:id/feedback", requireAuth, limiters.publicWrite, controller.saveFeedback);

module.exports = router;
