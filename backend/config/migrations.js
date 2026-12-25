const { DataTypes } = require('sequelize');
const sequelize = require('./database');
const Role = require('../models/Role');

async function addColumnIfMissing(qi, tableName, columnName, definition) {
  const columns = await qi.describeTable(tableName);
  if (!columns[columnName]) {
    await qi.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

/**
 * Idempotent Pillar 1 schema migrations for existing SQLite databases.
 * Preserves existing rows while adding security/session/verification columns and tables.
 */
async function runMigrations() {
  const qi = sequelize.getQueryInterface();

  await sequelize.query('PRAGMA foreign_keys = ON;');
  await sequelize.sync();

  const addedEmailVerified = await addColumnIfMissing(qi, 'Users', 'email_verified', {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  });
  await addColumnIfMissing(qi, 'Users', 'email_verified_at', {
    type: DataTypes.DATE,
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Users', 'token_version', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  });
  await addColumnIfMissing(qi, 'Users', 'last_login_at', {
    type: DataTypes.DATE,
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Users', 'failed_login_attempts', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  });
  await addColumnIfMissing(qi, 'Users', 'locked_until', {
    type: DataTypes.DATE,
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Users', 'rejection_reason', {
    type: DataTypes.STRING(255),
    allowNull: true
  });

  // Backfill existing Active legacy accounts once so they are not locked out on migration
  if (addedEmailVerified) {
    await sequelize.query(
      "UPDATE Users SET email_verified = 1, email_verified_at = CURRENT_TIMESTAMP WHERE Status = 'Active' AND email_verified = 0;"
    );
  }

  await addColumnIfMissing(qi, 'Password_Resets', 'otp_hash', {
    type: DataTypes.STRING(128),
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Password_Resets', 'attempts', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  });
  await addColumnIfMissing(qi, 'Password_Resets', 'invalidated_at', {
    type: DataTypes.DATE,
    allowNull: true
  });

  // Invalidate any legacy plaintext OTP rows so plaintext OTPs can never be redeemed
  await sequelize.query(
    "UPDATE Password_Resets SET OTP_Token = NULL, invalidated_at = CURRENT_TIMESTAMP WHERE OTP_Token IS NOT NULL AND otp_hash IS NULL;"
  );

  const roles = [
    { Role_name: 'Admin', Description: 'System Administrator' },
    { Role_name: 'Student', Description: 'Regular Student' },
    { Role_name: 'Club Organizer', Description: 'Organizes club events' },
    { Role_name: 'Faculty/Staff', Description: 'University Staff' },
    { Role_name: 'Visitor', Description: 'Guest user' }
  ];

  for (const role of roles) {
    await Role.findOrCreate({
      where: { Role_name: role.Role_name },
      defaults: role
    });
  }
}

module.exports = { runMigrations };
