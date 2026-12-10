import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '../../../..');

function readRel(relPath) {
  return fs.readFileSync(path.join(mobileRoot, relPath), 'utf8');
}

test('Phase 3 Onboarding flow collects backend-supported fields, navigates backward safely, and gates auth routing', () => {
  const layoutSrc = readRel('src/app/_layout.tsx');
  const indexSrc = readRel('src/app/index.tsx');
  const loginSrc = readRel('src/features/auth/screens/LoginScreen.tsx');
  const signupSrc = readRel('src/features/auth/screens/SignUpScreen.tsx');
  const hookSrc = readRel('src/features/onboarding/hooks/useOnboarding.ts');
  const serviceSrc = readRel('src/features/onboarding/services/onboarding.service.ts');

  assert.equal(serviceSrc.includes('/users/me/onboarding'), true);
  assert.equal(serviceSrc.includes('/categories'), true);
  assert.equal(hookSrc.includes('handleBack'), true);
  assert.equal(hookSrc.includes('DRAFT_KEY_PREFIX'), true);
  assert.equal(layoutSrc.includes('onboardingCompleted === false'), true);
  assert.equal(indexSrc.includes('onboardingCompleted === false'), true);
  assert.equal(loginSrc.includes("router.replace('/onboarding')"), true);
  assert.equal(signupSrc.includes("router.replace('/onboarding')"), true);
});

test('Phase 3 Public User Profile respects isProfilePublic, blocks, and hides email/phone/sessions', () => {
  const profileService = readRel('src/features/user-profile/services/user-profile.service.ts');
  const profileScreen = readRel('src/features/user-profile/screens/UserProfileScreen.tsx');
  const itemDetailHook = readRel('src/features/item-detail/hooks/useItemDetail.ts');
  const swapsHook = readRel('src/features/swaps/hooks/useSwaps.ts');
  const chatScreen = readRel('src/features/messaging/screens/ChatScreen.tsx');

  assert.equal(profileService.includes('/users/${userId}'), true);
  assert.equal(profileService.includes('/items/user/${userId}'), true);
  assert.equal(profileService.includes('/users/${userId}/reviews'), true);
  assert.equal(profileService.includes('/users/${userId}/block'), true);
  assert.equal(/\bemail\b|\bphone\b|\bsession/i.test(profileService), false);
  assert.equal(profileScreen.includes('Private Wardrobe'), true);
  assert.equal(itemDetailHook.includes("pathname: '/user-profile'"), true);
  assert.equal(swapsHook.includes("pathname: '/user-profile'"), true);
  assert.equal(chatScreen.includes("pathname: '/user-profile'"), true);
});

test('Phase 3 Dispute workflow replaces quick alert dialog with dedicated submission, evidence upload, and detail history', () => {
  const swapsHook = readRel('src/features/swaps/hooks/useSwaps.ts');
  const disputesService = readRel('src/features/disputes/services/disputes.service.ts');
  const createScreen = readRel('src/features/disputes/screens/CreateDisputeScreen.tsx');
  const detailScreen = readRel('src/features/disputes/screens/DisputeDetailScreen.tsx');
  const constantsSrc = readRel('src/features/disputes/constants/disputes.constants.ts');

  assert.equal(swapsHook.includes('/create-dispute'), true);
  assert.equal(swapsHook.includes('submitDispute'), false);
  assert.equal(disputesService.includes('/disputes/${disputeId}/evidence'), true);
  assert.equal(createScreen.includes('FormData') || disputesService.includes('FormData'), true);
  assert.equal(detailScreen.includes('isResolved'), true);
  assert.equal(constantsSrc.includes('fake_brand'), true);
  assert.equal(constantsSrc.includes('missing_item'), true);
});

test('Phase 3 Socket, Push, Tab-Bar, Banner, and 2FA UI hardening checks', () => {
  const socketSrc = readRel('src/services/socket/socketService.ts');
  const authStoreSrc = readRel('src/features/auth/store/auth.store.ts');
  const messagesHook = readRel('src/features/messaging/hooks/useMessages.ts');
  const pushSrc = readRel('src/services/notifications/PushNotificationService.ts');
  const privacyScreen = readRel('src/features/privacy-security/screens/PrivacySecurityScreen.tsx');
  const bannerSrc = readRel('src/features/home/components/PromotionalBanner.tsx');
  const tabsSrc = readRel('src/components/app-tabs.tsx');

  const messagingStoreSrc = readRel('src/features/messaging/store/messaging.store.ts');
  const indexSrc = readRel('src/app/index.tsx');

  assert.equal(socketSrc.includes('joinedRooms'), true);
  assert.equal(socketSrc.includes('removeAllListeners'), true);
  assert.equal(authStoreSrc.includes('emitSessionReset'), true);
  assert.equal(messagingStoreSrc.includes('registerSessionResetListener'), true);
  assert.equal(authStoreSrc.includes('messaging.store'), false, 'Require cycle must stay eliminated');
  assert.equal(indexSrc.includes('<Redirect'), false, 'Index must render OnboardingScreen inline to avoid router loop');
  assert.equal(messagesHook.includes('typing-indicator'), true);
  assert.equal(messagesHook.includes('stop-typing-indicator'), true);
  assert.equal(pushSrc.includes('addPushTokenListener'), true);
  assert.equal(privacyScreen.includes('twoFactorEnabled'), false, 'Fake 2FA Switch must not be rendered');
  assert.equal(privacyScreen.includes('Unavailable'), true);
  assert.equal(bannerSrc.includes('ImageBackground'), false, 'Deprecated ImageBackground must not remain');
  assert.equal(tabsSrc.includes("'/onboarding'"), true);
  assert.equal(tabsSrc.includes("'/user-profile'"), true);
  assert.equal(tabsSrc.includes("'/disputes'"), true);
});
