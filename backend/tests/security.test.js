const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");

/** Loads a module with selected `require()` targets replaced by fakes (same idea as user.service.test.js). */
function loadWithMocks(relativePath, mocks) {
  const target = path.join(root, relativePath);
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request in mocks) return mocks[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  delete require.cache[target];
  try { return require(target); } finally { Module._load = originalLoad; }
}

const fakeRes = () => {
  const res = { headers: {}, statusCode: 200, body: undefined, nexted: false };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.removeHeader = (k) => { delete res.headers[k]; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
};

// ───────────────────────── security middleware ─────────────────────────
const { rateLimit, securityHeaders, ipAndEmailKey } = require("../src/middleware/security");

test("rateLimit allows up to max then answers 429 with Retry-After", () => {
  const limiter = rateLimit({ windowMs: 60_000, max: 3 });
  const req = { ip: "1.1.1.1" };
  let passed = 0;
  for (let i = 0; i < 3; i += 1) limiter(req, fakeRes(), () => { passed += 1; });
  assert.equal(passed, 3);
  const blocked = fakeRes();
  limiter(req, blocked, () => assert.fail("must not reach the handler"));
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers["Retry-After"]) > 0);
  limiter.stop();
});

test("rateLimit buckets are independent per key", () => {
  const limiter = rateLimit({ windowMs: 60_000, max: 1 });
  let passed = 0;
  limiter({ ip: "1.1.1.1" }, fakeRes(), () => { passed += 1; });
  limiter({ ip: "2.2.2.2" }, fakeRes(), () => { passed += 1; });
  assert.equal(passed, 2);
  limiter.stop();
});

test("rateLimit window resets after it elapses", async () => {
  const limiter = rateLimit({ windowMs: 30, max: 1 });
  const req = { ip: "3.3.3.3" };
  limiter(req, fakeRes(), () => {});
  const blocked = fakeRes();
  limiter(req, blocked, () => {});
  assert.equal(blocked.statusCode, 429);
  await new Promise((resolve) => setTimeout(resolve, 45));
  let passed = false;
  limiter(req, fakeRes(), () => { passed = true; });
  assert.ok(passed);
  limiter.stop();
});

test("ipAndEmailKey normalises case/whitespace and tolerates non-string emails", () => {
  assert.equal(ipAndEmailKey({ ip: "9.9.9.9", body: { email: "  A@B.com " } }), "9.9.9.9|a@b.com");
  assert.equal(ipAndEmailKey({ ip: "9.9.9.9", body: { email: { $ne: null } } }), "9.9.9.9|");
});

test("securityHeaders sets hardening headers and HSTS only over https", () => {
  const plain = fakeRes();
  securityHeaders({ headers: {} }, plain, () => {});
  assert.equal(plain.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(plain.headers["X-Frame-Options"], "DENY");
  assert.match(plain.headers["Content-Security-Policy"], /default-src 'none'/);
  assert.equal(plain.headers["Strict-Transport-Security"], undefined);
  const secure = fakeRes();
  securityHeaders({ headers: { "x-forwarded-proto": "https" } }, secure, () => {});
  assert.match(secure.headers["Strict-Transport-Security"], /max-age=/);
});

// ───────────────────────── auth service ─────────────────────────
const bcryptFake = {
  hash: async (value) => `hashed:${value}`,
  compare: async (value, hash) => hash === `hashed:${value}`,
};
const jwtFake = {
  sign: (payload) => `token:${JSON.stringify(payload)}`,
  verify: (token) => { if (!token.startsWith("token:")) throw new Error("bad"); return JSON.parse(token.slice(6)); },
};

function loadAuthService(repo) {
  return loadWithMocks("src/modules/auth/auth.service.js", {
    bcryptjs: bcryptFake,
    jsonwebtoken: jwtFake,
    "./auth.repository": repo,
    "../../../utils/emailService": { sendPasswordResetOtp: async () => {} },
    "../../middleware/auth": { JWT_SIGN_OPTIONS: {} },
  });
}

test("login: unknown user and wrong password produce the same response (no account enumeration)", async () => {
  const calls = { compare: 0 };
  const service = loadAuthService({
    findByEmail: async (email) => (email === "real@x.com" ? { password: "hashed:Correct1", sessions: [], save: async () => {}, isBlocked: false } : null),
  });
  const original = bcryptFake.compare;
  bcryptFake.compare = async (...args) => { calls.compare += 1; return original(...args); };
  process.env.JWT_SECRET = "test-secret";
  const unknown = await service.login({ email: "ghost@x.com", password: "Whatever1" });
  const wrong = await service.login({ email: "real@x.com", password: "Wrong1234" });
  bcryptFake.compare = original;
  assert.deepEqual(unknown, wrong);
  assert.equal(unknown.status, 401);
  assert.equal(calls.compare, 2, "bcrypt must run for unknown users too, to equalise timing");
});

test("login: a blocked account is only revealed after the correct password", async () => {
  const service = loadAuthService({
    findByEmail: async () => ({ password: "hashed:Correct1", sessions: [], save: async () => {}, isBlocked: true }),
  });
  const wrongPassword = await service.login({ email: "b@x.com", password: "nope1234A" });
  assert.equal(wrongPassword.status, 401);
  const correct = await service.login({ email: "b@x.com", password: "Correct1" });
  assert.equal(correct.status, 403);
});

test("login: NoSQL operator objects in the body never reach the repository", async () => {
  let queried = false;
  const service = loadAuthService({ findByEmail: async () => { queried = true; return null; } });
  const result = await service.login({ email: { $ne: null }, password: { $ne: null } });
  assert.equal(result.status, 401);
  assert.equal(queried, false);
});

test("signup rejects weak passwords, bad emails and oversized passwords", async () => {
  const service = loadAuthService({ create: async (data) => data });
  assert.equal((await service.signup({ name: "A", email: "a@b.co", password: "short" })).status, 400);
  assert.equal((await service.signup({ name: "A", email: "nope", password: "Strong123" })).status, 400);
  assert.equal((await service.signup({ name: "A", email: "a@b.co", password: `Aa1${"x".repeat(80)}` })).status, 400);
  assert.equal((await service.signup({ name: "", email: "a@b.co", password: "Strong123" })).status, 400);
  const ok = await service.signup({ name: " Ana ", email: " ANA@B.CO ", password: "Strong123" });
  assert.equal(ok.user.email, "ana@b.co");
  assert.equal(ok.user.password, "hashed:Strong123");
  assert.equal("role" in ok.user, false, "role must never be settable from signup");
});

test("forgot-password answers identically for existing and unknown accounts", async () => {
  const user = { isBlocked: false, passwordResetLastSentAt: null, save: async () => {} };
  const service = loadAuthService({ findForPasswordReset: async (email) => (email === "real@x.com" ? user : null) });
  const known = await service.requestPasswordReset("real@x.com");
  const unknown = await service.requestPasswordReset("ghost@x.com");
  assert.deepEqual(known, unknown);
  assert.equal((await service.requestPasswordReset({ $gt: "" })).status, 400);
});

test("OTP: wrong code burns an attempt; exhausting attempts locks the code", async () => {
  const hash = require("node:crypto").createHash("sha256").update("123456").digest("hex");
  const state = { attempts: 0, cleared: false };
  const user = { _id: "u1", passwordResetOtpHash: hash, passwordResetOtpExpires: new Date(Date.now() + 60_000) };
  const service = loadAuthService({
    findForPasswordReset: async () => user,
    reserveOtpAttempt: async () => (state.attempts >= 5 ? null : (state.attempts += 1, { passwordResetOtpHash: hash })),
    clearOtp: async () => { state.cleared = true; },
    updateById: async () => {},
  });
  for (let i = 0; i < 5; i += 1) assert.equal((await service.verifyPasswordResetOtp("a@b.co", "000000")).status, 400);
  const locked = await service.verifyPasswordResetOtp("a@b.co", "123456"); // even the right code is refused now
  assert.equal(locked.status, 429);
  assert.equal(state.cleared, true);
});

test("OTP: correct code issues a reset token; malformed codes are rejected without touching the DB", async () => {
  const hash = require("node:crypto").createHash("sha256").update("654321").digest("hex");
  let reserved = 0;
  process.env.JWT_SECRET = "test-secret";
  const service = loadAuthService({
    findForPasswordReset: async () => ({ _id: "u1", passwordResetOtpHash: hash, passwordResetOtpExpires: new Date(Date.now() + 60_000) }),
    reserveOtpAttempt: async () => { reserved += 1; return { passwordResetOtpHash: hash }; },
    updateById: async () => {},
  });
  assert.equal((await service.verifyPasswordResetOtp("a@b.co", { $ne: 1 })).status, 400);
  assert.equal((await service.verifyPasswordResetOtp("a@b.co", "12345")).status, 400);
  assert.equal(reserved, 0);
  const ok = await service.verifyPasswordResetOtp("a@b.co", "654321");
  assert.ok(ok.resetToken.startsWith("token:"));
});

test("resetPassword signs the user out everywhere", async () => {
  const user = { _id: "u1", passwordResetSessionId: "s1", sessions: [{ sessionId: "a" }, { sessionId: "b" }], save: async () => {} };
  process.env.JWT_SECRET = "test-secret";
  const service = loadAuthService({ findById: async () => user });
  const token = jwtFake.sign({ id: "u1", purpose: "password-reset", sessionId: "s1" });
  const result = await service.resetPassword(token, "NewStrong1", "NewStrong1");
  assert.equal(result.userId, "u1");
  assert.deepEqual(user.sessions, []);
});

// ───────────────────────── visit service (IDOR fixes) ─────────────────────────
test("visit.create ignores a spoofed userId and uses the authenticated user", async () => {
  let saved;
  const service = loadWithMocks("src/modules/visit/visit.service.js", {
    "./visit.repository": { create: async (data) => { saved = data; return data; } },
    "../../../models/Visit": {},
    "../../../models/Listings": { exists: async () => true },
    "../notification/notification.service": {},
  });
  const propertyId = "a".repeat(24);
  await service.create({ propertyId, userId: "victim-id", name: "N", email: "n@x.co", phone: "1" }, { id: "me-id" });
  assert.equal(saved.userId, "me-id");
});

test("visit.create rejects malformed or unavailable properties", async () => {
  const make = (exists) => loadWithMocks("src/modules/visit/visit.service.js", {
    "./visit.repository": { create: async () => ({}) },
    "../../../models/Visit": {},
    "../../../models/Listings": { exists: async () => exists },
    "../notification/notification.service": {},
  });
  await assert.rejects(make(true).create({ propertyId: { $ne: "" } }, { id: "u" }), { status: 400 });
  await assert.rejects(make(false).create({ propertyId: "b".repeat(24) }, { id: "u" }), { status: 404 });
});

test("visit.saveFeedback validates the rating and is owner-scoped", async () => {
  let scope;
  const service = loadWithMocks("src/modules/visit/visit.service.js", {
    "./visit.repository": { saveFeedbackForOwner: async (id, userId, feedback) => { scope = { id, userId, feedback }; return userId === "owner" ? { ok: true } : null; } },
    "../../../models/Visit": {},
    "../../../models/Listings": {},
    "../notification/notification.service": {},
  });
  await assert.rejects(service.saveFeedback("v1", "owner", { rating: 9 }), { status: 400 });
  await assert.rejects(service.saveFeedback("v1", "owner", { rating: "5; DROP" }), { status: 400 });
  await assert.rejects(service.saveFeedback("v1", "intruder", { rating: 5 }), { status: 404 });
  const ok = await service.saveFeedback("v1", "owner", { rating: "4", comment: "Great" });
  assert.deepEqual(ok, { ok: true });
  assert.equal(scope.feedback.rating, 4);
});

test("visit.updateStatus rejects unknown statuses and bad dates", () => {
  const service = loadWithMocks("src/modules/visit/visit.service.js", {
    "./visit.repository": { update: async (_id, update) => update },
    "../../../models/Visit": {},
    "../../../models/Listings": {},
    "../notification/notification.service": {},
  });
  assert.throws(() => service.updateStatus("v", { status: "hacked" }), { status: 400 });
  assert.throws(() => service.updateStatus("v", { status: "scheduled", scheduledFor: "not-a-date" }), { status: 400 });
});

// ───────────────────────── listing service ─────────────────────────
test("buildFindAllQuery survives repeated query params (?search=a&search=b)", () => {
  const service = loadWithMocks("src/modules/listing/listing.service.js", {
    "./listing.repository": {},
    "../savedSearch/savedSearchAlert.service": {},
    "../../../models/User": {},
    "../../../utils/emailService": {},
    "../notification/notification.service": {},
  });
  assert.doesNotThrow(() => service.buildFindAllQuery({ search: ["a", "b"], location: ["x"], size: ["10 acres"], type: ["House", "Land"] }));
  const query = service.buildFindAllQuery({ search: "villa" });
  assert.equal(query.$or[0].location.$regex, "villa");
});
