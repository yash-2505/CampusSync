const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Club = require('./Club');
const CampusLocation = require('./CampusLocation');
const User = require('./User');

const DEFAULT_ALLOWED_ROLES = JSON.stringify([
  'Student',
  'Faculty/Staff',
  'Club Organizer',
  'Visitor',
  'Admin'
]);

const Event = sequelize.define('Event', {
  Event_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Club_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Club,
      key: 'Club_id'
    }
  },
  Location_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: CampusLocation,
      key: 'Location_id'
    }
  },
  Created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  Approved_by: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  Title: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  Description: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  Start_datetime: {
    type: DataTypes.DATE,
    allowNull: false
  },
  End_datetime: {
    type: DataTypes.DATE,
    allowNull: false
  },
  Max_capacity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  Current_rsvps: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  Status: {
    type: DataTypes.ENUM('Active', 'Rescheduled', 'Cancelled'),
    allowNull: false,
    defaultValue: 'Active'
  },
  Approval_status: {
    type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending'
  },
  // Pillar 2 — Ticketing & Dual-Mode Payment Wall
  is_paid: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  ticket_price_paise: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'INR'
  },
  payment_mode: {
    type: DataTypes.ENUM('FREE', 'RAZORPAY_TEST', 'UPI_MANUAL'),
    allowNull: false,
    defaultValue: 'FREE'
  },
  upi_vpa: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  upi_payee_name: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  upi_is_merchant: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  upi_merchant_code: {
    type: DataTypes.STRING(10),
    allowNull: true
  },
  allowed_roles: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: DEFAULT_ALLOWED_ROLES
  },
  refund_policy: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'Events',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

Club.hasMany(Event, { foreignKey: 'Club_id' });
Event.belongsTo(Club, { foreignKey: 'Club_id' });

CampusLocation.hasMany(Event, { foreignKey: 'Location_id' });
Event.belongsTo(CampusLocation, { foreignKey: 'Location_id' });

User.hasMany(Event, { foreignKey: 'Created_by', as: 'Creator' });
Event.belongsTo(User, { foreignKey: 'Created_by', as: 'Creator' });

User.hasMany(Event, { foreignKey: 'Approved_by', as: 'Approver' });
Event.belongsTo(User, { foreignKey: 'Approved_by', as: 'Approver' });

module.exports = Event;
