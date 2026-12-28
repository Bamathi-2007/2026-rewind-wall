import { EventConfig } from '../models/EventConfig.ts';

/** Event times are stored as ISO instants with an explicit IST offset. */
export const EVENT_TIMELINE = {
  uploadDeadline: new Date('2026-12-31T22:00:00+05:30'),
  countdownStart: new Date('2026-12-31T23:00:00+05:30'),
  midnight: new Date('2027-01-01T00:00:00+05:30'),
  celebrationDurationMs: 9_000,
} as const;

export const EVENT_CONFIG = new EventConfig(
  '2026-rewind-wall',
  '2026 Rewind Wall',
  EVENT_TIMELINE.uploadDeadline,
  EVENT_TIMELINE.midnight,
  EVENT_TIMELINE.midnight,
  true,
);

export type EventPhase =
  | 'upload-open'
  | 'preparation'
  | 'countdown'
  | 'celebration'
  | 'public-wall';

export function getEventPhase(now: Date): Exclude<EventPhase, 'celebration'> {
  const time = now.getTime();
  if (EVENT_CONFIG.canUpload(now)) return 'upload-open';
  if (time < EVENT_TIMELINE.countdownStart.getTime()) return 'preparation';
  if (time < EVENT_CONFIG.publicRelease.getTime()) return 'countdown';
  return 'public-wall';
}

export interface EventClockState {
  phase: EventPhase;
  celebrationEndsAt: number;
}

export function advanceEventState(previous: EventClockState, now: Date): EventClockState {
  const scheduledPhase = getEventPhase(now);
  let celebrationEndsAt = scheduledPhase === 'public-wall' ? previous.celebrationEndsAt : 0;
  if (previous.phase === 'countdown' && scheduledPhase === 'public-wall') {
    celebrationEndsAt = now.getTime() + EVENT_TIMELINE.celebrationDurationMs;
  }
  return {
    phase: celebrationEndsAt > now.getTime() ? 'celebration' : scheduledPhase,
    celebrationEndsAt,
  };
}

export function getCountdownParts(now: Date) {
  const remaining = Math.max(0, EVENT_TIMELINE.midnight.getTime() - now.getTime());
  const totalSeconds = Math.floor(remaining / 1_000);
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
  };
}
