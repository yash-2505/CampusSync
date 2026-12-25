const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const PasswordReset = sequelize.define('PasswordReset', {
  Reset_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  User_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  OTP_Token: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  otp_hash: {
    type: DataTypes.STRING(128),
    allowNull: true
  },
  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  Expiry_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  Is_used: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  invalidated_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'Password_Resets',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

User.hasMany(PasswordReset, { foreignKey: 'User_id' });
PasswordReset.belongsTo(User, { foreignKey: 'User_id' });

module.exports = PasswordReset;
