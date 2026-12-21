import {
  SPACE,
  UNIT,
  isFlat,
  isHead,
  isPedal,
  isUpright,
  zoneOf,
} from '@/lib/music/layout';
import { ScoreError } from '@/lib/music/model';

import type {
  Glyph,
  Layout,
  Measure,
  MeasureNotes,
  Meter,
  PieceBeat,
  PieceNote,
  ScoreNote,
  ScoreNotes,
  ScoreSource,
  Shape,
  StaffSystem,
} from '@/lib/music/model';

interface Marks {
  glyphs: Glyph[];
  heads: Glyph[];
  stems: Shape[];
  beams: Shape[];
  ledgers: Shape[];
}

interface Accidental {
  n: number;
  staff: number;
  step: number;
  x: number;
  alter: number;
}

interface Item {
  x: number;
  length: number | null;
  column: number | null;
}

const WHOLE_HEAD = 0xe0a2;
const HALF_HEAD = 0xe0a3;
const DOT = 0xe1e7;
const G_CLEF = 0xe050;
const F_CLEF = 0xe062;
const BAR_REST = 0xe4e3;
const COMMON_TIME = 0xe08a;
const CUT_TIME = 0xe08b;
const DIGIT_ZERO = 0xe080;
const DIGIT_NINE = 0xe089;
const ALTERS = new Map([
  [0xe260, -1],
  [0xe261, 0],
  [0xe262, 1],
  [0xe263, 2],
  [0xe264, -2],
]);
const FLAGS = new Map([
  [0xe240, 1],
  [0xe241, 1],
  [0xe242, 2],
  [0xe243, 2],
  [0xe244, 3],
  [0xe245, 3],
]);
const RESTS = new Map<number, number | null>([
  [BAR_REST, null],
  [0xe4e4, 4],
  [0xe4e5, 2],
  [0xe4e6, 1],
  [0xe4e7, 0.5],
  [0xe4e8, 0.25],
]);
const TOP_LINE = new Map([
  [G_CLEF, 38],
  [F_CLEF, 26],
]);
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const STEPS = 7;
const OCTAVE = 12;
const STAFF_LINES = 5;
const WHOLE = 8;
const QUARTER = 2;
const DOTTED = 1.5;
const COMPOUND = 3;
const COMPOUND_DENOMINATOR = 8;
const HALF = 2;
const TENTHS = 10;
const STAFF_REACH = 0.75;
const LEDGER_LENGTH = 400 * UNIT;
const LEDGER_GRID = 0.15;
const LEDGER_PAD = 5 * UNIT;
const LEDGER_MATCH = 8 * UNIT;
const BOUNDARY = 30 * UNIT;
const PREFIX = 30 * UNIT;
const ACCIDENTAL_REACH = 330 * UNIT;
const ACCIDENTAL_ROW = 10 * UNIT;
const STEM_REACH = 15 * UNIT;
const STEM_PAD = 25 * UNIT;
const FLAG_REACH = 25 * UNIT;
const FLAG_ROW = 40 * UNIT;
const BEAM_PAD = 8 * UNIT;
const BEAM_CORNERS = 4;
const DOT_REACH = 200 * UNIT;
const DOT_ROW = SPACE / HALF + 8 * UNIT;
const COLUMN_REACH = 130 * UNIT;
const MILLISECONDS = 1000;

function fail(measure: number, reason: string): never {
  throw new ScoreError(
    `Measure ${measure + 1} from the start could not be read: ${reason}.`,
  );
}

function isBeam(shape: Shape) {
  const points = shape.segments.flatMap((segment) => segment.points);
  const [first] = points;
  const last = points[points.length - 1];
  const isClosed =
    points.length > BEAM_CORNERS &&
    first[0] === last[0] &&
    first[1] === last[1];

  return (
    shape.stroke === null &&
    shape.segments.every(({ op }) => op !== 'C') &&
    points.length - Number(isClosed) === BEAM_CORNERS
  );
}

function collect(source: ScoreSource, layout: Layout, system: StaffSystem) {
  const page = source.pages[system.page];
  const inZone = (y: number) => zoneOf(layout, system.page, y) === system;
  const glyphs = page.glyphs.filter(
    (glyph) => glyph.font === layout.musicFont && inZone(glyph.y),
  );
  const bounds = [
    system.measures[0].x0,
    ...system.measures.map((measure) => measure.x1),
  ];
  const marks: Marks = {
    glyphs,
    heads: glyphs.filter((glyph) => isHead(layout, glyph)),
    stems: [],
    beams: [],
    ledgers: [],
  };

  for (const shape of page.shapes) {
    if (inZone((shape.top + shape.bottom) / HALF)) {
      const onGrid = [system.y0, system.lines[STAFF_LINES]].some((top) => {
        const offset = (shape.top - top) / SPACE;

        return Math.abs(offset - Math.round(offset)) < LEDGER_GRID;
      });
      const atBoundary = bounds.some(
        (x) => Math.abs(shape.left - x) < BOUNDARY,
      );

      if (isUpright(shape) && !atBoundary && !isPedal(layout, system, shape)) {
        marks.stems.push(shape);
      } else if (
        isFlat(shape) &&
        onGrid &&
        shape.right - shape.left < LEDGER_LENGTH &&
        !system.lines.includes(shape.top)
      ) {
        marks.ledgers.push(shape);
      } else if (isBeam(shape)) {
        marks.beams.push(shape);
      }
    }
  }

  return marks;
}

function staffOf(system: StaffSystem, marks: Marks, head: Glyph) {
  const upperBottom = system.lines[STAFF_LINES - 1];
  const lowerTop = system.lines[STAFF_LINES];
  const centre = head.x + head.advance / HALF;

  if (head.y <= upperBottom + STAFF_REACH * SPACE) {
    return 0;
  }

  if (head.y >= lowerTop - STAFF_REACH * SPACE) {
    return 1;
  }

  const near = marks.ledgers
    .filter(
      (ledger) =>
        ledger.left - LEDGER_PAD <= centre &&
        centre <= ledger.right + LEDGER_PAD,
    )
    .map((ledger) => ledger.top);
  const chain = (start: number, step: number) => {
    let count = 0;
    const next = () => start + (count + 1) * step;

    while (near.some((y) => Math.abs(y - next()) < LEDGER_MATCH)) {
      count += 1;
    }

    return count;
  };
  const fromUpper =
    upperBottom + (chain(upperBottom, SPACE) + STAFF_REACH) * SPACE >= head.y;
  const fromLower =
    lowerTop - (chain(lowerTop, -SPACE) + STAFF_REACH) * SPACE <= head.y;

  if (fromUpper === fromLower) {
    return head.y - upperBottom < lowerTop - head.y ? 0 : 1;
  }

  return fromUpper ? 0 : 1;
}

function beamCount(marks: Marks, head: Glyph) {
  const stem = marks.stems.find(
    (shape) =>
      Math.min(
        Math.abs(shape.left - head.x),
        Math.abs(shape.left - head.x - head.advance),
      ) < STEM_REACH &&
      shape.top - STEM_PAD <= head.y &&
      head.y <= shape.bottom + STEM_PAD,
  );

  if (!stem) {
    return 0;
  }

  const flags = marks.glyphs
    .filter(
      (glyph) =>
        FLAGS.has(glyph.code) &&
        Math.abs(glyph.x - stem.left) < FLAG_REACH &&
        Math.min(
          Math.abs(glyph.y - stem.top),
          Math.abs(glyph.y - stem.bottom),
        ) < FLAG_ROW,
    )
    .map((glyph) => FLAGS.get(glyph.code) ?? 0);
  const covering = marks.beams.filter(
    (beam) =>
      beam.left - BEAM_PAD <= stem.left && stem.left <= beam.right + BEAM_PAD,
  );
  const isBeamed = covering.some((beam) =>
    [stem.top, stem.bottom].some(
      (end) => beam.top - BEAM_PAD <= end && end <= beam.bottom + BEAM_PAD,
    ),
  );
  const crossing = covering.filter(
    (beam) =>
      beam.bottom >= stem.top - BEAM_PAD && beam.top <= stem.bottom + BEAM_PAD,
  );

  return Math.max(0, ...flags, isBeamed ? Math.max(1, crossing.length) : 0);
}

function readMeter(system: StaffSystem, marks: Marks): Meter | null {
  const middle = system.lines[HALF];
  const signs = marks.glyphs.filter(
    (glyph) =>
      glyph.x < system.body - PREFIX && glyph.y < system.lines[STAFF_LINES],
  );
  const value = (above: boolean) =>
    Number(
      signs
        .filter(
          (glyph) =>
            glyph.code >= DIGIT_ZERO &&
            glyph.code <= DIGIT_NINE &&
            glyph.y < middle + 1 === above,
        )
        .sort((a, b) => a.x - b.x)
        .map((glyph) => glyph.code - DIGIT_ZERO)
        .join(''),
    );
  const [count, unit] = [value(true), value(false)];

  if (signs.some((glyph) => glyph.code === COMMON_TIME)) {
    return { barLength: WHOLE, beatLength: QUARTER };
  }

  if (signs.some((glyph) => glyph.code === CUT_TIME)) {
    return { barLength: WHOLE, beatLength: WHOLE / HALF };
  }

  if (!count || !unit) {
    return null;
  }

  const isCompound =
    unit === COMPOUND_DENOMINATOR && count > COMPOUND && count % COMPOUND === 0;

  return {
    barLength: (count * WHOLE) / unit,
    beatLength: isCompound ? COMPOUND : WHOLE / unit,
  };
}

interface Reader {
  system: StaffSystem;
  marks: Marks;
  staffAt: (y: number) => number;
  stepOf: (staff: number, y: number) => number;
  topLineAt: (staff: number, x: number) => number;
  measureAt: (x: number) => Measure;
}

function makeReader(system: StaffSystem, marks: Marks): Reader {
  const tops = [system.lines[0], system.lines[STAFF_LINES]];
  const middle =
    (system.lines[STAFF_LINES - 1] + system.lines[STAFF_LINES]) / HALF;
  const staffAt = (y: number) => (y > middle ? 1 : 0);
  const clefs: Glyph[][] = [[], []];

  for (const glyph of [...marks.glyphs].sort((a, b) => a.x - b.x)) {
    if (TOP_LINE.has(glyph.code)) {
      clefs[staffAt(glyph.y)].push(glyph);
    }
  }

  if (!clefs[0].length || !clefs[1].length) {
    fail(system.measures[0].n, 'a staff has no treble or bass clef');
  }

  return {
    system,
    marks,
    staffAt,
    stepOf: (staff, y) => Math.round((y - tops[staff]) / (SPACE / HALF)),
    topLineAt: (staff, x) => {
      const before = clefs[staff].filter((clef) => clef.x < x);
      const clef = before.length ? before[before.length - 1] : clefs[staff][0];

      return TOP_LINE.get(clef.code) ?? 0;
    },
    measureAt: (x) =>
      system.measures.find(
        (measure, index) => (index === 0 || measure.x0 <= x) && x < measure.x1,
      ) ?? system.measures[system.measures.length - 1],
  };
}

function readAlters(reader: Reader) {
  const { system, marks } = reader;
  const key = [new Map<number, number>(), new Map<number, number>()];
  const accidentals: Accidental[] = [];

  for (const glyph of marks.glyphs) {
    const alter = ALTERS.get(glyph.code);
    const [target] = marks.heads
      .filter(
        (head) =>
          head.x - glyph.x > 0 &&
          head.x - glyph.x < ACCIDENTAL_REACH &&
          Math.abs(head.y - glyph.y) < ACCIDENTAL_ROW,
      )
      .sort((a, b) => a.x - b.x) as (Glyph | undefined)[];

    if (typeof alter === 'number' && glyph.x < system.body - PREFIX) {
      const staff = reader.staffAt(glyph.y);
      const degree = reader.topLineAt(staff, 0) - reader.stepOf(staff, glyph.y);

      key[staff].set(((degree % STEPS) + STEPS) % STEPS, alter);
    } else if (typeof alter === 'number' && target) {
      const staff = staffOf(system, marks, target);

      accidentals.push({
        n: reader.measureAt(target.x + target.advance / HALF).n,
        staff,
        step: reader.stepOf(staff, glyph.y),
        x: glyph.x,
        alter,
      });
    }
  }

  return { key, accidentals };
}

function readDots(marks: Marks, rests: Glyph[]) {
  const dotted = new Set<Glyph>();

  for (const glyph of marks.glyphs) {
    const [owner] = [...marks.heads, ...rests]
      .filter((target) => {
        const gap = glyph.x - target.x - target.advance;

        return (
          gap > 0 && gap < DOT_REACH && Math.abs(glyph.y - target.y) <= DOT_ROW
        );
      })
      .sort((a, b) => b.x - a.x) as (Glyph | undefined)[];

    if (glyph.code === DOT && owner) {
      dotted.add(owner);
    }
  }

  return dotted;
}

function lengthOf(reader: Reader, head: Glyph, dotted: Set<Glyph>) {
  const scale = dotted.has(head) ? DOTTED : 1;

  if (head.code === WHOLE_HEAD) {
    return WHOLE * scale;
  }

  if (head.code === HALF_HEAD) {
    return (WHOLE / HALF) * scale;
  }

  return (QUARTER / HALF ** beamCount(reader.marks, head)) * scale;
}

function readItems(reader: Reader) {
  const { system, marks } = reader;
  const { key, accidentals } = readAlters(reader);
  const rests = marks.glyphs.filter((glyph) => RESTS.has(glyph.code));
  const dotted = readDots(marks, rests);
  const items = new Map<string, Item[]>();
  const notes = new Map<number, ScoreNote[]>();
  const itemsOf = (n: number, staff: number) => {
    const id = `${n}:${staff}`;
    const list = items.get(id) ?? [];

    items.set(id, list);

    return list;
  };

  for (const head of marks.heads) {
    const centre = head.x + head.advance / HALF;
    const measure = reader.measureAt(centre);
    const distances = measure.cols.map((x) => Math.abs(x - centre));
    const column = distances.indexOf(Math.min(...distances));

    if (distances[column] > COLUMN_REACH) {
      fail(measure.n, 'a note head is not aligned with the others');
    }

    const staff = staffOf(system, marks, head);
    const step = reader.stepOf(staff, head.y);
    const degree = reader.topLineAt(staff, head.x) - step;
    const pitchClass = ((degree % STEPS) + STEPS) % STEPS;
    const [marked] = accidentals
      .filter(
        (accidental) =>
          accidental.n === measure.n &&
          accidental.staff === staff &&
          accidental.step === step &&
          accidental.x < head.x,
      )
      .sort((a, b) => b.x - a.x) as (Accidental | undefined)[];
    const alter = marked?.alter ?? key[staff].get(pitchClass) ?? 0;
    const length = lengthOf(reader, head, dotted);
    const list = itemsOf(measure.n, staff);
    const slot = list.find((item) => item.column === column);

    if (slot) {
      slot.length = Math.min(slot.length ?? length, length);
    } else {
      list.push({ x: measure.cols[column], length, column });
    }

    notes.set(measure.n, [
      ...(notes.get(measure.n) ?? []),
      {
        column,
        staff,
        midi:
          OCTAVE * (Math.floor(degree / STEPS) + 1) +
          SEMITONES[pitchClass] +
          alter,
        length,
      },
    ]);
  }

  for (const rest of rests) {
    const length = RESTS.get(rest.code) ?? null;

    itemsOf(reader.measureAt(rest.x).n, reader.staffAt(rest.y)).push({
      x: rest.x,
      length: length === null ? null : length * (dotted.has(rest) ? DOTTED : 1),
      column: null,
    });
  }

  return { itemsOf, notes };
}

function readSystem(system: StaffSystem, marks: Marks) {
  const { itemsOf, notes } = readItems(makeReader(system, marks));

  return system.measures.map((measure): MeasureNotes => {
    const positions = new Map<number, number>();
    const totals = [0, 1].map((staff) => {
      let cursor: number | null = 0;

      for (const item of itemsOf(measure.n, staff).sort((a, b) => a.x - b.x)) {
        if (cursor !== null && item.column !== null) {
          const known: number = positions.get(item.column) ?? cursor;

          if (known !== cursor) {
            fail(measure.n, 'the two staves do not line up');
          }

          positions.set(item.column, cursor);
        }

        cursor =
          cursor === null || item.length === null ? null : cursor + item.length;
      }

      return cursor;
    });
    const own = notes.get(measure.n) ?? [];
    const lengths = totals.filter((total): total is number => total !== null);

    if (lengths.some((total) => total !== lengths[0])) {
      fail(measure.n, 'the two staves have different lengths');
    }

    if (own.length && positions.size !== measure.cols.length) {
      fail(measure.n, 'a note could not be placed in the rhythm');
    }

    return {
      length: lengths.length ? lengths[0] : 0,
      positions: own.length
        ? measure.cols.map((_, column) => positions.get(column) ?? 0)
        : [0],
      notes: own.sort(
        (a, b) => a.column - b.column || a.staff - b.staff || a.midi - b.midi,
      ),
    };
  });
}

export function readNotes(source: ScoreSource, layout: Layout): ScoreNotes {
  const measures: MeasureNotes[] = [];
  let meter: Meter | null = null;

  for (const system of layout.systems) {
    const marks = collect(source, layout, system);

    meter ??= readMeter(system, marks);
    measures.push(...readSystem(system, marks));
  }

  const counts = new Map<number, number>();

  for (const { length } of measures) {
    counts.set(length, (counts.get(length) ?? 0) + 1);
  }

  const [[common]] = [...counts].sort((a, b) => b[1] - a[1]);
  const resolved = meter ?? { barLength: common, beatLength: QUARTER };

  for (const measure of measures) {
    if (!measure.length) {
      measure.length = resolved.barLength;
    }
  }

  return { measures, meter: resolved };
}

function timeline(
  score: ScoreNotes,
  onsets: number[][],
  end: number,
  n: number,
) {
  const { positions, length } = score.measures[n];
  const after = n + 1 < onsets.length ? onsets[n + 1][0] : end;
  const known = positions.map((position, column): [number, number] => [
    position,
    onsets[n][column],
  ]);

  known.push([Math.max(length, positions[positions.length - 1] + 1), after]);

  return (position: number) => {
    const index = Math.max(
      1,
      known.findIndex(([at], k) => k > 0 && at >= position),
    );
    const [[p0, t0], [p1, t1]] = [known[index - 1], known[index]];
    const time = t0 + ((position - p0) * (t1 - t0)) / (p1 - p0);

    return Math.round(Math.min(time, after) * MILLISECONDS) / MILLISECONDS;
  };
}

export function soundingNotes(
  score: ScoreNotes,
  onsets: number[][],
  end: number,
): PieceNote[] {
  return score.measures.flatMap((measure, n) => {
    const timeAt = timeline(score, onsets, end, n);

    return measure.notes
      .map((note): PieceNote => [
        onsets[n][note.column],
        timeAt(
          Math.min(
            measure.positions[note.column] + note.length,
            measure.length,
          ),
        ),
        note.midi,
      ])
      .sort((a, b) => a[0] - b[0] || a[HALF] - b[HALF]);
  });
}

export function beatTimes(
  score: ScoreNotes,
  onsets: number[][],
  end: number,
): PieceBeat[] {
  const { barLength, beatLength } = score.meter;

  return score.measures.flatMap((measure, n) => {
    const timeAt = timeline(score, onsets, end, n);
    const offset =
      n === 0 && measure.length < barLength ? barLength - measure.length : 0;
    const beats: PieceBeat[] = [];
    const first = (beatLength - (offset % beatLength)) % beatLength;

    for (
      let position = first;
      position < measure.length;
      position += beatLength
    ) {
      beats.push({
        t: timeAt(Math.round(position * TENTHS) / TENTHS),
        strong: offset + position === 0,
      });
    }

    return beats;
  });
}
