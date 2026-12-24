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
    allowNull: false
  },
  Expiry_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  Is_used: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'Password_Resets',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

// Associations
User.hasMany(PasswordReset, { foreignKey: 'User_id' });
PasswordReset.belongsTo(User, { foreignKey: 'User_id' });

module.exports = PasswordReset;
