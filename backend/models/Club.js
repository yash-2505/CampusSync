const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const Club = sequelize.define('Club', {
  Club_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Lead_user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  Club_name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  Description: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  Status: {
    type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending'
  }
}, {
  tableName: 'Clubs',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

User.hasMany(Club, { foreignKey: 'Lead_user_id' });
Club.belongsTo(User, { foreignKey: 'Lead_user_id' });

module.exports = Club;
