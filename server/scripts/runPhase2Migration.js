'use strict';

require('dotenv').config();
const { sequelize } = require('../models');

async function columnExists(tableName, columnName, externalTx = null) {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :tableName
       AND COLUMN_NAME = :columnName;`,
    {
      replacements: { tableName, columnName },
      transaction: externalTx || undefined,
    }
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function indexExists(tableName, indexName, externalTx = null) {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :tableName
       AND INDEX_NAME = :indexName;`,
    {
      replacements: { tableName, indexName },
      transaction: externalTx || undefined,
    }
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function ensureColumn(tableName, columnName, ddlFragment) {
  if (await columnExists(tableName, columnName)) {
    return false;
  }
  await sequelize.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${ddlFragment};`);
  console.log(`Added ${tableName}.${columnName}`);
  return true;
}

async function ensureIndex(tableName, indexName, columnsSql) {
  if (await indexExists(tableName, indexName)) {
    return false;
  }
  await sequelize.query(`ALTER TABLE \`${tableName}\` ADD INDEX \`${indexName}\` (${columnsSql});`);
  console.log(`Added index ${indexName} on ${tableName}`);
  return true;
}

async function applyPhase2Migration() {
  await sequelize.authenticate();

  // 1. users table additive columns & index
  await ensureColumn('users', 'latitude', '`latitude` DECIMAL(10,8) NULL AFTER `location`');
  await ensureColumn('users', 'longitude', '`longitude` DECIMAL(11,8) NULL AFTER `latitude`');
  await ensureColumn('users', 'onboarding_completed', '`onboarding_completed` TINYINT(1) NOT NULL DEFAULT 0 AFTER `last_login_at`');
  await ensureColumn('users', 'is_profile_public', '`is_profile_public` TINYINT(1) NOT NULL DEFAULT 1 AFTER `onboarding_completed`');
  await ensureColumn('users', 'show_distance', '`show_distance` TINYINT(1) NOT NULL DEFAULT 1 AFTER `is_profile_public`');
  await ensureColumn('users', 'read_receipts', '`read_receipts` TINYINT(1) NOT NULL DEFAULT 1 AFTER `show_distance`');
  await ensureIndex('users', 'users_coords_idx', '`latitude`, `longitude`');

  // 2. user_preferences radius column
  await ensureColumn('user_preferences', 'preferred_radius_km', '`preferred_radius_km` INT NOT NULL DEFAULT 10 AFTER `preferred_categories`');

  // 3. clothing_items coords & browse indexes
  await ensureColumn('clothing_items', 'latitude', '`latitude` DECIMAL(10,8) NULL AFTER `location`');
  await ensureColumn('clothing_items', 'longitude', '`longitude` DECIMAL(11,8) NULL AFTER `latitude`');
  await ensureIndex('clothing_items', 'clothing_items_coords_idx', '`latitude`, `longitude`');
  await ensureIndex('clothing_items', 'clothing_items_avail_status_created_idx', '`is_available`, `status`, `created_at`');

  // 4. blocked_users table
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`blocked_users\` (
      \`id\`         INT          NOT NULL AUTO_INCREMENT,
      \`blocker_id\` INT          NOT NULL,
      \`blocked_id\` INT          NOT NULL,
      \`reason\`     VARCHAR(255) NULL,
      \`created_at\` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`blocked_users_pair_unique\` (\`blocker_id\`, \`blocked_id\`),
      INDEX \`blocked_users_blocked_idx\` (\`blocked_id\`),
      CONSTRAINT \`blocked_users_blocker_fk\`
        FOREIGN KEY (\`blocker_id\`) REFERENCES \`users\` (\`id\`)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`blocked_users_blocked_fk\`
        FOREIGN KEY (\`blocked_id\`) REFERENCES \`users\` (\`id\`)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  console.log('Phase 2 migration applied cleanly.');
}

if (require.main === module) {
  applyPhase2Migration()
    .then(() => sequelize.close())
    .catch((err) => {
      console.error('Migration 002 failed:', err.message);
      process.exit(1);
    });
}

module.exports = { applyPhase2Migration };
