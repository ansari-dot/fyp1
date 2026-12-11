-- ============================================================
-- ReWearX Migration 005: Allow users.password to be NULL
-- Data-safe MySQL 8.0+ migration (relaxes a constraint only)
-- ============================================================
-- The User model already declares password as nullable: Google OAuth
-- accounts have no local password, and account deletion clears it.
-- User.comparePassword() returns false for a NULL password, so such
-- accounts can never log in with a password.

ALTER TABLE `users`
  MODIFY COLUMN `password` VARCHAR(255) NULL;
