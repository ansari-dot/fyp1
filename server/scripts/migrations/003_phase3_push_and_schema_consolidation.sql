-- ============================================================
-- ReWearX Migration 003: Push Infrastructure & Legacy DDL Consolidation
-- Reversible MySQL 8.0+ Migration (Additive / Idempotent, Data-Safe)
-- Prerequisites: 001_phase1_security_sessions.sql, 002_phase2_features_schema.sql
-- ============================================================
-- UP MIGRATION
-- ============================================================

-- 0. Migration tracking table (separate from schema_versions category schemas)
CREATE TABLE IF NOT EXISTS `db_migrations` (
  `version`     VARCHAR(64)  NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1. Devices table for multi-device Expo push token management
CREATE TABLE IF NOT EXISTS `devices` (
  `id`                           INT                         NOT NULL AUTO_INCREMENT,
  `user_id`                      INT                         NULL,
  `expo_push_token`              VARCHAR(255)                NOT NULL,
  `platform`                     ENUM('android','ios','web') NOT NULL DEFAULT 'android',
  `installation_id`              VARCHAR(100)                NOT NULL,
  `is_active`                    TINYINT(1)                  NOT NULL DEFAULT 1,
  `allow_general_notifications`  TINYINT(1)                  NOT NULL DEFAULT 1,
  `account_notifications_enabled` TINYINT(1)                 NOT NULL DEFAULT 1,
  `last_seen_at`                 DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at`                   DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`                   DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `devices_expo_push_token_unique` (`expo_push_token`),
  INDEX `devices_user_id_idx` (`user_id`),
  INDEX `devices_installation_id_idx` (`installation_id`),
  INDEX `devices_is_active_idx` (`is_active`),
  INDEX `devices_platform_idx` (`platform`),
  CONSTRAINT `devices_user_fk`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Notification delivery audit, deduplication, and receipt tracking
CREATE TABLE IF NOT EXISTS `notification_deliveries` (
  `id`              INT                         NOT NULL AUTO_INCREMENT,
  `notification_id` INT                         NULL,
  `device_id`       INT                         NULL,
  `expo_push_token` VARCHAR(255)                NOT NULL,
  `ticket_id`       VARCHAR(100)                NULL,
  `ticket_status`   ENUM('ok','error')          NOT NULL DEFAULT 'ok',
  `receipt_status`  ENUM('pending','ok','error') NOT NULL DEFAULT 'pending',
  `error_code`      VARCHAR(100)                NULL,
  `error_message`   TEXT                        NULL,
  `retry_count`     INT                         NOT NULL DEFAULT 0,
  `sent_at`         DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `checked_at`      DATETIME                    NULL,
  `created_at`      DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      DATETIME                    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `notification_deliveries_ticket_id_idx` (`ticket_id`),
  INDEX `notification_deliveries_receipt_status_idx` (`receipt_status`),
  INDEX `notification_deliveries_device_id_idx` (`device_id`),
  INDEX `notification_deliveries_expo_push_token_idx` (`expo_push_token`),
  INDEX `notification_deliveries_notif_device_idx` (`notification_id`, `device_id`),
  CONSTRAINT `notification_deliveries_notification_fk`
    FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `notification_deliveries_device_fk`
    FOREIGN KEY (`device_id`) REFERENCES `devices` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Consolidated baseline tables originally auto-created in database.js
CREATE TABLE IF NOT EXISTS `disputes` (
  `id`               INT          NOT NULL AUTO_INCREMENT,
  `swap_request_id`  INT          NOT NULL,
  `initiator_id`     INT          NOT NULL,
  `respondent_id`    INT          NOT NULL,
  `reason`           ENUM('item_not_as_described','damaged_item','fake_brand','missing_item','never_shipped','other') NOT NULL,
  `description`      TEXT         NOT NULL,
  `status`           ENUM('opened','under_review','resolved_cancel_swap','resolved_dismissed','resolved_warning_issued','resolved_block_user') NOT NULL DEFAULT 'opened',
  `resolution_notes` TEXT         NULL,
  `resolved_by_id`   INT          NULL,
  `resolved_at`      DATETIME     NULL,
  `created_at`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `disputes_swap_request_id_idx` (`swap_request_id`),
  INDEX `disputes_initiator_id_idx` (`initiator_id`),
  INDEX `disputes_respondent_id_idx` (`respondent_id`),
  INDEX `disputes_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dispute_evidences` (
  `id`          INT          NOT NULL AUTO_INCREMENT,
  `dispute_id`  INT          NOT NULL,
  `uploader_id` INT          NOT NULL,
  `url`         VARCHAR(500) NOT NULL,
  `public_id`   VARCHAR(255) NULL,
  `caption`     VARCHAR(255) NULL,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `dispute_evidences_dispute_id_idx` (`dispute_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Note: Idempotent column consolidations (user_preferences.preferred_styles,
-- clothing_items attributes/location/status, users.location/address,
-- swap_requests.accepted_at & nullable item FKs, categories.parent_id,
-- messages.attachment_url LONGTEXT) are executed safely by
-- server/scripts/runPhase3Migration.js using INFORMATION_SCHEMA guards.

INSERT IGNORE INTO `db_migrations` (`version`, `description`) VALUES
  ('001', 'Phase 1 security & session hardening'),
  ('002', 'Phase 2 features, geolocation & blocking schema'),
  ('003', 'Phase 3 push infrastructure & legacy DDL consolidation');

-- ============================================================
-- ROLLBACK INSTRUCTIONS (Execute manually only if reverting 003)
-- Note: Do NOT drop disputes or dispute_evidences unless backing up user dispute records first.
-- ============================================================
-- DELETE FROM `db_migrations` WHERE `version` = '003';
-- DROP TABLE IF EXISTS `notification_deliveries`;
-- DROP TABLE IF EXISTS `devices`;
