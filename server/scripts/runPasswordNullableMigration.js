'use strict';

require('dotenv').config();
const { sequelize } = require('../models');

async function applyPasswordNullableMigration() {
  await sequelize.authenticate();

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`db_migrations\` (
      \`version\`     VARCHAR(64)  NOT NULL,
      \`description\` VARCHAR(255) NOT NULL,
      \`applied_at\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`version\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [rows] = await sequelize.query(
    `SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'password';`
  );
  if (rows[0] && rows[0].IS_NULLABLE === 'NO') {
    await sequelize.query('ALTER TABLE `users` MODIFY COLUMN `password` VARCHAR(255) NULL;');
    console.log('users.password is now nullable');
  }

  await sequelize.query(
    `INSERT IGNORE INTO \`db_migrations\` (\`version\`, \`description\`)
     VALUES ('005_nullable_password', 'Allow NULL users.password for Google OAuth and deleted accounts');`
  );

  console.log('Migration 005_nullable_password completed.');
}

if (require.main === module) {
  applyPasswordNullableMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration 005_nullable_password failed:', err);
      process.exit(1);
    });
}

module.exports = { applyPasswordNullableMigration };
