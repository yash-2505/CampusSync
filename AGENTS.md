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
- **Current Stage:** Pillars 1, 2 & 3 complete (Auth/sessions/Gmail SMTP OTP + Ticket Booking Payment Wall, HMAC-signed QR passes, `html5-qrcode` camera scanner + MapLibre GL/OpenFreeMap live GPS, Peer Radar & AU accessible routing + Staff Open Event Access & Visitor UX hardening). Pillar 4 items remain queued (see Section 8).
- **Workflow Preference:** Implement major pillars **one at a time** and wait for owner approval after each pillar.

---

## 2. Stack & Runtime Architecture

| Layer | Technologies |
| :--- | :--- |
| **Backend (`backend/`)** | Node.js (CommonJS), Express 5 (`^5.2.1`), Sequelize 6 (`^6.37.8`), SQLite (`sqlite3@^6.0.1`), Socket.io (`^4.8.3`), `jsonwebtoken`, `bcryptjs`, `nodemailer`, `qrcode`, `razorpay`, `zod`, `disposable-email-domains`, `helmet`, `compression`, `cookie-parser`, `express-rate-limit`, `cors`, `dotenv` |
| **Frontend (`frontend/`)** | React 19 (`^19.2.8`), Vite 8 (`^8.3.0`), Tailwind CSS 3, React Router 7, MapLibre GL JS (`^5.x` + OpenFreeMap vector tiles), `html5-qrcode`, `socket.io-client`, `gsap`, `lucide-react`, `canvas-confetti`, `oxlint` |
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
│   ├── index.js                     # Express + Socket.io bootstrap, raw webhook mount, sweepers, routes, 404/error handlers
│   ├── seed.js                      # Dev-only fixture seeder (requires --confirm-dev-seed & non-prod)
│   ├── package.json                 # Backend manifest (license: MIT)
│   ├── config/
│   │   ├── database.js              # Sequelize SQLite config with PRAGMA foreign_keys=ON & WAL
│   │   ├── env.js                   # Fail-fast env loader & validation (no secret fallbacks)
│   │   └── migrations.js            # Idempotent startup schema migrations + unique indexes + role seeding
│   ├── middleware/
│   │   └── auth.js                  # resolveUserFromToken, authenticate, optionalAuth, requireRole, fail-closed admin checks
│   ├── models/                      # 20 Sequelize models (listed in Section 5)
│   ├── controllers/                 # auth, user, club, location, event, payment, p2p, announcement
│   ├── routes/                      # 8 Express routers mounted under /api/*
│   └── utils/
│       ├── mailer.js                # Nodemailer Gmail App Password SMTP helper + OTP/ticket/payment HTML templates
│       ├── tickets.js               # CSPRNG ticket codes, HMAC-SHA256 v1 QR sign/verify, NPCI UPI URI/QR builders
│       ├── campusBounds.js          # Ahmedabad University polygon & geofence helpers
│       ├── tokens.js                # 15m access JWT, SHA-256 refresh cookie, HMAC OTP, CSPRNG helpers
│       └── validation.js            # Zod schemas, normalizeIndianPhone, isDisposableEmail, payment/UTR/CSV schemas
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
        ├── context/AuthContext.jsx  # In-memory session state (no localStorage tokens) + all-role pass sync
        ├── hooks/useScrollReveal.js
        ├── lib/
        │   ├── api.js               # VITE_API_URL fetch wrapper, credentials:include, single-flight 401 refresh
        │   ├── validation.js        # Client Indian phone normalizer & password strength evaluator
        │   └── utils.js
        ├── components/
        │   ├── CampusMap.jsx        # MapLibre GL + OpenFreeMap live map, GPS watchPosition, Simulate Pin, Dijkstra & Peer Radar
        │   ├── QrCameraScanner.jsx  # Reusable html5-qrcode browser camera scanner (Apache-2.0, ₹0)
        │   ├── PaymentOrdersPanel.jsx # Order review, UTR approve/reject, refunds & bank CSV reconciliation
        │   ├── layout/{Navbar,Footer}.jsx
        │   └── ui/{ClickSpark,CursorGrid,PillNav}.*  # React Bits primitives (MIT + Commons Clause)
        └── pages/
            ├── Dashboard.jsx
            ├── Events.jsx           # Dual-mode payment wall modal, countdown hold, multi-role booking, signed QR passes
            ├── MapPage.jsx
            ├── Login.jsx            # Real login, amber Approval Pending banner, inline verify modal, OTP password reset
            ├── Register.jsx         # Indian phone, College ID, disposable-email notice, OTP verify + Cancel Registration
            ├── AccountPage.jsx      # Profile edit, password change, active session viewer/revoker
            ├── ManagePortal.jsx     # Faculty pending-student queue, Organizer events, Payments & UTR, camera QR check-in
            ├── AdminDashboard.jsx   # Full Admin console + Payments & UTR + camera QR scanner
            └── VerifyPass.jsx       # HMAC-verified, privacy-safe ticket verification page
```

---

## 4. Environment Variables (Names Only)

### `backend/.env`
- `PORT` (default `5000`), `NODE_ENV` (`development` | `production`)
- **Required secrets (min 32 chars each, no placeholder prefixes):** `JWT_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HMAC_SECRET`, `TICKET_SIGNING_SECRET`
- **Session & cookie:** `ACCESS_TOKEN_TTL` (`15m`), `REFRESH_TOKEN_TTL_DAYS` (`7`), `COOKIE_SECURE` (`false` local HTTP / `true` prod HTTPS), `COOKIE_SAME_SITE` (`lax`)
- **CORS & links:** `CORS_ORIGIN` (comma-separated allowlist; `*` forbidden in prod), `FRONTEND_URL`
- **Optional institutional restriction:** `ALLOWED_CAMPUS_DOMAINS` (comma-separated; blank allows Gmail/Yahoo/Outlook/etc.)
- **Gmail SMTP (project sender account + 16-char Google App Password):** `SMTP_HOST` (`smtp.gmail.com`), `SMTP_PORT` (`465`), `SMTP_SECURE` (`true`), `SMTP_USER`, `SMTP_PASS` (spaces stripped automatically), `SMTP_FROM`
- **Payment Wall (Pillar 2):** `RAZORPAY_KEY_ID` (Test Mode `rzp_test_...`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `DEFAULT_UPI_VPA`, `DEFAULT_UPI_PAYEE_NAME`, `SEAT_HOLD_MINUTES` (default `10`)
- **Optional DB override:** `SQLITE_STORAGE` (absolute path for isolated tests)

### `frontend/.env`
- `VITE_API_URL` (e.g., `http://localhost:5000`)

---

## 5. Database Models (20 Tables)

- **Auth & Accounts:** `Roles` (`Role.js`), `Users` (`User.js` — `email_verified`, `email_verified_at`, `token_version`, `last_login_at`, `failed_login_attempts`, `locked_until`, `rejection_reason`), `Admin` (`Admin.js`), `Refresh_Tokens` (`RefreshToken.js`), `Pending_Registrations` (`PendingRegistration.js` — ephemeral 15-min staging table before OTP verify), `Email_Verifications` (`EmailVerification.js` — legacy fallback), `Password_Resets` (`PasswordReset.js` — `otp_hash`, `attempts`, `invalidated_at`).
- **Campus & Map:** `Location_Categories` (`LocationCategory.js`), `Campus_Locations` (`CampusLocation.js`), `Map_Path_Nodes` (`MapPathNode.js`), `Map_Path_Edge` (`MapPathEdge.js`), `User_Live_Location` (`UserLiveLocation.js`), `P2P_Locations` (`P2PLocation.js`).
- **Clubs, Events, Payments & Ticketing:** `Clubs` (`Club.js`), `Events` (`Event.js` — `is_paid`, `ticket_price_paise`, `currency`, `payment_mode`, `upi_vpa`, `upi_payee_name`, `upi_is_merchant`, `upi_merchant_code`, `allowed_roles`, `refund_policy`), `Payment_Orders` (`PaymentOrder.js` — `merchant_txn_ref`, `provider`, `provider_order_id`, `provider_payment_id`, `amount_paise`, `status`, `seat_hold_expires_at`, `utr_reference` unique, `payer_vpa`, `verified_by`, `verified_at`, `rejection_reason`, `idempotency_key`), `Payment_Webhook_Events` (`PaymentWebhookEvent.js` — `provider_event_id` unique), `Event_Tickets` (`EventTicket.js` — `order_id`, `qr_token_jti` unique, `amount_paise`, `RSVP_status` incl. `PendingPayment` & `Refunded`; partial unique index `(Event_id, User_id)` for active holds/passes), `Turnstile_Audit_Log` (`TurnstileAuditLog.js`), `Announcements` (`Announcement.js`).

---

## 6. Key Security & Functional Invariants (Do Not Regress)

1. **Zero-leak signup:** `POST /api/auth/register` **never** writes to `Users`. Data is staged in `Pending_Registrations` (hashed password + HMAC-SHA256 OTP, 15-min TTL) and enters `Users` only after OTP verification. `POST /api/auth/cancel-registration` deletes drafts immediately via CSPRNG `pendingToken`.
2. **No hardcoded secrets & no OTP leaks:** Missing/weak `JWT_SECRET`, `JWT_REFRESH_SECRET`, or `OTP_HMAC_SECRET` aborts startup. API responses never return OTPs or mention `.env` / SMTP config.
3. **2-key sessions:** 15-min access JWT in React memory only + rotating `HttpOnly; SameSite=Lax; Path=/api/auth` refresh cookie with family reuse detection, `Origin`/`Referer` + `X-Requested-With: CampusSync` CSRF guard, and `token_version` kill switch.
4. **Indian phone & disposable email checks:** `+91[6-9]XXXXXXXXX` normalization on client & server; 121k+ disposable domains blocked via `disposable-email-domains`.
5. **Password & account protection:** Min 10 chars (upper, lower, digit, weak-password blocklist); `Rejected` overwrite blocked (`409`); login lockout (5 attempts / 15 min); OTP lockout (5 attempts); explicit `ACCOUNT_PENDING` / `ACCOUNT_REJECTED` / `ACCOUNT_SUSPENDED` codes.
6. **RBAC fail-closed & cross-club scoping:** Missing `Admin` row denies privileged actions (`403`). `Faculty/Staff` see only `Pending` verified `Student` rows without `Phone`. `Club Organizer` can scan, view orders, approve/reject UTRs, view attendees, and view audit logs **only** for events they created or clubs they lead.
7. **Atomic ticketing, seat holds & staff open event access:** `claimSeatAtomically()` (`UPDATE ... WHERE Current_rsvps < Max_capacity` + `SELECT changes()`) eliminates oversell races. Paid bookings hold seats for `SEAT_HOLD_MINUTES` (10 min); sweeper expires only `Created` orders (never `PendingVerification` UTRs). Paid events never auto-promote waitlisted tickets for free and reject past `End_datetime` values on creation. Campus staff (`Admin`, `Faculty/Staff`, `Club Organizer`) always have open entry to events without needing passes (the `Allowed Roles` UI is removed and staff booking requests are rejected with `400 staffOpenAccess`); passes apply exclusively to `Student` and `Visitor` accounts.
8. **NPCI-compliant UPI & HMAC-verified gateways:** Personal P2P UPI QR URIs omit `tr=`/`mc=`; merchant P2M VPAs include `tr=`. Razorpay verify & raw-body webhooks verify HMAC-SHA256 (`timingSafeEqual`) with `Payment_Webhook_Events` deduplication. Duplicate UTRs return `409`; rejecting UTR releases held seats atomically.
9. **Signed QR passes, privacy-safe verify & atomic gate scan:** Opaque `CS-...` codes + `v1.<payload>.<hmac>` QR tokens signed by `TICKET_SIGNING_SECRET`. Waitlist promotions rotate `qr_token_jti` (invalidating old QR). Anonymous `/verify` strips attendee PII (`piiVisible: false`). `scanTicket` uses atomic conditional `UPDATE ... WHERE Checked_in = 0` (no double entry); cancelling checked-in tickets returns `409`.
10. **Socket.io auth & SQLite integrity:** `io.use` verifies JWT, `token_version`, `Active`, `email_verified`, denies `Visitor`, binds `socket.data.user.id`. `PRAGMA foreign_keys = ON` + `WAL` run via `pool.afterCreate`.

---

## 7. API Endpoints Summary

- **Health:** `GET /`, `GET /healthz` (`SELECT 1`)
- **Auth (`/api/auth`):** `POST /register`, `POST /cancel-registration`, `POST /verify-email`, `POST /resend-verification`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /logout-all`, `GET /sessions`, `DELETE /sessions/:id`, `POST /change-password`, `POST /forgot-password`, `POST /reset-password`
- **Users (`/api/users`):** `GET /me`, `PATCH /me`, `GET /`, `PATCH /:id/status`, `PATCH /:id/admin-permissions`, `DELETE /:id`
- **Clubs (`/api/clubs`):** `GET /`, `POST /`, `PATCH /:id/status`
- **Locations (`/api/locations`):** `GET /categories`, `POST /categories`, `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, `GET /graph`, `GET /route`
- **Events (`/api/events`):** `GET /`, `POST /`, `PUT /:id`, `PATCH /:id/approval`, `POST /book` (alias `POST /rsvp`), `GET /my-tickets`, `DELETE /tickets/:ticketId`, `GET /verify`, `GET /verify/:ticketCode`, `GET /:id/attendees`, `POST /scan`, `GET /audit-logs`
- **Payments (`/api/payments`):** `GET /config`, `GET /orders/:orderId/checkout`, `POST /razorpay/verify`, `POST /webhook/razorpay` (raw body HMAC), `POST /upi/submit-utr`, `GET /orders`, `POST /orders/:orderId/approve`, `POST /orders/:orderId/reject`, `POST /orders/:orderId/mark-refunded`, `POST /reconcile-csv`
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
- **Pillar 3 — Live Map Overhaul (Complete):** Migrated OSM raster tiles to **MapLibre GL JS + OpenFreeMap** vector tiles with offline style fallback; XSS-safe SVG teardrop POI markers; `watchPosition` live GPS + accuracy ring + **Simulate Pin** mode; server-enforced AU geofence (`backend/utils/campusBounds.js`) + 60s P2P expiry broadcast; GPS/pin-origin Dijkstra routing (`fromLat`/`fromLng`), compass bearings, elevator/ramp accessible edges (`avoidStairs=true` strict filter), explicit `422` on disconnected graphs, `/map?to=` auto-routing, venue event popups, and mobile drawer toggle.
- **Pillar 4 — Remaining Production Essentials (Partial / Planned):** Cross-club auth fixes (`createEvent`, `createAnnouncement`), public `GET /api/clubs` PII fix, `updateEvent` capacity/payment-order lock, and Vite chunk splitting are complete. Remaining: `Event.Category` column, Admin map-graph/category CRUD, Neon Serverless Postgres migration, Vitest/Supertest/Playwright + GitHub Actions, self-hosted fonts/assets, baseline `oxlint` warnings cleanup, Cloudflare Turnstile, Google OAuth 2.0 optional login.

### Explicitly Flagged Non-Free / Caveat Items
- Live automated Indian PG settlement (cards/netbanking/wallets/instant webhooks): ~1.95–2.00% + 18% GST after welcome waivers; requires KYC/PAN/GST.
- Production India SMS OTP (TRAI DLT / MSG91 / Firebase Phone Auth): Firebase requires Blaze billing + ~USD 0.07 (~₹6)/SMS beyond 10/day.
- Free PaaS WebSocket hosting: Render Free sleeps after 15 min idle; Koyeb requires card on file.

---

## 9. Change Log

### 2026-12-26 — Dashboard & Panel Flaw Fixes (Admin, ManagePortal, Home, Payments, Account)
- **AdminDashboard (`frontend/src/pages/AdminDashboard.jsx`):** Added error banners across club/event/announcement/attendee handlers, switched feedback banner to a fixed bottom-right toast (`z-[60]`), updated Overview Gate Scanner copy (`CS-...`, Student & Visitor passes), fixed Edit Event capacity bounds (`min={Math.max(1, Current_rsvps)}`, `max=5000`), added a rejection-reason modal for pending user moderation, and added `can_approve_events` / `can_modify_facilities` toggles for Admin rows (`PATCH /api/users/:id/admin-permissions`).
- **ManagePortal (`frontend/src/pages/ManagePortal.jsx`):** Scoped `Club Organizer` events table to owned/led clubs (removing cross-club `ATTENDEES`/`CANCEL` `403`s), added error banners across event/announcement handlers, switched banner to a fixed toast, disabled `PUBLISH ANNOUNCEMENT` when leading 0 approved clubs, and showed buyer email/payment status in the Attendees modal.
- **Dashboard, PaymentOrdersPanel & AccountPage:** Filtered ended events (`End_datetime <= now`) out of `UPCOMING EVENTS` and added pass/staff badges in `frontend/src/pages/Dashboard.jsx`; added error state and UTR/ref/buyer search in `frontend/src/components/PaymentOrdersPanel.jsx`; added session load error reporting in `frontend/src/pages/AccountPage.jsx`.
- **Verified:** `npm --prefix frontend run lint` (`0` errors, `7` warnings), `npm --prefix frontend run build` (`1.98s`), and live endpoint checks (`FE=200`, `GET /api/payments/orders`, `GET /api/auth/sessions`) passed.

### 2026-12-26 — Dedicated Map Tabs (Search / Directions / Peers) & Improved Path Geometry
- Reorganized the `CampusMap.jsx` Wayfinder sidebar into three dedicated tabs (**Search**, **Directions**, and **Peers**) so searching venues/filters, inspecting turn-by-turn routes, and managing Peer Radar each get clean dedicated views.
- Upgraded `calculateRoute()` in `backend/controllers/locationController.js` and the AU pedestrian walkway graph in `backend/seed.js` (22 nodes aligned to OSM buildings/junctions): deduplicated micro-segments (`<4m`), added relative turn instructions (`Bear`/`Turn left`/`Turn right`/`Continue straight`), and returned structured `stepDetails` with `maneuver` and `segmentCoords`.
- Enhanced map route visuals in `frontend/src/components/CampusMap.jsx`: outer shadow + white casing + `#1a73e8` route line, bright `#F4D000` active step segment highlight, green `A` origin marker, red destination pin, and maneuver-specific icons (`StepIcon`).
- Verified: 14/14 end-to-end checks passed, `stepDetails` + relative turns verified on `/api/locations/route`, `npm --prefix frontend run lint` (`0` errors, `7` warnings), and `npm --prefix frontend run build` (`1.03s`) succeeded.

### 2026-12-26 — OSM/Esri Satellite Styles, Clean Pin Labels & Google-Maps-Style Turn-by-Turn Navigation
- Replaced the Carto fallback (which showed `API KEY REQUIRED` tiles) with keyless zero-cost **OpenStreetMap** (`street` default) + **Esri World Imagery** (`satellite`) + **OpenFreeMap** (`3D` vector) in `frontend/src/components/CampusMap.jsx` via a `Map | Satellite | 3D` switcher and recenter button.
- Upgraded navigation to a Google Maps-style experience: solid `#1a73e8` route polyline with white casing, automatic `fitBounds`, origin/destination swap (`ArrowUpDown`), clickable turn-by-turn steps, floating green top turn-by-turn banner (`Prev`/`Next` step + `Simulate Walk` live preview along route waypoints), and decluttered POI/Peer pins (floating name pills shown only on selected/destination markers).
- Verified: `npm --prefix frontend run lint` (`0` errors, `7` warnings) and `npm --prefix frontend run build` (`1.02s`) passed.

### 2026-12-26 — MapLibre Worker URL Fix & Carto Voyager Raster Fallback
- Configured `setWorkerUrl(maplibreWorkerUrl)` (`maplibre-gl/dist/maplibre-gl-worker.mjs?url`) in `frontend/src/components/CampusMap.jsx` so Vite dev pre-bundling and production builds serve MapLibre's ES module worker cleanly without 404s.
- Switched custom polygon/route/accuracy layers to initialize on `style.load` (and re-sync across style switches), unblocked DOM markers from waiting on remote tiles, and added a zero-cost Carto Voyager raster fallback + `3D Vector` / `Street Map` toggle pill.
- Verified: `npm --prefix frontend run lint` (`0` errors, `7` warnings), `npm --prefix frontend run build` (`1.21s`, worker asset emitted), and Vite dev server serving `/node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs` (`200`).

### 2026-12-26 — Deployment Hardening, Visitor Flows, Staff Open Event Access & Real-Time Map Overhaul
- **Security & Deployment Hardening:** Added `COOKIE_SAME_SITE` / `COOKIE_SECURE` validation in `backend/config/env.js`; disabled `x-powered-by`, unified Socket.io CORS with `corsOptions`, and added `SIGINT`/`SIGTERM` graceful shutdown + 60s P2P expiry sweeps in `backend/index.js`; enforced cross-club ownership in `createEvent` (`backend/controllers/eventController.js`) and scope/club ownership in `createAnnouncement` (`backend/controllers/announcementController.js`); prevented lowering `Max_capacity` below `Current_rsvps` or mutating paid event config after orders exist; removed public club lead `Email` PII leak in `GET /api/clubs` (`backend/controllers/clubController.js`); validated coordinate/category bounds in `locationController.js`; configured Rolldown `manualChunks` in `frontend/vite.config.js`.
- **Staff Open Access & Visitor Seamlessness:** Removed the `Allowed Roles` section from the Publish Event modal in `frontend/src/pages/Events.jsx` and updated `eventController.js` + `Events.jsx` + `Navbar.jsx` so campus staff (`Admin`, `Faculty/Staff`, `Club Organizer`) always have open entry without passes while passes are issued exclusively to `Student` and `Visitor` accounts. Preserved `?redirect=` / `location.state.from` across `Events.jsx` → `Login.jsx` → `Register.jsx` so Visitors return to booking/passes instead of being hijacked to `/map`; updated `Dashboard.jsx` & `ManagePortal.jsx` copy and club scoping.
- **Real-Time Map Overhaul (Pillar 3):** Replaced Leaflet with **MapLibre GL JS + OpenFreeMap** vector tiles (`frontend/src/components/CampusMap.jsx`), XSS-safe SVG teardrop POI markers, `navigator.geolocation.watchPosition` live GPS + accuracy circle + Simulate Campus Pin mode, real-time Socket.io position streaming & AU geofence (`backend/utils/campusBounds.js`, `backend/controllers/p2pController.js`), live-coordinate origin Dijkstra routing with compass bearings & strict `avoidStairs=true` elevator/ramp edges (`backend/controllers/locationController.js`, `backend/seed.js`), `/map?to=` auto-routing, venue event popups, and mobile drawer toggle.
- **Verified:** 14/14 live end-to-end API/security/routing/role checks passed, `npm --prefix frontend run lint` (`0` errors, `7` warnings), and `npm --prefix frontend run build` (`1.17s`) succeeded.

### 2026-12-25 — Complimentary Free Passes for Admin/Faculty/Organizer & Booking UX Polish
- Added `COMPLIMENTARY_PASS_ROLES` (`Admin`, `Faculty/Staff`, `Club Organizer`) in `backend/controllers/eventController.js`: `GET /api/events` enriches responses with `is_complimentary_for_user` and `effective_price_paise` (`0` for staff/organizers, real price for `Student`/`Visitor`/anonymous); `POST /api/events/book` skips the payment wall and issues instant `Confirmed` HMAC-signed passes (`amount_paise: 0`, `order_id: null`, zero `Payment_Orders`) on paid events while returning `409 Sold Out` when full (no stranded waitlists) and upgrading any legacy `PendingPayment` holds cleanly.
- Updated `frontend/src/pages/Events.jsx` so Grid cards and Table rows show `FREE` / `Complimentary` / `CLAIM FREE PASS` for `Admin`, `Faculty/Staff`, and `Club Organizer` (even on paid events), normal price + payment wall for `Student` and `Visitor`, consistent role/capacity/ended checks across both views, and `apiFetch('/api/events')` synced with `user?.role`.
- Rejected past `End_datetime` values in `createEvent` (`backend/controllers/eventController.js`), added `min` + client validation in the Host Event modal, switched `feedbackBanner` to a fixed bottom-right toast (`z-[60]`), disabled booking on ended events (`EVENT ENDED` / `ENDED`), and clarified the personal vs. P2M merchant UPI checkbox copy. Also fixed local gitignored `Event_id=7` dates (Sequelize format) and `upi_is_merchant=0` for personal UPI testing (user verified a real ₹1 UPI payment end-to-end).
- Verified: full 5-role end-to-end test suite (complimentary passes for `Admin`/`Faculty/Staff`/`Club Organizer`, normal payment wall for `Student`/`Visitor`, sold-out `409`, gate check-in & cancellation, past-date `400`, existing DB regression), `npm run lint` (`0` errors, `8` warnings), and `npm run build`.

### 2026-12-25 — Pillar 2: Ticket Booking Payment Wall, Signed QR Passes & Camera Scanner
- Installed zero-cost `razorpay` (`backend`) and `html5-qrcode` (`frontend`). Added `TICKET_SIGNING_SECRET`, `RAZORPAY_*`, `DEFAULT_UPI_*`, and `SEAT_HOLD_MINUTES` to `backend/config/env.js`, `backend/.env.example`, and local gitignored `backend/.env`.
- Added `backend/models/PaymentOrder.js` (`Payment_Orders`), `backend/models/PaymentWebhookEvent.js` (`Payment_Webhook_Events`), expanded `backend/models/Event.js` (`is_paid`, `ticket_price_paise`, `payment_mode`, `upi_*`, `allowed_roles`, `refund_policy`) and `backend/models/EventTicket.js` (`order_id`, `qr_token_jti`, `amount_paise`, `PendingPayment`, `Refunded`), plus idempotent migrations & partial unique indexes in `backend/config/migrations.js`.
- Created `backend/utils/tickets.js` (opaque `CS-...` codes, HMAC-SHA256 `v1.` QR tokens, NPCI P2M/P2P UPI URI/QR builders), `backend/controllers/paymentController.js`, and `backend/routes/paymentRoutes.js` (seat-hold expiry sweeper, Razorpay verify & raw-body webhook deduplication, 12-digit UTR submission, club-scoped approve/reject/refund, bank CSV reconciliation). Added ticket & payment-rejection email templates in `backend/utils/mailer.js`.
- Rebuilt `backend/controllers/eventController.js` & `backend/routes/eventRoutes.js`: atomic `claimSeatAtomically()` (`UPDATE ...` + `SELECT changes()`), multi-role `allowed_roles` booking (`POST /api/events/book`), waitlist QR rotation on free events only, privacy-safe `/verify`, club-scoped atomic `scanTicket`, scoped `getEventAttendees` / `getAuditLogs`, and blocked cancelling checked-in passes (`409`). Mounted raw-body webhook & 60s expiry sweeper in `backend/index.js`.
- Built `frontend/src/components/QrCameraScanner.jsx` (`html5-qrcode`), `frontend/src/components/PaymentOrdersPanel.jsx`, upgraded `frontend/src/pages/Events.jsx` (price pills, Host Event dual-mode payment settings, countdown checkout modal, Razorpay Checkout JS loader, Direct UPI QR + UTR form, My Passes resume/refund states), `frontend/src/pages/VerifyPass.jsx` (HMAC badge & PII masking), `frontend/src/pages/ManagePortal.jsx`, `frontend/src/pages/AdminDashboard.jsx`, `frontend/src/context/AuthContext.jsx`, and `frontend/src/components/layout/Navbar.jsx`.
- Verified: **26/26** Pillar 2 backend integration & race-condition tests passed (including existing SQLite migration copy, 5-way concurrent RSVP, waitlist QR rotation, NPCI `tr=` omission, UTR duplicate/reject/CSV reconciliation, Razorpay HMAC & webhook dedupe, privacy-safe `/verify`, cross-club blocks, concurrent gate scans); `npm run lint` (`0` errors, `8` warnings) & `npm run build` passed.

### 2026-12-25 — Pending-Approval Login Banner & Local Account Credential Rotation
- Added explicit status codes (`ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `ACCOUNT_SUSPENDED`) to `login` `403` responses in `backend/controllers/authController.js` and rendered a distinct amber **Approval Pending** banner (`Clock` icon + `role="alert"`) in `frontend/src/pages/Login.jsx`.
- Rotated emails and bcrypt passwords (12 rounds, strong policy) for the 6 local active accounts in gitignored `backend/campussync.sqlite` (no real emails/passwords committed), cleared stale lockouts, and verified all 6 logins plus pending rejection.

### 2026-12-25 — Disposable-Email Blocker & Supported Email Provider Notice
- Added `disposable-email-domains` to `backend/package.json` and `isDisposableEmail()` in `backend/utils/validation.js`, rejecting disposable domains/subdomains in `registerSchema` while allowing legitimate providers (`Gmail`, `Yahoo`, `Outlook`, `iCloud`, `Proton`, `Zoho`, university emails); added helper text in `frontend/src/pages/Register.jsx`.

### 2026-12-25 — Clean OTP Screen Copy & Restart Stale Backend
- Removed verbose OTP notice box and shortened button label to `CANCEL REGISTRATION` in `frontend/src/pages/Register.jsx`; restarted stale backend process (`PID 16272`).

### 2026-12-25 — Pending Registration Staging, Cancel Flow, Repo Cleanup & Documentation
- Added `Pending_Registrations` staging table (`backend/models/PendingRegistration.js`), `POST /api/auth/cancel-registration`, deleted unused files (`IMPLEMENTATION_PLAN.md`, `ThemeContext.jsx`, `Logo.jsx`, stock Vite assets/README) and packages (`mysql2`, `three`), verified Gmail SMTP, created `AGENTS.md`, and rewrote `README.md`.

### 2026-12-24 — Pillar 1: Auth, Sessions, Gmail SMTP OTP, Indian Phone & Security Hardening
- Replaced `localStorage` 24h JWT with 15-min memory access JWT + rotating `HttpOnly` refresh cookie + `token_version`, removed `Instant Role Access`/`DEMO_USERS`/`devOtp`, added Gmail App Password SMTP OTP + Indian phone validation + `helmet`/CORS/rate-limit/Socket.io JWT auth + fail-closed Admin checks + `/account`.

### 2026-12-24 — Initial Public GitHub Publication
- Added `.gitignore`, `LICENSE`, `.env.example`, and initial `README.md`; published publicly to `https://github.com/yash-2505/CampusSync` (`16a398c96617a053d296c47ea51a8a24023370a4`).
