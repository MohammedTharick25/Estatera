const repository = require("./listing.repository");
const savedSearchAlerts = require("../savedSearch/savedSearchAlert.service");
const User = require("../../../models/User");
const { sendPropertyAlert } = require("../../../utils/emailService");
const notifications = require("../notification/notification.service");

const broadcastNewListing = (listing) => {
  User.find({ isBlocked: false })
    .then((users) => sendPropertyAlert(users, listing))
    .catch((err) => console.error("New-listing email broadcast failed:", err.response?.status, err.response?.data || err.message));
};
const notifyUsers = (app, users, data) => Promise.allSettled(users.map((user) => notifications.createAndEmit(app, { userId: user._id, ...data })));
const notifyNewListing = (app, listing) => User.find({ isBlocked: false }).then((users) => notifyUsers(app, users, { type: "new_listing", title: "New verified property", message: `${listing.title} has just been added to the Estatera collection.`, link: `/property/${listing._id}` })).catch((err) => console.error("New-listing notification failed:", err.message));
const notifyAvailabilityChange = (app, listing, lifecycle) => User.find({ isBlocked: false, favorites: listing._id }).then((users) => notifyUsers(app, users, { type: "property_update", title: "A saved property was updated", message: `${listing.title} is now ${lifecycle}.`, link: `/property/${listing._id}` })).catch((err) => console.error("Property-update notification failed:", err.message));

// Only these keys may be set from a request. Everything else (views, likes, status, isArchived, timestamps…)
// is server-controlled, so a crafted multipart body can no longer overwrite it.
const LISTING_FIELDS = ["title", "price", "location", "size", "bedrooms", "propertyType", "description", "amenities", "featured", "latitude", "longitude", "commission"];
const pick = (source = {}, keys) => Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));
const parseUrlList = (json) => {
  let list;
  try { list = JSON.parse(json); } catch (_) { throw Object.assign(new Error("Invalid media list."), { status: 400 }); }
  if (!Array.isArray(list)) throw Object.assign(new Error("Invalid media list."), { status: 400 });
  return list.filter((url) => typeof url === "string" && /^https:\/\//i.test(url));
};

exports.create = async (body, files, app) => {
  const lifecycle = ["draft", "published", "sold"].includes(body.lifecycle) ? body.lifecycle : "published";
  const listing = await repository.create({
    ...pick(body, LISTING_FIELDS),
    price: Number(body.price),
    bedrooms: body.bedrooms === undefined || body.bedrooms === "" ? null : Number(body.bedrooms),
    images: files?.images ? files.images.map((file) => file.path) : [],
    videos: files?.videos ? files.videos.map((file) => file.path) : [],
    commission: Number(body.commission || 0),
    latitude: Number(body.latitude),
    longitude: Number(body.longitude),
    amenities: Array.isArray(body.amenities) ? body.amenities : body.amenities ? [body.amenities] : [],
    lifecycle,
    status: lifecycle === "sold" ? "Sold" : "Available",
    publishedAt: lifecycle === "published" ? new Date() : null,
  });
  if (lifecycle === "published") { broadcastNewListing(listing); notifyNewListing(app, listing); savedSearchAlerts.alertForNewListing(app, listing).catch((err) => console.error("Saved-search alert error:", err.message)); }
  return listing;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sizeSearchPattern = (size) => {
  const match = size.match(/^\s*(\d+(?:\.\d+)?)\s*(sq\s*ft|sqft|square\s+feet|square\s+foot|acres?|cents?)\s*$/i);
  if (!match) return null;
  const number = escapeRegex(match[1]);
  const unit = match[2].toLowerCase().startsWith("sq") || match[2].toLowerCase().startsWith("square")
    ? "(?:sq\\.?\\s*ft|sqft|square\\s+feet|square\\s+foot)"
    : match[2].toLowerCase().startsWith("acre")
      ? "acres?"
      : "cents?";
  return new RegExp(`(?:^|\\D)${number}\\s*${unit}\\b`, "i");
};

// Query strings can be arrays (?search=a&search=b); collapse to a scalar so string methods never throw.
const scalarize = (value) => (Array.isArray(value) ? value[0] : value);
const buildFindAllQuery = (rawFilters = {}) => {
  const filters = { ...rawFilters };
  for (const key of ["location", "search", "type", "size", "sort", "lat", "lng", "radius", "minPrice", "maxPrice", "bedrooms"]) {
    const value = scalarize(filters[key]);
    filters[key] = typeof value === "string" || typeof value === "number" ? value : undefined;
  }
  const { location, search, type, bedrooms, amenities, size, minPrice, maxPrice, sort, lat, lng, radius } = filters;
  const requestedAmenities = (Array.isArray(amenities) ? amenities : typeof amenities === "string" ? [amenities] : [])
    .filter((amenity) => typeof amenity === "string" && amenity.trim())
    .slice(0, 8);
  const query = { isArchived: { $ne: true }, lifecycle: { $ne: "draft" } };
  if (minPrice || maxPrice) { query.price = {}; if (minPrice) query.price.$gte = Number(minPrice); if (maxPrice) query.price.$lte = Number(maxPrice); }
  if (lat && lng && radius) {
    const radiusKm = Number(radius); const ky = 40000 / 360; const kx = Math.cos((Math.PI * lat) / 180) * ky;
    query.latitude = { $gte: Number(lat) - radiusKm / ky, $lte: Number(lat) + radiusKm / ky };
    query.longitude = { $gte: Number(lng) - radiusKm / kx, $lte: Number(lng) + radiusKm / kx };
  } else if (typeof search === "string" && search.trim() !== "") { const expression = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }; query.$or = [{ location: expression }, { title: expression }];
  } else if (typeof location === "string" && location.trim() !== "") query.location = { $regex: location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  const criteria = [];
  if (bedrooms !== undefined && bedrooms !== "" && Number.isInteger(Number(bedrooms)) && Number(bedrooms) > 0) {
    const count = Number(bedrooms);
    const bedroomPattern = new RegExp(`(?:^|\\D)${count}\\s*(?:bed(?:room)?s?|bhk)\\b`, "i");
    criteria.push({
      $or: [
        { bedrooms: count },
        { title: bedroomPattern },
        { description: bedroomPattern },
        { size: bedroomPattern },
        { amenities: bedroomPattern },
      ],
    });
    query.propertyType = type === "House" || type === "Apartment"
      ? type
      : { $in: ["House", "Apartment"] };
  } else if (type) query.propertyType = type;

  if (requestedAmenities.length) {
    criteria.push({
      amenities: {
        $all: requestedAmenities.map((amenity) => new RegExp(escapeRegex(amenity.trim().slice(0, 40)), "i")),
      },
    });
  }

  if (typeof size === "string" && size) {
    const pattern = sizeSearchPattern(size);
    if (pattern) criteria.push({ size: pattern });
  }

  if (criteria.length) {
    if (query.$or) {
      criteria.unshift({ $or: query.$or });
      delete query.$or;
    }
    query.$and = [...(query.$and || []), ...criteria];
  }

  return query;
};

exports.buildFindAllQuery = buildFindAllQuery;
exports.findAll = (filters) => {
  const query = buildFindAllQuery(filters);
  const { sort } = filters;
  const sortOption = sort === "price_low" ? { price: 1 } : sort === "price_high" ? { price: -1 } : { createdAt: -1 };
  return repository.find(query, sortOption);
};

exports.findInventory = async (filters) => {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 12));
  const conditions = [];
  if (filters.archived !== "all") conditions.push({ isArchived: filters.archived === "true" ? true : { $ne: true } });
  if (filters.status && filters.status !== "all") conditions.push({ status: filters.status });
  if (filters.type && filters.type !== "all") conditions.push({ propertyType: filters.type });
  if (filters.lifecycle && filters.lifecycle !== "all") {
    conditions.push(filters.lifecycle === "published" ? { $or: [{ lifecycle: "published" }, { lifecycle: { $exists: false } }] } : { lifecycle: filters.lifecycle });
  }
  if (filters.search?.trim()) { const expression = { $regex: filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }; conditions.push({ $or: [{ title: expression }, { location: expression }] }); }
  const query = conditions.length ? { $and: conditions } : {};
  const { items, total } = await repository.findPaged(query, { createdAt: -1 }, page, limit);
  return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
};

exports.toggleLike = async (id, userId) => {
  const listing = await repository.findById(id); if (!listing) return null;
  if (!listing.likes) listing.likes = [];
  const alreadyLiked = listing.likes.includes(userId);
  listing.likes = alreadyLiked ? listing.likes.filter((likedId) => likedId.toString() !== userId) : [...listing.likes, userId];
  await listing.save(); return { liked: !alreadyLiked, likesCount: listing.likes.length };
};
exports.updateStatus = (id, status) => repository.updateById(id, status === "Sold" ? { status, lifecycle: "sold" } : { status, lifecycle: "published", isArchived: false, archivedAt: null, publishedAt: new Date() });
exports.setLifecycle = async (id, lifecycle, app) => {
  if (!["draft", "published", "sold", "archived"].includes(lifecycle)) throw new Error("Invalid property lifecycle");
  const listing = await repository.findById(id);
  if (!listing) return null;
  const wasPublished = listing.lifecycle === "published" || (!listing.lifecycle && !listing.isArchived);
  const update = { lifecycle };
  if (lifecycle === "published") { update.status = "Available"; update.isArchived = false; update.archivedAt = null; update.publishedAt = new Date(); }
  if (lifecycle === "draft") update.unpublishedAt = new Date();
  if (lifecycle === "sold") update.status = "Sold";
  if (lifecycle === "archived") { update.isArchived = true; update.archivedAt = new Date(); }
  const updated = await repository.updateById(id, update);
  if (lifecycle === "published" && !wasPublished) { broadcastNewListing(updated); notifyNewListing(app, updated); savedSearchAlerts.alertForNewListing(app, updated).catch((err) => console.error("Saved-search alert error:", err.message)); }
  if (["sold", "archived", "published"].includes(lifecycle)) notifyAvailabilityChange(app, updated, lifecycle);
  return updated;
};
exports.update = async (id, body, files) => {
  const update = pick(body, LISTING_FIELDS);
  ["price", "commission", "latitude", "longitude"].forEach((key) => { if (body[key] !== undefined) update[key] = Number(body[key]); });
  if (body.bedrooms !== undefined) update.bedrooms = body.bedrooms === "" ? null : Number(body.bedrooms);
  if (body.amenities !== undefined) update.amenities = Array.isArray(body.amenities) ? body.amenities : [body.amenities];
  const listing = await repository.findById(id);
  if (!listing) return null;
  const arrayValue = (value) => value === undefined ? undefined : Array.isArray(value) ? value : [value];
  const retainedImages = body.retainedImagesJson !== undefined ? parseUrlList(body.retainedImagesJson) : arrayValue(body.retainedImages);
  const retainedVideos = body.retainedVideosJson !== undefined ? parseUrlList(body.retainedVideosJson) : arrayValue(body.retainedVideos);
  delete update.retainedImages; delete update.retainedVideos; delete update.retainedImagesJson; delete update.retainedVideosJson;
  if (retainedImages !== undefined || files?.images?.length) update.images = [...(retainedImages ?? listing.images), ...(files?.images || []).map((file) => file.path)];
  if (retainedVideos !== undefined || files?.videos?.length) update.videos = [...(retainedVideos ?? listing.videos), ...(files?.videos || []).map((file) => file.path)];
  return repository.updateById(id, update);
};
exports.findById = async (id) => { const listing = await repository.findById(id); return listing?.isArchived || listing?.lifecycle === "draft" ? null : listing; };
exports.incrementViews = (id) => repository.incrementViews(id);
exports.remove = async (id) => { await repository.deleteById(id); await repository.deleteVisitsForProperty(id); };
exports.setArchived = (id, archived) => repository.updateById(id, archived ? { isArchived: true, archivedAt: new Date(), lifecycle: "archived" } : { isArchived: false, archivedAt: null, lifecycle: "published", publishedAt: new Date() });
