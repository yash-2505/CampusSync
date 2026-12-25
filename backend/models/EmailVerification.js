const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const EmailVerification = sequelize.define('EmailVerification', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    },
    onDelete: 'CASCADE'
  },
  otp_hash: {
    type: DataTypes.STRING(128),
    allowNull: false
  },
  expiry_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  consumed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  invalidated_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'Email_Verifications',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

User.hasMany(EmailVerification, { foreignKey: 'user_id', onDelete: 'CASCADE' });
EmailVerification.belongsTo(User, { foreignKey: 'user_id' });

module.exports = EmailVerification;
