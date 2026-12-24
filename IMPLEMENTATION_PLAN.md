# CampusSync — Comprehensive Codebase Audit & Zero-Cost Production Implementation Plan

**Repository**: `https://github.com/yash-2505/CampusSync` (Public)  
**Baseline Commit**: `16a398c96617a053d296c47ea51a8a24023370a4` (`main`)  
**Audit Date**: December 24, 2026  
**Scope**: Complete technical audit and zero-cost production roadmap (Requirements R1–R5). **No application feature code has been modified in this milestone.**

---

## 1. Executive Summary & Current Codebase Inventory

CampusSync is a full-stack university campus navigation, event ticketing, club/announcement feed, and peer-location prototype built with **Express 5 + Sequelize + SQLite + Socket.io** on the backend and **React 19 + Vite 8 + Tailwind CSS 3 + Leaflet** on the frontend.

While the prototype demonstrates end-to-end UI flows against a seeded local SQLite database, a direct file-by-file audit reveals **critical security, transactional, architectural, and policy blockers** that prevent production deployment for real campus users or paid transactions:
- **Authentication & RBAC (R3)**: Hardcoded `JWT_SECRET` fallback, XSS-exposed 24-hour `localStorage` tokens with no refresh/revocation, unauthenticated `forgotPassword` `devOtp` account takeover, `Rejected`-user re-registration account takeover, plaintext `Math.random()` OTPs, missing `College_id` registration UI, `Faculty/Staff` PII/suspension overreach, `Admin` missing-row permission bypass, wildcard CORS, and unauthenticated Socket.io identity spoofing.
- **Ticket Booking & Payment Wall (R4)**: Zero payment/order/refund schema, `Student`-only RSVP route lock blocking other roles, non-transactional `Current_rsvps` oversell race conditions, missing `(Event_id, User_id)` uniqueness, waitlist promotion leaving stale `Status: Waitlisted` inside `QR_payload`, unsigned predictable `TKT-...` passes with an unauthenticated PII-leaking verification endpoint, non-atomic turnstile check-in, and manual text-only gate scanning.
- **Live Map & Wayfinding (R4)**: Direct `tile.openstreetmap.org` usage violating OSMF Tile Usage Policy, single-shot GPS fallback instead of `watchPosition`, non-unique `UserLiveLocation.User_id` with failing Socket `update()` calls, global P2P location privacy leak, routing bugs (`avoidStairs` penalty instead of exclusion, silent straight-line fallback on disconnected graphs, hardcoded origin), and mobile layout clipping.
- **Production Essentials (R2)**: Runtime SQLite missing `PRAGMA foreign_keys = ON`, zero database migrations, zero input validation (`zod`) or global error handling, missing pagination, title-substring category guessing instead of an `Event.Category` column, club/event/audit-log cross-tenant leaks, hardcoded `http://localhost:5000` API base, zero automated tests, and zero CI/CD workflows.

### 1.1 Milestone 1 Public Release Baseline
- **GitHub Visibility**: Verified `public` at `https://github.com/yash-2505/CampusSync` on branch `main` (commit `16a398c96617a053d296c47ea51a8a24023370a4`, 87 files).
- **Frontend Verification Baseline (`frontend/`)**:
  - `npm run lint` (`oxlint`): Exits `0` with **9 warnings, 0 errors** across 26 files (`react/only-export-components` in `src/context/ThemeContext.jsx:32` & `src/context/AuthContext.jsx:6,164`; `react/set-state-in-effect` in `src/pages/VerifyPass.jsx:49`, `src/pages/ManagePortal.jsx:82`, `src/components/CampusMap.jsx:178`, `src/pages/Events.jsx:76`, `src/pages/AdminDashboard.jsx:85`; `eslint/no-unused-vars` `setInfoMessage` in `src/pages/Login.jsx:13`).
  - `npm run build` (`vite build`): Exits `0` (`dist/assets/index-BSqZ2YL5.js` = `715.38 kB`, triggering Vite's `>500 kB` single-chunk warning).
- **Backend Verification Baseline (`backend/`)**:
  - `npm test`: Exits `1` (`"Error: no test specified"` — zero automated tests exist).

### 1.2 Complete Backend Inventory (`backend/`)

| Category | Observed Files & Key Responsibilities |
| :--- | :--- |
| **Manifest & Entry** | `backend/package.json` (`express@^5.2.1`, `sequelize@^6.37.8`, `sqlite3@^6.0.1`, `socket.io@^4.8.3`, `jsonwebtoken@^9.0.3`, `bcryptjs@^3.0.3`, `nodemailer@^10.0.9`, `qrcode@^1.5.4`, `cors@^2.8.6`, `dotenv@^17.4.2`, unused `mysql2@^3.24.4`; dev `nodemon@^3.1.14`), `backend/index.js` (118 lines: Express app, Socket.io server, `sequelize.sync()`, 5 default Role seeds, `GET /`, 7 API route mounts), `backend/config/database.js` (11 lines: SQLite `campussync.sqlite`), `backend/seed.js` (562 lines: force-resets DB and seeds demo fixtures), `backend/.env.example` (18 lines). |
| **Middleware** | `backend/middleware/auth.js` (88 lines: exports `JWT_SECRET`, `authenticate`, `optionalAuth`, `requireRole`). |
| **Models (15)** | `Role.js` (`Roles`), `User.js` (`Users`), `Admin.js` (`Admin`), `PasswordReset.js` (`Password_Resets`), `Club.js` (`Clubs`), `LocationCategory.js` (`Location_Categories`), `CampusLocation.js` (`Campus_Locations`), `Event.js` (`Events`), `EventTicket.js` (`Event_Tickets`), `TurnstileAuditLog.js` (`Turnstile_Audit_Log`), `MapPathNode.js` (`Map_Path_Nodes`), `MapPathEdge.js` (`Map_Path_Edge`), `UserLiveLocation.js` (`User_Live_Location`), `P2PLocation.js` (`P2P_Locations`), `Announcement.js` (`Announcements`). |
| **Routes (7)** | `authRoutes.js` (`/api/auth`), `userRoutes.js` (`/api/users`), `clubRoutes.js` (`/api/clubs`), `locationRoutes.js` (`/api/locations`), `eventRoutes.js` (`/api/events`), `p2pRoutes.js` (`/api/p2p`), `announcementRoutes.js` (`/api/announcements`). |
| **Controllers (7)** | `authController.js` (`register`, `login`, `getMe`, `forgotPassword`, `resetPassword`), `userController.js` (`getUsers`, `updateUserStatus`, `deleteUser`), `clubController.js` (`getClubs`, `createClub`, `updateClubStatus`), `locationController.js` (`getCategories`, `addCategory`, `getLocations`, `addLocation`, `updateLocation`, `deleteLocation`, `getPathGraph`, `calculateRoute`), `eventController.js` (`getEvents`, `createEvent`, `updateEvent`, `approveEvent`, `rsvpEvent`, `getMyTickets`, `cancelTicket`, `verifyPassPublic`, `getEventAttendees`, `scanTicket`, `getAuditLogs`), `p2pController.js` (`getActivePeers`, `startSharing`, `stopSharing`), `announcementController.js` (`getAnnouncements`, `createAnnouncement`, `deleteAnnouncement`). |

### 1.3 Complete Frontend Inventory (`frontend/`)

| Category | Observed Files & Key Responsibilities |
| :--- | :--- |
| **Manifest & Config** | `frontend/package.json` (`react@^19.2.8`, `react-dom@^19.2.8`, `react-router-dom@^7.18.3`, `leaflet@^1.9.4`, `react-leaflet@^5.0.0`, `socket.io-client@^4.8.4`, `gsap@^3.15.0`, `lucide-react@^1.45.0`, `canvas-confetti@^1.9.4`, unused `three@^0.186.0`; dev `vite@^8.3.0`, `tailwindcss@^3.4.19`, `oxlint@^1.81.0`), `frontend/index.html` (16 lines), `frontend/vite.config.js`, `frontend/tailwind.config.js`, `frontend/postcss.config.js`, `frontend/components.json`, `frontend/.oxlintrc.json`, `frontend/jsconfig.json`, `frontend/.env.example` (5 lines). |
| **Entry, Lib, Context, Hooks** | `frontend/src/main.jsx`, `frontend/src/App.jsx` (149 lines), `frontend/src/index.css` (195 lines), `frontend/src/lib/api.js` (18 lines), `frontend/src/lib/utils.js` (3 lines), `frontend/src/context/AuthContext.jsx` (164 lines), `frontend/src/context/ThemeContext.jsx` (34 lines, unused), `frontend/src/hooks/useScrollReveal.js` (49 lines). |
| **Pages (8)** | `Dashboard.jsx` (433 lines), `Events.jsx` (708 lines), `MapPage.jsx` (17 lines), `Login.jsx` (353 lines), `Register.jsx` (151 lines), `ManagePortal.jsx` (690 lines), `AdminDashboard.jsx` (1,035 lines), `VerifyPass.jsx` (201 lines). |
| **Components & Assets** | `components/CampusMap.jsx` (776 lines), `components/layout/Navbar.jsx` (200 lines), `components/layout/Footer.jsx` (30 lines), `components/ui/ClickSpark.jsx`, `components/ui/CursorGrid.jsx` (+ `.css`), `components/ui/Logo.jsx` (unused), `components/ui/PillNav.jsx` (+ `.css`), `components/admin/` (empty directory), `assets/campusMedia.js` (45 lines), `assets/{hero.png,react.svg,vite.svg}`, `public/{campus_cta.jpg,campus_event.jpg,campus_hero.jpg,campus_lab.jpg,campus_logo.svg,favicon.svg,icons.svg}`. |

---

## 2. Public-Release Hygiene Verification & Remaining Code-Level Security Debt (R1 + R2)

### 2.1 Milestone 1 Public-Release Hygiene Completed
The following hygiene controls are already committed in `16a398c96617a053d296c47ea51a8a24023370a4` and verified clean in Git history:
1. **Excluded Sensitive/Generated Artifacts (`.gitignore`)**: `backend/campussync.sqlite`, `backend/node_modules/`, `frontend/node_modules/`, `frontend/dist/`, `.vscode/`, `backend/.vscode/`, and `.env*` (except `*.env.example`) are excluded from tracking. Zero real cloud, SMTP, or payment API keys were ever committed.
2. **Third-Party Licensing Compliance (`LICENSE`, `README.md`, `frontend/components.json`)**:
   - Unused commercial React Bits Pro files (`PerspectiveGrid.jsx`, `perspective-grid.jsx`) and the `@reactbits-starter` registry (`Bearer ${REACTBITS_LICENSE_KEY}`) were removed from `frontend/components.json`.
   - `LICENSE` and `README.md` scope MIT to original CampusSync code and explicitly preserve upstream **MIT + Commons Clause** attribution for `ClickSpark.jsx`, `CursorGrid.jsx`/`.css`, and `PillNav.jsx`/`.css`, plus Unsplash contributor licensing for `campusMedia.js`.
3. **Environment Templates**: `backend/.env.example` and `frontend/.env.example` document required variables without real secrets.

### 2.2 Remaining Code-Level Security & Hygiene Debt (To Fix in P0/P1)
Per the Milestone 1/2 plan-only scope guard, the following code-level items remain in the repository and **must** be remediated before production launch:

| Debt Item | Exact Location | Risk / Impact | Planned Remediation |
| :--- | :--- | :--- | :--- |
| **Hardcoded `JWT_SECRET` fallback** | `backend/middleware/auth.js:6` | Anyone reading this public repository can forge valid Admin JWTs if `JWT_SECRET` is unset in an environment. | Remove fallback completely; fail fast at startup (`process.exit(1)`) if `JWT_SECRET` (and `JWT_REFRESH_SECRET` / `TICKET_SIGNING_SECRET`) is missing or `< 32` bytes. |
| **Demo credentials & team personas** | `backend/seed.js:42-97`, `frontend/src/context/AuthContext.jsx:6-43,140`, `frontend/src/pages/Login.jsx:113-120,151-173,241` | Exposes 1-click Admin/Faculty/Organizer/Student sign-in with `'password123'`, synthetic `@campus.edu` emails, and real team-member names (`Bansi Gothi`, `Yash Rudani`, `Sifan Halai`, `Dhairya Ailani`, `Jeet Raiyani`, `Dhairya Patel`). | Gate `seed.js` behind `NODE_ENV !== 'production'` and an explicit `--confirm-dev-seed` flag; strip `DEMO_USERS` and `demoLogin` from production bundles via `import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true'`; replace personal names with generic role fixtures. |
| **Unsplash hotlinking** | `frontend/src/assets/campusMedia.js:11-42` | External `images.unsplash.com` URLs bypass local caching, risk upstream removal/rate-limiting, and send user IP/Referer headers to third parties. | Bundle optimized local WebP/AVIF assets under `frontend/public/media/` or host uploaded event/venue media on Supabase Storage / Cloudinary (free tier). |
| **Google Fonts CDN** | `frontend/index.html:8-10`, `frontend/src/index.css:1` | Duplicate font loading (`index.html` + CSS `@import`), extra render-blocking network roundtrip, and third-party IP leakage to `fonts.googleapis.com`/`fonts.gstatic.com`. | Self-host `Plus Jakarta Sans` and `Bebas Neue` via `@fontsource/plus-jakarta-sans` and `@fontsource/bebas-neue` (MIT, $0) and remove external font tags. |
| **Unused heavy/misleading dependencies & metadata** | `frontend/package.json:20` (`three@^0.186.0`), `backend/package.json:17` (`mysql2@^3.24.4`, missing `"license"`), `frontend/README.md` | Bloats `npm install` and lockfiles; `backend/package.json` lacks SPDX `"license": "MIT"`; `frontend/README.md` is still the stock Vite template. | Uninstall `three` and `mysql2` (or replace `mysql2` with `pg` when migrating to Neon Postgres); add `"license": "MIT"` to `backend/package.json`; remove/update `frontend/README.md`. |

---

## 3. R3 Plan: Logins, Sessions, Auth Flows & Account Handling

### 3.1 Observed Flaws & Exact File/Line Audit

1. **XSS-Exposed Single 24h JWT & Missing Session Revocation**:
   - `backend/controllers/authController.js:31-42` (`signToken`) issues a single 24-hour JWT (`expiresIn: '24h'`) with no `jti`, no `token_version`, and no refresh token.
   - `frontend/src/context/AuthContext.jsx:45-58,122-128` and `frontend/src/lib/api.js:4-12` store and read `campussync_token` in `localStorage`, exposing full session credentials to any XSS payload.
   - `AuthContext.jsx:61-68` (`logout`) only clears client `localStorage`. Because `backend/routes/authRoutes.js` has no `/logout` or `/refresh` endpoint, stolen JWTs remain valid for 24 hours even after sign-out, suspension, or password reset.
2. **Account Takeover via `Rejected` Re-Registration**:
   - `backend/controllers/authController.js:57-58,80-91`: If an account has `Status === 'Rejected'`, any unauthenticated caller can submit `POST /api/auth/register` with that email and `Role_name: 'Visitor'` (`initialStatus = 'Active'` at line 80). The controller mutates the **existing `User` row** (`Name`, `Password`, `Role_id`, `College_id`, `Phone`, `Status = 'Active'`, saved at line 91) in place—inheriting that `User_id`'s historical records and bypassing approval audit trails.
3. **Unauthenticated Account Takeover via `forgotPassword` `devOtp` Leak & Account Enumeration**:
   - `backend/controllers/authController.js:217` returns `devOtp` in the JSON response whenever `NODE_ENV !== 'production'`. Because `NODE_ENV` is unset in default environments (`backend/.env.example` starts with `development`), any unauthenticated attacker can reset the Admin's password and log in.
   - `authController.js:58` (`400 Email is already in use`) and `authController.js:183` (`404 No account found with that email`) leak registered user emails.
   - `authController.js:186-194` & `backend/models/PasswordReset.js`: generates 6-digit OTPs using non-cryptographic `Math.random()`, stores OTPs in **plaintext** (`OTP_Token`), never invalidates prior active OTPs, enforces zero failed-attempt lockouts (allowing brute force of the 900,000-code space within 15 minutes), and swallows SMTP errors (`210-212`).
   - `authController.js:225-261` (`resetPassword`): lacks password strength validation and does not revoke existing sessions.
4. **Unverified Registration, Missing Password Policy & Missing `College_id` Field**:
   - `authController.js:48,228` performs **zero** password strength or minimum-length validation (accepts 1-character passwords even though `Register.jsx:130` sets HTML `minLength={6}`).
   - `authController.js:80` immediately activates `Visitor` accounts without verifying email ownership, and `register` never validates institutional email domains (e.g., `@ahduni.edu.in`) for `Student` / `Faculty/Staff`.
   - `backend/models/User.js:16-20` defines `College_id` (`unique: true`) and `authController.js:62-68` validates uniqueness, yet `frontend/src/pages/Register.jsx` renders no `College_id` input field at all.
5. **Client-Side Auth Resilience Bugs**:
   - `frontend/src/context/AuthContext.jsx:50` executes `JSON.parse(saved)` without `try/catch`—a single malformed `localStorage` entry crashes the entire React tree before mount.
   - `AuthContext.jsx:117-119` silently ignores network errors from `GET /api/auth/me` (`catch { // Keep cached user... }`), keeping stale/revoked user state alive if the API is unreachable or misconfigured.
6. **RBAC Overreach & Governance Gaps**:
   - `backend/controllers/userController.js:7-9,52-56` and `frontend/src/pages/ManagePortal.jsx:327-329` allow `Faculty/Staff` to view **all** students' personal `Email`, `Phone`, and `College_id` and suspend `Active` student accounts—exceeding registration verification (`Pending` -> `Active`/`Rejected`).
   - `backend/controllers/eventController.js:205` and `backend/controllers/locationController.js:49,96,126,156` check `if (req.user.Admin && !req.user.Admin.can_...)`—if an `Admin` user lacks a corresponding row in the `Admin` table, `req.user.Admin` is `null` and full permissions are silently granted.
   - `backend/controllers/userController.js:76-78` (`deleteUser`) permits deleting other `Admin` rows (even though `updateUserStatus` at line 58 forbids suspending Admins).
   - No self-service endpoints or UI exist for profile edits (`Name`, `Phone`), password change while logged in, email re-verification, active session revocation, or `Admin` permission management.
7. **Missing Abuse Protection, CORS Hardening & Socket.io Auth**:
   - `backend/routes/authRoutes.js` has zero rate limiting and zero CAPTCHA/bot protection.
   - `backend/index.js:30-35,40` configures wildcard CORS (`origin: '*'` for Socket.io and `cors()` for Express) with no `helmet` headers.
   - `backend/index.js:44-74` accepts unauthenticated Socket.io connections and trusts client-supplied `data.User_id` on `shareLocation` / `stopSharing`, allowing anyone to spoof or terminate any user's live location.

### 3.2 Target Production Auth, Session & Account Architecture

#### A. Schema Changes (`backend/models/`)
- **`User.js`**: Add `email_verified` (`BOOLEAN`, default `false`), `email_verified_at` (`DATE`), `token_version` (`INTEGER`, default `0`), `last_login_at` (`DATE`), `failed_login_attempts` (`INTEGER`, default `0`), `locked_until` (`DATE`, nullable), and `rejection_reason` (`STRING(255)`, nullable). Drop direct PII reuse on rejected accounts (create new row after cooldown or require explicit re-application workflow with audit log).
- **`RefreshToken.js`** (New model -> `Refresh_Tokens`): `id` (UUID PK), `user_id` (FK -> `Users`), `token_hash` (SHA-256 hex, unique), `family_id` (UUID for reuse detection), `user_agent` (`STRING(255)`), `ip_address` (`STRING(45)`), `expires_at` (`DATE`), `revoked_at` (`DATE`, nullable), `replaced_by_id` (UUID, nullable), `created_at` (`DATE`).
- **`EmailVerification.js`** (New model -> `Email_Verifications`): `id`, `user_id`, `token_hash` (SHA-256 of 32-byte random token or HMAC OTP), `expires_at`, `attempts` (`INTEGER`, default `0`), `consumed_at` (`DATE`, nullable).
- **`PasswordReset.js`**: Replace plaintext `OTP_Token` with `otp_hash` (`STRING(128)`, HMAC-SHA256 using server secret + reset ID salt), add `attempts` (`INTEGER`, default `0`, max `5`), and `invalidated_at` (`DATE`).

#### B. Session & Token Lifecycle (`authController.js`, `middleware/auth.js`, `AuthContext.jsx`, `lib/api.js`)
1. **Short-Lived Access Token + `httpOnly` Refresh Cookie (Same-Site Architecture)**:
   - Access token: 15-minute JWT stored **only in React memory** (never `localStorage`), carrying `{ sub: user.User_id, role, tv: user.token_version, jti }`.
   - Refresh token: 32-byte `crypto.randomBytes(32).toString('hex')` stored in `Refresh_Tokens` as a SHA-256 hash, delivered via `Set-Cookie: cs_refresh=...; HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.
   - **Cross-Site Cookie & CSRF Mitigation (Public Suffix List)**: Hosting frontend on `*.pages.dev` and backend on `*.onrender.com` treats them as cross-site under browsers' Public Suffix List—Safari ITP, Brave, and Firefox ETP block third-party cookies across these domains, and `document.cookie` is unreadable cross-site for double-submit CSRF. To guarantee reliable `httpOnly` refresh cookies:
     - Serve frontend and `/api/*` **same-site** under a custom domain (e.g., `app.domain` + `api.domain`) OR proxy `/api/*` through **Cloudflare Pages Functions** (`functions/api/[[path]].js`) to the Render origin.
     - Return the CSRF token in the `/api/auth/login` and `/api/auth/refresh` JSON response bodies and send it via an explicit `X-CSRF-Token` request header (verified against an HMAC-bound token or `Origin`/`Referer` allowlist), rather than relying on cross-site `document.cookie`.
   - **Refresh Rotation & Reuse Detection (`POST /api/auth/refresh`)**: Every refresh rotates the token inside a DB transaction. Presenting an already-rotated token revokes the entire `family_id` immediately (mitigating stolen refresh cookies).
   - **Instant Revocation**: Incrementing `User.token_version` on password change, password reset, suspension, or "Sign Out All Devices" invalidates all access JWTs immediately (verified in `middleware/auth.js` `resolveUserFromToken`) and revokes all `Refresh_Tokens` rows.
2. **Frontend Auth Hydration & Socket.io Token Renewal (`AuthContext.jsx`, `lib/api.js`, `CampusMap.jsx`)**:
   - Remove `localStorage` token storage and unguarded `JSON.parse`. On app boot, call `POST /api/auth/refresh` (`credentials: 'include'`) once; transparently retry `401` responses once after refreshing, and clear session state on `401`/`403` or persistent failure.
   - Update Socket.io initialization (`CampusMap.jsx:187`) to `io(API_URL, { auth: async (cb) => cb({ token: await ensureFreshAccessToken() }), reconnection: true })` so reconnects after 15-minute JWT expiry (covering 15–60 min P2P sessions) or Render cold wakeups automatically obtain a fresh access token via `/api/auth/refresh`.

#### C. Registration, Email Verification & Password Reset Security
- **Password Policy (`zod`)**: Enforce minimum 10 characters, at least 1 uppercase, 1 lowercase, 1 digit, and rejection of common passwords (e.g., `password123`) on both `register`, `resetPassword`, and `changePassword`.
- **Cryptographic OTPs & Verification**:
  - Replace `Math.random()` with `crypto.randomInt(100000, 1000000)` (or 32-byte URL-safe token for email verification links).
  - Hash OTPs via HMAC-SHA256 before storing; invalidate all previous unused `Password_Resets` on new requests; lock out after 5 failed guesses; completely remove `devOtp` from API responses (deliver via **Brevo**/**Resend** SMTP or log exclusively to server stdout in `NODE_ENV=development` when `SMTP_HOST` is unset).
  - Normalize `forgotPassword` (`200 If an account exists, a reset code has been sent`) and `register` responses to prevent email enumeration.
- **Email Ownership & `College_id` Validation**:
  - Send verification email on `POST /api/auth/register`; require `email_verified === true` before login (even for `Visitor`) and before `Pending` users enter the approval queue.
  - Enforce configurable institutional domain allowlist (`ALLOWED_CAMPUS_DOMAINS=ahduni.edu.in`) for `Student`, `Faculty/Staff`, and `Club Organizer` roles while allowing external emails only for `Visitor`.
  - Add `College_id` input (required for `Student` / `Faculty/Staff` with regex validation) to `frontend/src/pages/Register.jsx`.
  - Replace `Rejected`-account overwrite (`authController.js:83-91`) with an authenticated re-application token or clean archival + new registration flow after cooldown, never mutating an active/prior `User_id` anonymously.
- **Bot & Brute-Force Defense**:
  - Integrate **Cloudflare Turnstile** (`POST /api/auth/register`, `/login`, `/forgot-password`) verified server-side against `https://challenges.cloudflare.com/turnstile/v0/siteverify`.
  - Add `express-rate-limit` (e.g., 5 attempts / 15 min per IP+email on `/login` and `/forgot-password`) plus per-account lockout (`failed_login_attempts >= 5` -> 15 min `locked_until`).

#### D. RBAC Fixes, Self-Service Accounts & Socket.io Auth
- **Fix Admin Missing-Row Bypass**: Change `if (req.user.Admin && !req.user.Admin.can_...)` in `eventController.js:205` and `locationController.js:49,96,126,156` to `if (!req.user.Admin || !req.user.Admin.can_...)` (fail-closed) and wrap Admin creation (`POST /api/admin/admins`) in a transaction ensuring every `Admin` user has an `Admin` profile row.
- **Scope `Faculty/Staff` User Access (`userController.js`, `ManagePortal.jsx`)**: Restrict `Faculty/Staff` in `getUsers` to `Pending` Student verification queue (`User_id`, `Name`, `Email`, `College_id`, `Status`, `Created_at` — omit `Phone`), and restrict `updateUserStatus` for `Faculty/Staff` strictly to `Pending -> Active | Rejected` (reserve `Active -> Suspended` for `Admin`). Block deleting `Admin` rows in `deleteUser` (`userController.js:76`).
- **New Account Management Endpoints & UI (`/account` page)**:
  - `GET /api/users/me`, `PATCH /api/users/me` (`Name`, `Phone` with validation)
  - `POST /api/auth/change-password` (verifies current password, revokes other sessions)
  - `GET /api/auth/sessions` & `DELETE /api/auth/sessions/:id` (device/session revocation)
  - `POST /api/auth/logout` & `POST /api/auth/logout-all`
  - `GET / PATCH /api/admin/admins/:userId` (manage `Department`, `Designation`, `can_approve_events`, `can_modify_facilities`, and promote/demote Admins)
- **Socket.io JWT Handshake (`backend/index.js`)**: Add `io.use(...)` verifying the short-lived 15-min access JWT (supplied via Socket.io `auth` callback and refreshed on reconnect via `/api/auth/refresh`), checking `User.Status === 'Active'` and `token_version`, and binding `socket.data.userId = user.User_id`. Ignore any client-supplied `User_id` in socket payloads.

---

## 4. R4 Plan: Ticket Booking Payment Wall

### 4.1 Observed Flaws & Exact File/Line Audit

1. **Missing Payment Schema, Pricing & Multi-Role Eligibility**:
   - `backend/models/Event.js` has no `is_paid`, `ticket_price_paise` (integer minor units), `currency`, `payment_mode`, or `allowed_roles` columns.
   - `backend/models/EventTicket.js` has no `order_id`, `payment_status`, `amount_paise`, or UTR/receipt fields.
   - `backend/routes/eventRoutes.js:13` hardcodes `requireRole('Student')` on `POST /api/events/rsvp`, and `frontend/src/pages/Events.jsx:103,384,436` blocks `Faculty/Staff`, `Club Organizer`, `Admin`, and `Visitor` users from claiming or buying event passes.
2. **Inventory Oversell Race Condition, Missing Uniqueness & Seat-Hold Absence**:
   - `backend/controllers/eventController.js:223-299` (`rsvpEvent`) reads `event.Current_rsvps` outside a transaction, creates `EventTicket`, and then executes `event.Current_rsvps += 1; await event.save()`. Concurrent requests can oversell `Max_capacity` arbitrarily.
   - `Event_Tickets` has no unique composite index preventing concurrent double-booking for the same `(Event_id, User_id)` when `RSVP_status IN ('PendingPayment', 'Confirmed', 'Waitlisted')`.
   - Paid checkouts require temporary seat holds (TTL) so an unpaid checkout does not permanently lock capacity or let another buyer steal the last seat mid-payment.
3. **Waitlist Promotion Stale-QR Bug & Unchecked-In Cancellation Gap**:
   - `backend/controllers/eventController.js:275,350-358`: `rsvpEvent` bakes `Status: Waitlisted` into the QR code image (`QR_payload`). When `cancelTicket` promotes a waitlisted ticket to `RSVP_status = 'Confirmed'`, it never regenerates `QR_payload`, leaving a confirmed attendee with a QR that still reads `Waitlisted` (and without notifying them).
   - `eventController.js:329-368` (`cancelTicket`) fails to reject cancellation of already `Checked_in === true` tickets (only the frontend `Events.jsx:515` hides the trash button; direct API callers can cancel after entry and free a seat!).
4. **Predictable Ticket Codes, Unsigned QRs & Unauthenticated PII Leak**:
   - `eventController.js:258` generates `TKT-${Event_id}-${User_id}-${Math.floor(1000 + Math.random() * 9000)}`—sequentially enumerable.
   - `eventController.js:268-276` encodes human-readable text with zero cryptographic signature, so anyone can forge a pass QR.
   - `backend/routes/eventRoutes.js:11` & `eventController.js:370-428` (`verifyPassPublic`): unauthenticated `GET /api/events/verify/:ticketCode` returns `attendeeName` and `attendeeRole` to anyone iterating `TKT-1-1-1000..9999`.
5. **Non-Atomic Gate Check-In, Missing Club Scoping & Manual-Only Scanner UI**:
   - `eventController.js:445-530` (`scanTicket`) checks `ticket.Checked_in` then saves (`Checked_in = true`) outside an atomic conditional `UPDATE`, allowing simultaneous double-entry scans; it also allows *any* `Club Organizer` to scan tickets for events belonging to *other* clubs.
   - `AdminDashboard.jsx:696-753` (`<form` at `706-733`), `ManagePortal.jsx:421-475`, and `VerifyPass.jsx` only provide manual text input for ticket codes—there is no live browser camera QR scanner.

### 4.2 Concrete Payment-Wall Architecture

#### A. Schema Extensions (`Event.js`, `EventTicket.js`, New `PaymentOrder.js` & `PaymentWebhookEvent.js`)
- **`Event.js` additions**: `is_paid` (`BOOLEAN`, default `false`), `ticket_price_paise` (`INTEGER`, default `0`, `>= 0`), `currency` (`STRING(3)`, default `'INR'`), `payment_mode` (`ENUM('FREE', 'SANDBOX_GATEWAY', 'UPI_INTENT_MANUAL', 'PAID_GATEWAY')`), `upi_vpa` (`STRING(100)`, nullable), `upi_payee_name` (`STRING(100)`, nullable), `allowed_roles` (`JSON/TEXT`, default `['Student', 'Faculty/Staff', 'Club Organizer', 'Visitor']`), `refund_policy` (`TEXT`, nullable).
- **`PaymentOrder.js`** (New model -> `Payment_Orders`):
  - `order_id` (UUID PK), `event_id` (FK), `user_id` (FK), `merchant_txn_ref` (`STRING(64)`, unique, e.g. `CS-ORD-...`), `provider` (`ENUM('RAZORPAY_SANDBOX', 'CASHFREE_SANDBOX', 'UPI_INTENT_MANUAL', 'RAZORPAY_LIVE', 'CASHFREE_LIVE')`), `provider_order_id` (`STRING(100)`, nullable), `provider_payment_id` (`STRING(100)`, nullable), `amount_paise` (`INTEGER`), `currency` (`STRING(3)`), `status` (`ENUM('Created', 'PendingVerification', 'Paid', 'Failed', 'Expired', 'RefundPending', 'Refunded')`), `seat_hold_expires_at` (`DATE`), `utr_reference` (`STRING(32)`, unique nullable for manual UPI), `payer_vpa` (`STRING(100)`, nullable), `verified_by` (FK -> `Users`, nullable), `verified_at` (`DATE`, nullable), `rejection_reason` (`STRING(255)`, nullable), `idempotency_key` (`STRING(64)`, unique).
- **`PaymentWebhookEvent.js`** (New model -> `Payment_Webhook_Events`): `id`, `provider`, `provider_event_id` (unique), `event_type`, `signature_valid` (`BOOLEAN`), `payload_json` (`TEXT`), `processed_at` (`DATE`). Prevents duplicate/replayed webhook execution.
- **`EventTicket.js` additions**: `order_id` (FK -> `Payment_Orders`, nullable for free events), `RSVP_status` expanded to `ENUM('PendingPayment', 'Confirmed', 'Waitlisted', 'Cancelled', 'Refunded')`, `qr_token_jti` (`STRING(64)`, unique), `Checked_in` atomic guard, plus partial/filtered unique index on `(Event_id, User_id)` for non-cancelled/non-refunded tickets.

#### B. Transactional Seat-Hold & State Machine
1. **Booking Initiation (`POST /api/events/:id/book`, replaces `Student`-only `/rsvp`)**:
   - Validate user role against `event.allowed_roles`, `event.Approval_status === 'Approved'`, `event.Status !== 'Cancelled'`, and event end time (`End_datetime > now`).
   - Run inside a serializable/atomic DB transaction:
     - Check no active/pending ticket exists for `(Event_id, User_id)`.
     - **If `is_paid === false`**: Atomically run `UPDATE Events SET Current_rsvps = Current_rsvps + 1 WHERE Event_id = :id AND Current_rsvps < Max_capacity`. If `affectedRows === 1`, issue `Confirmed` ticket; else issue `Waitlisted` ticket.
     - **If `is_paid === true`**: Atomically claim a **10-minute** seat hold (`Current_rsvps < Max_capacity`, incrementing `Current_rsvps` during hold) and create `PaymentOrder(status: 'Created', seat_hold_expires_at: now + 10m)` + `EventTicket(RSVP_status: 'PendingPayment')`. If full, return `409 Sold Out` (or join a paid waitlist that never auto-confirms for free).
2. **Seat-Hold Expiry & Rejected-UTR Seat Release**:
   - **Expiry Worker (Cron / `setInterval` every 60s)**: Transactionally mark expired `Created` orders (`seat_hold_expires_at < now`, excluding `PendingVerification` UTR submissions awaiting human review) as `Expired`, cancel linked `PendingPayment` tickets, and decrement `Events.Current_rsvps`.
   - **Rejected Manual-UTR Orders**: When an Organizer/Admin rejects a `PendingVerification` UTR submission (`POST /api/orders/:orderId/reject`), transactionally set `PaymentOrder.status = 'Failed'` (with `rejection_reason`), mark the linked `EventTicket` as `RSVP_status = 'Cancelled'`, atomically decrement `Events.Current_rsvps = GREATEST(0, Current_rsvps - 1)`, and trigger waitlist/seat-release logic.
3. **Waitlist Promotion & Cancellation Fixes (`cancelTicket`)**:
   - Block cancellation if `ticket.Checked_in === true` (`409 Cannot cancel a checked-in pass`).
   - For paid `Confirmed` tickets: transition order to `RefundPending` (auto-refund via gateway API in Sandbox/Live mode, or queue Finance/Organizer UPI refund checklist in Manual UPI mode) -> `Refunded` before releasing seat.
   - **Free vs. Paid Waitlist Promotion**:
     - For **free events (`is_paid === false`)**: promote the oldest `Waitlisted` ticket (`ORDER BY Booked_at ASC`) to `Confirmed` and **regenerate both the signed QR token and `QR_payload` image** inside the same transaction + trigger notification.
     - For **paid events (`is_paid === true`)**: **never** promote `Waitlisted -> Confirmed` directly (which would bypass payment). Either disable waitlists on paid events (`409 Sold Out`) or promote `Waitlisted -> PendingPayment` while creating a timed **10-minute** `PaymentOrder` hold (`seat_hold_expires_at = now + 10m`) and emailing/notifying the attendee with a payment link (issuing `Confirmed` + signed QR only after `Paid` verification).
4. **Cryptographic QR Passes, Scoped Gate Scan & Camera Scanner UI**:
   - Replace `TKT-Event-User-Rand` with opaque CSPRNG code `CS-${crypto.randomBytes(6).toString('hex').toUpperCase()}` and signed QR payload (`v1.<base64url(payload)>.<hmac_sha256_sig>` or Ed25519 JWT containing `{ jti, code, eid }`), embedding verification URL `${FRONTEND_URL}/verify?token=...`.
   - **Privacy-Safe Public Verify (`GET /api/events/verify`)**: Require signed token (not guessable ticket IDs), return only `{ valid, statusLabel, eventTitle, venue, startDatetime, checkedIn }` — **strip `attendeeName`, `email`, and `attendeeRole`** unless the caller is an authenticated `Admin` or authorized `Club Organizer` for that event.
   - **Atomic Gate Check-In (`POST /api/events/scan`)**: Enforce club/event ownership (`req.user.role === 'Admin' || event.Created_by === req.user.User_id || club.Lead_user_id === req.user.User_id`), verify HMAC signature, and execute atomic `UPDATE Event_Tickets SET Checked_in = true, Check_in_time = :now WHERE Ticket_id = :id AND RSVP_status = 'Confirmed' AND Checked_in = false`.
   - **Browser Camera QR Scanner**: Add **`html5-qrcode`** (Apache-2.0, $0) or **`@zxing/browser`** (Apache-2.0, $0) to `AdminDashboard.jsx`, `ManagePortal.jsx`, and `VerifyPass.jsx` with live camera preview, torch/camera switcher, audio/visual feedback, and manual fallback.

### 4.3 Zero-Cost Payment Wall Paths & R5 Fee Disclosure

| Path | Target Use Case | Flow & Technical Implementation | Cost |
| :--- | :--- | :--- | :--- |
| **Path A: Razorpay Test Mode / Cashfree Sandbox** | Development, CI/CD, staging, and academic evaluation | Full automated checkout SDK + server-side `orders.create` + HMAC-SHA256 webhook verification (`X-Razorpay-Signature` / `x-webhook-signature`) + `PaymentWebhookEvent` idempotency + automated refund API tests. | **₹0** (Sandbox/Test keys only; no real money moves) |
| **Path B: Direct NPCI UPI Intent QR + UTR Verification & Bank CSV Reconciliation** | **Zero-fee real-money production** for university clubs/events collecting INR | Backend generates signed order `CS-ORD-...` with **10-minute** hold -> renders payment QR via existing `qrcode` package -> student pays & submits 12-digit UTR -> order moves to `PendingVerification` -> Organizer/Campus Finance verifies against bank statement (manual click or bulk **bank CSV upload auto-matching `tr`/UTR/amount**) -> atomic `Paid` + `Confirmed` ticket + QR issued (or `Failed` + `Cancelled` + seat release on rejection).<br>**NPCI P2M vs. P2P Rule**: NPCI `upi://pay?pa=...&am=...&tr=<MERCHANT_TXN_REF>&mc=<MCC>` deep-link intent with `tr` fails post-PIN on consumer apps (GPay/PhonePe) if targeting a personal P2P VPA. Therefore, Path B uses a **verified institutional/club P2M Merchant VPA + `mc`** for `upi://pay?...&tr=...` intent, OR automatically falls back to a **static P2P QR (`upi://pay?pa=<VPA>&pn=...&am=...&cu=INR` without `tr`) + VPA copy + manual UTR submission** if only a personal VPA is configured. | **₹0 gateway fee, ₹0 AMC** *(Caveat: automated `tr` tracking requires a P2M Merchant VPA; static/P2P fallback requires manual UTR/CSV verification and settlement is asynchronous)* |

> **R5 EXPLICIT NON-FREE CAPABILITY FLAG — Automated Real-Money Payment Gateways**:
> There is **NO zero-fee automated production option** in India or globally for instant, webhook-confirmed real-money settlement and automated refunds across credit/debit cards, netbanking, wallets, and gateway-managed UPI:
> - **Razorpay** charges ~**2.00% + 18% GST** per domestic transaction after any temporary welcome waiver (capped at first ₹5L GMV or 90 days; excludes corporate/international/Amex/EMI).
> - **Cashfree** charges ~**1.95% + 18% GST** after any welcome cap (first ₹20L GMV; GST on standard fee structure and exclusions still apply).
> - **Stripe / International gateways** similarly charge ~2.9%+ plus currency/cross-border fees.
> - All live payment gateways require verified institutional/business **KYC, PAN, GST/trust registration, and bank settlement accounts**.
> **User Action Required**: Select Path B (Direct UPI Intent + UTR/CSV reconciliation) to preserve strict ₹0 transaction fees, or explicitly approve live gateway fees + institutional KYC before enabling `PAID_GATEWAY` mode.

---

## 5. R4 Plan: Live Map & Real-Time Wayfinding

### 5.1 Observed Flaws & Exact File/Line Audit

1. **OSMF Tile Policy Violation & External Icon CDN**:
   - `frontend/src/components/CampusMap.jsx:602-605` loads `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` directly in Leaflet's `<TileLayer>`, which violates the OpenStreetMap Foundation Tile Usage Policy for production applications (missing custom User-Agent, production traffic forbidden; subject to tile replacement/HTTP 403/418 blocking).
   - `CampusMap.jsx:23-28` fetches default Leaflet marker PNGs from `https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/...` instead of bundled assets.
2. **Non-Real-Time GPS & Static Coordinate Fallback**:
   - `CampusMap.jsx:234-281` (`handleStartBeacon`) calls `navigator.geolocation.getCurrentPosition()` only **once** when starting a beacon, with a hardcoded bounding-box check (`dLat < 0.0016 && dLng < 0.0018`) that silently snaps out-of-bounds users to `[23.0371, 72.5528]`.
   - There is no `navigator.geolocation.watchPosition()` listener, no continuous live GPS streaming, no "My Location" blue dot + accuracy circle, and no server-side campus boundary enforcement.
3. **Broken Socket.io Persistence, Uniqueness Bug & Global Privacy Leak**:
   - `backend/models/UserLiveLocation.js` does not declare `unique: true` on `User_id` (allowing duplicate live-location rows per user).
   - `backend/index.js:44-74` handles `shareLocation` via `UserLiveLocation.update(...)`—for any user without an existing row, `update` silently affects `0` rows while still broadcasting `io.emit('peerLocationUpdate', data)`. Because `data` lacks the `User` object, `CampusMap.jsx:686` falls back to `'Peer'`.
   - `backend/controllers/p2pController.js:23-35,74`: `getActivePeers` returns **every active user globally** to any authenticated non-visitor user (and `P2PLocation.Receiver_id` is hardcoded to `req.user.User_id` at line 74 and never used for access control). Session expiry only runs lazily when someone polls `GET /api/p2p/active` (lines 9-21).
4. **Routing Algorithm & UX Defects (`locationController.js`, `CampusMap.jsx`, `MapPage.jsx`)**:
   - `locationController.js:184-351` (`calculateRoute`):
     - `findNearestNode` (lines 16-36) snaps only to a single node (ignoring perpendicular projection onto nearby edges) and requires `fromLocationId` / `toLocationId` (cannot route from live GPS `(lat, lng)`).
     - `avoidStairs === 'true'` adds a `5000` meter penalty (`locationController.js:245`) rather than excluding stair edges—if a destination is only reachable via stairs, it silently routes over stairs without returning an accessibility warning.
     - Disconnected graph fallback: if `endNode` is unreachable, `pathIds` (lines 285-293) still appends `endNode` with `totalMeters = 0`, and line 333 (`Math.round(totalMeters) || Math.round(haversineMeters(...))`) returns a straight-line distance as if it were a real path!
   - `CampusMap.jsx:661-675` (`"Navigate to Venue"` button + `onClick`) hardcodes the origin to `locations.find((l) => l.Location_id !== loc.Location_id)` (an arbitrary building instead of the user's GPS or selected origin).
   - `Dashboard.jsx:305` links to `/map?to=<id>`, but `CampusMap.jsx:153-159` only opens the popup and flies to the coordinates without opening Route Planner or calculating a route.
   - Venue popups do not show upcoming/live events at that building, there is no indoor floor-plan GeoJSON overlay, and `App.jsx:132` (`h-screen overflow-hidden`) + `MapPage.jsx:10` + `CampusMap.jsx:297` (`h-auto md:h-full`) clip/squish the map on mobile viewports.

### 5.2 Concrete Zero-Cost Live Map & Wayfinding Architecture

1. **Zero-Cost Vector Tiles & Rendering Engine (R5 Verified)**:
   - Migrate from Leaflet + OSM raster tiles to **MapLibre GL JS** (`maplibre-gl`, BSD-3-Clause, $0) + `react-map-gl` (or clean MapLibre wrapper) using **OpenFreeMap** (`https://tiles.openfreemap.org/styles/liberty` — $0, no API key, unlimited views, commercial use allowed).
   - Provide **Protomaps** `.pmtiles` (open-source, single-file Ahmedabad extract served via static host/CDN or Cloudflare R2) as an offline/self-hosted fallback style URL.
   - Bundle all custom POI/peer markers locally (remove `cdnjs.cloudflare.com` icon URLs).
2. **Continuous Live GPS, Geofencing & Privacy-Scoped Peer Radar**:
   - Use `navigator.geolocation.watchPosition({ enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 })` to render the user's live position marker + accuracy radius circle and stream updates (throttled every 5s or >5m movement) while beacon sharing is active.
   - **Server-Side Geofence & Upsert**: Enforce Ahmedabad University campus polygon (Ray-casting point-in-polygon check around `AU_BOUNDARY_POLYGON` + tolerance buffer) in `p2pController.js` and Socket.io handlers; add `unique: true` on `UserLiveLocation.User_id` and replace `update()` in `backend/index.js` with `upsert()` + full `User` metadata enrichment; run a 60-second background expiry sweep (`setInterval`).
   - **Peer Privacy Controls**: Add `share_scope` (`ENUM('AllCampus', 'ClubMembers', 'InviteOnly', 'SpecificUsers')`) and a `P2P_Share_Targets` / `P2P_Invite` mechanism so `P2PLocation.Receiver_id` (or share codes) actually restricts who receives `peerLocationUpdate` Socket.io room emissions (`socket.join('user:' + userId)`).
3. **Upgraded Wayfinding & Map UX**:
   - **Routing Accessibility Schema Gap (`MapPathEdge.js`, `seed.js:410-432`, `MapPathNode.js`)**: In `backend/seed.js:410-432` (`rawEdges`), every upper-floor vertical edge (`GICT 2F`, `SAS 1F`, `AMSOM 2F`, `Central Library 1F`, `Wellness 1F` at lines `412,414,422,425-426,429`) currently sets `is_stairs = true` because `MapPathEdge.js` lacks an `edge_type` / `is_elevator` column—meaning hard-excluding `is_stairs = true` would cause every upper-floor venue to return `422`. Plan adding `edge_type: ENUM('corridor', 'stairs', 'elevator', 'ramp')` (or `is_accessible` + `is_elevator`) to `MapPathEdge.js`, seeding parallel campus elevator/ramp edges alongside stairs, and removing/deprecating the unused `MapPathNode.Connected_nodes` column (`MapPathNode.js:21`, populated in `seed.js:443-445` at line `444` but never read by `locationController.js`).
   - **Backend Routing (`locationController.js`)**:
     - Support `fromLat` / `fromLng` (live GPS) in addition to `fromLocationId`, projecting onto the nearest graph edge/node.
     - When `avoidStairs=true`, filter out `edge_type === 'stairs'` (`is_stairs = true` without elevator/ramp) cleanly; if no accessible path exists, return `422` (`{ accessiblePathAvailable: false, fallbackAvailable: true }`) instead of silently routing over stairs.
     - Detect disconnected graphs (`!dist.has(endNode.Node_id) || dist.get(endNode.Node_id) === Infinity`) and return an explicit `422 No walkable path found` instead of faking a straight-line route.
     - Keep Dijkstra/A* inside our Node/DB backend ($0; **never** call public `router.project-osrm.org` in production).
   - **Frontend Map UX (`CampusMap.jsx`, `MapPage.jsx`)**:
     - Fix `"Navigate to Venue"` and `/map?to=<id>` to default origin to live GPS (if on campus) or Main Gate (`University Road Main Gate & Reception`), automatically open Route Planner, and draw the route.
     - Fetch `GET /api/events` to display a **"Happening Here / Next Event"** badge and quick-RSVP link inside venue popups.
     - Add floor-level indoor corridor/room GeoJSON overlay (`Floor_level` selector filtering indoor polygons & path nodes on Ground / 1st / 2nd / 3rd floors).
     - Fix mobile responsive layout (`min-h-[calc(100dvh-72px)]` with collapsible bottom-sheet venue drawer on `< md` viewports).

---

## 6. R2/R4 Plan: Additional Discovered Gaps & Production Essentials

Beyond authentication, payments, and live maps, direct inspection identified the following production blockers:

### 6.1 Database Engine, Foreign Keys & Schema Migrations
- **Findings**: `backend/config/database.js` and `backend/index.js:80` run local SQLite with `sequelize.sync()` and **never execute `PRAGMA foreign_keys = ON`** at runtime (only `backend/seed.js:24-26` sets it during seeding). Consequently, FK violations are silently ignored at runtime, concurrent writes risk `SQLITE_BUSY`, and ephemeral container hosts (Render/Koyeb) wipe `campussync.sqlite` on redeploy. `mysql2` in `backend/package.json:17` is unused. Additionally, **Sequelize v6 (`sequelize@^6.37.8`) has no native remote `@libsql/client` dialect** (so Turso cannot drop into Sequelize without replacing the ORM with Drizzle/Prisma, while local embedded replicas break on ephemeral PaaS filesystems), and PostgreSQL `Op.like` is **case-sensitive** (breaking `locationController.js:72,75-76` search filters).
- **Plan**:
  1. Immediately enable `PRAGMA foreign_keys = ON;` and `PRAGMA journal_mode = WAL;` via Sequelize `afterConnect` hook for local dev SQLite.
  2. Replace `sequelize.sync()` in `backend/index.js:80` with versioned **Sequelize migrations (`umzug` or `sequelize-cli`)** so schema changes are deterministic and rollback-safe (including explicit Postgres `ALTER TYPE` migrations for `DataTypes.ENUM` fields).
  3. Designate **Neon Serverless PostgreSQL** (free tier: 1 GB storage, 100 CU-hours/mo, scales to zero after 5 min idle, $0) using `pg` + `pg-hstore` as the **primary Sequelize v6 production database**, removing unused `mysql2` (keep Turso/libSQL only as an alternative if migrating off Sequelize to Drizzle/Prisma).
  4. Switch `Op.like` to dialect-aware case-insensitive `Op.iLike` (Postgres) / `LOWER()` in `backend/controllers/locationController.js:72,75-76` so venue/floor search works identically on Postgres and SQLite.

### 6.2 API Hardening, Validation, Pagination & Observability
- **Findings**: Zero `zod`/`joi` request validation (raw `req.body` passed to Sequelize), no Express 5 global error-handling middleware or JSON 404 handler in `backend/index.js`, no `helmet` security headers, no `compression`, `GET /` does not verify DB connectivity, and `getEvents`, `getLocations`, `getUsers`, `getAnnouncements`, and `getAuditLogs` return unbounded arrays without pagination.
- **Plan**:
  - Add `helmet`, `compression`, strict `CORS_ORIGIN` allowlist, `pino` structured JSON logging + request-ID correlation, global 404 & 4-arg error middleware, `GET /healthz` (executes `SELECT 1`), and `zod` schema validation middleware on all routes.
  - Add `?page=&limit=` (default `limit=20, max=100`) pagination metadata (`{ data, total, page, totalPages }`) to all collection endpoints.

### 6.3 Authorization, Cross-Tenant Leaks & Missing Domain Features
- **Findings**:
  1. **Event Edit/Approval Mismatch**: `backend/routes/eventRoutes.js:7` allows `Faculty/Staff` to create events, while `eventRoutes.js:17` (`PUT /api/events/:id`) restricts edits to `'Admin', 'Club Organizer'`, blocking Faculty from editing or cancelling events they created.
  2. **Club Ownership & Status Bypass**: `eventController.js:64` lets any `Club Organizer` create events under **any** `Club_id`, including `Pending`/`Rejected` clubs or clubs led by someone else (`Club.Lead_user_id`).
  3. **Cross-Club PII & Audit Leaks**: `eventController.js:430-443` (`getEventAttendees`) and `532-554` (`getAuditLogs`) allow any `Club Organizer` to read attendee emails and gate scan logs for **all** clubs' events.
  4. **Event Category Heuristic Hack**: `Event` lacks a `Category` column—`Events.jsx:79-96,186-190` and `Dashboard.jsx:87-110` guess categories and badges by matching substrings in `Event.Title` (e.g., `"ai"`, `"drone"`).
  5. **Incomplete Club, Announcement & Map-Graph CRUD**: `clubController.js` lacks `PUT/DELETE /api/clubs/:id` and club roster/membership; `announcementController.js` lacks `PATCH` edit/archive (`Announcement.Status = 'Archived'` is unreachable) and allows Organizers to post under any `Club_id` or `Campus` scope; `AdminDashboard.jsx` has no UI for `LocationCategories` or `Map_Path_Nodes` / `Map_Path_Edge` CRUD (`Map_Path_Edge` & `Map_Path_Nodes` are locked to `seed.js`).
  6. **Missing Notification & Media Pipeline**: `nodemailer` is only wired inside `forgotPassword`; there are no email or in-app notifications for account approvals, event approvals/reschedules/cancellations, waitlist promotions, or payment confirmations, and no event poster / club logo upload (free option: **Cloudinary** 25 credits/mo or **Supabase Storage** 1 GB free).
- **Plan**: Add `Event.Category` column + UI selector; enforce `Club.Status === 'Approved'` and `Club.Lead_user_id` ownership across `createEvent`, `getEventAttendees`, `getAuditLogs`, `scanTicket`, and `createAnnouncement`; allow `Faculty/Staff` to edit own events; build Admin CRUD tabs for `LocationCategories` and `MapPathNodes`/`MapPathEdges` (interactive map node/edge editor); add `Notification` table + `GET /api/notifications` + Brevo/Resend email worker; add signed upload endpoint to Cloudinary/Supabase Storage.

### 6.4 Frontend Production Hardening & UX Completeness
- **Findings**:
  - `frontend/src/lib/api.js:1` hardcodes `'http://localhost:5000'` instead of reading `import.meta.env.VITE_API_URL` (completely breaks any non-localhost deployment).
  - `frontend/src/App.jsx:138` maps `<Route path="*" element={<Dashboard />} />`, masking broken URLs instead of rendering a 404 Not Found page.
  - Zero React `ErrorBoundary`, unused `ThemeContext.jsx` & `Logo.jsx` & Vite template SVGs (`assets/react.svg`, `assets/vite.svg`, `public/favicon.svg`, `public/icons.svg`), 9 `oxlint` warnings, single 715 kB JS bundle (no `React.lazy` code-splitting), monolithic `AdminDashboard.jsx` (1,035 lines) & `ManagePortal.jsx` (690 lines), no past-event archiving filter, and no `.ics` calendar export.
- **Plan**: Use `import.meta.env.VITE_API_URL` with fail-clear warning; add React `ErrorBoundary` + `NotFound` route; remove dead `ThemeContext.jsx`/template SVGs; fix all 9 `oxlint` warnings (`0 warnings, 0 errors`); split `AdminDashboard.jsx` and `ManagePortal.jsx` into modular components under `frontend/src/components/admin/` with `React.lazy` route splitting; add Upcoming/Past event tabs, `.ics` download, and accessible ARIA attributes.

### 6.5 Automated Testing & CI/CD
- **Findings**: Zero unit, integration, or E2E tests (`backend/package.json` `"test"` exits 1), and no `.github/workflows/` directory.
- **Plan**: Add **Vitest** + **Supertest** (API integration tests covering RBAC, race-condition `rsvpEvent`/`book`, OTP lockout, routing edge cases) and **Playwright** (E2E auth, booking/payment, QR verify, map route). Run lint + build + Vitest + Playwright on every PR via **GitHub Actions** (unlimited free minutes on public repositories).

---

## 7. R5 Zero-Cost Verification Matrix & Non-Free Capabilities Disclosure

### 7.1 Verified Free-of-Cost Tools, Libraries & Services

| Category | Recommended Choice | License / Plan | Verified Free Quota & Terms | Caveats / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Bot Protection** | **Cloudflare Turnstile** | Free Tier | **Unlimited** challenge requests & `siteverify` calls; up to **20 widgets**, 10 hostnames/widget | 7-day analytics; Cloudflare branding shown (enterprise-only removal). |
| **Transactional Email** | **Brevo** (or **Resend**) | Free Plan | Brevo: **300 emails/day** (~9,000/mo). Resend: **100 emails/day & 3,000/mo** | Brevo adds small footer; Resend requires custom domain DNS verification for external recipients. |
| **QR Gen & Camera Scan** | `qrcode` (installed) + `html5-qrcode` / `@zxing/browser` | MIT / Apache-2.0 | **100% free OSS**, runs locally in Node & browser | Requires HTTPS in production for browser `getUserMedia` camera access. |
| **Map Renderer & Tiles** | **MapLibre GL JS** + **OpenFreeMap** (or self-hosted **Protomaps** `.pmtiles`) | BSD-3-Clause / Open | **Unlimited** vector tile views, **no API key**, commercial use allowed | OpenFreeMap is community-hosted (keep Protomaps `.pmtiles` backup ready). |
| **Database** | **Neon** Serverless Postgres (Primary for Sequelize v6) | Free Tier | **1 GB** storage, 100 CU-hrs/mo, 100 projects, 5 GB egress | Computes sleep after 5 min idle (sub-second cold wake). *(Turso libSQL 5 GB free requires migrating off Sequelize v6 to Drizzle/Prisma)* |
| **Media Storage** | **Supabase Storage** (or **Cloudinary**) | Free Tier | Supabase: **1 GB** storage, 5 GB egress (no card). Cloudinary: **25 monthly credits** (~25 GB or 25k transforms) | Supabase free projects pause after **7 days of zero DB activity**. |
| **Validation, Logging & Security** | `zod`, `helmet`, `compression`, `express-rate-limit`, `pino`, `umzug`, `@fontsource/*` | MIT / ISC | **100% free OSS** npm packages | Zero external API fees. |
| **Testing & CI/CD** | **Vitest**, **Supertest**, **Playwright**, **GitHub Actions** | MIT / Apache-2.0 | **Unlimited CI minutes** on standard GitHub-hosted runners for public repos | Standard runners only (larger runners are billed). |
| **Static Frontend Hosting** | **Cloudflare Pages** (or **Vercel Hobby**) | Free | Cloudflare Pages: unlimited static requests/bandwidth. Vercel Hobby: generous free tier | Vercel Hobby is restricted to **non-commercial/personal** projects; institutional/commercial use should prefer Cloudflare Pages (with Pages Functions `/api/*` proxy or custom same-site domain for `httpOnly` cookies). |
| **Backend Hosting** | **Render** Free Web Service | Free ($0) | **750 hrs/mo** free web service, **no credit card required** | **Idle sleep caveat** (spins down after 15 min inactivity; disconnects active Socket.io peers—see Section 7.2). |
| **Payment Wall (Zero-Fee)** | **Razorpay/Cashfree Sandbox** (Dev) & **Direct NPCI UPI Intent QR + UTR/CSV Reconciliation** (Prod) | Free | **₹0** gateway fee, **₹0** AMC | Direct UPI requires manual or bank-CSV reconciliation; no instant automated PG webhooks. |

### 7.2 Capabilities Without a Zero-Cost Production Option / Caveats Requiring User Decision

Before choosing any paid upgrade or third-party account, please review these explicitly flagged limitations:

1. **Automated Real-Money Payment Gateway Processing (NO Zero-Fee Production Option)**:
   - Instant, webhook-verified real-money acceptance and automated refunds across cards, netbanking, wallets, and gateway-managed UPI (e.g., Razorpay ~**2.00% + 18% GST**, Cashfree ~**1.95% + 18% GST**, Stripe) has **no permanent zero-fee production option**. Promotional "0%" welcome offers are capped by GMV/time (₹5L/90d on Razorpay, ₹20L on Cashfree), exclude certain instruments, and still require verified institutional KYC, PAN, and GST handling.
   - *Free alternative provided*: Direct NPCI UPI Intent QR + UTR + bank CSV reconciliation (₹0 fee), plus Sandbox mode for testing.
2. **SMS OTP Verification on `User.Phone` (NO Zero-Fee Production Option)**:
   - Sending transactional SMS OTPs in India mandates TRAI **DLT Entity Registration (₹5,900 one-time incl. GST)** plus per-SMS carrier fees (~₹0.16–₹0.25+/SMS via MSG91/Twilio; Twilio trial only sends to manually verified numbers).
   - *Free alternative provided*: Email OTP / signed magic verification links (via Brevo/Resend) and optional authenticator-app TOTP (`otplib`, $0).
3. **Always-On WebSocket Backend Hosting (Free-Tier Idle Sleep Caveat)**:
   - **Render Free** sleeps after **15 minutes of inactivity** (30–50s cold starts and dropped Socket.io connections).
   - **Koyeb Free** now requires a **credit card on file** (with temporary pre-authorization) for signup.
   - **Railway** provides an initial 30-day / $5 trial followed by a Free tier with a **$5/month recurring usage credit** (after which idle services sleep/pause once exhausted—not a guaranteed always-on free WebSocket host).
   - *Implication*: Real-time Socket.io Peer Radar requires automatic client reconnect with `/api/auth/refresh` token renewal + REST catch-up on Render Free, or an always-on paid tier (~$5–$7/mo) or university-hosted VM/Docker server ($0 if institutional hardware exists).
4. **Cloudflare R2 Storage Card-on-File Caveat**:
   - While Cloudflare R2 provides 10 GB/mo free storage with zero egress fees, activating R2 billing pipelines may prompt for a payment method on file. Keep **OpenFreeMap** as primary map tiles and **Supabase Storage / Cloudinary** (no card required) for media uploads.
5. **Prohibited Public Mapping Endpoints & Commercial UI**:
   - Direct `tile.openstreetmap.org` (`CampusMap.jsx:602-605`) and public `router.project-osrm.org` demo servers forbid production traffic and will throttle/ban the app.
   - `@reactbits-starter` / React Bits Pro (`PerspectiveGrid`) is commercial and non-redistributable (already removed in M1).

---

## 8. Prioritized Execution Roadmap (`P0 -> P1 -> P2 -> P3`)

| Phase | Scope & Key Deliverables | Primary Target Files | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **P0: Critical Security, DB Foundations & Config** | Remove hardcoded `JWT_SECRET` fallback; fail-fast env validation; enable `PRAGMA foreign_keys = ON` + `umzug` migrations; migrate to Neon Postgres (`pg`) / remove `mysql2` & `three`; replace hardcoded `API_BASE` with `VITE_API_URL`; gate/sanitize `seed.js` & `DEMO_USERS`; add `helmet`, strict CORS, `express-rate-limit`, `zod`, `pino`, global error/404 handlers, DB `/healthz`. | `backend/middleware/auth.js`, `backend/index.js`, `backend/config/database.js`, `backend/seed.js`, `backend/package.json`, `frontend/package.json`, `frontend/src/lib/api.js`, `frontend/src/context/AuthContext.jsx`, `frontend/src/pages/Login.jsx` | App fails startup if `JWT_SECRET` missing; `VITE_API_URL` drives all requests; zero `devOtp` or demo shortcuts in `production`; FKs enforced at runtime. |
| **P1: R3 Auth, Sessions, RBAC & Account Governance** | `httpOnly` refresh cookie + rotation + `token_version` revocation; `EmailVerification` & `PasswordReset` HMAC-OTP with 5-attempt lockout; `Register.jsx` `College_id` + strong password Zod rules + institutional domain check + Cloudflare Turnstile; fix `Rejected` re-reg takeover; fix `Admin` missing-row bypass; scope `Faculty/Staff` & `Club Organizer` data access; self-service `/account` & Admin management UI; Socket.io JWT handshake. | `backend/models/{User,Admin,PasswordReset}.js`, new `RefreshToken.js` & `EmailVerification.js`, `backend/controllers/{auth,user,club,event,location,announcement}Controller.js`, `backend/routes/*`, `frontend/src/pages/{Register,Login,ManagePortal,AdminDashboard}.jsx`, new `AccountPage.jsx`, `frontend/src/context/AuthContext.jsx` | Refresh rotation + reuse detection verified; `Rejected` takeover blocked; OTP brute-force locked after 5 tries; Socket.io rejects unauthenticated clients; cross-club leaks closed. |
| **P2: R4 Payment Wall & Real-Time Map Overhaul** | **Payments**: `PaymentOrder` & `PaymentWebhookEvent` models; atomic `Current_rsvps` seat-hold & expiry sweeper; `allowed_roles` multi-role booking; Razorpay/Cashfree Sandbox + Direct NPCI UPI Intent QR + UTR/CSV reconciliation; HMAC-signed QR tokens + waitlist QR regeneration; privacy-safe `/verify`; scoped atomic gate scan + `html5-qrcode` camera scanner.<br>**Map**: MapLibre GL JS + OpenFreeMap/Protomaps; `watchPosition` live GPS + campus polygon geofence; `UserLiveLocation.User_id` unique + Socket upsert + peer privacy scopes; strict `avoidStairs`, disconnected-graph 422, `?to=` auto-routing, venue event popups, indoor GeoJSON layer, mobile layout fix. | `backend/models/{Event,EventTicket,UserLiveLocation,P2PLocation}.js`, new `PaymentOrder.js`, `PaymentWebhookEvent.js`, `backend/controllers/{event,location,p2p}Controller.js`, new `paymentController.js`, `backend/routes/eventRoutes.js`, `frontend/src/components/CampusMap.jsx`, `frontend/src/pages/{Events,VerifyPass,ManagePortal,AdminDashboard,MapPage}.jsx` | Concurrent RSVP/booking stress test never oversells `Max_capacity`; waitlisted promotion regenerates valid QR; UPI Intent + Sandbox webhooks idempotent; live GPS + `?to=` routing + camera QR scan verified E2E. |
| **P3: Feature Completeness, UX Polish, Testing & CI/CD** | Add `Event.Category` column + UI; Admin CRUD for `LocationCategories` & `MapPathNodes`/`Edges`; Club edit/delete/roster; Announcement edit/archive; Email + in-app Notifications; Cloudinary/Supabase media upload; self-host `@fontsource/*` + local media; fix 9 `oxlint` warnings, `ErrorBoundary`, 404 route, `React.lazy` chunk splitting, `.ics` export; Vitest + Supertest + Playwright + GitHub Actions CI/CD. | `backend/models/{Event,Announcement}.js`, new `Notification.js`, `backend/tests/*`, `frontend/src/pages/*`, `frontend/src/components/admin/*`, `frontend/index.html`, `.github/workflows/ci.yml` | `oxlint` exits `0` with **0 warnings, 0 errors**; bundle chunks `< 500 kB`; Vitest + Supertest + Playwright suites pass in GitHub Actions on public repo. |
