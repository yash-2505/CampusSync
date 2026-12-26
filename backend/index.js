const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const http = require('http');
const { Server } = require('socket.io');

const env = require('./config/env');
const sequelize = require('./config/database');
const { runMigrations } = require('./config/migrations');
const { resolveUserFromToken } = require('./middleware/auth');
const { isWithinAuCampus } = require('./utils/campusBounds');
const { expireStaleP2pSessions } = require('./controllers/p2pController');

// Register all Sequelize models before running migrations
require('./models/Role');
require('./models/User');
require('./models/Admin');
require('./models/PasswordReset');
require('./models/RefreshToken');
require('./models/EmailVerification');
require('./models/PendingRegistration');
require('./models/LocationCategory');
require('./models/CampusLocation');
require('./models/Club');
require('./models/Event');
require('./models/PaymentOrder');
require('./models/PaymentWebhookEvent');
require('./models/EventTicket');
require('./models/TurnstileAuditLog');
require('./models/MapPathNode');
require('./models/MapPathEdge');
const UserLiveLocation = require('./models/UserLiveLocation');
require('./models/P2PLocation');
require('./models/Announcement');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.IS_PROD ? 1 : 0);

const isOriginAllowed = (origin, callback) => {
  if (!origin) return callback(null, true);
  const normalized = origin.replace(/\/+$/, '');
  if (env.CORS_ORIGINS.includes(normalized)) return callback(null, true);
  return callback(new Error(`CORS blocked origin: ${origin}`));
};

const corsOptions = {
  origin: isOriginAllowed,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With']
};

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: isOriginAllowed,
    credentials: true,
    methods: ['GET', 'POST']
  }
});

app.set('io', io);

// Security & utility middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.use(cors(corsOptions));
app.use(cookieParser());
// Razorpay webhook MUST receive raw bytes for HMAC-SHA256 signature verification
const { handleRazorpayWebhook, expireStaleSeatHolds } = require('./controllers/paymentController');
app.post('/api/payments/webhook/razorpay', express.raw({ type: 'application/json', limit: '256kb' }), handleRazorpayWebhook);

app.use(express.json({ limit: '100kb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' }
});
app.use('/api', apiLimiter);

// Authenticated Socket.io handshake (rejects missing/expired/revoked tokens)
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Authentication required'));
    }
    const user = await resolveUserFromToken(token);
    if (!user || user.Status !== 'Active' || !user.email_verified) {
      return next(new Error('Invalid or inactive session'));
    }
    if (user.Role?.Role_name === 'Visitor') {
      return next(new Error('Peer Radar is restricted to campus members'));
    }
    socket.data.user = {
      id: user.User_id,
      name: user.Name,
      collegeId: user.College_id,
      role: user.Role?.Role_name || 'Student'
    };
    return next();
  } catch {
    return next(new Error('Invalid authentication token'));
  }
});

// Socket.io Real-Time P2P Engine (never trusts client-supplied User_id)
io.on('connection', (socket) => {
  const authedUser = socket.data.user;
  socket.join(`user:${authedUser.id}`);

  socket.on('shareLocation', async (data) => {
    if (!data || data.Latitude === undefined || data.Longitude === undefined) return;
    const lat = Number(data.Latitude);
    const lng = Number(data.Longitude);
    if (!isWithinAuCampus(lat, lng)) return;

    try {
      const existing = await UserLiveLocation.findOne({ where: { User_id: authedUser.id } });
      if (!existing || !existing.is_sharing) return;

      await existing.update({
        Latitude: lat,
        Longitude: lng,
        floor_level: String(data.floor_level || existing.floor_level || 'Ground Floor').slice(0, 20),
        status_activity: String(data.status_activity || existing.status_activity || 'On Campus').slice(0, 100),
        last_ping_time: new Date()
      });

      io.emit('peerLocationUpdate', {
        location_ping_id: existing.location_ping_id,
        User_id: authedUser.id,
        Latitude: lat,
        Longitude: lng,
        floor_level: existing.floor_level,
        status_activity: existing.status_activity,
        is_sharing: true,
        last_ping_time: existing.last_ping_time,
        User: {
          User_id: authedUser.id,
          Name: authedUser.name,
          College_id: authedUser.collegeId,
          Role: { Role_name: authedUser.role }
        }
      });
    } catch (err) {
      console.error('Socket shareLocation error:', err.message);
    }
  });

  socket.on('stopSharing', async () => {
    try {
      await UserLiveLocation.update(
        { is_sharing: false },
        { where: { User_id: authedUser.id } }
      );
      io.emit('peerLocationStopped', { User_id: authedUser.id });
    } catch (err) {
      console.error('Socket stopSharing error:', err.message);
    }
  });
});

// Health routes
app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'CampusSync API', env: env.NODE_ENV });
});

app.get('/healthz', async (_req, res) => {
  try {
    await sequelize.query('SELECT 1;');
    res.json({ status: 'healthy', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'unhealthy', database: 'disconnected' });
  }
});

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/clubs', require('./routes/clubRoutes'));
app.use('/api/locations', require('./routes/locationRoutes'));
app.use('/api/events', require('./routes/eventRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/p2p', require('./routes/p2pRoutes'));
app.use('/api/announcements', require('./routes/announcementRoutes'));

// Global JSON 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global Express error handler (never leaks stack traces to clients)
app.use((err, _req, res, _next) => {
  if (err && typeof err.message === 'string' && err.message.startsWith('CORS blocked origin')) {
    return res.status(403).json({ error: 'Origin not allowed by CORS policy' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body' });
  }
  console.error('Unhandled server error:', err);
  return res.status(err?.status || 500).json({ error: 'Internal server error' });
});

const { purgeExpiredPendingRegistrations } = require('./controllers/authController');

let pendingTimer = null;
let holdTimer = null;
let p2pTimer = null;

async function start() {
  try {
    await runMigrations();
    await purgeExpiredPendingRegistrations();
    await expireStaleSeatHolds();
    await expireStaleP2pSessions(io);
    pendingTimer = setInterval(purgeExpiredPendingRegistrations, 5 * 60 * 1000);
    holdTimer = setInterval(expireStaleSeatHolds, 60 * 1000);
    p2pTimer = setInterval(() => expireStaleP2pSessions(io), 60 * 1000);
    pendingTimer.unref();
    holdTimer.unref();
    p2pTimer.unref();
    console.log('SQLite database connected, foreign keys enabled, migrations applied.');
    server.listen(env.PORT, () => {
      console.log(`CampusSync API running on port ${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (err) {
    console.error('Fatal startup error:', err);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`Received ${signal}; shutting down CampusSync API gracefully...`);
  if (pendingTimer) clearInterval(pendingTimer);
  if (holdTimer) clearInterval(holdTimer);
  if (p2pTimer) clearInterval(p2pTimer);
  io.close();
  server.close(async () => {
    try {
      await sequelize.close();
    } catch {
      // Ignore close errors during shutdown
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();
