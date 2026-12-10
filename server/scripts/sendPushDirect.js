'use strict';

/**
 * Direct Expo Push Notification Sender Script
 *
 * Sends a push notification directly to an Expo Push Token via Expo's HTTP/2 API.
 * Usage:
 *   node server/scripts/sendPushDirect.js <ExpoPushToken> [optional_title] [optional_body]
 *
 * Example:
 *   node server/scripts/sendPushDirect.js "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]" "Swap Accepted!" "Check your swaps now"
 */

const https = require('https');

const pushToken = process.argv[2];
const title = process.argv[3] || '🎉 ReWearX Swap Match!';
const body = process.argv[4] || 'Ayesha K. accepted your swap request for the Zara Knit Sweater!';

if (!pushToken) {
  console.log('=====================================================');
  console.log('  ReWearX Push Notification Direct Sender (Expo/iOS/Android)');
  console.log('=====================================================');
  console.log('Usage:');
  console.log('  node server/scripts/sendPushDirect.js <token> [title] [body]\n');
  console.log('Example:');
  console.log('  node server/scripts/sendPushDirect.js "ExponentPushToken[xxxx]" "Hello iOS" "This is a real push notification!"');
  console.log('=====================================================\n');
  process.exit(1);
}

const payload = JSON.stringify([
  {
    to: pushToken.trim(),
    sound: 'default',
    title: title,
    body: body,
    data: {
      route: '/my-swaps',
      screen: 'swaps',
      timestamp: Date.now(),
    },
    channelId: 'account-updates',
    priority: 'high',
    badge: 1,
    _displayInForeground: true,
  },
]);

const options = {
  hostname: 'exp.host',
  port: 443,
  path: '/--/api/v2/push/send',
  method: 'POST',
  headers: {
    Accept: 'application/json',
    'Accept-Encoding': 'gzip, deflate',
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
  },
};

console.log(`📡 Sending Push Notification to: ${pushToken}...`);
console.log(`📋 Title: "${title}"`);
console.log(`📋 Body:  "${body}"\n`);

const req = https.request(options, (res) => {
  let data = '';

  res.on('data', (chunk) => {
    data += chunk;
  });

  res.on('end', () => {
    try {
      const parsed = JSON.parse(data);
      console.log('📬 Expo Push Gateway Response:');
      console.log(JSON.stringify(parsed, null, 2));

      if (parsed.data && parsed.data[0]) {
        const ticket = parsed.data[0];
        if (ticket.status === 'ok') {
          console.log('\n✅ Push Notification successfully delivered to Expo queue!');
          console.log(`Ticket ID: ${ticket.id}`);
          console.log('The notification should appear on your iOS device within seconds.');
        } else {
          console.error(`\n❌ Push Delivery Error: ${ticket.message} (Reason: ${ticket.details?.error})`);
        }
      }
    } catch {
      console.log('Raw response:', data);
    }
  });
});

req.on('error', (err) => {
  console.error('❌ Request error:', err.message);
});

req.write(payload);
req.end();
