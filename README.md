# CampusSync

> **Project Status: Prototype** — CampusSync is currently a functional academic prototype built for local demonstration and evaluation. It is **not yet production-hardened** for real campus users or live financial transactions.

CampusSync is a university campus navigation, events, clubs, announcements, and peer-location platform. It combines an interactive campus wayfinding map and real-time peer radar with club event discovery, QR pass issuance, and role-based management portals.

## Tech Stack

- **Backend (`backend/`)**: Node.js, Express 5, Sequelize ORM, SQLite (`sqlite3`), Socket.io, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `nodemailer`, `qrcode`
- **Frontend (`frontend/`)**: React 19, Vite 8, Tailwind CSS 3, React Router 7, Leaflet + React-Leaflet, Socket.io Client, GSAP, Lucide Icons, `canvas-confetti`

## Project Structure

```text
CampusSync/
├── backend/
│   ├── config/          # Sequelize database configuration (SQLite)
│   ├── controllers/     # Auth, users, clubs, locations, events, P2P, announcements
│   ├── middleware/      # JWT authentication & role guards
│   ├── models/          # 15 Sequelize models (User, Role, Event, EventTicket, MapPathNode, etc.)
│   ├── routes/          # Express route definitions
│   ├── index.js         # Express + Socket.io server entry point
│   ├── seed.js          # Prototype database seed script (demo fixtures)
│   └── .env.example     # Backend environment template
├── frontend/
│   ├── public/          # Static public images and icons
│   ├── src/
│   │   ├── assets/      # Local assets and campusMedia image manifest
│   │   ├── components/  # CampusMap, Navbar, Footer, UI primitives
│   │   ├── context/     # AuthContext & ThemeContext
│   │   ├── hooks/       # Custom hooks (useScrollReveal)
│   │   ├── lib/         # API client and utilities
│   │   └── pages/       # Dashboard, Events, MapPage, Login, Register, ManagePortal, AdminDashboard, VerifyPass
│   └── .env.example     # Frontend environment template
├── .gitignore
├── LICENSE
└── README.md
```

## Quickstart (Local Development)

### 1. Configure Environment Variables

Never commit real `.env` files or secrets. Create local `.env` files from the provided templates:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Update `backend/.env` with a strong random `JWT_SECRET` (do not rely on defaults).

### 2. Install Dependencies & Seed Prototype Database

```bash
# Backend
cd backend
npm install
node seed.js
node index.js
```

In a separate terminal:

```bash
# Frontend
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and connects to the backend at `http://localhost:5000`.

## Security & Demo Fixture Warning

- **Demo Credentials Only**: `backend/seed.js` and the quick-login persona buttons in `frontend/src/pages/Login.jsx` (and `frontend/src/context/AuthContext.jsx`) use synthetic `@campus.edu` email addresses, placeholder phone numbers, and a shared demo password (`password123`). These fixtures are strictly for local prototype testing and **must be removed or disabled before any production deployment**.
- **Development JWT Fallback**: `backend/middleware/auth.js` currently contains a hardcoded development fallback (`'dev_campus_sync_secret_key'`) when `JWT_SECRET` is unset. Always set a cryptographically strong `JWT_SECRET` in `backend/.env`, and remove the fallback before production use.
- **Prototype Database & Transport**: The prototype uses a local SQLite file (`campussync.sqlite`), permissive CORS (`*`), and unauthenticated development shortcuts in Socket.io/auth flows that require hardening prior to real-world use.

## Verification Commands

```bash
# Frontend lint (oxlint)
cd frontend && npm run lint

# Frontend production bundle check
cd frontend && npm run build
```

## Licensing

- **Original CampusSync Code**: Licensed under the [MIT License](LICENSE).
- **Third-Party UI Primitives**: `frontend/src/components/ui/ClickSpark.jsx`, `frontend/src/components/ui/CursorGrid.jsx`, `frontend/src/components/ui/CursorGrid.css`, `frontend/src/components/ui/PillNav.jsx`, and `frontend/src/components/ui/PillNav.css` originate from [React Bits](https://github.com/DavidHDev/react-bits) (`DavidHDev/react-bits`) and remain subject to their upstream **MIT + Commons Clause** license terms.
- **External Media**: External stock photography URLs in `frontend/src/assets/campusMedia.js` belong to their respective Unsplash contributors under the Unsplash License.
