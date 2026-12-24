const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const MapPathNode = sequelize.define('MapPathNode', {
  Node_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Node_name: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  Latitude: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  Longitude: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  Connected_nodes: {
    type: DataTypes.TEXT, // Storing JSON string of connected nodes and distance weights
    allowNull: false
  },
  Floor_level: {
    type: DataTypes.STRING(20),
    allowNull: false
  }
}, {
  tableName: 'Map_Path_Nodes',
  timestamps: false
});

module.exports = MapPathNode;
