import assert from 'node:assert/strict';
import { advanceEventState, getEventPhase } from '../src/services/EventTimeline.ts';
import { validateInstitutionalUser } from '../src/services/authValidation.ts';

function getAuthUiVisibility(now, timeSynced, user) {
  const phase = getEventPhase(now);
  const uploadsOpen = timeSynced && phase === 'upload-open';
  const authResult = validateInstitutionalUser(user);
  const isEligibleUser = authResult.valid;

  return {
    phase,
    showHeaderAuthControl: uploadsOpen,
    showHeaderAvatar: uploadsOpen && isEligibleUser,
    showHeaderSignIn: uploadsOpen && !isEligibleUser,
    showAddToWallButton: uploadsOpen && isEligibleUser,
    showFloatingSignInButton: uploadsOpen && !isEligibleUser,
  };
}

const institutionalUser = {
  id: '11111111-2222-3333-4444-555555555555',
  email: 'student@kpriet.ac.in',
  email_confirmed_at: '2026-12-28T04:00:00Z',
  user_metadata: { full_name: 'Student Name', avatar_url: 'https://lh3.googleusercontent.com/a/test' },
};

const externalUser = {
  id: '22222222-2222-3333-4444-555555555555',
  email: 'visitor@gmail.com',
  email_confirmed_at: '2026-12-28T04:00:00Z',
  user_metadata: { full_name: 'External Visitor' },
};

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('unauthenticated visitor before 10 PM sees sign-in, no avatar, no Add to Wall', () => {
  const ui = getAuthUiVisibility(new Date('2026-12-31T21:59:59+05:30'), true, null);
  assert.equal(ui.showHeaderAuthControl, true);
  assert.equal(ui.showHeaderSignIn, true);
  assert.equal(ui.showHeaderAvatar, false);
  assert.equal(ui.showAddToWallButton, false);
  assert.equal(ui.showFloatingSignInButton, true);
});

test('authenticated institutional user before 10 PM sees avatar and Add to Wall', () => {
  const ui = getAuthUiVisibility(new Date('2026-12-31T21:59:59+05:30'), true, institutionalUser);
  assert.equal(ui.showHeaderAuthControl, true);
  assert.equal(ui.showHeaderAvatar, true);
  assert.equal(ui.showHeaderSignIn, false);
  assert.equal(ui.showAddToWallButton, true);
  assert.equal(ui.showFloatingSignInButton, false);
});

test('external Gmail user is rejected and sees no avatar or Add to Wall', () => {
  const ui = getAuthUiVisibility(new Date('2026-12-31T21:00:00+05:30'), true, externalUser);
  assert.equal(ui.showHeaderAvatar, false);
  assert.equal(ui.showAddToWallButton, false);
});

test('at 10 PM IST deadline, sign-in, avatar, and Add to Wall all hide automatically even for active session', () => {
  const atDeadline = new Date('2026-12-31T22:00:00+05:30');
  const authedUi = getAuthUiVisibility(atDeadline, true, institutionalUser);
  assert.equal(authedUi.phase, 'preparation');
  assert.equal(authedUi.showHeaderAuthControl, false);
  assert.equal(authedUi.showHeaderAvatar, false);
  assert.equal(authedUi.showHeaderSignIn, false);
  assert.equal(authedUi.showAddToWallButton, false);
  assert.equal(authedUi.showFloatingSignInButton, false);

  const guestUi = getAuthUiVisibility(atDeadline, true, null);
  assert.equal(guestUi.showHeaderAuthControl, false);
  assert.equal(guestUi.showFloatingSignInButton, false);
});

test('countdown, celebration, and public-wall phases hide all auth UI even with existing session', () => {
  for (const iso of [
    '2026-12-31T23:30:00+05:30',
    '2027-01-01T00:00:02+05:30',
    '2027-01-01T00:05:00+05:30',
  ]) {
    const ui = getAuthUiVisibility(new Date(iso), true, institutionalUser);
    assert.equal(ui.showHeaderAuthControl, false);
    assert.equal(ui.showHeaderAvatar, false);
    assert.equal(ui.showHeaderSignIn, false);
    assert.equal(ui.showAddToWallButton, false);
    assert.equal(ui.showFloatingSignInButton, false);
  }

  const midnight = new Date('2027-01-01T00:00:00+05:30');
  const cel = advanceEventState({ phase: 'countdown', celebrationEndsAt: 0 }, midnight);
  assert.equal(cel.phase, 'celebration');
});

test('before initial server-time sync completes, auth and upload controls remain hidden', () => {
  const ui = getAuthUiVisibility(new Date('2026-12-31T21:00:00+05:30'), false, institutionalUser);
  assert.equal(ui.showHeaderAuthControl, false);
  assert.equal(ui.showAddToWallButton, false);
});

console.log(`${passed} upload-only auth visibility checks passed.`);
