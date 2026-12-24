const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Club = require('./Club');

const Announcement = sequelize.define('Announcement', {
  Announcement_id: {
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
  Club_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: Club,
      key: 'Club_id'
    }
  },
  Title: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  Message: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  Scope: {
    type: DataTypes.ENUM('Campus', 'Department', 'Club'),
    allowNull: false,
    defaultValue: 'Campus'
  },
  Department: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  Status: {
    type: DataTypes.ENUM('Active', 'Archived'),
    allowNull: false,
    defaultValue: 'Active'
  }
}, {
  tableName: 'Announcements',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

User.hasMany(Announcement, { foreignKey: 'User_id' });
Announcement.belongsTo(User, { foreignKey: 'User_id' });

Club.hasMany(Announcement, { foreignKey: 'Club_id' });
Announcement.belongsTo(Club, { foreignKey: 'Club_id' });

module.exports = Announcement;
