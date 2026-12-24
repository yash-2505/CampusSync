const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const LocationCategory = require('./LocationCategory');

const CampusLocation = sequelize.define('CampusLocation', {
  Location_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Category_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: LocationCategory,
      key: 'Category_id'
    }
  },
  Name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  Building_name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  Floor_level: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  Latitude: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  Longitude: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  Details_popup: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'Campus_Locations',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

// Associations
LocationCategory.hasMany(CampusLocation, { foreignKey: 'Category_id' });
CampusLocation.belongsTo(LocationCategory, { foreignKey: 'Category_id' });

module.exports = CampusLocation;
