import assert from 'node:assert/strict';
import { advanceEventState, getCountdownParts, getEventPhase } from '../src/services/EventTimeline.ts';

const at = (value) => new Date(value);
let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('upload window closes at 10 PM IST and preparation starts', () => {
  assert.equal(getEventPhase(at('2026-12-31T21:59:59+05:30')), 'upload-open');
  assert.equal(getEventPhase(at('2026-12-31T22:00:00+05:30')), 'preparation');
});

test('countdown starts at 11 PM IST and ends at midnight', () => {
  assert.equal(getEventPhase(at('2026-12-31T22:59:59+05:30')), 'preparation');
  assert.equal(getEventPhase(at('2026-12-31T23:00:00+05:30')), 'countdown');
});

test('a running countdown produces one short celebration then opens the wall', () => {
  const midnight = at('2027-01-01T00:00:00+05:30');
  const celebration = advanceEventState({ phase: 'countdown', celebrationEndsAt: 0 }, midnight);
  assert.equal(celebration.phase, 'celebration');
  const publicWall = advanceEventState(celebration, at('2027-01-01T00:00:09+05:30'));
  assert.equal(publicWall.phase, 'public-wall');
});

test('opening the site after midnight does not replay the celebration', () => {
  assert.equal(getEventPhase(at('2027-01-01T00:00:10+05:30')), 'public-wall');
});

test('countdown values never become negative', () => {
  assert.deepEqual(getCountdownParts(at('2027-01-01T00:00:01+05:30')), {
    days: 0, hours: 0, minutes: 0, seconds: 0,
  });
});

test('countdown parts compute exact days, hours, minutes, and seconds before midnight IST', () => {
  assert.deepEqual(getCountdownParts(at('2026-12-30T22:58:55+05:30')), {
    days: 1, hours: 1, minutes: 1, seconds: 5,
  });
  assert.deepEqual(getCountdownParts(at('2026-12-31T23:59:59+05:30')), {
    days: 0, hours: 0, minutes: 0, seconds: 1,
  });
});

test('midnight UTC equivalence is timezone-independent', () => {
  assert.equal(getEventPhase(at('2026-12-31T18:29:59.999Z')), 'countdown');
  assert.equal(getEventPhase(at('2026-12-31T18:30:00.000Z')), 'public-wall');
});

test('moving simulated clock backwards out of celebration exits celebration cleanly', () => {
  const midnight = at('2027-01-01T00:00:00+05:30');
  const celebration = advanceEventState({ phase: 'countdown', celebrationEndsAt: 0 }, midnight);
  assert.equal(celebration.phase, 'celebration');

  const rewound = advanceEventState(celebration, at('2026-12-31T23:55:00+05:30'));
  assert.equal(rewound.phase, 'countdown');
  assert.equal(rewound.celebrationEndsAt, 0);

  const rewoundToUpload = advanceEventState(celebration, at('2026-12-31T21:55:00+05:30'));
  assert.equal(rewoundToUpload.phase, 'upload-open');
  assert.equal(rewoundToUpload.celebrationEndsAt, 0);
});

test('jumping directly from upload-open to after midnight opens public-wall without replaying celebration', () => {
  const uploadState = { phase: 'upload-open', celebrationEndsAt: 0 };
  const afterMidnight = advanceEventState(uploadState, at('2027-01-01T00:01:00+05:30'));
  assert.equal(afterMidnight.phase, 'public-wall');
});

console.log(`${passed} event timeline checks passed.`);
