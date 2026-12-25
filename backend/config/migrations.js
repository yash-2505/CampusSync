const { DataTypes } = require('sequelize');
const sequelize = require('./database');
const Role = require('../models/Role');

const DEFAULT_ALLOWED_ROLES = JSON.stringify([
  'Student',
  'Faculty/Staff',
  'Club Organizer',
  'Visitor',
  'Admin'
]);

async function addColumnIfMissing(qi, tableName, columnName, definition) {
  const columns = await qi.describeTable(tableName);
  if (!columns[columnName]) {
    await qi.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

/**
 * Idempotent schema migrations for existing SQLite databases (Pillars 1 & 2).
 * Preserves existing rows while adding security, session, verification, and payment schema.
 */
async function runMigrations() {
  const qi = sequelize.getQueryInterface();

  await sequelize.query('PRAGMA foreign_keys = ON;');
  await sequelize.sync();

  // --- Pillar 1: Auth & Session columns ---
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

  await sequelize.query(
    'UPDATE Password_Resets SET OTP_Token = NULL, invalidated_at = CURRENT_TIMESTAMP WHERE OTP_Token IS NOT NULL AND otp_hash IS NULL;'
  );

  // --- Pillar 2: Payment Wall & Ticketing columns ---
  await addColumnIfMissing(qi, 'Events', 'is_paid', {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  });
  await addColumnIfMissing(qi, 'Events', 'ticket_price_paise', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  });
  await addColumnIfMissing(qi, 'Events', 'currency', {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'INR'
  });
  await addColumnIfMissing(qi, 'Events', 'payment_mode', {
    type: DataTypes.STRING(24),
    allowNull: false,
    defaultValue: 'FREE'
  });
  await addColumnIfMissing(qi, 'Events', 'upi_vpa', {
    type: DataTypes.STRING(100),
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Events', 'upi_payee_name', {
    type: DataTypes.STRING(100),
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Events', 'upi_is_merchant', {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  });
  await addColumnIfMissing(qi, 'Events', 'upi_merchant_code', {
    type: DataTypes.STRING(10),
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Events', 'allowed_roles', {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: DEFAULT_ALLOWED_ROLES
  });
  await addColumnIfMissing(qi, 'Events', 'refund_policy', {
    type: DataTypes.TEXT,
    allowNull: true
  });

  await addColumnIfMissing(qi, 'Event_Tickets', 'order_id', {
    type: DataTypes.UUID,
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Event_Tickets', 'qr_token_jti', {
    type: DataTypes.STRING(64),
    allowNull: true
  });
  await addColumnIfMissing(qi, 'Event_Tickets', 'amount_paise', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  });

  // SQLite does not support UNIQUE inside addColumn reliably when altering existing tables — use unique indexes
  await sequelize.query(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_event_tickets_qr_jti ON Event_Tickets (qr_token_jti) WHERE qr_token_jti IS NOT NULL;'
  );
  await sequelize.query(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_event_tickets_active_user ON Event_Tickets (Event_id, User_id) WHERE RSVP_status IN ('PendingPayment', 'Confirmed', 'Waitlisted');"
  );

  // Seed 5 default roles idempotently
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
