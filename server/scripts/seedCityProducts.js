'use strict';

const fs = require('fs');
const path = require('path');
const { sequelize, ClothingItem, ClothingImage } = require('../models');

const CITIES_FILE = path.resolve(__dirname, '../../mobile-app/src/services/location/pakistanCities.ts');
const CRAWLER_ACCEPTED = path.resolve(__dirname, '../../rewearx-dataset-crawler/data/accepted');
const CRAWLER_REJECTED = path.resolve(__dirname, '../../rewearx-dataset-crawler/data/rejected');
const UPLOADS_PRODUCTS_DIR = path.resolve(__dirname, '../uploads/products');

const OWNER_IDS = [14, 15, 16, 17, 18, 19, 32];

const CATEGORY_TEMPLATES = {
  tops: {
    categoryId: 19,
    gender: 'unisex',
    season: 'summer',
    occasion: 'casual',
    sleeveLength: 'short',
    pattern: 'plain',
    brands: ['Outfitters', 'Breakout', 'Zara', 'H&M', 'Engine'],
    titles: [
      'Relaxed Fit Cotton Tee',
      'Classic Polo Shirt',
      'Oversized Graphic T-Shirt',
      'Button-Down Linen Shirt',
      'Striped Casual Knit Top',
      'Everyday Crewneck Tee',
    ],
  },
  bottoms: {
    categoryId: 20,
    gender: 'unisex',
    season: 'undefined',
    occasion: 'casual',
    sleeveLength: 'short',
    pattern: 'plain',
    brands: ["Levi's", 'Outfitters', 'Breakout', 'Zara', 'Pull&Bear'],
    titles: [
      'Slim Fit Cargo Pants',
      'Straight Leg Denim Jeans',
      'Relaxed Chino Trousers',
      'Tapered Cotton Joggers',
      'Classic Mid-Wash Jeans',
      'Tailored Pleated Trousers',
    ],
  },
  outerwear: {
    categoryId: 21,
    gender: 'unisex',
    season: 'winter',
    occasion: 'casual',
    sleeveLength: 'long',
    pattern: 'plain',
    brands: ['Zara', 'H&M', 'Breakout', 'Nike', 'Outfitters'],
    titles: [
      'Classic Denim Trucker Jacket',
      'Quilted Puffer Jacket',
      'Fleece Zip-Up Hoodie',
      'Tailored Wool Blend Coat',
      'Lightweight Windbreaker',
      'Corduroy Overshirt Jacket',
    ],
  },
  dresses_gowns: {
    categoryId: 22,
    gender: 'female',
    season: 'summer',
    occasion: 'party',
    sleeveLength: 'half',
    pattern: 'floral',
    brands: ['Sapphire', 'Zara', 'Mango', 'Khaadi', 'Limelight'],
    titles: [
      'Floral Pleated Midi Dress',
      'Satin Wrap Evening Dress',
      'Breezy Cotton Maxi Dress',
      'Belted A-Line Day Dress',
      'Embroidered Summer Dress',
      'Chiffon Tiered Gown',
    ],
  },
  traditional_clothing: {
    categoryId: 23,
    gender: 'unisex',
    season: 'undefined',
    occasion: 'formal',
    sleeveLength: 'long',
    pattern: 'embroidered',
    brands: ['Khaadi', 'J.', 'Sapphire', 'Gul Ahmed', 'Limelight'],
    titles: [
      'Embroidered Cotton Kurta',
      'Festive Chikankari Kameez',
      'Classic Lawn 2-Piece Suit',
      'Handloom Khaddar Kurta',
      'Formal Silk Kurta Set',
      'Printed Festive Shalwar Kameez',
    ],
  },
  suits_formal: {
    categoryId: 24,
    gender: 'male',
    season: 'undefined',
    occasion: 'formal',
    sleeveLength: 'long',
    pattern: 'plain',
    brands: ['Royal Tag', 'Diners', 'Charcoal', 'Zara', 'Lawrencepur'],
    titles: [
      'Tailored Two-Piece Formal Suit',
      'Slim Fit Navy Blazer',
      'Textured Charcoal Waistcoat',
      'Classic Executive Dress Suit',
      'Structured Formal Jacket',
      'Crisp Formal Trousers & Blazer',
    ],
  },
  clothing_sets: {
    categoryId: 25,
    gender: 'unisex',
    season: 'summer',
    occasion: 'casual',
    sleeveLength: 'half',
    pattern: 'printed',
    brands: ['Outfitters', 'Sapphire', 'Khaadi', 'H&M', 'Zara'],
    titles: [
      'Matching Linen Co-ord Set',
      'Relaxed Lounge Two-Piece Set',
      'Printed Summer Co-ord',
      'Athleisure Tracksuit Set',
      'Smart Casual Shirt & Trouser Set',
      'Cotton Knit Two-Piece',
    ],
  },
};

const SIZES = ['S', 'M', 'L', 'XL'];
const CONDITIONS = ['new', 'like_new', 'good'];
const COLORS = ['Black', 'Navy', 'Beige', 'Olive', 'White', 'Charcoal', 'Maroon', 'Denim Blue'];

function parseCities() {
  const src = fs.readFileSync(CITIES_FILE, 'utf8');
  const regex = /\{\s*name:\s*'([^']+)'[^}]*lat:\s*([0-9.-]+)\s*,\s*lng:\s*([0-9.-]+)/g;
  const cities = [];
  let match;
  while ((match = regex.exec(src)) !== null) {
    cities.push({
      name: match[1],
      lat: parseFloat(match[2]),
      lng: parseFloat(match[3]),
    });
  }
  return cities;
}

function collectImagesByCategory() {
  const map = {};
  for (const catKey of Object.keys(CATEGORY_TEMPLATES)) {
    map[catKey] = [];
  }

  const walk = (dir, catKey) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, catKey);
      } else if (/\.(jpg|jpeg|png|webp)$/i.test(entry.name)) {
        map[catKey].push(full);
      }
    }
  };

  for (const catKey of Object.keys(CATEGORY_TEMPLATES)) {
    walk(path.join(CRAWLER_ACCEPTED, catKey), catKey);
    if (map[catKey].length < 50) {
      walk(path.join(CRAWLER_REJECTED, catKey), catKey);
    }
  }

  return map;
}

async function main() {
  const cities = parseCities();
  if (cities.length === 0) {
    throw new Error('No cities parsed from pakistanCities.ts');
  }
  console.log(`Parsed ${cities.length} cities.`);

  const imagesByCat = collectImagesByCategory();
  const catKeys = Object.keys(CATEGORY_TEMPLATES).filter((k) => imagesByCat[k].length > 0);
  if (catKeys.length === 0) {
    throw new Error('No crawler images found.');
  }
  for (const k of catKeys) {
    console.log(`  ${k}: ${imagesByCat[k].length} images`);
  }

  fs.mkdirSync(UPLOADS_PRODUCTS_DIR, { recursive: true });
  for (const f of fs.readdirSync(UPLOADS_PRODUCTS_DIR)) {
    if (f.startsWith('seed_')) {
      fs.unlinkSync(path.join(UPLOADS_PRODUCTS_DIR, f));
    }
  }

  const catCursors = {};
  for (const k of catKeys) catCursors[k] = 0;

  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
  await ClothingImage.destroy({ where: {}, truncate: true });
  await ClothingItem.destroy({ where: {}, truncate: true });
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
  console.log('Cleared existing clothing_items and clothing_images.');

  const itemRows = [];
  const pendingImages = [];
  let globalIdx = 0;

  for (let cIdx = 0; cIdx < cities.length; cIdx++) {
    const city = cities[cIdx];
    for (let slot = 0; slot < 2; slot++) {
      const catKey = catKeys[(cIdx * 2 + slot) % catKeys.length];
      const tpl = CATEGORY_TEMPLATES[catKey];
      const pool = imagesByCat[catKey];
      const srcImg = pool[catCursors[catKey] % pool.length];
      catCursors[catKey] += 1;

      const ext = path.extname(srcImg) || '.jpg';
      const destName = `seed_${cIdx + 1}_${slot + 1}${ext}`;
      fs.copyFileSync(srcImg, path.join(UPLOADS_PRODUCTS_DIR, destName));

      const title = tpl.titles[(cIdx + slot) % tpl.titles.length];
      const brand = tpl.brands[(cIdx * 3 + slot) % tpl.brands.length];
      const size = SIZES[(cIdx + slot) % SIZES.length];
      const condition = CONDITIONS[(cIdx + slot) % CONDITIONS.length];
      const color = COLORS[(cIdx * 2 + slot) % COLORS.length];
      const userId = OWNER_IDS[globalIdx % OWNER_IDS.length];

      itemRows.push({
        userId,
        categoryId: tpl.categoryId,
        title: `${title} (${brand})`,
        description: `Authentic ${brand} ${title.toLowerCase()} in ${condition.replace('_', ' ')} condition. Available for swap in ${city.name}.`,
        brand,
        size,
        gender: tpl.gender,
        condition,
        color,
        sleeveLength: tpl.sleeveLength,
        pattern: tpl.pattern,
        occasion: tpl.occasion,
        season: tpl.season,
        location: city.name,
        latitude: city.lat,
        longitude: city.lng,
        isAvailable: true,
        status: 'available',
      });

      pendingImages.push(`/uploads/products/${destName}`);
      globalIdx += 1;
    }
  }

  const createdItems = await ClothingItem.bulkCreate(itemRows, { returning: true });
  const imageRows = createdItems.map((item, idx) => ({
    itemId: item.id,
    url: pendingImages[idx],
    isPrimary: true,
    orderIndex: 0,
  }));
  await ClothingImage.bulkCreate(imageRows);

  console.log(`Seeded ${createdItems.length} products across ${cities.length} cities (2 per city).`);
  await sequelize.close();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  try {
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
    await sequelize.close();
  } catch {}
  process.exit(1);
});
