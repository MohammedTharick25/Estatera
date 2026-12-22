const multer = require("multer");
const { storage } = require("../../config/cloudinary");

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/quicktime"]);

const reject = (message) => Object.assign(new Error(message), { status: 400 });

/** Admin listing media: images + short videos, bounded in size and count. */
exports.listingUpload = multer({
  storage,
  limits: { fileSize: 60 * 1024 * 1024, files: 12, fields: 60 },
  fileFilter: (_req, file, cb) =>
    IMAGE_TYPES.has(file.mimetype) || VIDEO_TYPES.has(file.mimetype)
      ? cb(null, true)
      : cb(reject("Unsupported file type. Upload JPG, PNG, WebP, AVIF, MP4 or MOV.")),
});

/** Profile photos: a single small image. */
exports.avatarUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) =>
    IMAGE_TYPES.has(file.mimetype) ? cb(null, true) : cb(reject("Profile photos must be JPG, PNG, WebP or AVIF.")),
});
