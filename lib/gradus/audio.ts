import { ScoreError } from '@/lib/gradus/model';

import type { Recording, ScoreNotes, Timing } from '@/lib/gradus/model';

export interface AlignEvent {
  measure: number;
  position: number;
  struck: number[];
}

export interface Alignment extends Timing {
  times: number[];
  matched: boolean[];
}

export interface Features {
  frameTime: number;
  rises: Map<number, Float32Array>;
  attacks: Map<number, Float32Array>;
  start: number;
  end: number;
}

interface Candidate {
  frame: number;
  value: number;
  score: number;
  tempo: number;
  fromEvent: number;
  fromCandidate: number;
}

interface Anchor {
  position: number;
  time: number;
}

type Tick = () => Promise<void>;

export const ANALYSIS_RATE = 22050;

const FRAME_SIZE = 2048;
const FRAME_HOP = 256;
const FLUX_LAG = 2;
const COMPRESSION = 1000;
const CONCERT_A = 440;
const CONCERT_A_NOTE = 69;
const OCTAVE = 12;
const HARMONIC_WEIGHTS = [1, 0.7, 0.5, 0.35, 0.25, 0.2];
const TOP_FREQUENCY = 5000;
const SILENCE = 0.01;
const RISE_NEAR = 2;
const RISE_FAR = 7;
const PEAK_FLOOR = 0.04;
const PEAK_SPACING = 3;
const SHARED_WEIGHT = 0.3;
const NEIGHBOURS = 2;
const TEMPO_WEIGHT = 1;
const TEMPO_CAP = 1.5;
const TEMPO_MEMORY = 0.5;
const SLOWEST = 12;
const FASTEST = 0.04;
const SKIP_COST = 0.3;
const MAX_SKIP = 4;
const REFINE_EARLY = 6;
const REFINE_LATE = 18;
const REFINE_GUARD = 3;
const MIN_STEP = 0.01;
const TICK_EVERY = 400;
const TICK_EVENTS = 20;
const HALF = 2;
const QUARTER = 4;
const TWO_PI = 2 * Math.PI;
const MILLISECONDS = 1000;

function hann(size: number) {
  return Float32Array.from(
    { length: size },
    (_, index) => (1 - Math.cos((TWO_PI * index) / size)) / HALF,
  );
}

function makeTransform(size: number) {
  const reversed = new Uint32Array(size);
  const cos = new Float32Array(size / HALF);
  const sin = new Float32Array(size / HALF);
  const real = new Float32Array(size);
  const imaginary = new Float32Array(size);

  for (let index = 1; index < size; index++) {
    reversed[index] =
      Math.floor(reversed[Math.floor(index / HALF)] / HALF) +
      (index % HALF) * (size / HALF);
  }

  for (let index = 0; index < size / HALF; index++) {
    cos[index] = Math.cos((TWO_PI * index) / size);
    sin[index] = Math.sin((TWO_PI * index) / size);
  }

  return (frame: Float32Array, magnitudes: Float32Array) => {
    for (let index = 0; index < size; index++) {
      real[reversed[index]] = frame[index];
      imaginary[index] = 0;
    }

    for (let span = HALF; span <= size; span *= HALF) {
      const step = size / span;

      for (let start = 0; start < size; start += span) {
        for (let offset = 0; offset < span / HALF; offset++) {
          const low = start + offset;
          const high = low + span / HALF;
          const re =
            real[high] * cos[offset * step] +
            imaginary[high] * sin[offset * step];
          const im =
            imaginary[high] * cos[offset * step] -
            real[high] * sin[offset * step];

          real[high] = real[low] - re;
          imaginary[high] = imaginary[low] - im;
          real[low] += re;
          imaginary[low] += im;
        }
      }
    }

    for (let index = 0; index < magnitudes.length; index++) {
      magnitudes[index] =
        Math.hypot(real[index], imaginary[index]) / (size / QUARTER);
    }
  };
}

function prepare({ channels, sampleRate }: Recording): Recording {
  const factor = Math.max(1, Math.round(sampleRate / ANALYSIS_RATE));
  const reduced = channels.map((samples) => {
    const mixed = new Float32Array(Math.floor(samples.length / factor));

    for (let index = 0; index < mixed.length; index++) {
      let sum = 0;

      for (let k = 0; k < factor; k++) {
        sum += samples[index * factor + k];
      }

      mixed[index] = sum / factor;
    }

    return mixed;
  });
  const peak = reduced.reduce(
    (best, samples) =>
      samples.reduce((top, value) => Math.max(top, Math.abs(value)), best),
    0,
  );

  if (!peak) {
    throw new ScoreError('The recording is silent.');
  }

  return {
    channels: reduced.map((samples) => samples.map((value) => value / peak)),
    sampleRate: sampleRate / factor,
  };
}

function binsOf(note: number, rate: number) {
  const frequency = CONCERT_A * HALF ** ((note - CONCERT_A_NOTE) / OCTAVE);

  return HARMONIC_WEIGHTS.map((weight, index) => ({
    bin: (frequency * (index + 1) * FRAME_SIZE) / rate,
    weight,
    frequency: frequency * (index + 1),
  })).filter((harmonic) => harmonic.frequency < TOP_FREQUENCY);
}

function normalised(track: Float32Array) {
  const peak = track.reduce((best, value) => Math.max(best, value), 0) || 1;

  return track.map((value) => value / peak);
}

function riseOf(track: Float32Array) {
  const sums = new Float64Array(track.length + 1);
  const span = RISE_FAR - RISE_NEAR + 1;

  track.forEach((value, index) => {
    sums[index + 1] = sums[index] + value;
  });

  return track.map((_, index) => {
    const from = index - RISE_FAR;
    const to = index + RISE_FAR + 1;

    if (from < 0 || to > track.length) {
      return 0;
    }

    const before = sums[index - RISE_NEAR + 1] - sums[from];
    const after = sums[to] - sums[index + RISE_NEAR];

    return Math.max(0, (after - before) / span);
  });
}

function makeSpectrum(channels: Float32Array[]) {
  const transform = makeTransform(FRAME_SIZE);
  const window = hann(FRAME_SIZE);
  const frame = new Float32Array(FRAME_SIZE);
  const partial = new Float32Array(FRAME_SIZE / HALF + 1);

  return (start: number, magnitudes: Float32Array) => {
    let energy = 0;

    magnitudes.fill(0);

    for (const samples of channels) {
      for (let k = 0; k < FRAME_SIZE; k++) {
        const at = start + k;
        const sample = at >= 0 && at < samples.length ? samples[at] : 0;

        frame[k] = sample * window[k];
        energy += frame[k] ** HALF;
      }

      transform(frame, partial);

      for (let k = 0; k < partial.length; k++) {
        magnitudes[k] += partial[k] ** HALF / channels.length;
      }
    }

    for (let k = 0; k < magnitudes.length; k++) {
      magnitudes[k] = Math.sqrt(magnitudes[k]);
    }

    return Math.sqrt(energy / channels.length);
  };
}

export async function analyse(
  recording: Recording,
  notes: number[],
  tick: Tick,
): Promise<Features> {
  const { channels, sampleRate } = prepare(recording);
  const count = Math.floor(channels[0].length / FRAME_HOP);
  const spectrum = makeSpectrum(channels);
  const magnitudes = new Float32Array(FRAME_SIZE / HALF + 1);
  const loudness = new Float32Array(count);
  const levels = new Map(notes.map((note) => [note, new Float32Array(count)]));
  const bins = new Map(notes.map((note) => [note, binsOf(note, sampleRate)]));

  for (let index = 0; index < count; index++) {
    loudness[index] = spectrum(
      index * FRAME_HOP - FRAME_SIZE / HALF,
      magnitudes,
    );

    for (const [note, track] of levels) {
      let sum = 0;

      for (const { bin, weight } of bins.get(note) ?? []) {
        const low = Math.floor(bin);
        const share = bin - low;

        sum +=
          weight *
          Math.log1p(
            COMPRESSION *
              ((1 - share) * magnitudes[low] + share * magnitudes[low + 1]),
          );
      }

      track[index] = sum;
    }

    if (index % TICK_EVERY === 0) {
      await tick();
    }
  }

  const rises = new Map<number, Float32Array>();
  const attacks = new Map<number, Float32Array>();

  for (const [note, track] of levels) {
    rises.set(note, normalised(riseOf(track)));
    attacks.set(
      note,
      normalised(
        track.map((value, index) =>
          Math.max(0, value - track[Math.max(0, index - FLUX_LAG)]),
        ),
      ),
    );
  }

  const loudest = loudness.reduce((best, value) => Math.max(best, value), 0);
  const isAudible = (index: number) => loudness[index] >= SILENCE * loudest;
  let first = 0;
  let last = count - 1;

  while (first < last && !isAudible(first)) {
    first += 1;
  }

  while (last > first && !isAudible(last)) {
    last -= 1;
  }

  return {
    frameTime: FRAME_HOP / sampleRate,
    rises,
    attacks,
    start: first,
    end: last + 1,
  };
}

export function evidenceOf(
  features: Features,
  events: AlignEvent[],
  index: number,
) {
  const { struck } = events[index];
  const nearby = events
    .slice(Math.max(0, index - NEIGHBOURS), index + NEIGHBOURS + 1)
    .filter((event) => event !== events[index])
    .flatMap((event) => event.struck);
  const weights = struck.map((note) =>
    nearby.includes(note) ? SHARED_WEIGHT : 1,
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const tracks = struck.map(
    (note) => features.rises.get(note) ?? new Float32Array(0),
  );
  const length = Math.max(0, ...tracks.map((track) => track.length));
  const evidence = new Float32Array(length);

  tracks.forEach((track, order) => {
    for (let at = 0; at < track.length; at++) {
      evidence[at] += (track[at] * weights[order]) / total;
    }
  });

  return evidence;
}

function peaksOf(evidence: Float32Array): Candidate[] {
  const peaks: Candidate[] = [];

  for (let index = 1; index + 1 < evidence.length; index++) {
    const value = evidence[index];
    const isPeak =
      value >= PEAK_FLOOR &&
      value > evidence[index - 1] &&
      value >= evidence[index + 1];
    const last = peaks[peaks.length - 1] as Candidate | undefined;

    if (isPeak && last && index - last.frame < PEAK_SPACING) {
      if (value > last.value) {
        last.frame = index;
        last.value = value;
      }
    } else if (isPeak) {
      peaks.push({
        frame: index,
        value,
        score: -Infinity,
        tempo: 0,
        fromEvent: -1,
        fromCandidate: -1,
      });
    }
  }

  return peaks;
}

function peakIn(track: Float32Array, from: number, to: number) {
  const first = Math.max(1, from);
  let best = first;

  for (let at = first; at <= Math.min(track.length - HALF, to); at++) {
    if (track[at] > track[best]) {
      best = at;
    }
  }

  const [before, peak, after] = [track[best - 1], track[best], track[best + 1]];
  const curve = before - HALF * peak + after;

  return best + (curve < 0 ? (before - after) / (HALF * curve) : 0);
}

export function eventsOf(score: ScoreNotes): AlignEvent[] {
  const events: AlignEvent[] = [];
  let origin = 0;

  score.measures.forEach((measure, n) => {
    measure.positions.forEach((position, column) => {
      events.push({
        measure: n,
        position: origin + position,
        struck: [
          ...new Set(
            measure.notes
              .filter((note) => note.column === column)
              .map((note) => note.midi),
          ),
        ],
      });
    });
    origin += measure.length;
  });

  return events;
}

function link(
  events: AlignEvent[],
  candidates: Candidate[][],
  index: number,
  usual: number,
) {
  for (const candidate of candidates[index]) {
    candidate.score = candidate.value - SKIP_COST * index;
    candidate.tempo = usual;

    for (let skip = 0; skip <= Math.min(MAX_SKIP, index - 1); skip++) {
      const from = index - 1 - skip;
      const span = events[index].position - events[from].position;

      candidates[from].forEach((previous, order) => {
        const pace = (candidate.frame - previous.frame) / span;

        if (pace > FASTEST * usual && pace < SLOWEST * usual) {
          const change = Math.abs(Math.log(pace / previous.tempo));
          const score =
            previous.score +
            candidate.value -
            SKIP_COST * skip -
            TEMPO_WEIGHT * Math.min(TEMPO_CAP, change);

          if (score > candidate.score) {
            candidate.score = score;
            candidate.tempo =
              previous.tempo ** TEMPO_MEMORY * pace ** (1 - TEMPO_MEMORY);
            candidate.fromEvent = from;
            candidate.fromCandidate = order;
          }
        }
      });
    }
  }
}

function lastOf(events: AlignEvent[], candidates: Candidate[][]) {
  let best: { index: number; candidate: Candidate; score: number } | null =
    null;

  for (let skip = 0; skip <= Math.min(MAX_SKIP, events.length - 1); skip++) {
    const index = events.length - 1 - skip;

    for (const candidate of candidates[index]) {
      const score = candidate.score - SKIP_COST * skip;

      if (!best || score > best.score) {
        best = { index, candidate, score };
      }
    }
  }

  return best;
}

function timesOf(events: AlignEvent[], anchors: Anchor[]) {
  const paceOf = (a: Anchor, b: Anchor) =>
    (b.time - a.time) / (b.position - a.position);
  const [first] = anchors;

  return events.map((event) => {
    const after = anchors.findIndex(
      (anchor) => anchor.position >= event.position,
    );

    if (after === 0) {
      return (
        first.time -
        (first.position - event.position) * paceOf(first, anchors[1])
      );
    }

    const [from, to] = [anchors[after - 1], anchors[after]];

    return from.time + (event.position - from.position) * paceOf(from, to);
  });
}

export async function alignRecording(
  recording: Recording,
  events: AlignEvent[],
  length: number,
  tick: Tick = async () => Promise.resolve(),
): Promise<Alignment> {
  const notes = [...new Set(events.flatMap((event) => event.struck))];
  const features = await analyse(recording, notes, tick);
  const usual = (features.end - features.start) / length;
  const candidates = events.map((event, index) =>
    event.struck.length ? peaksOf(evidenceOf(features, events, index)) : [],
  );

  for (let index = 0; index < events.length; index++) {
    link(events, candidates, index, usual);

    if (index % TICK_EVENTS === 0) {
      await tick();
    }
  }

  const frames = new Array<number | null>(events.length).fill(null);
  let step = lastOf(events, candidates);
  let following = Infinity;

  while (step) {
    const { index, candidate } = step;
    const attack =
      features.attacks.get(Math.max(...events[index].struck)) ??
      new Float32Array(0);

    frames[index] =
      peakIn(
        attack,
        candidate.frame - REFINE_EARLY,
        Math.min(candidate.frame + REFINE_LATE, following - REFINE_GUARD),
      ) -
      FLUX_LAG / HALF;
    following = candidate.frame - REFINE_EARLY;
    step =
      candidate.fromEvent >= 0
        ? {
            index: candidate.fromEvent,
            candidate: candidates[candidate.fromEvent][candidate.fromCandidate],
            score: 0,
          }
        : null;
  }

  const anchors = events.flatMap((event, index): Anchor[] => {
    const frame = frames[index];

    return frame === null
      ? []
      : [{ position: event.position, time: frame * features.frameTime }];
  });

  const finish = features.end * features.frameTime;

  if (anchors.length < HALF) {
    throw new ScoreError('The recording does not match this score.');
  }

  anchors.push({
    position: Math.max(length, anchors[anchors.length - 1].position + 1),
    time: Math.max(finish, anchors[anchors.length - 1].time + MIN_STEP),
  });

  const times = timesOf(events, anchors);
  const onsets: number[][] = [];

  times[0] = Math.max(0, times[0]);

  for (let index = 1; index < times.length; index++) {
    times[index] = Math.max(times[index], times[index - 1] + MIN_STEP);
  }

  const rounded = times.map(
    (time) => Math.round(time * MILLISECONDS) / MILLISECONDS,
  );

  events.forEach((event, index) => {
    onsets[event.measure] = [...(onsets[event.measure] ?? []), rounded[index]];
  });

  return {
    times: rounded,
    matched: frames.map((frame) => frame !== null),
    onsets,
    end: Math.max(finish, rounded[rounded.length - 1] + MIN_STEP),
  };
}
