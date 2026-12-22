import type { PieceBeat } from '@/lib/gradus/model';

export interface Count {
  after: number;
  strong: boolean;
}

export interface Metronome {
  wake: () => void;
  cancel: () => void;
  count: (clicks: Count[]) => void;
  hush: () => void;
  schedule: (now: number, rate: number, first: number, stop: number) => void;
  strike: (index: number) => void;
  close: () => void;
}

const CLICK_AHEAD = 0.15;
const CLICK_LENGTH = 0.05;
const CLICK_RISE = 0.003;
const CLICK_TAIL = 0.01;
const CLICK_GAIN = 0.4;
const SILENT = 0.0001;
const STRONG_PITCH = 1760;
const WEAK_PITCH = 1175;
const STEADY_TICKS = 2;
const SHORTEST_TICK = 0.008;
const SLOWEST_CLOCK = 0.7;
const FASTEST_CLOCK = 1.3;
const MILLISECONDS = 1000;

function click(audio: AudioContext, when: number, strong: boolean) {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();

  oscillator.frequency.value = strong ? STRONG_PITCH : WEAK_PITCH;
  gain.gain.setValueAtTime(SILENT, when);
  gain.gain.exponentialRampToValueAtTime(CLICK_GAIN, when + CLICK_RISE);
  gain.gain.exponentialRampToValueAtTime(SILENT, when + CLICK_LENGTH);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(when);
  oscillator.stop(when + CLICK_LENGTH + CLICK_TAIL);

  return oscillator;
}

function silence(oscillators: Iterable<OscillatorNode>) {
  for (const oscillator of oscillators) {
    oscillator.onended = null;
    oscillator.stop();
    oscillator.disconnect();
  }
}

export function createMetronome(beats: PieceBeat[]): Metronome {
  const pending = new Map<number, OscillatorNode>();
  const counted = new Set<OscillatorNode>();
  const clock = { media: -1, wall: 0, steady: 0 };
  let context: AudioContext | null = null;

  const queue = (audio: AudioContext, index: number, when: number) => {
    if (!pending.has(index)) {
      const oscillator = click(audio, when, beats[index].strong);

      oscillator.onended = () => pending.delete(index);
      pending.set(index, oscillator);
    }
  };
  const isSteady = (now: number, rate: number) => {
    const wall = performance.now();
    const elapsed = (wall - clock.wall) / MILLISECONDS;

    if (elapsed >= SHORTEST_TICK) {
      const ratio = (now - clock.media) / (elapsed * rate);

      clock.steady =
        ratio > SLOWEST_CLOCK && ratio < FASTEST_CLOCK ? clock.steady + 1 : 0;
      clock.media = now;
      clock.wall = wall;
    }

    return clock.steady >= STEADY_TICKS;
  };
  const cancel = () => {
    clock.steady = 0;
    silence(pending.values());
    pending.clear();
  };
  const hush = () => {
    silence(counted);
    counted.clear();
  };

  return {
    cancel,
    hush,
    count: (clicks) => {
      const audio = context;

      if (audio) {
        for (const { after, strong } of clicks) {
          const oscillator = click(audio, audio.currentTime + after, strong);

          oscillator.onended = () => counted.delete(oscillator);
          counted.add(oscillator);
        }
      }
    },
    wake: () => {
      context ??= new AudioContext();

      if (context.state === 'suspended') {
        void context.resume();
      }
    },
    schedule: (now, rate, first, stop) => {
      if (context?.state === 'running' && isSteady(now, rate)) {
        for (
          let index = first;
          index < beats.length &&
          beats[index].t - now < CLICK_AHEAD * rate &&
          beats[index].t < stop;
          index++
        ) {
          queue(
            context,
            index,
            context.currentTime + (beats[index].t - now) / rate,
          );
        }
      }
    },
    strike: (index) => {
      if (context?.state === 'running') {
        queue(context, index, context.currentTime);
      }
    },
    close: () => {
      cancel();
      hush();
      void context?.close();
      context = null;
    },
  };
}
