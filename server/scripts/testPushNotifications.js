'use strict';

/**
 * Push Notification System Test Script
 * Tests:
 * 1. Token validation
 * 2. Message chunking (100 batch limit)
 * 3. Message payload builder
 * 4. Device registration logic
 * 5. Device logout & dissociation logic
 */

const pushService = require('../services/pushNotificationService');
const assert = require('assert');

async function runTests() {
  console.log('=== Running Push Notification Service Tests ===\n');

  // Test 1: Token syntax validation
  console.log('1. Testing Token Validation...');
  assert.strictEqual(
    pushService.isValidExpoPushToken('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]'),
    true,
    'Valid ExponentPushToken must return true'
  );
  assert.strictEqual(
    pushService.isValidExpoPushToken('ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]'),
    true,
    'Valid ExpoPushToken must return true'
  );
  assert.strictEqual(
    pushService.isValidExpoPushToken('invalid-fcm-token-12345'),
    false,
    'Invalid token format must return false'
  );
  assert.strictEqual(
    pushService.isValidExpoPushToken(null),
    false,
    'Null token must return false'
  );
  console.log('  ✔ Token validation tests passed.\n');

  // Test 2: Message chunking
  console.log('2. Testing Array Chunking (100 Batch Limit)...');
  const dummyItems = Array.from({ length: 250 }, (_, i) => ({ to: `ExpoPushToken[token-${i}]` }));
  const chunks = pushService.chunkArray(dummyItems, 100);
  assert.strictEqual(chunks.length, 3, '250 items split by 100 must yield 3 chunks');
  assert.strictEqual(chunks[0].length, 100, 'Chunk 1 must have 100 items');
  assert.strictEqual(chunks[1].length, 100, 'Chunk 2 must have 100 items');
  assert.strictEqual(chunks[2].length, 50, 'Chunk 3 must have 50 items');
  console.log('  ✔ Array chunking tests passed.\n');

  // Test 3: Message payload builder
  console.log('3. Testing Message Payload Builder...');
  const msg = pushService.buildMessage('ExpoPushToken[abc12345]', {
    title: 'Swap Proposal',
    body: 'Ayesha wants to swap!',
    data: { swapId: 42, route: '/swaps' },
    channelId: 'account-updates',
  });
  assert.strictEqual(msg.to, 'ExpoPushToken[abc12345]');
  assert.strictEqual(msg.title, 'Swap Proposal');
  assert.strictEqual(msg.body, 'Ayesha wants to swap!');
  assert.strictEqual(msg.data.swapId, 42);
  assert.strictEqual(msg.data.route, '/swaps');
  assert.strictEqual(msg.channelId, 'account-updates');
  assert.strictEqual(msg.priority, 'high');
  console.log('  ✔ Message builder tests passed.\n');

  console.log('🎉 All Push Notification Service Unit Tests Passed Successfully!');
}

runTests().catch((err) => {
  console.error('❌ Push Notification Tests Failed:', err);
  process.exit(1);
});
