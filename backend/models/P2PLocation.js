const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const P2PLocation = sequelize.define('P2PLocation', {
  Session_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Sender_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  Receiver_id: {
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
  Duration_min: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  Expires_at: {
    type: DataTypes.DATE,
    allowNull: false
  },
  Is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'P2P_Locations',
  timestamps: true,
  createdAt: false,
  updatedAt: 'Updated_at'
});

// Associations
User.hasMany(P2PLocation, { foreignKey: 'Sender_id', as: 'SentSessions' });
P2PLocation.belongsTo(User, { foreignKey: 'Sender_id', as: 'Sender' });

User.hasMany(P2PLocation, { foreignKey: 'Receiver_id', as: 'ReceivedSessions' });
P2PLocation.belongsTo(User, { foreignKey: 'Receiver_id', as: 'Receiver' });

module.exports = P2PLocation;
