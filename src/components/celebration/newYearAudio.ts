const NOTE_FREQ: Record<string, number> = {
  C3: 130.81,
  D3: 146.83,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  C4: 261.63,
  D4: 293.66,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  F5: 698.46,
};

interface MelodyNote {
  note: keyof typeof NOTE_FREQ;
  beats: number;
  harmony?: keyof typeof NOTE_FREQ;
}

// "Auld Lang Syne" (classic New Year's Eve anthem) in F major
const MELODY: MelodyNote[] = [
  { note: 'C4', beats: 1 },
  { note: 'F4', beats: 1.5, harmony: 'F3' },
  { note: 'F4', beats: 0.5 },
  { note: 'F4', beats: 1 },
  { note: 'A4', beats: 1, harmony: 'C4' },

  { note: 'G4', beats: 1.5, harmony: 'C3' },
  { note: 'F4', beats: 0.5 },
  { note: 'G4', beats: 1 },
  { note: 'A4', beats: 1, harmony: 'G3' },

  { note: 'F4', beats: 1.5, harmony: 'F3' },
  { note: 'F4', beats: 0.5 },
  { note: 'A4', beats: 1 },
  { note: 'C5', beats: 1, harmony: 'A3' },

  { note: 'D5', beats: 3, harmony: 'Bb3' },
  { note: 'D5', beats: 1 },

  { note: 'C5', beats: 1.5, harmony: 'F3' },
  { note: 'A4', beats: 0.5 },
  { note: 'A4', beats: 1 },
  { note: 'F4', beats: 1, harmony: 'C4' },

  { note: 'G4', beats: 1.5, harmony: 'C3' },
  { note: 'F4', beats: 0.5 },
  { note: 'G4', beats: 1 },
  { note: 'A4', beats: 1, harmony: 'G3' },

  { note: 'F4', beats: 1.5, harmony: 'D3' },
  { note: 'D4', beats: 0.5 },
  { note: 'D4', beats: 1 },
  { note: 'C4', beats: 1, harmony: 'C3' },

  { note: 'F4', beats: 3.5, harmony: 'F3' },
  { note: 'D5', beats: 1 },

  { note: 'C5', beats: 1.5, harmony: 'F3' },
  { note: 'A4', beats: 0.5 },
  { note: 'A4', beats: 1 },
  { note: 'F4', beats: 1, harmony: 'C4' },

  { note: 'G4', beats: 1.5, harmony: 'C3' },
  { note: 'F4', beats: 0.5 },
  { note: 'G4', beats: 1 },
  { note: 'D5', beats: 1, harmony: 'Bb3' },

  { note: 'C5', beats: 1.5, harmony: 'F3' },
  { note: 'A4', beats: 0.5 },
  { note: 'A4', beats: 1 },
  { note: 'C5', beats: 1, harmony: 'A3' },

  { note: 'D5', beats: 3, harmony: 'Bb3' },
  { note: 'F5', beats: 1 },

  { note: 'C5', beats: 1.5, harmony: 'F3' },
  { note: 'A4', beats: 0.5 },
  { note: 'A4', beats: 1 },
  { note: 'F4', beats: 1, harmony: 'C4' },

  { note: 'G4', beats: 1.5, harmony: 'C3' },
  { note: 'F4', beats: 0.5 },
  { note: 'G4', beats: 1 },
  { note: 'A4', beats: 1, harmony: 'G3' },

  { note: 'F4', beats: 1.5, harmony: 'D3' },
  { note: 'D4', beats: 0.5 },
  { note: 'D4', beats: 1 },
  { note: 'C4', beats: 1, harmony: 'C3' },

  { note: 'F4', beats: 4, harmony: 'F3' },
];

export interface NewYearMusicPlayer {
  start: () => Promise<boolean>;
  setMuted: (muted: boolean) => void;
  stop: () => void;
}

export function createNewYearMusicPlayer(): NewYearMusicPlayer {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let loopTimer: number | null = null;
  let stopped = false;
  let muted = false;

  const beatDurationSec = 0.52;

  function playBell(freq: number, startTime: number, durationSec: number, volume: number) {
    if (!ctx || !masterGain) return;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const noteGain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, startTime);

    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.35, durationSec * 1.15));

    overtoneGain.gain.setValueAtTime(0.0001, startTime);
    overtoneGain.gain.linearRampToValueAtTime(volume * 0.22, startTime + 0.015);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.32);

    osc.connect(noteGain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(noteGain);
    noteGain.connect(masterGain);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + durationSec * 1.2 + 0.1);
    overtone.stop(startTime + 0.4);
  }

  function scheduleLoop() {
    if (stopped || !ctx) return;
    let offset = 0.08;
    const baseTime = ctx.currentTime;

    for (const item of MELODY) {
      const duration = item.beats * beatDurationSec;
      playBell(NOTE_FREQ[item.note], baseTime + offset, duration, 0.2);
      if (item.harmony) {
        playBell(NOTE_FREQ[item.harmony], baseTime + offset, duration * 1.35, 0.09);
      }
      offset += duration;
    }

    loopTimer = window.setTimeout(scheduleLoop, offset * 1000);
  }

  return {
    async start() {
      if (stopped) return false;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      if (!ctx) {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.7;
        masterGain.connect(ctx.destination);
      }

      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          return false;
        }
      }

      if (ctx.state !== 'running') return false;

      if (loopTimer === null) {
        scheduleLoop();
      }
      return true;
    },

    setMuted(nextMuted: boolean) {
      muted = nextMuted;
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
      }
    },

    stop() {
      stopped = true;
      if (loopTimer !== null) {
        window.clearTimeout(loopTimer);
        loopTimer = null;
      }
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
        const closingCtx = ctx;
        window.setTimeout(() => {
          void closingCtx.close();
        }, 350);
      }
      ctx = null;
      masterGain = null;
    },
  };
}
