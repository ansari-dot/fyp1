'use strict';

require('dotenv').config({ path: '../.env' });

const { sequelize, connectDB } = require('../config/database');

async function clearItemsAndCategories() {
  console.log('====================================================');
  console.log('Clearing ALL Products, Features, Images, and Categories...');
  console.log('====================================================');

  try {
    await connectDB();

    // Disable foreign key checks to allow clean truncation of all linked tables
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0;');

    const tablesToClear = [
      'recommendations',
      'saved_items',
      'swap_requests',
      'reports',
      'item_features',
      'clothing_images',
      'clothing_items',
      'categories'
    ];

    for (const table of tablesToClear) {
      try {
        await sequelize.query(`TRUNCATE TABLE \`${table}\`;`);
        console.log(`✓ Cleared table: "${table}"`);
      } catch (err) {
        // Fallback to DELETE if TRUNCATE fails
        await sequelize.query(`DELETE FROM \`${table}\`;`);
        console.log(`✓ Cleared table (via DELETE): "${table}"`);
      }
    }

    // Re-enable foreign key checks
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1;');

    console.log('====================================================');
    console.log('DATABASE CLEANUP COMPLETE! Ready for fresh seeding.');
    console.log('====================================================');
    process.exit(0);
  } catch (error) {
    console.error('FAILED to clear database:', error);
    try {
      await sequelize.query('SET FOREIGN_KEY_CHECKS = 1;');
    } catch (_) {}
    process.exit(1);
  }
}

clearItemsAndCategories();
