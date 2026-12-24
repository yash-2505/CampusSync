const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const sequelize = require('./config/database');

// Register all Sequelize models
const Role = require('./models/Role');
const User = require('./models/User');
const Admin = require('./models/Admin');
const PasswordReset = require('./models/PasswordReset');
const LocationCategory = require('./models/LocationCategory');
const CampusLocation = require('./models/CampusLocation');
const Club = require('./models/Club');
const Event = require('./models/Event');
const EventTicket = require('./models/EventTicket');
const TurnstileAuditLog = require('./models/TurnstileAuditLog');
const MapPathNode = require('./models/MapPathNode');
const MapPathEdge = require('./models/MapPathEdge');
const UserLiveLocation = require('./models/UserLiveLocation');
const P2PLocation = require('./models/P2PLocation');
const Announcement = require('./models/Announcement');

require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  }
});

app.set('io', io);

// Middleware
app.use(cors());
app.use(express.json());

// Socket.io Real-Time P2P Engine
io.on('connection', (socket) => {
  socket.on('shareLocation', async (data) => {
    if (!data || !data.User_id) return;
    try {
      await UserLiveLocation.update(
        {
          Latitude: Number(data.Latitude),
          Longitude: Number(data.Longitude),
          floor_level: data.floor_level || 'Ground Floor',
          status_activity: data.status_activity || 'On Campus',
          is_sharing: true,
          last_ping_time: new Date()
        },
        { where: { User_id: data.User_id } }
      );
      io.emit('peerLocationUpdate', data);
    } catch (err) {
      console.error('Socket shareLocation error:', err.message);
    }
  });

  socket.on('stopSharing', async (data) => {
    if (!data || !data.User_id) return;
    try {
      await UserLiveLocation.update(
        { is_sharing: false },
        { where: { User_id: data.User_id } }
      );
      io.emit('peerLocationStopped', { User_id: data.User_id });
    } catch (err) {
      console.error('Socket stopSharing error:', err.message);
    }
  });
});

// Database synchronization and seed basic roles
sequelize.sync().then(async () => {
  console.log('SQLite Database connected and models synchronized.');

  const roles = [
    { Role_name: 'Admin', Description: 'System Administrator' },
    { Role_name: 'Student', Description: 'Regular Student' },
    { Role_name: 'Club Organizer', Description: 'Organizes club events' },
    { Role_name: 'Faculty/Staff', Description: 'University Staff' },
    { Role_name: 'Visitor', Description: 'Guest user' }
  ];

  for (const role of roles) {
    await Role.findOrCreate({
      where: { Role_name: role.Role_name },
      defaults: role
    });
  }
}).catch((err) => {
  console.error('Error connecting to the database:', err);
});

// Basic health route
app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'CampusSync API', database: 'SQLite' });
});

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/clubs', require('./routes/clubRoutes'));
app.use('/api/locations', require('./routes/locationRoutes'));
app.use('/api/events', require('./routes/eventRoutes'));
app.use('/api/p2p', require('./routes/p2pRoutes'));
app.use('/api/announcements', require('./routes/announcementRoutes'));

// Start server
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
