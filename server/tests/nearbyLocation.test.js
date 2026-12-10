'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
require('dotenv').config();

const app = require('../app');
const { sequelize, User, UserPreferences, ClothingItem, Category, BlockedUser } = require('../models');
const { signAccessToken } = require('../utils/tokens');

function requestJson(baseUrl, method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
          } catch (e) {
            reject(new Error(`Invalid JSON (${res.statusCode}): ${raw}`));
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  await sequelize.authenticate();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const suffix = Date.now();
  const createdUserIds = [];
  const createdItemIds = [];

  try {
    const category = await Category.findOne({ where: { isActive: true } });
    assert.ok(category, 'Expected at least one active category in DB');

    // Islamabad center: 33.6844, 73.0479
    const viewer = await User.create({
      name: `GeoViewer_${suffix}`,
      email: `geoviewer_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Islamabad',
      latitude: 33.6844,
      longitude: 73.0479,
      locationSource: 'gps',
    });
    createdUserIds.push(viewer.id);

    const sellerNear = await User.create({
      name: `GeoSellerNear_${suffix}`,
      email: `geoseller_near_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Islamabad F-7',
      latitude: 33.7215, // ~4.2 km from center
      longitude: 73.0561,
      showDistance: true,
    });
    createdUserIds.push(sellerNear.id);

    const sellerMid = await User.create({
      name: `GeoSellerMid_${suffix}`,
      email: `geoseller_mid_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Rawalpindi',
      latitude: 33.5651, // ~13.6 km from center
      longitude: 73.0169,
      showDistance: true,
    });
    createdUserIds.push(sellerMid.id);

    const sellerFar = await User.create({
      name: `GeoSellerFar_${suffix}`,
      email: `geoseller_far_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Lahore',
      latitude: 31.5204, // ~268 km from center
      longitude: 74.3587,
      showDistance: true,
    });
    createdUserIds.push(sellerFar.id);

    const sellerBlocked = await User.create({
      name: `GeoSellerBlocked_${suffix}`,
      email: `geoseller_blocked_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Islamabad',
      latitude: 33.69,
      longitude: 73.05,
      showDistance: true,
    });
    createdUserIds.push(sellerBlocked.id);

    const sellerHiddenDist = await User.create({
      name: `GeoSellerHidden_${suffix}`,
      email: `geoseller_hidden_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Islamabad',
      latitude: 33.685,
      longitude: 73.048,
      showDistance: false,
    });
    createdUserIds.push(sellerHiddenDist.id);

    const sellerNoCoords = await User.create({
      name: `GeoSellerNoCoords_${suffix}`,
      email: `geoseller_nocoords_${suffix}@example.com`,
      password: 'Password123!',
      isVerified: true,
      status: 'active',
      location: 'Unknown',
      latitude: null,
      longitude: null,
      showDistance: true,
    });
    createdUserIds.push(sellerNoCoords.id);

    await BlockedUser.create({ blockerId: viewer.id, blockedId: sellerBlocked.id });

    // Create items
    const itemNear1 = await ClothingItem.create({
      userId: sellerNear.id,
      categoryId: category.id,
      title: `GeoNearJacket1_${suffix}`,
      size: 'M',
      gender: 'unisex',
      condition: 'good',
      color: 'Blue',
      location: 'Islamabad F-7',
      latitude: 33.7215,
      longitude: 73.0561,
      isAvailable: true,
      status: 'available',
    });
    const itemNear2 = await ClothingItem.create({
      userId: sellerNear.id,
      categoryId: category.id,
      title: `GeoNearJacket2_${suffix}`,
      size: 'L',
      gender: 'unisex',
      condition: 'like_new',
      color: 'Black',
      location: 'Islamabad F-6',
      latitude: 33.7294, // ~5.1 km
      longitude: 73.0738,
      isAvailable: true,
      status: 'available',
    });
    const itemMid = await ClothingItem.create({
      userId: sellerMid.id,
      categoryId: category.id,
      title: `GeoMidShirt_${suffix}`,
      size: 'M',
      gender: 'male',
      condition: 'good',
      color: 'White',
      location: 'Rawalpindi',
      latitude: 33.5651,
      longitude: 73.0169,
      isAvailable: true,
      status: 'available',
    });
    const itemFar = await ClothingItem.create({
      userId: sellerFar.id,
      categoryId: category.id,
      title: `GeoFarCoat_${suffix}`,
      size: 'M',
      gender: 'female',
      condition: 'new',
      color: 'Red',
      location: 'Lahore',
      latitude: 31.5204,
      longitude: 74.3587,
      isAvailable: true,
      status: 'available',
    });
    const itemBlocked = await ClothingItem.create({
      userId: sellerBlocked.id,
      categoryId: category.id,
      title: `GeoBlockedItem_${suffix}`,
      size: 'S',
      gender: 'unisex',
      condition: 'good',
      color: 'Green',
      location: 'Islamabad',
      latitude: 33.69,
      longitude: 73.05,
      isAvailable: true,
      status: 'available',
    });
    const itemHidden = await ClothingItem.create({
      userId: sellerHiddenDist.id,
      categoryId: category.id,
      title: `GeoHiddenDistItem_${suffix}`,
      size: 'M',
      gender: 'unisex',
      condition: 'good',
      color: 'Gray',
      location: 'Islamabad',
      latitude: 33.685,
      longitude: 73.048,
      isAvailable: true,
      status: 'available',
    });
    const itemNoCoords = await ClothingItem.create({
      userId: sellerNoCoords.id,
      categoryId: category.id,
      title: `GeoNoCoordsItem_${suffix}`,
      size: 'M',
      gender: 'unisex',
      condition: 'good',
      color: 'Black',
      location: 'Unknown',
      latitude: null,
      longitude: null,
      isAvailable: true,
      status: 'available',
    });

    createdItemIds.push(
      itemNear1.id,
      itemNear2.id,
      itemMid.id,
      itemFar.id,
      itemBlocked.id,
      itemHidden.id,
      itemNoCoords.id
    );

    const token = signAccessToken({ id: viewer.id, role: viewer.role });

    // 1. Onboarding + manual/GPS persistence + radius preference
    const onboardRes = await requestJson(baseUrl, 'POST', '/api/v1/users/me/onboarding', {
      token,
      body: {
        preferredStyles: ['Casual'],
        preferredCategories: [category.id],
        preferredSizes: ['M'],
        preferredRadiusKm: 10,
        location: 'Islamabad',
        latitude: 33.6844,
        longitude: 73.0479,
        locationSource: 'gps',
      },
    });
    assert.equal(onboardRes.status, 200, 'Onboarding should succeed');
    assert.equal(onboardRes.body.data.user.locationSource, 'gps');

    // Update to manual city (Lahore) & 50 km radius
    const manualRes = await requestJson(baseUrl, 'PUT', '/api/v1/users/me', {
      token,
      body: {
        location: 'Lahore',
        latitude: 31.5204,
        longitude: 74.3587,
        locationSource: 'manual',
      },
    });
    assert.equal(manualRes.status, 200);
    assert.equal(manualRes.body.data.locationSource, 'manual');
    assert.equal(manualRes.body.data.location, 'Lahore');

    const prefRes = await requestJson(baseUrl, 'PUT', '/api/v1/users/me/preferences', {
      token,
      body: { preferredRadiusKm: 50 },
    });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.body.data.preferredRadiusKm, 50);

    // 2. Nearby at Islamabad 10 km: only itemNear1 & itemNear2 (sorted nearest first)
    const nearby10 = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items/nearby?lat=33.6844&lng=73.0479&radius=10&limit=20',
      { token }
    );
    assert.equal(nearby10.status, 200);
    const ids10 = nearby10.body.data.map((i) => i.id);
    assert.ok(ids10.includes(itemNear1.id), 'itemNear1 should be inside 10km');
    assert.ok(ids10.includes(itemNear2.id), 'itemNear2 should be inside 10km');
    assert.ok(!ids10.includes(itemMid.id), 'itemMid (~13.6km) must NOT be inside 10km');
    assert.ok(!ids10.includes(itemFar.id), 'itemFar (~268km) must NOT be inside 10km');
    assert.ok(!ids10.includes(itemBlocked.id), 'Blocked seller item must be excluded');
    assert.ok(!ids10.includes(itemHidden.id), 'showDistance=false item must be excluded from nearby');
    assert.ok(!ids10.includes(itemNoCoords.id), 'Missing coords item must NOT appear in nearby');
    assert.ok(
      nearby10.body.data.findIndex((i) => i.id === itemNear1.id) <
        nearby10.body.data.findIndex((i) => i.id === itemNear2.id),
      'Nearest item should be sorted first'
    );

    // 3. Expand radius to 50 km: itemMid now appears, itemFar still excluded
    const nearby50 = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items/nearby?lat=33.6844&lng=73.0479&radius=50&limit=20',
      { token }
    );
    assert.equal(nearby50.status, 200);
    const ids50 = nearby50.body.data.map((i) => i.id);
    assert.ok(ids50.includes(itemNear1.id));
    assert.ok(ids50.includes(itemMid.id), 'itemMid (~13.6km) should appear in 50km');
    assert.ok(!ids50.includes(itemFar.id), 'itemFar (~268km) must still be excluded in 50km');

    // 4. Switch location to Lahore 20 km: itemFar appears, Islamabad items excluded
    const lahore20 = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items/nearby?lat=31.5204&lng=74.3587&radius=20&limit=20',
      { token }
    );
    assert.equal(lahore20.status, 200);
    const lahoreIds = lahore20.body.data.map((i) => i.id);
    assert.ok(lahoreIds.includes(itemFar.id), 'Lahore item should appear when centered on Lahore');
    assert.ok(!lahoreIds.includes(itemNear1.id), 'Islamabad item must not appear when centered on Lahore');

    // 5. Empty radius (Quetta 5 km) returns 0 items, never distant fallback
    const emptyQuetta = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items/nearby?lat=30.1798&lng=66.9750&radius=5&limit=20',
      { token }
    );
    assert.equal(emptyQuetta.status, 200);
    assert.equal(emptyQuetta.body.data.length, 0, 'Empty radius must not return distant items');

    // 6. Pagination preserves lat, lng, maxDistanceKm, sortBy=nearest
    const p1 = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items?lat=33.6844&lng=73.0479&maxDistanceKm=50&sortBy=nearest&page=1&limit=2',
      { token }
    );
    const p2 = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items?lat=33.6844&lng=73.0479&maxDistanceKm=50&sortBy=nearest&page=2&limit=2',
      { token }
    );
    assert.equal(p1.status, 200);
    assert.equal(p2.status, 200);
    assert.equal(p1.body.data.length, 2);
    assert.ok(p2.body.data.length >= 1);
    const p1Ids = new Set(p1.body.data.map((i) => i.id));
    for (const row of p2.body.data) {
      assert.ok(!p1Ids.has(row.id), 'Page 2 must not duplicate Page 1 items');
      assert.ok(row.distanceKm <= 50, 'Page 2 items must still respect maxDistanceKm=50');
    }

    // 7. Search with q + geo filter respects radius
    const searchGeo = await requestJson(
      baseUrl,
      'GET',
      `/api/v1/search?q=Geo&lat=33.6844&lng=73.0479&maxDistanceKm=10&sortBy=nearest`,
      { token }
    );
    assert.equal(searchGeo.status, 200);
    const searchIds = searchGeo.body.data.map((i) => i.id);
    assert.ok(searchIds.includes(itemNear1.id));
    assert.ok(!searchIds.includes(itemFar.id), 'Search with maxDistanceKm=10 must exclude Lahore item');

    // 8. Invalid coordinates rejected
    const badCoords = await requestJson(
      baseUrl,
      'GET',
      '/api/v1/items/nearby?lat=999&lng=73.0479&radius=10',
      { token }
    );
    assert.equal(badCoords.status, 422);

    console.log('ALL 8 BACKEND GEOLOCATION INTEGRATION CHECKS PASSED');
  } finally {
    if (createdItemIds.length > 0) {
      await ClothingItem.destroy({ where: { id: createdItemIds } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await BlockedUser.destroy({ where: { blockerId: createdUserIds } }).catch(() => {});
      await UserPreferences.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await User.destroy({ where: { id: createdUserIds } }).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
