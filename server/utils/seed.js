'use strict';

require('dotenv').config();

const { sequelize, connectDB } = require('../config/database');
const { User, Category, UserPreferences } = require('../models');
const logger = require('./logger');

const CATEGORIES_DATA = [
  { name: 'T-Shirts', description: 'Casual and athletic t-shirts', iconUrl: 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=600&q=80' },
  { name: 'Shirts', description: 'Button-up, formal and casual shirts', iconUrl: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=600&q=80' },
  { name: 'Hoodies', description: 'Fleece pullovers and zip hoodies', iconUrl: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=600&q=80' },
  { name: 'Sweaters', description: 'Knit sweaters and cardigans', iconUrl: 'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=600&q=80' },
  { name: 'Jackets', description: 'Coats, puffer jackets and outerwear', iconUrl: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80' },
  { name: 'Jeans', description: 'Denim jeans and pants', iconUrl: 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=600&q=80' },
  { name: 'Trousers', description: 'Cargo, formal and casual trousers', iconUrl: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=600&q=80' },
  { name: 'Shalwar Kameez', description: 'Traditional Shalwar Kameez suits', iconUrl: 'https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=600&q=80' },
  { name: 'Dresses', description: 'Casual, summer and formal dresses', iconUrl: 'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&w=600&q=80' },
  { name: 'Kurtis', description: 'Casual and embroidered Kurtis', iconUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80' },
  { name: 'Kurtas', description: 'Men and women embroidered Kurtas', iconUrl: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=600&q=80' },
  { name: 'Lehengas', description: 'Traditional festive Lehengas', iconUrl: 'https://images.unsplash.com/photo-1583391733975-d227b7c53d10?auto=format&fit=crop&w=600&q=80' },
];

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || '0349arsalansaleem@gmail.com';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'Arsu123@';

const run = async () => {
  try {
    await connectDB();

    // 1. Clear all existing categories safely
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0;');
    await sequelize.query('DELETE FROM user_interests;');
    await sequelize.query('DELETE FROM categories;');
    await sequelize.query('ALTER TABLE categories AUTO_INCREMENT = 1;');
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1;');
    logger.info('Wiped all existing categories.');

    // 2. Seed main categories with images
    let mainCount = 0;

    for (const cat of CATEGORIES_DATA) {
      await Category.create({
        name: cat.name,
        description: cat.description,
        iconUrl: cat.iconUrl,
        parentId: null,
        isActive: true,
      });
      mainCount += 1;
    }

    logger.info(`Successfully seeded ${mainCount} Main Categories with high quality images!`);

    // Reassign existing clothing items to first category if any
    const firstCat = await Category.findOne();
    if (firstCat) {
      await sequelize.query('UPDATE clothing_items SET category_id = ?;', {
        replacements: [firstCat.id],
      });
      logger.info(`Reassigned existing items to category "${firstCat.name}" (ID: ${firstCat.id}).`);
    }

    // 3. Ensure Admin user exists
    const [admin, adminCreated] = await User.findOrCreate({
      where: { email: ADMIN_EMAIL },
      defaults: {
        name: 'ReWearX Admin',
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        gender: 'other',
        role: 'admin',
        status: 'active',
        isVerified: true,
      },
    });

    if (adminCreated) {
      await UserPreferences.findOrCreate({
        where: { userId: admin.id },
        defaults: { userId: admin.id },
      });
      logger.info(`Admin user created: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
    } else {
      logger.info(`Admin user ready: ${ADMIN_EMAIL}`);
    }

    await sequelize.close();
    process.exit(0);
  } catch (err) {
    logger.error('Seed failed:', err);
    process.exit(1);
  }
};

run();
