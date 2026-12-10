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

async function getColumnInfo(tableName, columnName) {
  const [rows] = await sequelize.query(
    `SELECT DATA_TYPE AS dataType, IS_NULLABLE AS isNullable
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :tableName
       AND COLUMN_NAME = :columnName;`,
    { replacements: { tableName, columnName } }
  );
  return rows[0] || null;
}

async function indexExists(tableName, indexName) {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :tableName
       AND INDEX_NAME = :indexName;`,
    { replacements: { tableName, indexName } }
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

async function applyPhase3Migration() {
  await sequelize.authenticate();

  // 0. Migration ledger table
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`db_migrations\` (
      \`version\`     VARCHAR(64)  NOT NULL,
      \`description\` VARCHAR(255) NOT NULL,
      \`applied_at\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`version\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 1. Push notification tables (missing before Phase 3)
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`devices\` (
      \`id\`                            INT                         NOT NULL AUTO_INCREMENT,
      \`user_id\`                       INT                         NULL,
      \`expo_push_token\`               VARCHAR(255)                NOT NULL,
      \`platform\`                      ENUM('android','ios','web') NOT NULL DEFAULT 'android',
      \`installation_id\`               VARCHAR(100)                NOT NULL,
      \`is_active\`                     TINYINT(1)                  NOT NULL DEFAULT 1,
      \`allow_general_notifications\`   TINYINT(1)                  NOT NULL DEFAULT 1,
      \`account_notifications_enabled\` TINYINT(1)                  NOT NULL DEFAULT 1,
      \`last_seen_at\`                  DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`created_at\`                    DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`                    DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`devices_expo_push_token_unique\` (\`expo_push_token\`),
      INDEX \`devices_user_id_idx\` (\`user_id\`),
      INDEX \`devices_installation_id_idx\` (\`installation_id\`),
      INDEX \`devices_is_active_idx\` (\`is_active\`),
      INDEX \`devices_platform_idx\` (\`platform\`),
      CONSTRAINT \`devices_user_fk\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`notification_deliveries\` (
      \`id\`              INT                          NOT NULL AUTO_INCREMENT,
      \`notification_id\` INT                          NULL,
      \`device_id\`       INT                          NULL,
      \`expo_push_token\` VARCHAR(255)                 NOT NULL,
      \`ticket_id\`       VARCHAR(100)                 NULL,
      \`ticket_status\`   ENUM('ok','error')           NOT NULL DEFAULT 'ok',
      \`receipt_status\`  ENUM('pending','ok','error') NOT NULL DEFAULT 'pending',
      \`error_code\`      VARCHAR(100)                 NULL,
      \`error_message\`   TEXT                         NULL,
      \`retry_count\`     INT                          NOT NULL DEFAULT 0,
      \`sent_at\`         DATETIME                     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`checked_at\`      DATETIME                     NULL,
      \`created_at\`      DATETIME                     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`      DATETIME                     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      INDEX \`notification_deliveries_ticket_id_idx\` (\`ticket_id\`),
      INDEX \`notification_deliveries_receipt_status_idx\` (\`receipt_status\`),
      INDEX \`notification_deliveries_device_id_idx\` (\`device_id\`),
      INDEX \`notification_deliveries_expo_push_token_idx\` (\`expo_push_token\`),
      INDEX \`notification_deliveries_notif_device_idx\` (\`notification_id\`, \`device_id\`),
      CONSTRAINT \`notification_deliveries_notification_fk\`
        FOREIGN KEY (\`notification_id\`) REFERENCES \`notifications\` (\`id\`)
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT \`notification_deliveries_device_fk\`
        FOREIGN KEY (\`device_id\`) REFERENCES \`devices\` (\`id\`)
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 2. Consolidated legacy runtime DDL (preserved safely & idempotently)
  await ensureColumn(
    'user_preferences',
    'preferred_styles',
    '`preferred_styles` TEXT NULL AFTER `preferred_colors`'
  );

  await ensureColumn(
    'clothing_items',
    'location',
    "`location` VARCHAR(150) NULL DEFAULT 'Islamabad' AFTER `color`"
  );
  await ensureColumn(
    'clothing_items',
    'status',
    "`status` ENUM('available','pending','swapped','unavailable') NOT NULL DEFAULT 'available'"
  );
  await ensureIndex('clothing_items', 'clothing_items_status', '`status`');

  await ensureColumn(
    'clothing_items',
    'sleeve_length',
    "`sleeve_length` ENUM('short','half','long') NOT NULL DEFAULT 'short'"
  );
  await ensureColumn(
    'clothing_items',
    'pattern',
    "`pattern` ENUM('plain','embroidered','floral','printed','checked') NOT NULL DEFAULT 'plain'"
  );
  await ensureColumn(
    'clothing_items',
    'occasion',
    "`occasion` ENUM('party','wedding','sports','formal','casual') NOT NULL DEFAULT 'casual'"
  );
  await ensureColumn(
    'clothing_items',
    'season',
    "`season` ENUM('summer','winter','undefined') NOT NULL DEFAULT 'undefined'"
  );

  await ensureColumn(
    'users',
    'location',
    "`location` VARCHAR(150) NULL DEFAULT 'Islamabad' AFTER `gender`"
  );
  await ensureColumn('users', 'address', '`address` TEXT NULL AFTER `location`');

  await ensureColumn(
    'swap_requests',
    'accepted_at',
    '`accepted_at` DATETIME NULL AFTER `status`'
  );

  const senderItemCol = await getColumnInfo('swap_requests', 'sender_item_id');
  if (senderItemCol && senderItemCol.isNullable === 'NO') {
    await sequelize.query('ALTER TABLE `swap_requests` MODIFY COLUMN `sender_item_id` INT NULL;');
  }
  const receiverItemCol = await getColumnInfo('swap_requests', 'receiver_item_id');
  if (receiverItemCol && receiverItemCol.isNullable === 'NO') {
    await sequelize.query('ALTER TABLE `swap_requests` MODIFY COLUMN `receiver_item_id` INT NULL;');
  }

  await ensureColumn(
    'categories',
    'parent_id',
    '`parent_id` INT NULL DEFAULT NULL AFTER `id`'
  );
  const [catIndexes] = await sequelize.query(
    "SHOW INDEX FROM `categories` WHERE Key_name != 'PRIMARY';"
  );
  for (const idx of catIndexes) {
    if (idx.Column_name === 'name' || String(idx.Key_name || '').includes('name')) {
      await sequelize.query(`ALTER TABLE \`categories\` DROP INDEX \`${idx.Key_name}\`;`).catch(() => {});
    }
  }

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`disputes\` (
      \`id\`               INT          NOT NULL AUTO_INCREMENT,
      \`swap_request_id\`  INT          NOT NULL,
      \`initiator_id\`     INT          NOT NULL,
      \`respondent_id\`    INT          NOT NULL,
      \`reason\`           ENUM('item_not_as_described','damaged_item','fake_brand','missing_item','never_shipped','other') NOT NULL,
      \`description\`      TEXT         NOT NULL,
      \`status\`           ENUM('opened','under_review','resolved_cancel_swap','resolved_dismissed','resolved_warning_issued','resolved_block_user') NOT NULL DEFAULT 'opened',
      \`resolution_notes\` TEXT         NULL,
      \`resolved_by_id\`   INT          NULL,
      \`resolved_at\`      DATETIME     NULL,
      \`created_at\`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      INDEX \`disputes_swap_request_id_idx\` (\`swap_request_id\`),
      INDEX \`disputes_initiator_id_idx\` (\`initiator_id\`),
      INDEX \`disputes_respondent_id_idx\` (\`respondent_id\`),
      INDEX \`disputes_status_idx\` (\`status\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await ensureIndex('disputes', 'disputes_swap_request_id_idx', '`swap_request_id`');
  await ensureIndex('disputes', 'disputes_initiator_id_idx', '`initiator_id`');
  await ensureIndex('disputes', 'disputes_respondent_id_idx', '`respondent_id`');
  await ensureIndex('disputes', 'disputes_status_idx', '`status`');

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`dispute_evidences\` (
      \`id\`          INT          NOT NULL AUTO_INCREMENT,
      \`dispute_id\`  INT          NOT NULL,
      \`uploader_id\` INT          NOT NULL,
      \`url\`         VARCHAR(500) NOT NULL,
      \`public_id\`   VARCHAR(255) NULL,
      \`caption\`     VARCHAR(255) NULL,
      \`created_at\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      INDEX \`dispute_evidences_dispute_id_idx\` (\`dispute_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  await ensureIndex('dispute_evidences', 'dispute_evidences_dispute_id_idx', '`dispute_id`');

  const attCol = await getColumnInfo('messages', 'attachment_url');
  if (attCol && String(attCol.dataType || '').toLowerCase() !== 'longtext') {
    await sequelize.query('ALTER TABLE `messages` MODIFY COLUMN `attachment_url` LONGTEXT NULL;');
  }

  // Record applied migration versions safely
  await sequelize.query(`
    INSERT IGNORE INTO \`db_migrations\` (\`version\`, \`description\`) VALUES
      ('001', 'Phase 1 security & session hardening'),
      ('002', 'Phase 2 features, geolocation & blocking schema'),
      ('003', 'Phase 3 push infrastructure & legacy DDL consolidation');
  `);

  console.log('Phase 3 migration applied cleanly.');
}

async function rollbackPhase3TablesOnly() {
  await sequelize.authenticate();
  await sequelize.query('DELETE FROM `db_migrations` WHERE `version` = "003";');
  await sequelize.query('DROP TABLE IF EXISTS `notification_deliveries`;');
  await sequelize.query('DROP TABLE IF EXISTS `devices`;');
  console.log('Phase 3 push tables rolled back cleanly.');
}

if (require.main === module) {
  const isRollback = process.argv.includes('--rollback');
  (isRollback ? rollbackPhase3TablesOnly() : applyPhase3Migration())
    .then(async () => {
      await sequelize.close();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Phase 3 migration failed:', err.message);
      process.exit(1);
    });
}

module.exports = { applyPhase3Migration, rollbackPhase3TablesOnly };
