const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Event = require('./Event');
const User = require('./User');
const PaymentOrder = require('./PaymentOrder');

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
  order_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: PaymentOrder,
      key: 'order_id'
    }
  },
  Ticket_code: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  qr_token_jti: {
    type: DataTypes.STRING(64),
    allowNull: true,
    unique: true
  },
  QR_payload: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  amount_paise: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  RSVP_status: {
    type: DataTypes.ENUM('PendingPayment', 'Confirmed', 'Waitlisted', 'Cancelled', 'Refunded'),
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

Event.hasMany(EventTicket, { foreignKey: 'Event_id' });
EventTicket.belongsTo(Event, { foreignKey: 'Event_id' });

User.hasMany(EventTicket, { foreignKey: 'User_id' });
EventTicket.belongsTo(User, { foreignKey: 'User_id' });

PaymentOrder.hasOne(EventTicket, { foreignKey: 'order_id' });
EventTicket.belongsTo(PaymentOrder, { foreignKey: 'order_id' });

module.exports = EventTicket;
