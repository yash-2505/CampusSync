const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Role = require('./Role');

/**
 * Ephemeral staging table for unverified signups.
 * Real rows are written to Users ONLY after email OTP verification succeeds.
 * Expired or cancelled rows are permanently deleted so wrong details never linger.
 */
const PendingRegistration = sequelize.define('PendingRegistration', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  pending_token_hash: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true
  },
  role_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Role,
      key: 'Role_id'
    }
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  college_id: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  otp_hash: {
    type: DataTypes.STRING(128),
    allowNull: false
  },
  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  expiry_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  last_sent_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'Pending_Registrations',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

PendingRegistration.belongsTo(Role, { foreignKey: 'role_id' });

module.exports = PendingRegistration;
