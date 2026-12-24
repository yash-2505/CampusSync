const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const LocationCategory = sequelize.define('LocationCategory', {
  Category_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Category_name: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  Icon_marker: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  Description: {
    type: DataTypes.STRING(255),
    allowNull: true
  }
}, {
  tableName: 'Location_Categories',
  timestamps: false
});

module.exports = LocationCategory;
