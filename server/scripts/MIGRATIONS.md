# ReWearX Database Migrations Guide

## Migration Execution Order (Additive & Idempotent)

Always execute migrations sequentially against your target database before starting the server in production (`NODE_ENV=production` or `SKIP_RUNTIME_DDL=true`):

1. **Migration 001 — Security & Sessions**
   - SQL: `server/scripts/migrations/001_phase1_security_sessions.sql`
   - Runner: `node server/scripts/runPhase1Migration.js`
   - Adds: `user_sessions`, `pending_registrations`, `users.reset_attempts`.

2. **Migration 002 — Phase 2 Features, Geolocation & Blocking**
   - SQL: `server/scripts/migrations/002_phase2_features_schema.sql`
   - Runner: `node server/scripts/runPhase2Migration.js`
   - Adds: `users` (`latitude`, `longitude`, `onboarding_completed`, `is_profile_public`, `show_distance`, `read_receipts`, `users_coords_idx`), `user_preferences.preferred_radius_km`, `clothing_items` (`latitude`, `longitude`, coords/browse indexes), `blocked_users`.

3. **Migration 003 — Phase 3 Push Infrastructure & Legacy DDL Consolidation**
   - SQL: `server/scripts/migrations/003_phase3_push_and_schema_consolidation.sql`
   - Runner: `node server/scripts/runPhase3Migration.js`
   - Adds: `db_migrations`, `devices`, `notification_deliveries`, and idempotently guarantees all legacy baseline columns/tables (`preferred_styles`, `clothing_items` garment attributes/status/location, `users.location/address`, `swap_requests.accepted_at`, `categories.parent_id`, `disputes`, `dispute_evidences`, `messages.attachment_url` `LONGTEXT`).

## Production Startup Rule

In `server/config/database.js`, silent runtime DDL (`runLegacyRuntimeDdl()`) is **disabled automatically** when `NODE_ENV=production` or `SKIP_RUNTIME_DDL=true`. Run `node server/scripts/runPhase3Migration.js` during deployment before booting the Node server.

## Safe Rollback Procedures

- **Roll back 003 push tables only (preserves disputes and user records):**
  - Run `node server/scripts/runPhase3Migration.js --rollback` (executes `DELETE FROM db_migrations WHERE version='003'`, `DROP TABLE IF EXISTS notification_deliveries`, `DROP TABLE IF EXISTS devices`).
- **Roll back 002:** Follow commented SQL statements at the bottom of `002_phase2_features_schema.sql` after backing up affected columns.
- **Roll back 001:** Follow commented SQL statements at the bottom of `001_phase1_security_sessions.sql` after revoking active sessions.
