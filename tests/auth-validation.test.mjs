import assert from 'node:assert/strict';
import {
  isInstitutionalEmail,
  validateInstitutionalUser,
} from '../src/services/authValidation.ts';

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('accepts @kpriet.ac.in emails case-insensitively and rejects external domains', () => {
  assert.equal(isInstitutionalEmail('student@kpriet.ac.in'), true);
  assert.equal(isInstitutionalEmail('Student@KPRIET.AC.IN'), true);
  assert.equal(isInstitutionalEmail('user@gmail.com'), false);
  assert.equal(isInstitutionalEmail('user@kpriet.ac.in.attacker.com'), false);
  assert.equal(isInstitutionalEmail('@kpriet.ac.in'), false);
  assert.equal(isInstitutionalEmail(null), false);
});

test('accepts verified institutional Google user and extracts full_name & avatar', () => {
  const result = validateInstitutionalUser({
    id: '11111111-2222-3333-4444-555555555555',
    email: 'ananya@KPRIET.AC.IN',
    email_confirmed_at: '2026-12-28T04:00:00Z',
    user_metadata: {
      full_name: 'Ananya Sharma',
      avatar_url: 'https://lh3.googleusercontent.com/a/example',
    },
  });
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.profile.id, '11111111-2222-3333-4444-555555555555');
    assert.equal(result.profile.fullName, 'Ananya Sharma');
    assert.equal(result.profile.avatarUrl, 'https://lh3.googleusercontent.com/a/example');
  }
});

test('falls back to metadata.name and picture when full_name/avatar_url are absent', () => {
  const result = validateInstitutionalUser({
    id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    email: 'karthik@kpriet.ac.in',
    user_metadata: {
      email_verified: true,
      name: 'Karthik R',
      picture: 'https://lh3.googleusercontent.com/a/karthik',
    },
  });
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.profile.fullName, 'Karthik R');
    assert.equal(result.profile.avatarUrl, 'https://lh3.googleusercontent.com/a/karthik');
  }
});

test('rejects non-institutional Google accounts', () => {
  const result = validateInstitutionalUser({
    id: '11111111-2222-3333-4444-555555555555',
    email: 'someone@gmail.com',
    email_confirmed_at: '2026-12-28T04:00:00Z',
    user_metadata: { full_name: 'Someone' },
  });
  assert.equal(result.valid, false);
});

test('rejects unverified institutional email', () => {
  const result = validateInstitutionalUser({
    id: '11111111-2222-3333-4444-555555555555',
    email: 'student@kpriet.ac.in',
    user_metadata: { full_name: 'Student', email_verified: false },
  });
  assert.equal(result.valid, false);
});

test('rejects authenticated user with missing or whitespace-only Google profile name', () => {
  const missing = validateInstitutionalUser({
    id: '11111111-2222-3333-4444-555555555555',
    email: 'student@kpriet.ac.in',
    email_confirmed_at: '2026-12-28T04:00:00Z',
    user_metadata: { full_name: '   ' },
  });
  assert.equal(missing.valid, false);
});

console.log(`${passed} auth validation checks passed.`);
