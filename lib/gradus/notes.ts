import {
  LEDGER_GRID,
  LEDGER_LENGTH,
  SPACE,
  UNIT,
  attach,
  isFlat,
  isHead,
  isPedal,
  isUpright,
  middleOf,
  zoneOf,
} from '@/lib/gradus/layout';
import { ScoreError } from '@/lib/gradus/model';

import type {
  Glyph,
  Layout,
  Measure,
  MeasureNotes,
  Meter,
  Point,
  ScoreNote,
  ScoreNotes,
  ScoreSource,
  Shape,
  StaffSystem,
} from '@/lib/gradus/model';

export interface PdfNotes extends ScoreNotes {
  numbers: Glyph[];
}

interface Marks {
  glyphs: Glyph[];
  heads: Glyph[];
  digits: Glyph[];
  stems: Shape[];
  beams: Shape[];
  ledgers: Shape[];
  hooks: Shape[];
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
  ticks: number | null;
  column: number | null;
  staff: number;
  stem: Shape | null;
}

interface Slot {
  x: number;
  column: number | null;
  items: Item[];
}

interface Tone {
  head: Glyph;
  stem: Shape | null;
  staff: number;
  centre: number;
  x: number;
  top: number;
  bottom: number;
}

interface Tuplet {
  digit: Glyph;
  centre: number;
  left: number;
  right: number;
  y: number;
  factor: number;
  beam: Shape | null;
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
  [0xe4f4, null],
  [0xe4e4, 4],
  [0xe4f5, 4],
  [0xe4e5, 2],
  [0xe4e6, 1],
  [0xe4e7, 0.5],
  [0xe4e8, 0.25],
]);
const TOP_LINE = new Map([
  [G_CLEF, 38],
  [F_CLEF, 26],
]);
const TUPLETS = new Map([
  [3, 2 / 3],
  [5, 4 / 5],
  [6, 2 / 3],
  [7, 4 / 7],
]);
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const STEPS = 7;
const OCTAVE = 12;
const STAFF_LINES = 5;
const WHOLE = 8;
const QUARTER = 2;
const COMPOUND = 3;
const COMPOUND_DENOMINATOR = 8;
const HALF = 2;
const STAFF_REACH = 0.75;
const LEDGER_PAD = 5 * UNIT;
const LEDGER_MATCH = 8 * UNIT;
const BOUNDARY = 30 * UNIT;
const PREFIX = 30 * UNIT;
const ACCIDENTAL_REACH = 330 * UNIT;
const ACCIDENTAL_ROW = 10 * UNIT;
const FLAG_REACH = 25 * UNIT;
const FLAG_ROW = 40 * UNIT;
const BEAM_PAD = 8 * UNIT;
const BEAM_CORNERS = 4;
const DOT_REACH = 200 * UNIT;
const DOT_ROW = SPACE / HALF + 8 * UNIT;
const COLUMN_REACH = 130 * UNIT;
const SLOT_REACH = 65 * UNIT;
const TEXT_ZERO = 0x30;
const TEXT_NINE = 0x39;
const HOOK_POINTS = 3;
const HOOK_REACH = 200 * UNIT;
const HOOK_ROW = 150 * UNIT;
const NUMBER_CENTRE = 40 * UNIT;
const NUMBER_REACH = 600 * UNIT;
const TUPLET_PAD = 20 * UNIT;
const TUPLET_ROW = 150 * UNIT;
const GRACE_SIZE = 0.9;
const TICKS = 3360;
const SEARCH_LIMIT = 20000;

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
  const inZone = (at: Point) => zoneOf(layout, system.page, at) === system;
  const glyphs = page.glyphs.filter(
    (glyph) => glyph.font === layout.notationFont && inZone([glyph.x, glyph.y]),
  );
  const bounds = [
    system.measures[0].x0,
    ...system.measures.map((measure) => measure.x1),
  ];
  const marks: Marks = {
    glyphs,
    heads: glyphs.filter((glyph) => isHead(layout, glyph)),
    digits: page.glyphs.filter(
      (glyph) =>
        glyph.font !== layout.notationFont &&
        glyph.code >= TEXT_ZERO &&
        glyph.code <= TEXT_NINE &&
        glyph.x > system.body &&
        inZone([glyph.x, glyph.y]),
    ),
    stems: [],
    beams: [],
    ledgers: [],
    hooks: [],
  };

  for (const shape of page.shapes) {
    if (inZone(middleOf(shape))) {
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
      } else if (
        shape.stroke !== null &&
        shape.segments.length === HOOK_POINTS
      ) {
        marks.hooks.push(shape);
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

function touches(stem: Shape, beam: Shape) {
  return (
    beam.left - BEAM_PAD <= stem.left &&
    stem.left <= beam.right + BEAM_PAD &&
    beam.bottom >= stem.top - BEAM_PAD &&
    beam.top <= stem.bottom + BEAM_PAD
  );
}

function beamCount(marks: Marks, stem: Shape | null) {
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
  const crossing = marks.beams.filter((beam) => touches(stem, beam));
  const isBeamed = crossing.some((beam) =>
    [stem.top, stem.bottom].some(
      (end) => beam.top - BEAM_PAD <= end && end <= beam.bottom + BEAM_PAD,
    ),
  );

  return Math.max(0, ...flags, isBeamed ? crossing.length : 0);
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
    } else if (
      typeof alter === 'number' &&
      target &&
      glyph.size > GRACE_SIZE * target.size
    ) {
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
  const dots = new Map<Glyph, number>();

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
      dots.set(owner, (dots.get(owner) ?? 0) + 1);
    }
  }

  return dots;
}

function tonesOf({ system, marks }: Reader) {
  return [...attach(marks.heads, marks.stems)].map(
    ([head, { stem, centre }]): Tone => ({
      head,
      stem,
      centre,
      staff: staffOf(system, marks, head),
      x: stem ? stem.left : head.x + head.advance / HALF,
      top: Math.min(head.y, stem?.top ?? head.y),
      bottom: Math.max(head.y, stem?.bottom ?? head.y),
    }),
  );
}

function readTuplets(marks: Marks) {
  return marks.digits.flatMap((digit): Tuplet[] => {
    const factor = TUPLETS.get(digit.code - TEXT_ZERO);
    const centre = digit.x + digit.advance / HALF;
    const y = digit.y - digit.size / HALF;
    const level = (shape: Shape) =>
      Math.abs((shape.top + shape.bottom) / HALF - y);

    if (!factor) {
      return [];
    }

    const hooks = marks.hooks.filter((hook) => level(hook) < HOOK_ROW);
    const [before] = hooks
      .filter(
        (hook) => hook.right <= centre && centre - hook.right < HOOK_REACH,
      )
      .sort((a, b) => b.right - a.right) as (Shape | undefined)[];
    const [after] = hooks
      .filter((hook) => hook.left >= centre && hook.left - centre < HOOK_REACH)
      .sort((a, b) => a.left - b.left) as (Shape | undefined)[];

    if (before && after) {
      return [
        {
          digit,
          centre,
          left: before.left,
          right: after.right,
          y,
          factor,
          beam: null,
        },
      ];
    }

    const [beam] = marks.beams
      .filter(
        (shape) =>
          Math.abs((shape.left + shape.right) / HALF - centre) <
            NUMBER_CENTRE && level(shape) < NUMBER_REACH,
      )
      .sort((a, b) => level(a) - level(b)) as (Shape | undefined)[];

    return beam
      ? [{ digit, centre, left: beam.left, right: beam.right, y, factor, beam }]
      : [];
  });
}

function membersOf(tuplet: Tuplet, tones: Tone[]) {
  const { beam } = tuplet;

  if (beam) {
    return tones.filter(({ stem }) => stem && touches(stem, beam));
  }

  const gapOf = (tone: Tone) =>
    Math.max(0, tone.top - tuplet.y, tuplet.y - tone.bottom);
  const inside = tones
    .filter(
      (tone) =>
        tuplet.left - TUPLET_PAD <= tone.x &&
        tone.x <= tuplet.right + TUPLET_PAD,
    )
    .sort((a, b) => gapOf(a) - gapOf(b));
  const [nearest] = inside as (Tone | undefined)[];

  return nearest
    ? inside.filter(
        (tone) =>
          tone.staff === nearest.staff &&
          gapOf(tone) <= gapOf(nearest) + TUPLET_ROW,
      )
    : [];
}

function readFactors(reader: Reader, tones: Tone[], rests: Glyph[]) {
  const factors = new Map<Glyph, { factor: number; gap: number }>();
  const numbers: Glyph[] = [];

  for (const tuplet of readTuplets(reader.marks)) {
    const members = membersOf(tuplet, tones);

    if (members.length) {
      numbers.push(tuplet.digit);
    }

    const xs = members.map((tone) => tone.x);
    const [left, right] = tuplet.beam
      ? [Math.min(...xs), Math.max(...xs)]
      : [tuplet.left, tuplet.right];
    const inner = rests.filter((rest) => {
      const centre = rest.x + rest.advance / HALF;

      return (
        centre > left &&
        centre < right &&
        members.some((tone) => tone.staff === reader.staffAt(rest.y))
      );
    });

    for (const glyph of [...members.map((tone) => tone.head), ...inner]) {
      const gap = Math.abs(glyph.x + glyph.advance / HALF - tuplet.centre);
      const known = factors.get(glyph);

      if (!known || gap < known.gap) {
        factors.set(glyph, { factor: tuplet.factor, gap });
      }
    }
  }

  return {
    numbers,
    factorOf: (glyph: Glyph) => factors.get(glyph)?.factor ?? 1,
  };
}

function lengthOf(head: Glyph, beams: number) {
  if (head.code === WHOLE_HEAD) {
    return WHOLE;
  }

  if (head.code === HALF_HEAD) {
    return WHOLE / HALF;
  }

  return QUARTER / HALF ** beams;
}

function readItems(reader: Reader) {
  const { marks } = reader;
  const { key, accidentals } = readAlters(reader);
  const rests = marks.glyphs.filter((glyph) => RESTS.has(glyph.code));
  const dots = readDots(marks, rests);
  const tones = tonesOf(reader);
  const { factorOf, numbers } = readFactors(reader, tones, rests);
  const ticksOf = (glyph: Glyph, length: number) =>
    Math.round(
      length *
        (HALF - 1 / HALF ** (dots.get(glyph) ?? 0)) *
        factorOf(glyph) *
        TICKS,
    );
  const items = new Map<number, Item[]>();
  const notes = new Map<number, ScoreNote[]>();
  const itemsOf = (n: number) => {
    const list = items.get(n) ?? [];

    items.set(n, list);

    return list;
  };

  for (const { head, stem, staff, centre } of tones) {
    const measure = reader.measureAt(centre);
    const distances = measure.cols.map((x) => Math.abs(x - centre));
    const column = distances.indexOf(Math.min(...distances));

    if (distances[column] > COLUMN_REACH) {
      fail(measure.n, 'a note head is not aligned with the others');
    }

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
    const ticks = ticksOf(head, lengthOf(head, beamCount(marks, stem)));
    const list = itemsOf(measure.n);
    const chord = list.find(
      (item) =>
        item.column === column && item.staff === staff && item.stem === stem,
    );

    if (chord) {
      chord.ticks = Math.min(chord.ticks ?? ticks, ticks);
    } else {
      list.push({ x: measure.cols[column], ticks, column, staff, stem });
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
        length: ticks / TICKS,
      },
    ]);
  }

  for (const rest of rests) {
    const length = RESTS.get(rest.code) ?? null;
    const centre = rest.x + rest.advance / HALF;

    itemsOf(reader.measureAt(centre).n).push({
      x: centre,
      ticks: length === null ? null : ticksOf(rest, length),
      column: null,
      staff: reader.staffAt(rest.y),
      stem: null,
    });
  }

  return { itemsOf, notes, numbers };
}

function slotsOf(measure: Measure, items: Item[]) {
  const timed = items
    .filter((item) => item.ticks !== null)
    .sort((a, b) => a.x - b.x);
  const slots: Slot[] = timed.some((item) => item.column !== null)
    ? measure.cols.map((x, column) => ({ x, column, items: [] }))
    : [];

  for (const item of timed) {
    const [slot] = slots
      .filter((candidate) =>
        item.column === null
          ? Math.abs(candidate.x - item.x) < SLOT_REACH
          : candidate.column === item.column,
      )
      .sort((a, b) => Math.abs(a.x - item.x) - Math.abs(b.x - item.x)) as (
      Slot | undefined
    )[];

    if (slot) {
      slot.items.push(item);
    } else {
      slots.push({ x: item.x, column: null, items: [item] });
    }
  }

  return slots.sort((a, b) => a.x - b.x);
}

function endsOf(slots: Slot[], times: number[], staff: number | null) {
  return slots.flatMap((slot, index) =>
    index < times.length
      ? slot.items
          .filter((item) => staff === null || item.staff === staff)
          .map((item) => times[index] + (item.ticks ?? 0))
      : [],
  );
}

function solve(slots: Slot[], target: number | null) {
  const times: number[] = [];
  let budget = SEARCH_LIMIT;
  const isValid = () => {
    const ends = [0, 1].map((staff) =>
      Math.max(0, ...endsOf(slots, times, staff)),
    );
    const total = Math.max(...ends);

    return (
      (target === null || total === target) &&
      ends.every((end) => end === 0 || end === total)
    );
  };
  const place = (index: number): boolean => {
    budget -= 1;

    if (budget < 0) {
      return false;
    }

    if (index === slots.length) {
      return isValid();
    }

    const candidates =
      index === 0
        ? [0]
        : [...new Set(endsOf(slots, times, null))]
            .filter(
              (end) =>
                end > times[index - 1] && (target === null || end < target),
            )
            .sort((a, b) => a - b);

    return candidates.some((time) => {
      times.length = index;
      times.push(time);

      return place(index + 1);
    });
  };

  return place(0) ? times : null;
}

function readSystem(system: StaffSystem, marks: Marks, bar: number | null) {
  const { itemsOf, notes, numbers } = readItems(makeReader(system, marks));
  const measures = system.measures.map((measure): MeasureNotes => {
    const slots = slotsOf(measure, itemsOf(measure.n));
    const times =
      (bar === null ? null : solve(slots, Math.round(bar * TICKS))) ??
      solve(slots, null);
    const own = notes.get(measure.n) ?? [];

    if (!times) {
      fail(measure.n, 'the note lengths do not add up');
    }

    const positions = new Map(
      slots.map((slot, index) => [slot.column, times[index] / TICKS]),
    );

    return {
      length: Math.max(0, ...endsOf(slots, times, null)) / TICKS,
      positions: own.length
        ? measure.cols.map((_, column) => positions.get(column) ?? 0)
        : [0],
      notes: own.sort(
        (a, b) => a.column - b.column || a.staff - b.staff || a.midi - b.midi,
      ),
    };
  });

  return { measures, numbers };
}

export function readNotes(source: ScoreSource, layout: Layout): PdfNotes {
  const measures: MeasureNotes[] = [];
  const numbers: Glyph[] = [];
  let meter: Meter | null = null;

  for (const system of layout.systems) {
    const marks = collect(source, layout, system);

    meter ??= readMeter(system, marks);

    const read = readSystem(system, marks, meter?.barLength ?? null);

    measures.push(...read.measures);
    numbers.push(...read.numbers);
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

  return { measures, meter: resolved, numbers };
}
