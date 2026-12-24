const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const UserLiveLocation = sequelize.define('UserLiveLocation', {
  location_ping_id: {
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
  Latitude: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  Longitude: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  floor_level: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Ground'
  },
  status_activity: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  is_sharing: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  last_ping_time: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'User_Live_Location',
  timestamps: false
});

User.hasMany(UserLiveLocation, { foreignKey: 'User_id' });
UserLiveLocation.belongsTo(User, { foreignKey: 'User_id' });

module.exports = UserLiveLocation;
