'use strict';

require('dotenv').config();
const { sequelize } = require('../models');

async function run() {
  await sequelize.authenticate();

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`user_sessions\` (
      \`id\`               CHAR(36)     NOT NULL,
      \`user_id\`          INT          NOT NULL,
      \`token_hash\`       VARCHAR(64)  NOT NULL,
      \`family_id\`        VARCHAR(36)  NOT NULL,
      \`installation_id\`  VARCHAR(100) NULL,
      \`expires_at\`       DATETIME     NOT NULL,
      \`revoked_at\`       DATETIME     NULL,
      \`replaced_by_hash\` VARCHAR(64)  NULL,
      \`created_at\`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`user_sessions_token_hash_unique\` (\`token_hash\`),
      INDEX \`user_sessions_user_id\` (\`user_id\`),
      INDEX \`user_sessions_family_id\` (\`family_id\`),
      INDEX \`user_sessions_expires_at\` (\`expires_at\`),
      CONSTRAINT \`user_sessions_user_fk\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`pending_registrations\` (
      \`id\`                  INT                         NOT NULL AUTO_INCREMENT,
      \`email\`               VARCHAR(100)                NOT NULL,
      \`name\`                VARCHAR(100)                NOT NULL,
      \`hashed_password\`     VARCHAR(255)                NOT NULL,
      \`gender\`              ENUM('male','female','other') NOT NULL,
      \`phone\`               VARCHAR(20)                 NULL,
      \`date_of_birth\`       DATE                        NULL,
      \`otp_hash\`            VARCHAR(64)                 NOT NULL,
      \`otp_attempts\`        INT                         NOT NULL DEFAULT 0,
      \`otp_expires\`         DATETIME                    NOT NULL,
      \`resend_available_at\` DATETIME                    NOT NULL,
      \`created_at\`          DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`          DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`pending_registrations_email_unique\` (\`email\`),
      INDEX \`pending_registrations_otp_expires\` (\`otp_expires\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [cols] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'users'
      AND COLUMN_NAME = 'reset_attempts';
  `);

  if (Number(cols[0]?.cnt || 0) === 0) {
    await sequelize.query(`
      ALTER TABLE \`users\`
      ADD COLUMN \`reset_attempts\` INT NOT NULL DEFAULT 0 AFTER \`reset_expires\`;
    `);
    console.log('Added users.reset_attempts column.');
  } else {
    console.log('users.reset_attempts column already exists.');
  }

  console.log('Phase 1 migration applied cleanly.');
  await sequelize.close();
}

run().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
