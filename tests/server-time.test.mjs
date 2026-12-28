import assert from 'node:assert/strict';
import { ServerTimeClock } from '../src/services/ServerTimeService.ts';
import { advanceEventState, getCountdownParts, getEventPhase } from '../src/services/EventTimeline.ts';

let passed = 0;
async function test(name, callback) {
  await callback();
  passed += 1;
  console.log(`✓ ${name}`);
}

await test('does not expose time before initial server synchronization', () => {
  const clock = new ServerTimeClock({
    endpointUrl: 'https://example.supabase.co/functions/v1/get-server-time',
    publishableKey: 'pk_test',
    perfNowFn: () => 100,
    fetchFn: async () => new Response(JSON.stringify({ serverTimeMs: 1_000_000 }), { status: 200 }),
  });

  assert.equal(clock.isSynced(), false);
  assert.equal(clock.getNow(), null);
  assert.equal(clock.getNowMs(), null);
});

await test('synchronizes with server time and compensates for half-RTT using monotonic clock', async () => {
  let perf = 1_000;
  const serverAtResponse = Date.parse('2026-12-31T22:30:00.000+05:30');

  const clock = new ServerTimeClock({
    endpointUrl: 'https://example.supabase.co/functions/v1/get-server-time',
    publishableKey: 'pk_test',
    perfNowFn: () => perf,
    fetchFn: async () => {
      perf += 40; // 40ms round-trip latency
      return new Response(JSON.stringify({ serverTimeMs: serverAtResponse }), { status: 200 });
    },
  });

  const ok = await clock.sync();
  assert.equal(ok, true);
  assert.equal(clock.isSynced(), true);
  assert.equal(clock.getLastError(), null);
  // At perf=1040, estimated server time = serverAtResponse + 40/2 = serverAtResponse + 20ms
  assert.equal(clock.getNowMs(), serverAtResponse + 20);

  // Advance monotonic clock by 5000ms without network request
  perf += 5_000;
  assert.equal(clock.getNowMs(), serverAtResponse + 5_020);
  assert.equal(getEventPhase(clock.getNow()), 'preparation');
});

await test('ignores skewed visitor device clock and handles periodic resynchronization', async () => {
  let perf = 200;
  let serverResponseMs = Date.parse('2026-12-31T21:59:50.000+05:30');

  const clock = new ServerTimeClock({
    endpointUrl: 'https://example.supabase.co/functions/v1/get-server-time',
    publishableKey: 'pk_test',
    perfNowFn: () => perf,
    fetchFn: async () => new Response(JSON.stringify({ serverTimeMs: serverResponseMs }), { status: 200 }),
  });

  await clock.sync();
  assert.equal(getEventPhase(clock.getNow()), 'upload-open');

  // Simulate periodic resync 60s later where server has crossed 10:00 PM IST
  perf += 60_000;
  serverResponseMs = Date.parse('2026-12-31T22:00:50.000+05:30');
  await clock.sync();
  assert.equal(getEventPhase(clock.getNow()), 'preparation');
});

await test('handles network failure without falling back to device clock and recovers on retry', async () => {
  let perf = 500;
  let shouldFail = true;
  const serverMs = Date.parse('2026-12-31T23:59:00.000+05:30');

  const clock = new ServerTimeClock({
    endpointUrl: 'https://example.supabase.co/functions/v1/get-server-time',
    publishableKey: 'pk_test',
    perfNowFn: () => perf,
    fetchFn: async () => {
      if (shouldFail) {
        throw new Error('Network offline');
      }
      return new Response(JSON.stringify({ serverTimeMs: serverMs }), { status: 200 });
    },
  });

  const firstAttempt = await clock.sync();
  assert.equal(firstAttempt, false);
  assert.equal(clock.isSynced(), false);
  assert.equal(clock.getNow(), null);
  assert.equal(clock.getLastError(), 'Network offline');

  // Recover on next sync
  shouldFail = false;
  perf += 5_000;
  const retryAttempt = await clock.sync();
  assert.equal(retryAttempt, true);
  assert.equal(clock.isSynced(), true);
  assert.equal(clock.getLastError(), null);
  assert.equal(getEventPhase(clock.getNow()), 'countdown');
  assert.deepEqual(getCountdownParts(clock.getNow()), {
    days: 0,
    hours: 0,
    minutes: 1,
    seconds: 0,
  });
});

await test('triggers celebration exactly once across Dec 31 to Jan 1 midnight transition', async () => {
  let perf = 100;
  const oneSecondBeforeMidnight = Date.parse('2026-12-31T23:59:59.000+05:30');

  const clock = new ServerTimeClock({
    endpointUrl: 'https://example.supabase.co/functions/v1/get-server-time',
    publishableKey: 'pk_test',
    perfNowFn: () => perf,
    fetchFn: async () => new Response(JSON.stringify({ serverTimeMs: oneSecondBeforeMidnight }), { status: 200 }),
  });

  await clock.sync();
  let state = { phase: getEventPhase(clock.getNow()), celebrationEndsAt: 0 };
  assert.equal(state.phase, 'countdown');

  // Cross midnight
  perf += 1_000;
  state = advanceEventState(state, clock.getNow());
  assert.equal(state.phase, 'celebration');

  // 10 seconds later transitions to public-wall without re-triggering celebration
  perf += 10_000;
  state = advanceEventState(state, clock.getNow());
  assert.equal(state.phase, 'public-wall');
});

console.log(`${passed} server time synchronization checks passed.`);
