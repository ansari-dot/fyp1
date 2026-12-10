-- ============================================================
-- ReWearX Migration 004: Location Source Preference
-- Additive, Data-Safe MySQL 8.0+ Migration
-- ============================================================

ALTER TABLE `users`
  ADD COLUMN `location_source` ENUM('gps', 'manual') NOT NULL DEFAULT 'gps' AFTER `longitude`;
