import { samples } from 'virtual:piano';

import type { Source } from '@/lib/gradus/player';
import type { SoundingNote, Timeline } from '@/lib/gradus/timeline';

export interface Piano extends Source {
  hush: (staff: number, isQuiet: boolean) => void;
  close: () => void;
}

interface Sample {
  midi: number;
  buffer: AudioBuffer;
}

interface Output {
  context: AudioContext;
  master: GainNode;
  buses: Map<number, GainNode>;
}

interface Voice {
  note: SoundingNote;
  source: AudioBufferSourceNode;
  gain: GainNode;
  when: number;
}

interface Session {
  type: string;
}

const SAMPLE_NAME = /^(?<pitch>[A-G]#?)(?<octave>-?\d+)v\d+\.mp3$/u;
const PITCHES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];
const OCTAVE = 12;
const SAMPLE_RATE = 44100;
const LONGEST = 8;
const FADE = 1;
const ONSET_LEVEL = 0.02;
const ONSET_LEAD = 0.002;
const VOICE_GAIN = 1;
const MASTER_GAIN = 1.4;
const LIMITER: DynamicsCompressorOptions = {
  threshold: -3,
  knee: 3,
  ratio: 20,
  attack: 0.002,
  release: 0.1,
};
const RELEASE = 0.07;
const CUT = 0.02;
const SMOOTH = 0.01;
const SETTLED = 8;
const SHORTEST = 0.05;
const GRACE = 0.03;
const AHEAD = 1.5;
const FILL_EVERY = 50;
const TAIL = 1;
const READY = 4;
const bank: { loading: Promise<Sample[]> | null } = { loading: null };

function midiOf(name: string) {
  const { pitch, octave } = SAMPLE_NAME.exec(name)?.groups ?? {};

  return pitch ? (Number(octave) + 1) * OCTAVE + PITCHES.indexOf(pitch) : null;
}

function trim(decoded: AudioBuffer) {
  const { sampleRate, numberOfChannels } = decoded;
  const span = Math.min(decoded.length, (LONGEST + FADE) * sampleRate);
  const channels = Array.from({ length: numberOfChannels }, (_, channel) =>
    decoded.getChannelData(channel).subarray(0, span),
  );
  const loudest = (at: number) =>
    channels.reduce((top, data) => Math.max(top, Math.abs(data[at])), 0);
  let peak = 0;
  let onset = 0;

  for (let at = 0; at < span; at += 1) {
    peak = Math.max(peak, loudest(at));
  }

  while (onset < span && loudest(onset) <= peak * ONSET_LEVEL) {
    onset += 1;
  }

  const start = Math.max(0, onset - Math.round(ONSET_LEAD * sampleRate));
  const length = Math.max(1, Math.min(span - start, LONGEST * sampleRate));
  const fade = start + length < decoded.length ? FADE * sampleRate : 1;
  const buffer = new AudioBuffer({ length, numberOfChannels, sampleRate });

  channels.forEach((data, channel) => {
    const kept = data.slice(start, start + length);

    for (let at = Math.max(0, length - fade); at < length; at += 1) {
      kept[at] *= (length - at) / fade;
    }

    buffer.copyToChannel(kept, channel);
  });

  return buffer;
}

async function download(url: string) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}.`);
  }

  return response.arrayBuffer();
}

async function decodeAll() {
  const named = Object.entries(samples).flatMap(([name, url]) => {
    const midi = midiOf(name);

    return midi === null ? [] : [{ midi, url }];
  });
  const files = await Promise.all(named.map(async ({ url }) => download(url)));
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);

  return files.reduce<Promise<Sample[]>>(
    async (earlier, file, index) => [
      ...(await earlier),
      {
        midi: named[index].midi,
        buffer: trim(await decoder.decodeAudioData(file)),
      },
    ],
    Promise.resolve([]),
  );
}

async function loadBank() {
  bank.loading ??= decodeAll().catch((cause: unknown) => {
    bank.loading = null;

    throw cause;
  });

  return bank.loading;
}

function nearest(loaded: Sample[], midi: number) {
  return loaded.reduce((best, sample) =>
    Math.abs(sample.midi - midi) < Math.abs(best.midi - midi) ? sample : best,
  );
}

function wakeSession() {
  const { audioSession } = navigator as Navigator & { audioSession?: Session };

  if (audioSession) {
    audioSession.type = 'playback';
  }
}

export function createPiano({ notes, end }: Timeline): Piano {
  const target = new EventTarget();
  const duration = end + TAIL;
  const voices = new Set<Voice>();
  const quiet = new Set<number>();
  const state = {
    paused: true,
    ended: false,
    muted: false,
    closed: false,
    position: 0,
    rate: 1,
    next: 0,
    error: null as Error | null,
  };
  let loaded: Sample[] = [];
  let output: Output | null = null;
  let anchor = { at: 0, position: 0 };
  let timer: ReturnType<typeof setInterval> | undefined;

  const announce = (type: string) => {
    queueMicrotask(() => {
      if (!state.closed) {
        target.dispatchEvent(new Event(type));
      }
    });
  };
  const clock = () => output?.context.currentTime ?? 0;
  const positionNow = () =>
    state.paused
      ? state.position
      : Math.min(
          duration,
          anchor.position + (clock() - anchor.at) * state.rate,
        );
  const whenOf = (t: number) => anchor.at + (t - anchor.position) / state.rate;
  const firstFrom = (position: number, isStruck: boolean) => {
    const index = notes.findIndex((note) =>
      isStruck ? note.on > position : note.on >= position,
    );

    return index < 0 ? notes.length : index;
  };
  const wake = () => {
    if (!output) {
      const context = new AudioContext();
      const master = new GainNode(context, {
        gain: state.muted ? 0 : MASTER_GAIN,
      });

      master
        .connect(new DynamicsCompressorNode(context, LIMITER))
        .connect(context.destination);
      output = { context, master, buses: new Map() };
      wakeSession();
    }

    if (output.context.state !== 'running') {
      void output.context.resume();
    }

    return output;
  };
  const busOf = ({ context, master, buses }: Output, staff: number) => {
    const bus =
      buses.get(staff) ??
      new GainNode(context, { gain: quiet.has(staff) ? 0 : 1 });

    if (!buses.has(staff)) {
      bus.connect(master);
      buses.set(staff, bus);
    }

    return bus;
  };
  const release = ({ note, source, gain, when }: Voice) => {
    const off = Math.max(whenOf(note.off), when + SHORTEST);

    gain.gain.setValueAtTime(VOICE_GAIN, off);
    gain.gain.setTargetAtTime(0, off, RELEASE);
    source.stop(off + RELEASE * SETTLED);
  };
  const drop = (voice: Voice, now: number) => {
    const { source, gain, when } = voice;

    voices.delete(voice);
    gain.gain.cancelScheduledValues(now);

    if (when > now) {
      source.onended = null;
      source.stop();
      gain.disconnect();
    } else {
      gain.gain.setTargetAtTime(0, now, CUT);
      source.stop(now + CUT * SETTLED);
    }
  };
  const silence = () => {
    const now = clock();

    for (const voice of [...voices]) {
      drop(voice, now);
    }
  };
  const strike = (out: Output, note: SoundingNote) => {
    const sample = nearest(loaded, note.midi);
    const source = new AudioBufferSourceNode(out.context, {
      buffer: sample.buffer,
      playbackRate: 2 ** ((note.midi - sample.midi) / OCTAVE),
    });
    const gain = new GainNode(out.context, { gain: VOICE_GAIN });
    const voice: Voice = {
      note,
      source,
      gain,
      when: Math.max(out.context.currentTime, whenOf(note.on)),
    };

    source.connect(gain).connect(busOf(out, note.staff));
    source.onended = () => {
      voices.delete(voice);
      gain.disconnect();
    };
    source.start(voice.when);
    release(voice);
    voices.add(voice);
  };
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    silence();
  };
  const fill = () => {
    const position = positionNow();

    if (!output || state.paused) {
      return;
    }

    if (position >= duration) {
      state.position = duration;
      state.paused = true;
      state.ended = true;
      stop();
      announce('pause');
      announce('ended');

      return;
    }

    while (
      loaded.length &&
      state.next < notes.length &&
      notes[state.next].on < position + AHEAD * state.rate
    ) {
      strike(output, notes[state.next]);
      state.next += 1;
    }
  };
  const start = (position: number, next: number) => {
    anchor = { at: clock(), position };
    state.next = next;
  };
  const seek = (t: number) => {
    state.position = Math.min(duration, Math.max(0, t));
    state.ended = false;

    if (!state.paused) {
      silence();
      start(state.position, firstFrom(state.position, false));
      fill();
    }

    announce('seeking');
  };
  const pace = (rate: number) => {
    const position = positionNow();
    const now = clock();

    state.rate = rate;

    if (!state.paused) {
      start(position, firstFrom(position, true));

      for (const voice of [...voices]) {
        if (voice.when > now) {
          drop(voice, now);
        } else if (voice.note.off > position) {
          voice.gain.gain.cancelScheduledValues(now);
          release(voice);
        }
      }

      fill();
    }
  };

  loadBank().then(
    (bankSamples) => {
      loaded = bankSamples;
      announce('loadedmetadata');
    },
    (cause: unknown) => {
      state.error = cause instanceof Error ? cause : new Error(String(cause));
      announce('error');
    },
  );

  return {
    duration,
    get currentTime() {
      return positionNow();
    },
    set currentTime(t) {
      seek(t);
    },
    get playbackRate() {
      return state.rate;
    },
    set playbackRate(rate) {
      if (rate !== state.rate) {
        pace(rate);
      }
    },
    get muted() {
      return state.muted;
    },
    set muted(isMuted) {
      state.muted = isMuted;
      output?.master.gain.setTargetAtTime(
        isMuted ? 0 : MASTER_GAIN,
        clock(),
        SMOOTH,
      );
    },
    get paused() {
      return state.paused;
    },
    get ended() {
      return state.ended;
    },
    get readyState() {
      return loaded.length ? READY : 0;
    },
    get error() {
      return state.error;
    },
    play: async () => {
      if (state.paused && !state.closed) {
        wake();
        state.position = state.position >= duration ? 0 : state.position;
        state.paused = false;
        state.ended = false;
        start(state.position, firstFrom(state.position - GRACE, false));
        timer = setInterval(fill, FILL_EVERY);
        fill();
        announce('play');
      }

      return Promise.resolve();
    },
    pause: () => {
      if (!state.paused) {
        state.position = positionNow();
        state.paused = true;
        stop();
        announce('pause');
      }
    },
    addEventListener: (type, listener, options) => {
      target.addEventListener(type, listener, options);
    },
    hush: (staff, isQuiet) => {
      if (isQuiet) {
        quiet.add(staff);
      } else {
        quiet.delete(staff);
      }

      output?.buses
        .get(staff)
        ?.gain.setTargetAtTime(isQuiet ? 0 : 1, clock(), SMOOTH);
    },
    close: () => {
      state.paused = true;
      state.closed = true;
      stop();
      void output?.context.close();
      output = null;
    },
  };
}
