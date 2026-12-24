const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const Admin = sequelize.define('Admin', {
  admin_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  User_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true,
    references: {
      model: User,
      key: 'User_id'
    }
  },
  Department: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  Designation: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  can_approve_events: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  can_modify_facilities: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'Admin',
  timestamps: false
});

User.hasOne(Admin, { foreignKey: 'User_id' });
Admin.belongsTo(User, { foreignKey: 'User_id' });

module.exports = Admin;
