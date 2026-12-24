const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const MapPathNode = require('./MapPathNode');

const MapPathEdge = sequelize.define('MapPathEdge', {
  edge_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  source_node_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: MapPathNode,
      key: 'Node_id'
    }
  },
  target_node_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: MapPathNode,
      key: 'Node_id'
    }
  },
  distance_meters: {
    type: DataTypes.DECIMAL(6, 2),
    allowNull: false
  },
  is_stairs: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'Map_Path_Edge',
  timestamps: false
});

MapPathNode.hasMany(MapPathEdge, { foreignKey: 'source_node_id', as: 'OutgoingEdges' });
MapPathNode.hasMany(MapPathEdge, { foreignKey: 'target_node_id', as: 'IncomingEdges' });
MapPathEdge.belongsTo(MapPathNode, { foreignKey: 'source_node_id', as: 'SourceNode' });
MapPathEdge.belongsTo(MapPathNode, { foreignKey: 'target_node_id', as: 'TargetNode' });

module.exports = MapPathEdge;
