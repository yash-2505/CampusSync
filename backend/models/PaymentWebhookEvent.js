const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PaymentWebhookEvent = sequelize.define('PaymentWebhookEvent', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  provider: {
    type: DataTypes.STRING(40),
    allowNull: false
  },
  provider_event_id: {
    type: DataTypes.STRING(128),
    allowNull: false,
    unique: true
  },
  event_type: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  signature_valid: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  payload_json: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  processed_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'Payment_Webhook_Events',
  timestamps: false
});

module.exports = PaymentWebhookEvent;
