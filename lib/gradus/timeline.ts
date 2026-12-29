import type { Piece, PieceBeat, PieceMeasure } from '@/lib/gradus/model';

export interface TimelineEvent {
  t: number;
  measure: number;
  column: number;
}

export interface Loop {
  on: boolean;
  start: number;
  end: number;
}

export interface Band {
  left: string;
  width: string;
  top: string;
  height: string;
}

export interface LoopBand {
  measure: number;
  band: Band;
  opens: boolean;
  closes: boolean;
}

export interface SoundingNote {
  on: number;
  off: number;
  midi: number;
  staff: number;
}

export interface Timeline {
  events: TimelineEvent[];
  index: number[][];
  beats: PieceBeat[];
  notes: SoundingNote[];
  end: number;
}

export const TOLERANCE = 0.005;
export const RIGHT_HAND = 0;
export const LEFT_HAND = 1;

const HALF = 2;
const HANDS = 2;
const LIT_SPLIT = ':';
const PERCENT = 100;
const PAD_TOP = 4.2;
const PAD_BOTTOM = 3.2;
const LOOP_LEAD = 0.06;
const LOOP_TAIL = 0.04;
const ROW_LEAD = 1.5;
const MARK_WIDTH = 1.5;
const OCTAVE = 12;
const PIANO_LOW = 21;
const PIANO_HIGH = 108;

function countUpTo<T extends { t: number }>(items: T[], t: number) {
  let low = 0;
  let high = items.length;

  while (low < high) {
    const middle = Math.floor((low + high) / HALF);

    if (items[middle].t <= t + TOLERANCE) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return low;
}

function startsRow({ measures }: Piece, measure: number) {
  return measure === 0 || measures[measure - 1].y0 !== measures[measure].y0;
}

export function buildTimeline(piece: Piece): Timeline {
  const events = piece.measures
    .flatMap((measure, index) =>
      measure.t.map((t, column): TimelineEvent => ({
        t: t + piece.attack,
        measure: index,
        column,
      })),
    )
    .sort((a, b) => a.t - b.t);
  const index = piece.measures.map((measure) => measure.t.map(() => 0));

  events.forEach((event, at) => {
    index[event.measure][event.column] = at;
  });

  return {
    events,
    index,
    beats: piece.beats.map((beat) => ({ ...beat, t: beat.t + piece.attack })),
    notes: piece.notes
      .map(([on, off, midi, staff = RIGHT_HAND]) => ({
        on: on + piece.attack,
        off: off + piece.attack,
        midi,
        staff,
      }))
      .sort((a, b) => a.on - b.on),
    end: piece.end + piece.attack,
  };
}

export function eventAt({ events }: Timeline, t: number) {
  return Math.max(0, countUpTo(events, t) - 1);
}

export function countBeats({ beats }: Timeline, t: number) {
  return countUpTo(beats, t);
}

function isStrongBeat(beats: PieceBeat[], index: number) {
  const first = beats.findIndex((beat) => beat.strong);
  const bar = beats.findIndex((beat, at) => at > first && beat.strong) - first;

  return index >= 0
    ? beats[index].strong
    : first >= 0 && bar > 0 && (((index - first) % bar) + bar) % bar === 0;
}

export function countIn(
  { beats }: Timeline,
  t: number,
  count: number,
): PieceBeat[] {
  const next = beats.findIndex((beat) => beat.t >= t - TOLERANCE);
  const from = Math.max(0, Math.min(next, beats.length - 1 - count));
  const to = Math.min(beats.length - 1, from + count);

  if (next < 0 || to <= from) {
    return [];
  }

  const length = (beats[to].t - beats[from].t) / (to - from);

  return Array.from({ length: count + 1 }, (_, index) => ({
    t: beats[next].t - (count - index) * length,
    strong: isStrongBeat(beats, next - count + index),
  }));
}

export function loopRange({ events, end }: Timeline, loop: Loop) {
  const next = loop.end + 1 < events.length ? events[loop.end + 1].t : end;

  return { start: events[loop.start].t - LOOP_LEAD, end: next - LOOP_TAIL };
}

export function hasHands({ notes }: Piece) {
  const staves = new Set(notes.map(([, , , staff]) => staff));

  return (
    staves.size === HANDS && staves.has(RIGHT_HAND) && staves.has(LEFT_HAND)
  );
}

export function litAt({ notes }: Timeline, t: number) {
  return notes
    .filter((note) => note.on <= t + TOLERANCE && t + TOLERANCE < note.off)
    .sort((a, b) => a.midi - b.midi || a.staff - b.staff)
    .map((note) => `${note.midi}${LIT_SPLIT}${note.staff}`);
}

export function readLit(lit: string, silent: number[]) {
  const pressed = new Map<number, boolean>();

  for (const key of lit ? lit.split(',') : []) {
    const [midi, staff] = key.split(LIT_SPLIT).map(Number);

    pressed.set(midi, (pressed.get(midi) ?? true) && silent.includes(staff));
  }

  return pressed;
}

export function cursorX(
  piece: Piece,
  { events, end }: Timeline,
  index: number,
  t: number,
) {
  const event = events[index];
  const measure = piece.measures[event.measure];
  const next = index + 1 < events.length ? events[index + 1] : null;
  const from = measure.x[event.column];
  const follower = next ? piece.measures[next.measure] : null;
  const to =
    next && follower?.y0 === measure.y0 ? follower.x[next.column] : measure.x1;
  const span = (next ? next.t : end) - event.t;
  const progress = span > 0 ? (t - event.t) / span : 0;

  return from + (to - from) * Math.min(1, Math.max(0, progress));
}

export function rowPads({ space }: Piece) {
  return { top: space * PAD_TOP, bottom: space * PAD_BOTTOM };
}

export function bandOf(
  piece: Piece,
  measure: PieceMeasure,
  x0: number,
  x1: number,
): Band {
  const pads = rowPads(piece);
  const share = (value: number, total: number) =>
    `${(value / total) * PERCENT}%`;

  return {
    left: share(x0, piece.width),
    width: share(x1 - x0, piece.width),
    top: share(measure.y0 - pads.top, piece.height),
    height: share(
      measure.y1 - measure.y0 + pads.top + pads.bottom,
      piece.height,
    ),
  };
}

export function markBand(piece: Piece, { events }: Timeline, index: number) {
  const { measure, column } = events[index];
  const target = piece.measures[measure];
  const half = (piece.noteWidth * MARK_WIDTH) / HALF;

  return bandOf(
    piece,
    target,
    target.x[column] - half,
    target.x[column] + half,
  );
}

export function nearestColumn({ x }: PieceMeasure, at: number) {
  const distances = x.map((column) => Math.abs(column - at));

  return distances.indexOf(Math.min(...distances));
}

export function loopBands(
  piece: Piece,
  { events }: Timeline,
  loop: Loop,
): LoopBand[] {
  const [first, last] = [events[loop.start], events[loop.end]];

  return piece.measures.flatMap((measure, index): LoopBand[] => {
    const opens = index === first.measure;
    const closes = index === last.measure;
    const from = opens ? first.column : 0;
    const to = closes ? last.column : measure.x.length - 1;
    const rowStart = startsRow(piece, index)
      ? measure.x[0] - piece.noteWidth * ROW_LEAD
      : measure.x0;
    const left =
      from > 0 ? (measure.x[from - 1] + measure.x[from]) / HALF : rowStart;
    const right =
      to < measure.x.length - 1
        ? (measure.x[to] + measure.x[to + 1]) / HALF
        : measure.x1;

    return index < first.measure || index > last.measure
      ? []
      : [
          {
            measure: index,
            band: bandOf(piece, measure, left, right),
            opens,
            closes,
          },
        ];
  });
}

export function keyRange({ notes }: Timeline, wide: boolean): [number, number] {
  const pitches = notes.map((note) => note.midi);

  return wide || !pitches.length
    ? [PIANO_LOW, PIANO_HIGH]
    : [
        Math.floor(Math.min(...pitches) / OCTAVE) * OCTAVE,
        Math.ceil((Math.max(...pitches) + 1) / OCTAVE) * OCTAVE,
      ];
}
