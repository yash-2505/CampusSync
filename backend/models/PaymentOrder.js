const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Event = require('./Event');
const User = require('./User');

const PaymentOrder = sequelize.define('PaymentOrder', {
  order_id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  event_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Event,
      key: 'Event_id'
    }
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  merchant_txn_ref: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true
  },
  provider: {
    type: DataTypes.ENUM('RAZORPAY_TEST', 'UPI_MANUAL'),
    allowNull: false
  },
  provider_order_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  provider_payment_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  amount_paise: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'INR'
  },
  status: {
    type: DataTypes.ENUM(
      'Created',
      'PendingVerification',
      'Paid',
      'Failed',
      'Expired',
      'RefundPending',
      'Refunded'
    ),
    allowNull: false,
    defaultValue: 'Created'
  },
  seat_hold_expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  utr_reference: {
    type: DataTypes.STRING(32),
    allowNull: true,
    unique: true
  },
  payer_vpa: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  verified_by: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  verified_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  rejection_reason: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  idempotency_key: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true
  }
}, {
  tableName: 'Payment_Orders',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

Event.hasMany(PaymentOrder, { foreignKey: 'event_id' });
PaymentOrder.belongsTo(Event, { foreignKey: 'event_id' });

User.hasMany(PaymentOrder, { foreignKey: 'user_id', as: 'PaymentOrders' });
PaymentOrder.belongsTo(User, { foreignKey: 'user_id', as: 'Buyer' });

User.hasMany(PaymentOrder, { foreignKey: 'verified_by', as: 'VerifiedOrders' });
PaymentOrder.belongsTo(User, { foreignKey: 'verified_by', as: 'Verifier' });

module.exports = PaymentOrder;
