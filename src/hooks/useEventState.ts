import { useEffect, useState } from 'react';
import {
  advanceEventState,
  getEventPhase,
  type EventClockState,
  type EventPhase,
} from '../services/EventTimeline';
import {
  getSharedServerTimeClock,
  SERVER_RESYNC_INTERVAL_MS,
  SERVER_RETRY_INTERVAL_MS,
} from '../services/ServerTimeService';

export function useEventState() {
  const clock = getSharedServerTimeClock();
  const [timeSynced, setTimeSynced] = useState(() => clock.isSynced());
  const [timeSyncError, setTimeSyncError] = useState<string | null>(() => clock.getLastError());
  const [now, setNow] = useState<Date | null>(() => clock.getNow());
  const [clockState, setClockState] = useState<EventClockState>(() => {
    const initial = clock.getNow();
    return {
      phase: initial ? getEventPhase(initial) : 'upload-open',
      celebrationEndsAt: 0,
    };
  });

  useEffect(() => {
    let active = true;
    let resyncTimer: number | null = null;

    const scheduleNextSync = (delayMs: number) => {
      if (!active) return;
      if (resyncTimer !== null) {
        window.clearTimeout(resyncTimer);
      }
      resyncTimer = window.setTimeout(() => {
        void runSync();
      }, delayMs);
    };

    const applyCurrentTime = () => {
      const current = clock.getNow();
      if (!current) return;
      setNow(current);
      setClockState((previous) => advanceEventState(previous, current));
    };

    async function runSync() {
      const ok = await clock.sync();
      if (!active) return;
      setTimeSynced(clock.isSynced());
      setTimeSyncError(clock.getLastError());
      if (ok) {
        applyCurrentTime();
        scheduleNextSync(SERVER_RESYNC_INTERVAL_MS);
      } else {
        scheduleNextSync(clock.isSynced() ? SERVER_RESYNC_INTERVAL_MS : SERVER_RETRY_INTERVAL_MS);
      }
    }

    void runSync();

    const tickTimer = window.setInterval(() => {
      if (clock.isSynced()) {
        applyCurrentTime();
      }
    }, 250);

    return () => {
      active = false;
      window.clearInterval(tickTimer);
      if (resyncTimer !== null) {
        window.clearTimeout(resyncTimer);
      }
    };
  }, [clock]);

  const phase: EventPhase = clockState.phase;

  return {
    now,
    phase,
    timeSynced,
    timeSyncError,
    uploadsOpen: timeSynced && phase === 'upload-open',
  };
}
