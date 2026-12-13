import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeConditionLabel,
  resolveImageUrl,
  toBackendCondition,
  toBackendGender,
  toUiGender,
} from '../itemMapperCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('itemMapper normalizes conditions and genders consistently across frontend and backend', () => {
  assert.equal(normalizeConditionLabel('new'), 'New');
  assert.equal(normalizeConditionLabel('like_new'), 'Like New');
  assert.equal(normalizeConditionLabel('good'), 'Good Condition');
  assert.equal(normalizeConditionLabel('fair'), 'Fair');

  assert.equal(toBackendCondition('New'), 'new');
  assert.equal(toBackendCondition('Like New'), 'like_new');
  assert.equal(toBackendCondition('Excellent'), 'good');
  assert.equal(toBackendCondition('Good Condition'), 'good');
  assert.equal(toBackendCondition('Fair'), 'fair');

  assert.equal(toBackendGender('Women'), 'female');
  assert.equal(toBackendGender('Men'), 'male');
  assert.equal(toBackendGender('Unisex'), 'unisex');
  assert.equal(toUiGender('female'), 'Female');
  assert.equal(toUiGender('male'), 'Male');
});

test('image URLs resolve relative and loopback API paths to the device-reachable API origin', () => {
  const apiOrigin = 'http://192.168.1.25:4000';

  assert.equal(
    resolveImageUrl('/uploads/item.jpg', apiOrigin),
    `${apiOrigin}/uploads/item.jpg`
  );
  assert.equal(
    resolveImageUrl('http://localhost:4000/uploads/item.jpg', apiOrigin),
    `${apiOrigin}/uploads/item.jpg`
  );
  assert.equal(
    resolveImageUrl('http://127.0.0.1:4000/uploads/item.jpg', apiOrigin),
    `${apiOrigin}/uploads/item.jpg`
  );
  assert.equal(
    resolveImageUrl('http://localhost:4000?token=test', apiOrigin),
    `${apiOrigin}/?token=test`
  );
  assert.equal(
    resolveImageUrl('https://images.example.com/item.jpg', apiOrigin),
    'https://images.example.com/item.jpg'
  );
  assert.equal(resolveImageUrl(null, apiOrigin), null);
});

test('Phase 2 mobile feature services and hooks no longer import mock data or use setTimeout fakes', () => {
  const checkedFiles = [
    '../../../features/home/hooks/useHomeData.ts',
    '../../../features/discover/services/discover.service.ts',
    '../../../features/sell-swap/hooks/useSellSwapForm.ts',
    '../../../features/item-detail/hooks/useItemDetail.ts',
    '../../../features/listings/services/listings.service.ts',
    '../../../features/swaps/services/swaps.service.ts',
    '../../../features/messaging/store/messaging.store.ts',
    '../../../features/profile/services/profile.service.ts',
    '../../../features/profile-detail/screens/ProfileDetailScreen.tsx',
    '../../../features/privacy-security/services/privacy-security.service.ts',
    '../../../features/notifications/services/notifications.service.ts',
  ];

  for (const rel of checkedFiles) {
    const abs = path.resolve(__dirname, rel);
    const src = fs.readFileSync(abs, 'utf8');
    assert.equal(src.includes('mockHomeData'), false, `${rel} must not use mockHomeData`);
    assert.equal(src.includes('INITIAL_DISCOVER_PRODUCTS'), false, `${rel} must not use INITIAL_DISCOVER_PRODUCTS`);
    assert.equal(src.includes('MOCK_ITEMS_DATABASE'), false, `${rel} must not use MOCK_ITEMS_DATABASE`);
    assert.equal(src.includes('INITIAL_LISTINGS'), false, `${rel} must not use INITIAL_LISTINGS`);
    assert.equal(src.includes('INITIAL_SWAPS'), false, `${rel} must not use INITIAL_SWAPS`);
    assert.equal(src.includes('INITIAL_CONVERSATIONS'), false, `${rel} must not use INITIAL_CONVERSATIONS`);
    assert.equal(src.includes('INITIAL_USER_DETAIL'), false, `${rel} must not use INITIAL_USER_DETAIL`);
    assert.equal(src.includes('INITIAL_NOTIFICATIONS'), false, `${rel} must not use INITIAL_NOTIFICATIONS`);
    assert.equal(src.includes('SAMPLE_GARMENT_IMAGES'), false, `${rel} must not use SAMPLE_GARMENT_IMAGES`);
    assert.equal(/setTimeout\s*\(/.test(src), false, `${rel} must not contain fake setTimeout delays`);
  }
});

test('Phase 2 mobile integration services call apiClient rather than raw mock promises', () => {
  const serviceChecks = [
    { file: '../../../features/home/services/home.service.ts', patterns: ['/categories', '/hero-banners/active', '/recommendations', '/items/nearby', '/saved'] },
    { file: '../../../features/discover/services/discover.service.ts', patterns: ['/items?', '/search?', 'maxDistanceKm', 'sortBy'] },
    { file: '../../../features/sell-swap/services/sell-swap.service.ts', patterns: ['/categories', '/items', 'FormData'] },
    { file: '../../../features/item-detail/services/item-detail.service.ts', patterns: ['/items/', '/swaps', '/reports', '/conversations'] },
    { file: '../../../features/listings/services/listings.service.ts', patterns: ['/items/user/', 'apiClient.put', 'apiClient.delete'] },
    { file: '../../../features/swaps/services/swaps.service.ts', patterns: ['/swaps', '/status', '/reviews', '/disputes'] },
    { file: '../../../features/messaging/services/messaging.service.ts', patterns: ['/conversations', '/messages', '/read', '/block'] },
    { file: '../../../features/profile/services/profile.service.ts', patterns: ['/users/me', '/items/user/', '/saved'] },
    { file: '../../../features/privacy-security/services/privacy-security.service.ts', patterns: ['/users/me/privacy', '/auth/change-password', '/users/me', '/auth/sessions'] },
  ];

  for (const check of serviceChecks) {
    const src = fs.readFileSync(path.resolve(__dirname, check.file), 'utf8');
    assert.equal(src.includes('apiClient'), true, `${check.file} must use apiClient`);
    for (const pat of check.patterns) {
      assert.equal(src.includes(pat), true, `${check.file} expected pattern ${pat}`);
    }
  }
});
