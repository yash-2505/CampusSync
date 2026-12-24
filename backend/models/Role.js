const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Role = sequelize.define('Role', {
  Role_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Role_name: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  Description: {
    type: DataTypes.STRING(255),
    allowNull: false
  }
}, {
  tableName: 'Roles',
  timestamps: false
});

module.exports = Role;
