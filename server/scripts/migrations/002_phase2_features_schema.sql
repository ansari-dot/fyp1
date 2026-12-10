-- ============================================================
-- ReWearX Migration 002: Phase 2 Features & Geolocation Schema
-- Reversible MySQL 8.0+ Migration (Additive Only, Data-Safe)
-- ============================================================
-- UP MIGRATION
-- ============================================================

-- 1. Users: onboarding flag, coordinates, privacy flags
ALTER TABLE `users`
  ADD COLUMN `onboarding_completed` TINYINT(1)    NOT NULL DEFAULT 0 AFTER `last_login_at`,
  ADD COLUMN `latitude`             DECIMAL(10,8) NULL     AFTER `location`,
  ADD COLUMN `longitude`            DECIMAL(11,8) NULL     AFTER `latitude`,
  ADD COLUMN `is_profile_public`    TINYINT(1)    NOT NULL DEFAULT 1 AFTER `onboarding_completed`,
  ADD COLUMN `show_distance`        TINYINT(1)    NOT NULL DEFAULT 1 AFTER `is_profile_public`,
  ADD COLUMN `read_receipts`        TINYINT(1)    NOT NULL DEFAULT 1 AFTER `show_distance`,
  ADD INDEX  `users_coords_idx` (`latitude`, `longitude`);

-- 2. UserPreferences: preferred discovery radius (km)
ALTER TABLE `user_preferences`
  ADD COLUMN `preferred_radius_km` INT NOT NULL DEFAULT 10 AFTER `preferred_categories`;

-- 3. ClothingItems: coordinates & discovery sorting indexes
ALTER TABLE `clothing_items`
  ADD COLUMN `latitude`  DECIMAL(10,8) NULL AFTER `location`,
  ADD COLUMN `longitude` DECIMAL(11,8) NULL AFTER `latitude`,
  ADD INDEX  `clothing_items_coords_idx` (`latitude`, `longitude`),
  ADD INDEX  `clothing_items_avail_status_created_idx` (`is_available`, `status`, `created_at`);

-- 4. BlockedUsers: user-to-user blocking table
CREATE TABLE IF NOT EXISTS `blocked_users` (
  `id`         INT          NOT NULL AUTO_INCREMENT,
  `blocker_id` INT          NOT NULL,
  `blocked_id` INT          NOT NULL,
  `reason`     VARCHAR(255) NULL,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `blocked_users_pair_unique` (`blocker_id`, `blocked_id`),
  INDEX `blocked_users_blocked_idx` (`blocked_id`),
  CONSTRAINT `blocked_users_blocker_fk`
    FOREIGN KEY (`blocker_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `blocked_users_blocked_fk`
    FOREIGN KEY (`blocked_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- ROLLBACK INSTRUCTIONS (Execute manually only if reverting)
-- ============================================================
-- DROP TABLE IF EXISTS `blocked_users`;
-- ALTER TABLE `clothing_items`
--   DROP INDEX `clothing_items_avail_status_created_idx`,
--   DROP INDEX `clothing_items_coords_idx`,
--   DROP COLUMN `longitude`,
--   DROP COLUMN `latitude`;
-- ALTER TABLE `user_preferences`
--   DROP COLUMN `preferred_radius_km`;
-- ALTER TABLE `users`
--   DROP INDEX `users_coords_idx`,
--   DROP COLUMN `read_receipts`,
--   DROP COLUMN `show_distance`,
--   DROP COLUMN `is_profile_public`,
--   DROP COLUMN `longitude`,
--   DROP COLUMN `latitude`,
--   DROP COLUMN `onboarding_completed`;
