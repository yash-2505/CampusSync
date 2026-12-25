# CampusSync

A full-stack university campus navigation, events, clubs, announcements, and peer-location platform built with React, Express 5, Sequelize, SQLite, and Socket.io.

## Features

- **Verified Accounts & Sessions**: Email OTP verification via Gmail SMTP (App Password), strict Indian mobile number validation (`+91`, starting with `6`–`9`), College/Enrollment ID validation, ephemeral pending-registration staging with one-click **Cancel Registration** (nothing enters `Users` until verified), short-lived in-memory access JWTs with rotating `HttpOnly` refresh cookies, reuse detection, per-account lockout, and instant device sign-out via `token_version`.
- **Self-Service Account Security (`/account`)**: Edit profile name and mobile number, change password, view active device sessions, revoke individual sessions, or sign out of all devices.
- **Role-Based Portals**: Dedicated workflows for `Student`, `Club Organizer`, `Faculty/Staff`, `Admin`, and `Visitor` accounts with fail-closed admin privileges and scoped student verification queues.
- **Interactive Campus Wayfinding**: Searchable buildings, floors, and categories with Dijkstra shortest-path corridor routing and authenticated Socket.io Peer Radar foundation.
- **Events, Clubs & Digital Passes**: Event creation with venue clash detection, RSVP pass generation, verification portal, club proposals, and campus announcements.

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend (`backend/`)** | Node.js, Express 5, Sequelize 6, SQLite (`WAL` + foreign keys), Socket.io, Zod, Helmet, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `nodemailer`, `qrcode` |
| **Frontend (`frontend/`)** | React 19, Vite 8, Tailwind CSS 3, React Router 7, Leaflet / React-Leaflet, Socket.io Client, GSAP, Lucide Icons, `canvas-confetti` |

## Project Structure

```text
CampusSync/
├── AGENTS.md                  # Architecture guide, security invariants & change log
├── LICENSE                    # MIT License & third-party notices
├── README.md
├── backend/
│   ├── config/                # Env validation, SQLite config & idempotent migrations
│   ├── controllers/           # Auth, users, clubs, locations, events, P2P, announcements
│   ├── middleware/            # JWT auth, role & fail-closed admin guards
│   ├── models/                # 18 Sequelize models
│   ├── routes/                # Express routers (/api/*)
│   ├── utils/                 # Mailer (Gmail SMTP), tokens/OTP & Zod validators
│   ├── index.js               # Server & authenticated Socket.io entry point
│   ├── seed.js                # Development-only fixture seeder
│   └── .env.example
└── frontend/
    ├── public/                # Campus imagery & logo SVG
    └── src/
        ├── assets/            # Media manifest
        ├── components/        # CampusMap, layout & UI primitives
        ├── context/           # AuthContext
        ├── hooks/             # useScrollReveal
        ├── lib/               # API client & form validation helpers
        └── pages/             # Dashboard, Events, MapPage, Login, Register, AccountPage, ManagePortal, AdminDashboard, VerifyPass
```

## Getting Started

### 1. Environment Setup

Create `backend/.env` from `backend/.env.example` and `frontend/.env` from `frontend/.env.example`.

Generate three distinct random secrets for `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `OTP_HMAC_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

For real email OTP delivery, enable 2-Step Verification on a Gmail account, create a 16-character [Google App Password](https://myaccount.google.com/apppasswords), and set `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in `backend/.env`.

### 2. Run Locally

**Backend** (`http://localhost:5000`):

```bash
cd backend
npm install
node index.js
```

**Frontend** (`http://localhost:5173`):

```bash
cd frontend
npm install
npm run dev
```

### 3. Optional Development Seed

To populate sample campus buildings, clubs, events, and test roles in a non-production database:

```bash
cd backend
node seed.js --confirm-dev-seed
```

## Verification

```bash
cd frontend && npm run lint
cd frontend && npm run build
```

## Contributing & AI Context

See [AGENTS.md](AGENTS.md) for architecture details, security invariants, API routes, roadmap status, and the repository change log. Contributors and AI agents should keep `AGENTS.md` updated after every change.

## Licensing

- **Original CampusSync Code**: Licensed under the [MIT License](LICENSE).
- **Third-Party UI Primitives**: `ClickSpark`, `CursorGrid`, and `PillNav` under `frontend/src/components/ui/` originate from [React Bits](https://github.com/DavidHDev/react-bits) and remain subject to their upstream **MIT + Commons Clause** license.
- **Photography**: Stock URLs in `frontend/src/assets/campusMedia.js` belong to their respective Unsplash contributors under the Unsplash License.
