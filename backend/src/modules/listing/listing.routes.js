const router = require("express").Router();
const controller = require("./listing.controller");
const { requireAuth, requireAdmin } = require("../../middleware/auth");
const { listingUpload } = require("../../middleware/upload");
const { limiters } = require("../../middleware/security");

const media = listingUpload.fields([{ name: "images", maxCount: 10 }, { name: "videos", maxCount: 2 }]);

router.post("/", requireAuth, requireAdmin, media, controller.create);
// These call a paid third-party LLM and are public, so they are the most abuse-prone routes in the API.
router.post("/ai-search", limiters.ai, controller.aiSearch);
router.post("/ai-compare", limiters.ai, controller.aiCompare);
router.get("/admin/inventory", requireAuth, requireAdmin, controller.findInventory);
router.patch("/:id/status", requireAuth, requireAdmin, controller.updateStatus);
router.get("/", controller.findAll);
router.get("/:id", controller.findById);
router.patch("/:id/lifecycle", requireAuth, requireAdmin, controller.setLifecycle);
router.patch("/:id/archive", requireAuth, requireAdmin, controller.setArchived);
router.patch("/:id", requireAuth, requireAdmin, media, controller.update);
router.patch("/:id/view", limiters.engagement, controller.incrementViews);
router.patch("/:id/like", requireAuth, limiters.engagement, controller.toggleLike);
router.delete("/:id", requireAuth, requireAdmin, controller.remove);

module.exports = router;
