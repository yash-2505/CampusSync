const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const EventTicket = require('./EventTicket');
const User = require('./User');

const TurnstileAuditLog = sequelize.define('TurnstileAuditLog', {
  log_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  ticket_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: EventTicket,
      key: 'Ticket_id'
    }
  },
  scanned_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  gate_name: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  access_result: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  scanned_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'Turnstile_Audit_Log',
  timestamps: false
});

EventTicket.hasMany(TurnstileAuditLog, { foreignKey: 'ticket_id' });
TurnstileAuditLog.belongsTo(EventTicket, { foreignKey: 'ticket_id' });

User.hasMany(TurnstileAuditLog, { foreignKey: 'scanned_by', as: 'ScannedLogs' });
TurnstileAuditLog.belongsTo(User, { foreignKey: 'scanned_by', as: 'Scanner' });

module.exports = TurnstileAuditLog;
