const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Role = require('./Role');

const User = sequelize.define('User', {
  User_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  Role_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Role,
      key: 'Role_id'
    }
  },
  College_id: {
    type: DataTypes.STRING(50),
    allowNull: true,
    unique: true
  },
  Name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  Email: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  Password: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  Phone: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  Status: {
    type: DataTypes.ENUM('Active', 'Suspended', 'Pending', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending'
  }
}, {
  tableName: 'Users',
  timestamps: true,
  createdAt: 'Created_at',
  updatedAt: false
});

// Associations
Role.hasMany(User, { foreignKey: 'Role_id' });
User.belongsTo(Role, { foreignKey: 'Role_id' });

module.exports = User;
