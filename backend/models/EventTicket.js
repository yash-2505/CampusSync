const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Event = require('./Event');
const User = require('./User');

const EventTicket = sequelize.define('EventTicket', {
  Ticket_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Event_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Event,
      key: 'Event_id'
    }
  },
  User_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  Ticket_code: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  QR_payload: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  RSVP_status: {
    type: DataTypes.ENUM('Confirmed', 'Waitlisted', 'Cancelled'),
    allowNull: false,
    defaultValue: 'Confirmed'
  },
  Checked_in: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  Check_in_time: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'Event_Tickets',
  timestamps: true,
  createdAt: 'Booked_at',
  updatedAt: false
});

// Associations
Event.hasMany(EventTicket, { foreignKey: 'Event_id' });
EventTicket.belongsTo(Event, { foreignKey: 'Event_id' });

User.hasMany(EventTicket, { foreignKey: 'User_id' });
EventTicket.belongsTo(User, { foreignKey: 'User_id' });

module.exports = EventTicket;
