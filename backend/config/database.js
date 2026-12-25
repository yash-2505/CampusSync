const { Sequelize } = require('sequelize');
const path = require('path');

const storagePath = process.env.SQLITE_STORAGE
  ? path.resolve(process.env.SQLITE_STORAGE)
  : path.join(__dirname, '..', 'campussync.sqlite');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: storagePath,
  logging: false,
  pool: {
    max: 5,
    min: 0,
    idle: 10000,
    afterCreate: (conn, done) => {
      conn.run('PRAGMA foreign_keys = ON;', (fkErr) => {
        if (fkErr) return done(fkErr, conn);
        conn.run('PRAGMA journal_mode = WAL;', (walErr) => {
          done(walErr || null, conn);
        });
      });
    }
  }
});

module.exports = sequelize;
