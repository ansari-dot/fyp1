'use strict';

const { Sequelize } = require('sequelize');
const env = require('./env');
const logger = require('../utils/logger');

const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: env.db.dialect,
  logging: process.env.DB_LOGGING === 'true' ? (msg) => logger.debug(msg) : false,
  pool: {
    max: 15,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  define: {
    timestamps: true,
    underscored: true,
    freezeTableName: false,
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
  },
  dialectOptions: {
    charset: 'utf8mb4',
    dateStrings: true,
    typeCast: true,
  },
  timezone: '+00:00',
});

const connectDB = async () => {
  try {
    await sequelize.authenticate();
    logger.info('MySQL connection established successfully.');

    if (!env.isProduction && process.env.SKIP_RUNTIME_DDL !== 'true') {
      await runLegacyRuntimeDdl();
    } else {
      logger.info('Runtime DDL skipped (expecting versioned SQL migrations 001-003).');
    }

    return sequelize;
  } catch (error) {
    logger.error('Unable to connect to MySQL:', error.message);
    throw error;
  }
};

async function runLegacyRuntimeDdl() {
    // Auto-migrate preferred_styles column if missing
    try {
      await sequelize.query(
        `ALTER TABLE \`user_preferences\` ADD COLUMN \`preferred_styles\` TEXT NULL AFTER \`preferred_colors\`;`
      );
      logger.info('Database column preferred_styles created.');
    } catch (_) {
      // Column already exists, safe to ignore
    }

    // Auto-migrate location column in clothing_items if missing
    try {
      await sequelize.query(
        `ALTER TABLE \`clothing_items\` ADD COLUMN \`location\` VARCHAR(150) NULL DEFAULT 'Islamabad' AFTER \`color\`;`
      );
      logger.info('Database column location created in clothing_items.');
    } catch (_) {
      // Column already exists, safe to ignore
    }

    // Auto-migrate status column in clothing_items if missing
    try {
      const [statusCols] = await sequelize.query(
        `SHOW COLUMNS FROM \`clothing_items\` LIKE 'status';`
      );
      if (!statusCols || statusCols.length === 0) {
        await sequelize.query(
          `ALTER TABLE \`clothing_items\` ADD COLUMN \`status\` ENUM('available','pending','swapped','unavailable') NOT NULL DEFAULT 'available';`
        );
        logger.info('Database column status created in clothing_items.');
      }
    } catch (err) {
      logger.warn(`Auto-migration status column check/add skipped: ${err.message}`);
    }

    // Auto-migrate index for status column in clothing_items if missing
    try {
      const [statusIdxs] = await sequelize.query(
        `SHOW INDEX FROM \`clothing_items\` WHERE Key_name = 'clothing_items_status' OR Column_name = 'status';`
      );
      if (!statusIdxs || statusIdxs.length === 0) {
        await sequelize.query(
          `CREATE INDEX \`clothing_items_status\` ON \`clothing_items\` (\`status\`);`
        );
        logger.info('Database index clothing_items_status created.');
      }
    } catch (err) {
      logger.warn(`Auto-migration status index check/add skipped: ${err.message}`);
    }
    // Auto-migrate new clothing item attributes if missing
    try {
      const attributesToAdd = [
        { name: 'sleeve_length', type: "ENUM('short','half','long') NOT NULL DEFAULT 'short'" },
        { name: 'pattern', type: "ENUM('plain','embroidered','floral','printed','checked') NOT NULL DEFAULT 'plain'" },
        { name: 'occasion', type: "ENUM('party','wedding','sports','formal','casual') NOT NULL DEFAULT 'casual'" },
        { name: 'season', type: "ENUM('summer','winter','undefined') NOT NULL DEFAULT 'undefined'" },
        { name: 'product_type', type: 'VARCHAR(80) NULL' },
        { name: 'department', type: 'VARCHAR(80) NULL' },
        { name: 'style', type: 'VARCHAR(80) NULL' },
        { name: 'fit', type: 'VARCHAR(80) NULL' },
        { name: 'neckline', type: 'VARCHAR(80) NULL' },
        { name: 'length', type: 'VARCHAR(80) NULL' },
        { name: 'piece_count', type: 'VARCHAR(80) NULL' },
      ];
      for (const attr of attributesToAdd) {
        const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`clothing_items\` LIKE '${attr.name}';`);
        if (!cols || cols.length === 0) {
          await sequelize.query(`ALTER TABLE \`clothing_items\` ADD COLUMN \`${attr.name}\` ${attr.type};`);
          logger.info(`Database column ${attr.name} created in clothing_items.`);
        }
      }
    } catch (err) {
      logger.warn(`Auto-migration for new attributes skipped: ${err.message}`);
    }

    // Ensure AI taxonomy categories exist in categories table
    try {
      const aiCategories = [
        { name: 'Tops', description: 'T-shirts, polos, shirts, blouses, tunics, and crop tops' },
        { name: 'Bottoms', description: 'Jeans, trousers, formal pants, cargo pants, shorts, and skirts' },
        { name: 'Outerwear', description: 'Jackets, hoodies, sweatshirts, sweaters, coats, and blazers' },
        { name: 'Dresses & Gowns', description: 'Casual dresses, maxi/midi/mini dresses, and evening gowns' },
        { name: 'Traditional Clothing', description: 'Shalwar kameez, kurta, kurti, saree, lehenga, abaya, and ethnic wear' },
        { name: 'Suits & Formal', description: 'Two-piece suits, three-piece suits, and formal waistcoats' },
        { name: 'Clothing Sets', description: 'Co-ord sets, tracksuits, and matching two/three-piece outfits' },
      ];
      const [existingCats] = await sequelize.query('SELECT name FROM `categories`;');
      const existingSet = new Set((existingCats || []).map((c) => String(c.name || '').toLowerCase()));
      for (const cat of aiCategories) {
        if (!existingSet.has(cat.name.toLowerCase())) {
          await sequelize.query(
            'INSERT INTO `categories` (`name`, `description`, `is_active`, `created_at`, `updated_at`) VALUES (?, ?, 1, NOW(), NOW());',
            { replacements: [cat.name, cat.description] }
          );
          logger.info(`Seeded AI taxonomy category: ${cat.name}`);
        }
      }
    } catch (err) {
      logger.warn(`AI category seeding skipped: ${err.message}`);
    }

    // Auto-migrate location and address columns in users if missing
    try {
      await sequelize.query(
        `ALTER TABLE \`users\` ADD COLUMN \`location\` VARCHAR(150) NULL DEFAULT 'Islamabad' AFTER \`gender\`;`
      );
      logger.info('Database column location created in users.');
    } catch (_) {
      // Column already exists, safe to ignore
    }

    try {
      await sequelize.query(
        `ALTER TABLE \`users\` ADD COLUMN \`address\` TEXT NULL AFTER \`location\`;`
      );
      logger.info('Database column address created in users.');
    } catch (_) {
      // Column already exists, safe to ignore
    }

    try {
      await sequelize.query(
        `ALTER TABLE \`swap_requests\` ADD COLUMN \`accepted_at\` DATETIME NULL AFTER \`status\`;`
      );
      logger.info('Database column accepted_at created in swap_requests.');
    } catch (_) {
      // Column already exists, safe to ignore
    }

    try {
      await sequelize.query(
        `ALTER TABLE \`categories\` ADD COLUMN \`parent_id\` INT NULL DEFAULT NULL AFTER \`id\`;`
      );
      logger.info('Database column parent_id created in categories.');
    } catch (_) {
      // Column already exists, safe to ignore
    }

    try {
      const [indexes] = await sequelize.query(`SHOW INDEX FROM \`categories\` WHERE Key_name != 'PRIMARY';`);
      for (const idx of indexes) {
        if (idx.Column_name === 'name' || idx.Key_name.includes('name')) {
          try {
            await sequelize.query(`ALTER TABLE \`categories\` DROP INDEX \`${idx.Key_name}\`;`);
            logger.info(`Dropped index ${idx.Key_name} on categories.`);
          } catch (_) {}
        }
      }
    } catch (_) {
      // Safe to ignore
    }

    // Auto-create disputes table if missing
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS \`disputes\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`swap_request_id\` INT NOT NULL,
          \`initiator_id\` INT NOT NULL,
          \`respondent_id\` INT NOT NULL,
          \`reason\` ENUM('item_not_as_described','damaged_item','fake_brand','missing_item','never_shipped','other') NOT NULL,
          \`description\` TEXT NOT NULL,
          \`status\` ENUM('opened','under_review','resolved_cancel_swap','resolved_dismissed','resolved_warning_issued','resolved_block_user') DEFAULT 'opened',
          \`resolution_notes\` TEXT NULL,
          \`resolved_by_id\` INT NULL,
          \`resolved_at\` DATETIME NULL,
          \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      logger.info('Database table disputes verified/created.');
    } catch (_) {
      // Safe to ignore
    }

    // Auto-migrate status ENUM column in disputes table
    try {
      await sequelize.query(`
        ALTER TABLE \`disputes\` MODIFY COLUMN \`status\` ENUM('opened','under_review','resolved_cancel_swap','resolved_dismissed','resolved_warning_issued','resolved_block_user') DEFAULT 'opened';
      `);
      logger.info('Database column status in disputes updated.');
    } catch (_) {
      // Safe to ignore
    }

    // Auto-create dispute_evidences table if missing
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS \`dispute_evidences\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`dispute_id\` INT NOT NULL,
          \`uploader_id\` INT NOT NULL,
          \`url\` VARCHAR(500) NOT NULL,
          \`public_id\` VARCHAR(255) NULL,
          \`caption\` VARCHAR(255) NULL,
          \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      logger.info('Database table dispute_evidences verified/created.');
    } catch (_) {
      // Safe to ignore
    }

    // Auto-migrate attachment_url in messages to LONGTEXT so image data fits
    try {
      await sequelize.query(`ALTER TABLE \`messages\` MODIFY COLUMN \`attachment_url\` LONGTEXT NULL;`);
      logger.info('Database column attachment_url in messages modified to LONGTEXT.');
    } catch (_) {
      // Safe to ignore
    }

    // Auto-migrate swap_requests sender_item_id and receiver_item_id to allow NULL
    try {
      await sequelize.query(`ALTER TABLE \`swap_requests\` MODIFY COLUMN \`sender_item_id\` INT NULL, MODIFY COLUMN \`receiver_item_id\` INT NULL;`);
      logger.info('Database columns sender_item_id and receiver_item_id in swap_requests modified to allow NULL.');
    } catch (_) {
      // Safe to ignore
    }
}

const syncDB = async (options = {}) => {
  try {
    await sequelize.sync(options);
    logger.info(`Database synced (alter=${!!options.alter}, force=${!!options.force}).`);
  } catch (error) {
    logger.error('DB sync failed:', error.message);
    throw error;
  }
};

module.exports = { sequelize, connectDB, syncDB, Sequelize };
