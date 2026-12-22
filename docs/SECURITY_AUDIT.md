# Estatera — Security & Validation Audit

Scope: `backend/` (Express 5 + Mongoose 9 + Socket.IO), `frontend/` (React 19 + Vite), repo hygiene.
Method: manual code review of every route/controller/service, secret + git-history scan, automated tests.
**Not done (no network in the review sandbox):** `npm audit`, a real build, and live penetration testing. Run `npm audit` in both packages.

## 0. Do this first — credentials

| | |
|---|---|
| **`backend/.env` was in the zip** with live-looking MongoDB URI, JWT secret, Cloudinary secret, Brevo key and Groq key. Git history shows it was **never committed** (good) — but anything that has left your machine should be treated as exposed. | **Rotate all of them.** |
| `JWT_SECRET` was 26 characters and phrase-like. | Replace with 48 random bytes (command in `.env.example`). Rotating also signs everyone out, which is desired. |
| `frontend/.env` **is tracked in git** (public `VITE_*` values only). | `git rm --cached frontend/.env`; keep restricting the EmailJS and LocationIQ keys by domain in their dashboards. `.gitignore` now blocks it. |

## 1. Findings

Severity = realistic impact on this app. **Fixed** = patched in this delivery and covered by tests in `backend/tests/security.test.js` (18 tests, all passing; the 10 existing user tests still pass).

| # | Sev | Finding | Status |
|---|-----|---------|--------|
| 1 | **High** | **Socket.IO trusted the client.** `join` accepted any `userId`/`role`, so anyone could subscribe to another user's notifications or the `admins` room (new-visit alerts with customer names). | **Fixed** – handshake is JWT-authenticated; rooms derive from the verified identity. Frontend now connects only when signed in. |
| 2 | **High** | **Password-reset OTP brute-force.** 6-digit code, 10-min life, no attempt limit, no rate limit → ~1M guesses feasible → account takeover. | **Fixed** – atomic 5-attempt budget (race-safe), timing-safe compare, per-IP+email rate limit, code invalidated on lock. |
| 3 | **High** | **IDOR: `POST /visits`** took `userId` from the body – any user could file visits (and fire notifications) as someone else. | **Fixed** – identity from token; property existence validated. |
| 4 | **High** | **IDOR: `PATCH /visits/:id/feedback`** had no ownership check – any user could overwrite anyone's review. | **Fixed** – owner-scoped, only after status `visited`, write-once, rating validated 1–5. |
| 5 | **High** | **Unauthenticated `PATCH /listings/:id/like`** trusted `body.userId`. | **Fixed** – requires auth; uses token identity. |
| 6 | **High** | **Public, unmetered LLM endpoints** (`/ai-search`, `/ai-compare`) → Groq cost/DoS abuse. | **Fixed** – 20 req / 15 min / IP. |
| 7 | **High** | Weak `JWT_SECRET` (see §0). | Server now warns if < 32 chars and refuses to start without one. **You must rotate.** |
| 8 | Med | **Password-reset token usable as a login token** – `requireAuth` accepted any JWT signed with the secret, including the reset token. | **Fixed** – tokens with `purpose` rejected; `alg` pinned to HS256. |
| 9 | Med | **Stale role / blocked users kept access** up to 24 h (role and block status came from the token). | **Fixed** – role & `isBlocked` read from DB per request; blocking also deletes sessions. Tokens without a session id are refused. |
| 10 | Med | **Account enumeration:** login (404 vs 400), forgot-password ("No account found"), blocked check before password. | **Fixed** – identical responses + bcrypt timing equalisation. *Signup still reveals duplicate emails (unavoidable without email verification); it is rate limited.* |
| 11 | Med | **NoSQL operator injection** – `email: {"$ne": null}` in JSON bodies reached `findOne`. | **Fixed** – inputs coerced/validated as strings before any query. |
| 12 | Med | **No server-side password policy on signup** (any 1-char password accepted; rules existed only on reset/change). | **Fixed** – 8–72 chars, upper+lower+digit; form hints added. Bcrypt cost 10 → 12. |
| 13 | Med | **No rate limiting anywhere** (login, signup, inquiries, views). | **Fixed** – per-route limiters + global cap (in-memory; see note below). |
| 14 | Med | **Password reset didn't end existing sessions.** | **Fixed** – all sessions revoked on reset. |
| 15 | Med | **Mass assignment** in listing create/update (`...req.body`) and public inquiry create (`status`, `adminNote` settable). | **Fixed** – explicit field whitelists. |
| 16 | Med | **Unbounded uploads** (no size/count/type limit; avatar upload open to every user). | **Fixed** – 60 MB listing media / 5 MB avatars, MIME allow-list, count caps; multer errors → 4xx. |
| 17 | Med | `GET /users/all` (admin) returned OTP hashes and live session ids. | **Fixed** – sensitive fields excluded. |
| 18 | Low | Express defaults: `X-Powered-By`, no security headers, no body limit, `req.ip` = proxy IP behind Render. | **Fixed** – headers, `trust proxy`, 100 kb JSON limit. |
| 19 | Low | Internal error text (`err.message`) returned to clients on login & several controllers. | Login/auth/visit/inquiry **fixed**; listing/admin controllers still echo `err.message` — replace with generic text when convenient. |
| 20 | Low | `getAdminVisits` **deletes data on a GET** (orphan cleanup). | Open – move to a scheduled job. |
| 21 | Low | `robots.txt` advertises `/admin`. | Open – harmless but unnecessary; rely on `noindex` + auth. |
| 22 | Info | Unused dependencies in `backend/package.json`: `nodemailer`, `resend`, `node-mailjet`, `@getbrevo` (verify), plus a self-referencing `"fullstack-app": "file:.."` in both packages. | Open – remove with `npm uninstall` (needs network, so not done here to keep the lockfile valid). |
| 23 | Info | **JWT in `localStorage`** is readable by any XSS. React escaping + no `dangerouslySetInnerHTML` found, so risk is moderate. | Open – long-term: `httpOnly; Secure; SameSite` cookie. Shipped `public/_headers` with a CSP (start in Report-Only). |
| 24 | Info | Fabricated social proof: Testimonials ("John Doe", "10k+ Happy Clients") is placeholder copy. | Open – replace with real reviews before launch (consumer-protection risk). |

**What was already good:** bcrypt hashing; hashed OTP; JWT sessions that can be revoked per device; role guard on every admin route; `requireSelfOrAdmin` on user-scoped routes; strict schema validation + enums on Inquiry/Visit/Listing; regex-escaped search; thorough validation of LLM output in `aiSearch.service`; Cloudinary `allowed_formats`; notification/saved-search routes correctly scoped to `req.auth.id`; `.env` ignored for the backend.

## 2. Operational notes
* Rate-limit store is **in-memory, per instance**. Fine on one Render instance; for several, pass a Redis `store` to `rateLimit()` or swap in `express-rate-limit`.
* After deploying: everyone must sign in again (sessions without an id are refused) — expected.
* New optional env var `ALLOWED_ORIGINS` (comma-separated) for extra CORS origins; `FRONTEND_URL` is honoured automatically.
* Run `npm test` in `backend/` (needs `npm install`) and `npm audit` in both packages.
