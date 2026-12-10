'use strict';

require('dotenv').config({ path: '../.env' });

const { connectDB } = require('../config/database');
const { User, Category, ClothingItem, ClothingImage, ItemFeatures } = require('../models');
const { generateAndStoreItemEmbedding } = require('../services/nlpSearchService');

const CATEGORIES = [
  { name: 'Hoodies', description: 'Fleece pullover hoodies, zip-up hoodies, and athletic sweatshirts', iconUrl: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=600&q=80' },
  { name: 'Jeans', description: 'Denim pants, slim-fit jeans, straight leg trousers, and cargo denim', iconUrl: 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=600&q=80' },
  { name: 'Jackets', description: 'Heavy puffer jackets, leather motorcycle jackets, denim jackets, and winter coats', iconUrl: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80' },
  { name: 'Suits', description: 'Formal tuxedos, business blazers, 2-piece suit sets, and wedding wear', iconUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=600&q=80' },
  { name: 'Dresses', description: 'Casual summer dresses, velvet evening gowns, party wear maxi dresses, and floral dresses', iconUrl: 'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&w=600&q=80' },
  { name: 'Cultural', description: 'Shalwar kameez, royal dulha sherwani, lehenga choli, and embroidered kurtas', iconUrl: 'https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=600&q=80' },
  { name: 'Shirts', description: 'Formal dress shirts, casual linen shirts, button-down shirts, and flannel shirts', iconUrl: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=600&q=80' },
  { name: 'Footwear', description: 'Formal leather oxford shoes, Peshawari chappal, white sneakers, and khussa', iconUrl: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=600&q=80' }
];

const ITEMS = [
  // 1. Hoodie
  {
    categoryName: 'Hoodies',
    title: "Men's Black Fleece Oversized Pullover Hoodie",
    description: "Thick soft fleece lined heavy black hoodie with front kangaroo pocket for chilly winter cold, street wear and casual university wear.",
    brand: "Nike",
    size: "L",
    gender: "male",
    condition: "new",
    color: "black",
    sleeveLength: "long",
    pattern: "plain",
    occasion: "casual",
    season: "winter",
    location: "Lahore, Pakistan",
    price: 4800,
    imageUrl: "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=600&q=80"
  },
  // 2. Jeans
  {
    categoryName: 'Jeans',
    title: "Men's Slim Fit Dark Blue Denim Jeans",
    description: "Classic stretchable dark blue denim jeans pants for men, durable material suitable for university, casual daily wear, and office Fridays.",
    brand: "Levi's",
    size: "32",
    gender: "male",
    condition: "like_new",
    color: "blue",
    sleeveLength: "short",
    pattern: "plain",
    occasion: "casual",
    season: "summer",
    location: "Lahore, Pakistan",
    price: 3900,
    imageUrl: "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=600&q=80"
  },
  // 3. Leather Jacket
  {
    categoryName: 'Jackets',
    title: "Men's Vintage Brown Genuine Leather Biker Jacket",
    description: "Classic brown leather jacket with brass zipper pockets, asymmetrical front, perfect for winter motorcycling and stylish outerwear.",
    brand: "Levi's",
    size: "M",
    gender: "male",
    condition: "like_new",
    color: "brown",
    sleeveLength: "long",
    pattern: "plain",
    occasion: "casual",
    season: "winter",
    location: "Islamabad, Pakistan",
    price: 11500,
    imageUrl: "https://images.unsplash.com/photo-1520975954732-35dd22299614?auto=format&fit=crop&w=600&q=80"
  },
  // 4. Puffer Jacket
  {
    categoryName: 'Jackets',
    title: "Men's Heavy Waterproof Black Winter Puffer Jacket",
    description: "Heavy thermal insulated black puffer jacket with detachable hood for freezing winter cold, snow, and northern area trips.",
    brand: "The North Face",
    size: "XL",
    gender: "male",
    condition: "good",
    color: "black",
    sleeveLength: "long",
    pattern: "plain",
    occasion: "casual",
    season: "winter",
    location: "Peshawar, Pakistan",
    price: 8500,
    imageUrl: "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80"
  },
  // 5. Suit
  {
    categoryName: 'Suits',
    title: "Men's Charcoal Grey Wool Business Suit Blazer",
    description: "Tailored charcoal grey 2-piece wool-blend formal suit blazer jacket and trousers for corporate office, business meetings, and formal weddings.",
    brand: "Hugo Boss",
    size: "L",
    gender: "male",
    condition: "like_new",
    color: "grey",
    sleeveLength: "long",
    pattern: "plain",
    occasion: "formal",
    season: "winter",
    location: "Karachi, Pakistan",
    price: 13500,
    imageUrl: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=600&q=80"
  },
  // 6. Dress
  {
    categoryName: 'Dresses',
    title: "Women's Elegant Deep Red Velvet Evening Gown",
    description: "Stunning floor-length deep red velvet party dress for formal dinners, evening receptions, shaadi party, and prom.",
    brand: "Zara",
    size: "S",
    gender: "female",
    condition: "like_new",
    color: "red",
    sleeveLength: "short",
    pattern: "plain",
    occasion: "party",
    season: "winter",
    location: "Karachi, Pakistan",
    price: 8900,
    imageUrl: "https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=600&q=80"
  },
  // 7. Cultural Dulha Sherwani
  {
    categoryName: 'Cultural',
    title: "Men's Traditional Hand Embroidered Royal Gold Sherwani",
    description: "Royal gold hand embroidered velvet sherwani for groom, dulha, wedding ceremonies, walima, and royal shaadi functions.",
    brand: "J.",
    size: "L",
    gender: "male",
    condition: "like_new",
    color: "gold",
    sleeveLength: "long",
    pattern: "embroidered",
    occasion: "wedding",
    season: "winter",
    location: "Karachi, Pakistan",
    price: 18000,
    imageUrl: "https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=600&q=80"
  },
  // 8. Cultural Bridal Lehenga
  {
    categoryName: 'Cultural',
    title: "Girls Festive Pink Zardozi Embroidered Lehenga Choli",
    description: "Heavy embroidered bridal pink lehenga choli with zardozi and tilla work for wedding functions, shaadi, and mehndi celebrations.",
    brand: "Maria B",
    size: "S",
    gender: "female",
    condition: "like_new",
    color: "pink",
    sleeveLength: "half",
    pattern: "embroidered",
    occasion: "wedding",
    season: "summer",
    location: "Islamabad, Pakistan",
    price: 15500,
    imageUrl: "https://images.unsplash.com/photo-1583391733975-d227b7c53d10?auto=format&fit=crop&w=600&q=80"
  },
  // 9. Formal Shirt
  {
    categoryName: 'Shirts',
    title: "Men's Black Tailored Formal Dress Shirt",
    description: "Tailored fit wrinkle-free black formal shirt for corporate office, business meetings, and formal evening events.",
    brand: "Charles Tyrwhitt",
    size: "L",
    gender: "male",
    condition: "like_new",
    color: "black",
    sleeveLength: "long",
    pattern: "plain",
    occasion: "formal",
    season: "winter",
    location: "Islamabad, Pakistan",
    price: 3500,
    imageUrl: "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=600&q=80"
  },
  // 10. Footwear
  {
    categoryName: 'Footwear',
    title: "Men's Classic Brown Leather Oxford Shoes",
    description: "Genuine brown leather formal Oxford shoes for office meetings, suits, tuxedos, and formal wedding wear.",
    brand: "Bata",
    size: "42",
    gender: "male",
    condition: "new",
    color: "brown",
    sleeveLength: "short",
    pattern: "plain",
    occasion: "formal",
    season: "summer",
    location: "Karachi, Pakistan",
    price: 6500,
    imageUrl: "https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?auto=format&fit=crop&w=600&q=80"
  }
];

async function seedNewData() {
  console.log('====================================================');
  console.log(`Seeding Catalog with EXACTLY ${ITEMS.length} High-Accuracy Products...`);
  console.log('====================================================');

  try {
    await connectDB();

    let user = await User.findOne({ where: { role: 'admin' } });
    if (!user) {
      user = await User.findOne();
    }
    if (!user) {
      console.error('No user found in database! Please run createAdmin script first.');
      process.exit(1);
    }

    // Find or Create Categories
    const categoryMap = {};
    for (const catData of CATEGORIES) {
      const [cat] = await Category.findOrCreate({
        where: { name: catData.name },
        defaults: {
          description: catData.description,
          iconUrl: catData.iconUrl,
          isActive: true
        }
      });
      categoryMap[catData.name] = cat.id;
      console.log(`✓ Category ready: "${cat.name}" (ID: ${cat.id})`);
    }

    // Seed 10 items
    let count = 0;
    for (const itemData of ITEMS) {
      const catId = categoryMap[itemData.categoryName];

      const item = await ClothingItem.create({
        userId: user.id,
        categoryId: catId,
        title: itemData.title,
        description: itemData.description,
        brand: itemData.brand,
        size: itemData.size,
        gender: itemData.gender,
        condition: itemData.condition,
        color: itemData.color,
        sleeveLength: itemData.sleeveLength,
        pattern: itemData.pattern,
        occasion: itemData.occasion,
        season: itemData.season,
        location: itemData.location,
        price: itemData.price,
        isAvailable: true,
        status: 'available'
      });

      // Add Primary Image
      await ClothingImage.create({
        itemId: item.id,
        url: itemData.imageUrl,
        isPrimary: true,
        orderIndex: 0
      });

      count++;
      console.log(`[${count}/${ITEMS.length}] Seeded Item ID ${item.id}: "${item.title}" (${itemData.categoryName})`);

      // Store Vector Embedding via AI Service
      try {
        await generateAndStoreItemEmbedding(item);
      } catch (embErr) {
        console.warn(`   -> Embedding warning for Item ID ${item.id}: ${embErr.message}`);
      }
    }

    console.log('====================================================');
    console.log(`SUCCESSFULLY SEEDED EXACTLY ${ITEMS.length} HIGH-ACCURACY PRODUCTS!`);
    console.log('====================================================');
    process.exit(0);

  } catch (error) {
    console.error('FAILED to seed new data:', error);
    process.exit(1);
  }
}

seedNewData();
