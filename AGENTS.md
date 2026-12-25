# AGENTS.md — CampusSync Engineering Context & Change Log

> **MANDATORY INSTRUCTION FOR EVERY AI AGENT & CONTRIBUTOR**
>
> 1. **Read this file first** before inspecting, planning, or modifying CampusSync.
> 2. **After every successful change**, you **MUST** update this file before finishing your turn:
>    - Append a concise entry to **Section 9 (Change Log)** with date, summary, modified/added/deleted file paths, and verification results.
>    - Keep **Sections 2–8** accurate whenever routes, models, env variables, dependencies, security invariants, or roadmap status change.
> 3. **Never write secret values** (API keys, SMTP passwords, JWT secrets, cookies, or personal `.env` contents) into this file or any tracked file.
> 4. **Zero-cost constraint:** Every newly added library, API, tile provider, email sender, or payment integration must be free of cost unless the project owner explicitly approves a paid option first.

---

## 1. Project Overview

**CampusSync** is a university campus navigation, events, clubs, announcements, and consent-based peer location platform (Ahmedabad University coordinates).

- **Repository:** `https://github.com/yash-2505/CampusSync` (public, branch `main`)
- **Current Stage:** Pillar 1 complete (auth, sessions, Gmail SMTP OTP, Indian phone validation, pending-registration staging with cancel/discard, RBAC hardening, security headers, Socket.io auth, self-service `/account`). Pillars 2–4 remain queued (see Section 8).
- **Workflow Preference:** Implement major pillars **one at a time** and wait for owner approval after each pillar.

---

## 2. Stack & Runtime Architecture

| Layer | Technologies |
| :--- | :--- |
| **Backend (`backend/`)** | Node.js (CommonJS), Express 5 (`^5.2.1`), Sequelize 6 (`^6.37.8`), SQLite (`sqlite3@^6.0.1`), Socket.io (`^4.8.3`), `jsonwebtoken`, `bcryptjs`, `nodemailer`, `qrcode`, `zod`, `disposable-email-domains`, `helmet`, `compression`, `cookie-parser`, `express-rate-limit`, `cors`, `dotenv` |
| **Frontend (`frontend/`)** | React 19 (`^19.2.8`), Vite 8 (`^8.3.0`), Tailwind CSS 3, React Router 7, Leaflet + React-Leaflet (`^1.9.4` / `^5.0.0`), `socket.io-client`, `gsap`, `lucide-react`, `canvas-confetti`, `oxlint` |
| **Local Ports** | Frontend: `http://localhost:5173` · Backend API & Socket.io: `http://localhost:5000` |
| **Local Data** | `backend/campussync.sqlite` (gitignored; WAL mode + `PRAGMA foreign_keys = ON`) |

---

## 3. Repository Map

```text
CampusSync/
├── AGENTS.md                        # Single source of truth for AI agents & changelog
├── LICENSE                          # MIT + Third-Party Notices (React Bits, Unsplash)
├── README.md                        # Public project overview and quickstart
├── .gitignore
├── backend/
│   ├── .env.example                 # Required env variable template (no real values)
│   ├── index.js                     # Express + Socket.io bootstrap, middleware, routes, 404/error handlers
│   ├── seed.js                      # Dev-only fixture seeder (requires --confirm-dev-seed & non-prod)
│   ├── package.json                 # Backend manifest (license: MIT)
│   ├── config/
│   │   ├── database.js              # Sequelize SQLite config with PRAGMA foreign_keys=ON & WAL
│   │   ├── env.js                   # Fail-fast env loader & validation (no secret fallbacks)
│   │   └── migrations.js            # Idempotent startup schema migrations + role seeding
│   ├── middleware/
│   │   └── auth.js                  # resolveUserFromToken, authenticate, optionalAuth, requireRole, fail-closed admin checks
│   ├── models/                      # 18 Sequelize models (listed in Section 5)
│   ├── controllers/                 # auth, user, club, location, event, p2p, announcement
│   ├── routes/                      # 7 Express routers mounted under /api/*
│   └── utils/
│       ├── mailer.js                # Nodemailer Gmail App Password SMTP helper + HTML templates
│       ├── tokens.js                # 15m access JWT, SHA-256 refresh cookie, HMAC OTP, CSPRNG helpers
│       └── validation.js            # Zod schemas, normalizeIndianPhone (+91[6-9]XXXXXXXXX), validate()
└── frontend/
    ├── .env.example                 # VITE_API_URL template
    ├── index.html                   # App shell (favicon: /campus_logo.svg)
    ├── components.json              # UI config
    ├── package.json                 # Frontend manifest
    ├── public/                      # campus_logo.svg, campus_hero.jpg, campus_lab.jpg, campus_event.jpg, campus_cta.jpg
    └── src/
        ├── main.jsx / App.jsx       # Router, auth hydration screen, role guards, /account, 404 NotFound
        ├── index.css
        ├── assets/campusMedia.js    # Local + Unsplash image manifest
        ├── context/AuthContext.jsx  # In-memory session state (no localStorage tokens)
        ├── hooks/useScrollReveal.js
        ├── lib/
        │   ├── api.js               # VITE_API_URL fetch wrapper, credentials:include, single-flight 401 refresh
        │   ├── validation.js        # Client Indian phone normalizer & password strength evaluator
        │   └── utils.js
        ├── components/
        │   ├── CampusMap.jsx        # Leaflet map, Dijkstra UI, Peer Radar (Socket.io auth wired)
        │   ├── layout/{Navbar,Footer}.jsx
        │   └── ui/{ClickSpark,CursorGrid,PillNav}.*  # React Bits primitives (MIT + Commons Clause)
        └── pages/
            ├── Dashboard.jsx
            ├── Events.jsx
            ├── MapPage.jsx
            ├── Login.jsx            # Real login, inline email-verify modal, OTP password reset
            ├── Register.jsx         # Indian phone, College ID, strength meter, OTP verify + Cancel Registration
            ├── AccountPage.jsx      # Profile edit, password change, active session viewer/revoker
            ├── ManagePortal.jsx     # Faculty/Staff pending-student queue (no Phone PII) & Organizer console
            ├── AdminDashboard.jsx   # Full Admin management console
            └── VerifyPass.jsx       # Public ticket lookup (to be hardened in Pillar 2)
```

---

## 4. Environment Variables (Names Only)

### `backend/.env`
- `PORT` (default `5000`), `NODE_ENV` (`development` | `production`)
- **Required secrets (min 32 chars each, no placeholder prefixes):** `JWT_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HMAC_SECRET`
- **Session & cookie:** `ACCESS_TOKEN_TTL` (`15m`), `REFRESH_TOKEN_TTL_DAYS` (`7`), `COOKIE_SECURE` (`false` local HTTP / `true` prod HTTPS), `COOKIE_SAME_SITE` (`lax`)
- **CORS & links:** `CORS_ORIGIN` (comma-separated allowlist; `*` forbidden in prod), `FRONTEND_URL`
- **Optional institutional restriction:** `ALLOWED_CAMPUS_DOMAINS` (comma-separated; blank allows Gmail/external domains)
- **Gmail SMTP (project sender account + 16-char Google App Password):** `SMTP_HOST` (`smtp.gmail.com`), `SMTP_PORT` (`465`), `SMTP_SECURE` (`true`), `SMTP_USER`, `SMTP_PASS` (spaces stripped automatically), `SMTP_FROM`
- **Optional DB override:** `SQLITE_STORAGE` (absolute path for isolated tests)

### `frontend/.env`
- `VITE_API_URL` (e.g., `http://localhost:5000`)

---

## 5. Database Models (18 Tables)

- **Auth & Accounts:** `Roles` (`Role.js`), `Users` (`User.js` — includes `email_verified`, `email_verified_at`, `token_version`, `last_login_at`, `failed_login_attempts`, `locked_until`, `rejection_reason`), `Admin` (`Admin.js`), `Refresh_Tokens` (`RefreshToken.js` — `token_hash`, `family_id`, `csrf_hash`, `user_agent`, `ip_address`, `expires_at`, `revoked_at`, `replaced_by_id`), `Pending_Registrations` (`PendingRegistration.js` — ephemeral 15-min staging table before OTP verify), `Email_Verifications` (`EmailVerification.js` — legacy unverified-user OTP fallback), `Password_Resets` (`PasswordReset.js` — `otp_hash`, `attempts`, `invalidated_at`; legacy `OTP_Token` nulled).
- **Campus & Map:** `Location_Categories` (`LocationCategory.js`), `Campus_Locations` (`CampusLocation.js`), `Map_Path_Nodes` (`MapPathNode.js`), `Map_Path_Edge` (`MapPathEdge.js`), `User_Live_Location` (`UserLiveLocation.js`), `P2P_Locations` (`P2PLocation.js`).
- **Clubs, Events & Ticketing:** `Clubs` (`Club.js`), `Events` (`Event.js`), `Event_Tickets` (`EventTicket.js`), `Turnstile_Audit_Log` (`TurnstileAuditLog.js`), `Announcements` (`Announcement.js`).

> Note: Existing active users in `backend/campussync.sqlite` were backfilled to `email_verified = 1` by `config/migrations.js` so migrations never lock out pre-existing accounts.

---

## 6. Key Security & Functional Invariants (Do Not Regress)

1. **Zero-leak signup:** `POST /api/auth/register` **never** writes to `Users`. Data is staged in `Pending_Registrations` (hashed password + HMAC-SHA256 OTP, 15-min TTL). `Users` receives a row **only** after `POST /api/auth/verify-email` verifies the 6-digit OTP. `POST /api/auth/cancel-registration` (guarded by CSPRNG `pendingToken` SHA-256 hash) deletes the draft immediately. Expired drafts are purged on startup, every 5 minutes, and during auth calls.
2. **No hardcoded secrets & no OTP leaks:** Missing/weak `JWT_SECRET`, `JWT_REFRESH_SECRET`, or `OTP_HMAC_SECRET` aborts startup. API responses **never** return OTPs (`devOtp` removed) and **never** mention `.env` or SMTP config.
3. **2-key sessions:** 15-min access JWT stored **only in React memory** (`frontend/src/lib/api.js`) + `HttpOnly; SameSite=Lax; Path=/api/auth` refresh cookie stored as SHA-256 hash. Refresh rotates the cookie inside a transaction; replaying a rotated cookie revokes the entire `family_id`. Cookie endpoints (`/refresh`, `/logout`) enforce `Origin`/`Referer` allowlist + `X-Requested-With: CampusSync`.
4. **Instant revocation:** Incrementing `User.token_version` (password change, password reset, logout-all, suspension, rejection) invalidates all issued access JWTs immediately in `middleware/auth.js`.
5. **Indian phone validation:** Both frontend and backend require 10-digit Indian mobile numbers starting with `6`, `7`, `8`, or `9` (accepting optional `+91`, `91`, `0`, spaces/hyphens), normalized to `+91XXXXXXXXXX`.
6. **Email provider policy & disposable blocker:** All legitimate email providers work (`Gmail`, `Yahoo`, `Outlook`, `iCloud`, `Proton`, `Zoho`, university domains) when `ALLOWED_CAMPUS_DOMAINS` is blank; `registerSchema` blocks 121k+ disposable/temporary email domains (including subdomains) via `disposable-email-domains`.
7. **Password policy:** Min 10 characters, uppercase, lowercase, digit, blocks common weak passwords (`password123`, etc.).
8. **Account protection:** `Rejected` accounts cannot be overwritten by anonymous re-registration (`409`); login locks for 15 min after 5 bad attempts; OTPs lock/discard after 5 bad guesses; `forgot-password` and `resend-verification` return normalized responses to avoid email enumeration.
9. **RBAC fail-closed:** Missing `Admin` profile row denies privileged event approval / facility edits (`403`). `Faculty/Staff` only see `Pending` verified `Student` accounts (`Phone` omitted) and can only move `Pending -> Active | Rejected`. Admin rows cannot be deleted via `DELETE /api/users/:id`.
10. **Socket.io auth:** `io.use` verifies access JWT, `token_version`, `Status === 'Active'`, and `email_verified === true`, and denies `Visitor`. `shareLocation` / `stopSharing` bind strictly to `socket.data.user.id` (ignoring client-supplied `User_id`).
11. **Runtime SQLite integrity:** `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL` run via Sequelize `pool.afterCreate`.

---

## 7. API Endpoints Summary

- **Health:** `GET /`, `GET /healthz` (executes `SELECT 1`)
- **Auth (`/api/auth`):** `POST /register`, `POST /cancel-registration`, `POST /verify-email`, `POST /resend-verification`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /logout-all`, `GET /sessions`, `DELETE /sessions/:id`, `POST /change-password`, `POST /forgot-password`, `POST /reset-password`
- **Users (`/api/users`):** `GET /me`, `PATCH /me`, `GET /`, `PATCH /:id/status`, `PATCH /:id/admin-permissions`, `DELETE /:id`
- **Clubs (`/api/clubs`):** `GET /`, `POST /`, `PATCH /:id/status`
- **Locations (`/api/locations`):** `GET /categories`, `POST /categories`, `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, `GET /graph`, `GET /route`
- **Events (`/api/events`):** `GET /`, `POST /`, `PUT /:id`, `PATCH /:id/approval`, `POST /rsvp`, `GET /my-tickets`, `DELETE /tickets/:id`, `GET /verify/:code`, `GET /:id/attendees`, `POST /scan`, `GET /audit-logs`
- **P2P (`/api/p2p`):** `GET /active`, `POST /start`, `POST /stop`
- **Announcements (`/api/announcements`):** `GET /`, `POST /`, `DELETE /:id`

---

## 8. Commands & Known Roadmap

### Local Commands
```bash
# Backend
cd backend && npm install && node index.js
# Dev seed (non-production only, wipes DB)
cd backend && node seed.js --confirm-dev-seed

# Frontend
cd frontend && npm install && npm run dev
cd frontend && npm run lint
cd frontend && npm run build
```

### Upcoming Pillars (Pending Owner Approval One by One)
- **Pillar 2 — Ticket Booking Payment Wall (Planned):** Dual-mode toggle per event (**Razorpay Test Mode** + **₹0 Direct UPI QR / 12-digit UTR**), `Payment_Orders` + `Payment_Webhook_Events` state machine, atomic 10-min seat holds, multi-role `allowed_roles`, waitlist QR regeneration, HMAC-signed QR tokens, privacy-safe `/verify`, club-scoped atomic check-in, `html5-qrcode` camera scanner.
- **Pillar 3 — Live Map Overhaul (Planned):** Migrate OSM tiles (`tile.openstreetmap.org` violates OSMF policy) to **MapLibre GL JS + OpenFreeMap** vector tiles; real-world SVG teardrop POI icons (cafe, lab, library, academic, sports, health, events, gate); `watchPosition` GPS + accuracy ring + **Manual Static Location pin** (`Simulated` mode); server-enforced `AU_BOUNDARY_POLYGON` geofence + opt-in privacy picker (`All Campus Members` / `Club Members` / `Share-Code Friends`); GPS/pin-origin Dijkstra routing with distance, walk time, steps, elevator/ramp edges (`avoidStairs=true` fix), explicit `422` on disconnected graphs, `/map?to=` auto-routing, venue event popups, mobile drawer fix.
- **Pillar 4 — Remaining Production Essentials (Planned):** `Event.Category` column, cross-club auth fixes (`createEvent`, `getEventAttendees`, `getAuditLogs`, `createAnnouncement`), Admin map-graph/category CRUD, notifications, Neon Serverless Postgres migration, Vitest/Supertest/Playwright + GitHub Actions, self-hosted fonts/assets, 7 baseline `oxlint` warnings cleanup & code splitting (`>500 kB` chunk warning), Cloudflare Turnstile.

### Explicitly Flagged Non-Free / Caveat Items
- Live automated Indian PG settlement (cards/netbanking/wallets/instant webhooks): ~1.95–2.00% + 18% GST after welcome waivers; requires KYC/PAN/GST.
- Production India SMS OTP (TRAI DLT / MSG91 / Firebase Phone Auth): Firebase requires Blaze billing + ~USD 0.07 (~₹6)/SMS beyond 10/day. Free approach used: Gmail App Password SMTP email OTP + validated Indian mobile number.
- Free PaaS WebSocket hosting: Render Free sleeps after 15 min idle; Koyeb requires card on file.

---

## 9. Change Log

### 2026-12-25 — Pending-Approval Login Banner & Local Account Credential Rotation
- Added explicit status codes (`ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `ACCOUNT_SUSPENDED`) to `login` `403` responses in `backend/controllers/authController.js` and rendered a distinct amber **Approval Pending** banner (`Clock` icon + `role="alert"`) in `frontend/src/pages/Login.jsx` so pending verified users see a clear message instead of a generic error.
- Rotated emails and bcrypt passwords (12 rounds, strong policy) for the 6 local active accounts in gitignored `backend/campussync.sqlite` (no real emails/passwords committed), cleared stale `failed_login_attempts` / expired `locked_until`, and verified all 6 active logins plus pending-approval rejection.

### 2026-12-25 — Disposable-Email Blocker & Supported Email Provider Notice
- Added `disposable-email-domains` (zero-cost OSS) to `backend/package.json` and `isDisposableEmail()` in `backend/utils/validation.js`, rejecting disposable/temporary domains and subdomains in `registerSchema` while allowing legitimate providers (`Gmail`, `Yahoo`, `Outlook`, `iCloud`, `Proton`, `Zoho`, and university emails).
- Added a supported-providers helper line under the email field and a subtle Spam/Junk hint under the OTP field in `frontend/src/pages/Register.jsx`.

### 2026-12-25 — Clean OTP Screen Copy & Restart Stale Backend
- Removed the verbose notice box and shortened `CANCEL REGISTRATION (DISCARD DETAILS)` to `CANCEL REGISTRATION` in `frontend/src/pages/Register.jsx` for a cleaner, more minimal OTP screen.
- Confirmed `"Check the backend terminal log (configure Gmail App Password in backend/.env to deliver real emails)."` has 0 occurrences in the repo; restarted stale backend process (`PID 16272`, started before `.env` SMTP setup) so the live server loads `backend/.env` Gmail SMTP and `Pending_Registrations` routes.

### 2026-12-25 — Pending Registration Staging, Cancel Flow, Repo Cleanup & Documentation
- Added `backend/models/PendingRegistration.js` (`Pending_Registrations` table, 15-min TTL, auto-purge on boot/interval/auth calls). Updated `backend/controllers/authController.js`, `backend/routes/authRoutes.js`, `backend/utils/validation.js`, `backend/index.js`, `frontend/src/lib/api.js`, and `frontend/src/pages/Register.jsx` so unverified signups **never** enter `Users` until email OTP succeeds, and added **`POST /api/auth/cancel-registration`** + **Cancel Registration** & **Edit details** UI buttons.
- Removed the dev terminal log hint text from `register` API responses and cleaned `backend/utils/mailer.js` fallback logging.
- Deleted local test row (`User_id=7`, `demo test`, `ljhussgoup@gmail.com`, `AU123`) from `backend/campussync.sqlite`.
- Verified Gmail SMTP App Password authentication (`smtp.gmail.com:465`, `SMTP VERIFY: OK`).
- Removed unused files: `IMPLEMENTATION_PLAN.md`, `frontend/README.md`, `frontend/src/context/ThemeContext.jsx`, `frontend/src/components/ui/Logo.jsx`, `frontend/src/assets/{hero.png,react.svg,vite.svg}`, `frontend/public/{favicon.svg,icons.svg}`. Switched `frontend/index.html` favicon to `/campus_logo.svg`.
- Uninstalled unused packages: `mysql2` (`backend`) and `three` (`frontend`); set `"license": "MIT"` in `backend/package.json`.
- Created `AGENTS.md` (with mandatory update rule for all AI agents) and rewrote `README.md` for a clean public GitHub presentation.

### 2026-12-24 — Pillar 1: Auth, Sessions, Gmail SMTP OTP, Indian Phone & Security Hardening
- Replaced single `localStorage` 24h JWT with 15-min in-memory access JWT + rotating `HttpOnly; SameSite=Lax` refresh cookie (`Refresh_Tokens`), reuse-detection family revocation, CSRF `Origin` + `X-Requested-With` guard, and `User.token_version` kill switch (`backend/config/env.js`, `backend/utils/tokens.js`, `backend/middleware/auth.js`, `backend/models/RefreshToken.js`, `frontend/src/lib/api.js`, `frontend/src/context/AuthContext.jsx`).
- Removed `Instant Role Access`, `DEMO_USERS`, `demoLogin`, `password123` hints, and `devOtp` response leaks (`frontend/src/pages/Login.jsx`, `backend/seed.js` gated with `--confirm-dev-seed`).
- Added Gmail App Password SMTP mailer (`backend/utils/mailer.js`), hashed CSPRNG email verification & password reset OTPs with 5-attempt lockout, Indian mobile validation (`+91[6-9]\d{9}`), strong password Zod policy, `College_id` signup field, login lockout, and blocked `Rejected`-account re-registration takeover (`backend/utils/validation.js`, `backend/models/EmailVerification.js`, `backend/models/PasswordReset.js`, `frontend/src/pages/Register.jsx`, `frontend/src/lib/validation.js`).
- Hardened `backend/index.js` (`helmet`, `compression`, `cookie-parser`, `express-rate-limit`, strict CORS allowlist, `100kb` JSON limit, `/healthz`, global 404/error handlers, Socket.io JWT handshake binding `socket.data.user.id`), enabled SQLite `PRAGMA foreign_keys = ON` + WAL + idempotent migrations (`backend/config/database.js`, `backend/config/migrations.js`), fixed fail-closed Admin checks (`eventController.js`, `locationController.js`), scoped Faculty/Staff to `Pending` verified Students without `Phone` (`userController.js`, `ManagePortal.jsx`), blocked deleting Admins, and added `/account` (`AccountPage.jsx`, `Navbar.jsx`, `App.jsx`).

### 2026-12-24 — Initial Public GitHub Publication
- Added `.gitignore`, `LICENSE` (MIT + third-party notices), `.env.example` templates, and initial `README.md`; removed unused commercial React Bits Pro `PerspectiveGrid` files and `@reactbits-starter` registry reference; published publicly to `https://github.com/yash-2505/CampusSync` (baseline commit `16a398c96617a053d296c47ea51a8a24023370a4`).
