'use strict';

require('dotenv').config();
const { sequelize } = require('../models');

async function columnExists(tableName, columnName) {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :tableName
       AND COLUMN_NAME = :columnName;`,
    { replacements: { tableName, columnName } }
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function applyLocationMigration() {
  await sequelize.authenticate();

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`db_migrations\` (
      \`version\`     VARCHAR(64)  NOT NULL,
      \`description\` VARCHAR(255) NOT NULL,
      \`applied_at\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`version\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const hasCol = await columnExists('users', 'location_source');
  if (!hasCol) {
    await sequelize.query(
      "ALTER TABLE `users` ADD COLUMN `location_source` ENUM('gps', 'manual') NOT NULL DEFAULT 'gps' AFTER `longitude`;"
    );
    console.log('Added users.location_source');
  }

  await sequelize.query(
    `INSERT IGNORE INTO \`db_migrations\` (\`version\`, \`description\`)
     VALUES ('004_location_source', 'Add users.location_source enum for GPS vs manual location persistence');`
  );

  console.log('Migration 004_location_source completed.');
}

if (require.main === module) {
  applyLocationMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration 004_location_source failed:', err);
      process.exit(1);
    });
}

module.exports = { applyLocationMigration };
