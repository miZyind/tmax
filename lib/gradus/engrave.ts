import {
  NOTEHEADS,
  SPACE,
  UNIT,
  isPedal,
  isUpright,
  middleOf,
  zoneOf,
} from '@/lib/gradus/layout';
import { ScoreError } from '@/lib/gradus/model';

import type {
  Engraving,
  Glyph,
  Layout,
  Measure,
  PlacedMeasure,
  Point,
  ScoreSource,
  Shape,
  StaffSystem,
  Tie,
} from '@/lib/gradus/model';

type Anchor = [number, number];

interface Entry {
  measure: Measure;
  start: number;
  cursor: number;
  width: number;
}

interface Placement {
  yShift: (y: number) => number;
  tall: number | null;
  clip: Anchor | null;
  clipName: string;
  pedalShift: number | null;
  prefixEnd: number | null;
  prefixShift: number;
  hasGap: boolean;
  anchors: Anchor[];
  columns: Anchor[];
  barlines: Anchor[];
  placed: PlacedMeasure[];
}

interface Row {
  system: StaffSystem;
  shift: number;
  lift: number;
  home: Placement | null;
  away: Placement | null;
  awayStart: number;
}

interface Arc {
  shape: Shape;
  out: Point[];
  back: Point[];
}

interface Plan {
  rowOf: Map<number, number>;
  slotOf: Map<number, number>;
  slotWidth: number[];
  perRow: number;
}

const MEASURE_WIDTH = 1350 * UNIT;
const COLUMN_HOLD = 75 * UNIT;
const BARLINE_HOLD = 80 * UNIT;
const COLUMN_HOLD_SHARE = 0.4;
const BARLINE_HOLD_SHARE = 0.3;
const TOP_PAD = 400 * UNIT;
const COMPOSER_DROP = 401 * UNIT;
const SCORE_DROP = 805 * UNIT;
const HEADER_CLEARANCE = 150 * UNIT;
const BOTTOM_MARGIN = 800 * UNIT;
const SYSTEM_GAP = 1000 * UNIT;
const FAR = 1e6;
const MIN_GAP = 2 * UNIT;
const GLYPH_CENTRE = 50 * UNIT;
const HEAD_REACH = 90 * UNIT;
const ACCIDENTAL_REACH = 330 * UNIT;
const DOT_REACH = 260 * UNIT;
const OTHER_REACH = 110 * UNIT;
const CLEF_REACH = 400 * UNIT;
const CLAMP_SPAN = 1500 * UNIT;
const TALL_SHARE = 0.6;
const HOME_CLIP_PAD = 10 * UNIT;
const BARLINE_REACH = 30 * UNIT;
const BARLINE_HEIGHT = 3.5 * SPACE;
const CLIP_SLACK = UNIT;
const AWAY_CLIP_START = 8 * UNIT;
const AWAY_CLIP_END = 120 * UNIT;
const TITLE_MATCH = 0.5 * UNIT;
const WORD_GAP = 0.15;
const RIGHT_ALIGNED = 2 * SPACE;
const EPSILON = 1e-6;
const HALF = 2;
const PRECISION = 2;
const TIE_START = 100 * UNIT;
const TIE_END = 25 * UNIT;
const TIE_OFFSET = 42 * UNIT;
const TIE_HEIGHT = 105 * UNIT;
const TIE_THICKNESS = 26 * UNIT;
const TIE_LEAN = 0.22;
const TIE_ROW = 5 * UNIT;
const TIE_COLUMN = 130 * UNIT;
const ARC_OPS = 'MCCZ';
const ARC_OPEN = 80 * UNIT;
const ARC_CLOSE = 40 * UNIT;
const ARC_PAIR = 3 * SPACE;
const ARC_LEAN = 0.22;
const ARC_TIP = 2 / 3;
const CURVE_ENDS = 8;
const CURVE_HANDLES = 3;
const ACCIDENTALS: Anchor = [0xe260, 0xe26f];
const DOTS: Anchor = [0xe1e7, 0xe1e7];
const FLAGS: Anchor = [0xe240, 0xe24f];
const CLEFS: Anchor = [0xe050, 0xe07f];
const DYNAMICS: Anchor = [0xe520, 0xe54f];

const within = (code: number, [low, high]: Anchor) =>
  code >= low && code <= high;
const num = (value: number) => String(Number(value.toFixed(PRECISION)));

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.floor(sorted.length / HALF)];
}

function place(
  entries: Entry[],
  yShift: (y: number) => number,
  prefix: Anchor | null,
): Placement {
  const [{ start: firstStart, cursor: firstNew }] = entries;
  const anchors: Anchor[] = [];
  const columns: Anchor[] = [];
  const barlines: Anchor[] = [];
  const placed: PlacedMeasure[] = [];
  let hasGap = false;
  let last: Anchor = [0, 0];

  if (prefix) {
    const [end, shift] = prefix;

    anchors.push(
      [end - FAR, end - FAR + shift],
      [end - 1, end - 1 + shift],
      [end, firstNew - (firstStart - end)],
    );
    hasGap = anchors[HALF][1] - anchors[1][1] > MIN_GAP;
  } else {
    anchors.push([firstStart - FAR, firstNew - FAR]);
  }

  for (const { measure, start, cursor, width } of entries) {
    const { cols, x1: end } = measure;
    const scale = (width - (cols[0] - start)) / (end - cols[0]);
    const moved = cols.map(
      (x) => cursor + (cols[0] - start) + scale * (x - cols[0]),
    );
    const newEnd = cursor + width;

    anchors.push([start, cursor]);
    cols.forEach((x, index) => {
      const next: Anchor =
        index + 1 < cols.length
          ? [cols[index + 1], moved[index + 1]]
          : [end, newEnd];
      const after = Math.min(
        COLUMN_HOLD,
        COLUMN_HOLD_SHARE * Math.min(next[0] - x, next[1] - moved[index]),
      );

      if (index > 0) {
        const before = Math.min(
          COLUMN_HOLD,
          COLUMN_HOLD_SHARE *
            Math.min(x - cols[index - 1], moved[index] - moved[index - 1]),
        );

        anchors.push([x - before, moved[index] - before]);
      }

      anchors.push([x, moved[index]], [x + after, moved[index] + after]);
      columns.push([x, moved[index]]);
    });

    const hold = Math.min(
      BARLINE_HOLD,
      BARLINE_HOLD_SHARE *
        Math.min(end - cols[cols.length - 1], newEnd - moved[moved.length - 1]),
    );

    anchors.push([end - hold, newEnd - hold], [end, newEnd]);
    barlines.push([end, newEnd]);
    placed.push({
      n: measure.n,
      x0: cursor,
      x1: newEnd,
      y0: 0,
      y1: 0,
      x: moved,
    });
    last = [end, newEnd];
  }

  anchors.push([last[0] + FAR, last[1] + FAR]);

  const sorted = [
    ...new Map(anchors.map((anchor) => [anchor.join(), anchor])).values(),
  ].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const isOrdered = sorted.every(
    (anchor, index) =>
      index === 0 ||
      (anchor[0] > sorted[index - 1][0] &&
        anchor[1] >= sorted[index - 1][1] - EPSILON),
  );

  if (!isOrdered) {
    throw new ScoreError(
      `The layout around measure ${entries[0].measure.n} could not be rearranged.`,
    );
  }

  return {
    yShift,
    tall: null,
    clip: null,
    clipName: '',
    pedalShift: null,
    prefixEnd: prefix ? prefix[0] : null,
    prefixShift: prefix ? prefix[1] : 0,
    hasGap,
    anchors: sorted,
    columns,
    barlines,
    placed,
  };
}

function mapX({ anchors }: Placement, x: number) {
  let index = anchors.findIndex(([at]) => at > x);

  index = Math.max(1, index < 0 ? anchors.length - 1 : index);

  const [[x0, y0], [x1, y1]] = [anchors[index - 1], anchors[index]];

  return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
}

function columnNear(
  { columns }: Placement,
  x: number,
  low: number,
  high: number,
) {
  return columns
    .filter(([at]) => at - x >= low && at - x <= high)
    .sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0] as
    Anchor | undefined;
}

function glyphShift(placement: Placement, glyph: Glyph) {
  const { code, x, advance } = glyph;
  const centre = x + GLYPH_CENTRE;

  if (placement.prefixEnd !== null && centre < placement.prefixEnd) {
    return placement.prefixShift;
  }

  if (within(code, CLEFS)) {
    const ahead = placement.barlines.find(
      ([at]) => at - x > 0 && at - x <= CLEF_REACH,
    );

    return ahead ? ahead[1] - ahead[0] : mapX(placement, x) - x;
  }

  const column = NOTEHEADS.includes(code)
    ? columnNear(placement, x + advance / HALF, -HEAD_REACH, HEAD_REACH)
    : within(code, ACCIDENTALS)
      ? columnNear(placement, x, 0, ACCIDENTAL_REACH)
      : within(code, DOTS)
        ? columnNear(placement, x, -DOT_REACH, 0)
        : within(code, FLAGS)
          ? columnNear(placement, x, -HEAD_REACH, HEAD_REACH)
          : columnNear(placement, centre, -OTHER_REACH, OTHER_REACH);

  return column ? column[1] - column[0] : mapX(placement, centre) - centre;
}

function numberShift(placement: Placement, { x, advance }: Glyph) {
  const centre = x + advance / HALF;

  return mapX(placement, centre) - centre;
}

function mapPoints(placement: Placement, shape: Shape, pedal: boolean) {
  const { prefixEnd, tall, pedalShift } = placement;
  const isClamped =
    placement.hasGap &&
    prefixEnd !== null &&
    shape.left < prefixEnd &&
    prefixEnd < shape.right &&
    shape.right - shape.left < CLAMP_SPAN;
  const whole = placement.yShift((shape.top + shape.bottom) / HALF);
  const moveY = (y: number) => {
    if (pedal && pedalShift !== null) {
      return y + pedalShift;
    }

    if (tall !== null && shape.bottom - shape.top <= tall) {
      return y + whole;
    }

    return y + placement.yShift(y);
  };
  const moveX = (x: number) =>
    mapX(placement, isClamped ? Math.max(x, prefixEnd) : x);

  return shape.segments.map(({ op, points }) => ({
    op,
    points: points.map(([x, y]): Point => [moveX(x), moveY(y)]),
  }));
}

function mapShape(placement: Placement, shape: Shape, pedal: boolean) {
  const { clip } = placement;
  const mapped = mapPoints(placement, shape, pedal);
  const xs = mapped.flatMap(({ points }) => points.map(([x]) => x));

  if (clip && (Math.max(...xs) < clip[0] || Math.min(...xs) > clip[1])) {
    return null;
  }

  return mapped
    .map(({ op, points }) => op + points.flat().map(num).join(' '))
    .join('');
}

function isArc({ stroke, segments }: Shape) {
  return (
    stroke === null &&
    segments.map(({ op }) => op).join('') === ARC_OPS &&
    segments[0].points[0][0] < segments[1].points[HALF][0]
  );
}

function arcOf(placement: Placement, shape: Shape): Arc {
  const [move, out, back] = mapPoints(placement, shape, false);
  const [, , tip] = out.points;

  return {
    shape,
    out: [...move.points, ...out.points],
    back: [tip, ...back.points],
  };
}

function bulge([[, y0], [, y1], [, y2], [, y3]]: Point[]) {
  return (CURVE_HANDLES * (y1 + y2 - y0 - y3)) / CURVE_ENDS;
}

function peak(curve: Point[]) {
  const [[, y0], , , [, y3]] = curve;

  return (y0 + y3) / HALF + bulge(curve);
}

function pairArcs(openers: Arc[], closers: Arc[]) {
  const free = [...closers];

  return openers.flatMap((opener): [Arc, Arc][] => {
    const [, , , [, y]] = opener.out;
    const side = Math.sign(bulge(opener.out));
    const [closer] = free
      .filter(
        ({ out: [[, at]], out }) =>
          Math.sign(bulge(out)) === side && Math.abs(at - y) < ARC_PAIR,
      )
      .sort(
        (a, b) => Math.abs(a.out[0][1] - y) - Math.abs(b.out[0][1] - y),
      ) as (Arc | undefined)[];

    if (!closer) {
      return [];
    }

    free.splice(free.indexOf(closer), 1);

    return [[opener, closer]];
  });
}

function halfArc([x, y]: Point, [seam, top]: Point, level: number) {
  const [dx, dy] = [seam - x, level - y];
  const hold = (1 - ARC_LEAN) / HALF;

  return [
    [x + ARC_LEAN * dx, y + ARC_LEAN * dy + ARC_TIP * (top - level)],
    [seam - hold * dx, top - hold * dy],
  ].map((point) => point.map(num).join(' '));
}

function joinArcs(first: Arc, second: Arc) {
  const [start, , , left] = first.out;
  const [right, , , end] = second.out;
  const seam = (left[0] + right[0]) / HALF;
  const span = end[0] - start[0];
  const level = start[1] + ((end[1] - start[1]) * (seam - start[0])) / span;
  const longest = Math.max(left[0] - start[0], end[0] - right[0]);
  const largest = (values: number[]) =>
    values.sort((a, b) => Math.abs(b) - Math.abs(a))[0];
  const depth =
    largest([bulge(first.out), bulge(second.out)]) * Math.sqrt(span / longest);
  const thickness = largest([
    bulge(first.back) - bulge(first.out),
    bulge(second.back) - bulge(second.out),
  ]);
  const reach = depth > 0 ? Math.max : Math.min;
  const top = reach(level + depth, peak(first.out), peak(second.out));
  const [outer, inner]: Point[] = [
    [seam, top],
    [seam, top + thickness],
  ];
  const [rise, crest] = halfArc(start, outer, level);
  const [land, fall] = halfArc(end, outer, level);
  const [lift, ridge] = halfArc(end, inner, level);
  const [home, drop] = halfArc(start, inner, level);
  const d = [
    `M${start.map(num).join(' ')}`,
    `C${[rise, crest, outer.map(num).join(' ')].join(' ')}`,
    `C${[fall, land, end.map(num).join(' ')].join(' ')}`,
    `C${[lift, ridge, inner.map(num).join(' ')].join(' ')}`,
    `C${[drop, home, start.map(num).join(' ')].join(' ')}`,
    'Z',
  ].join('');

  return `<path d="${d}"/>`;
}

function tiePath(from: number, to: number, y: number, up: boolean) {
  const side = up ? -1 : 1;
  const base = y + side * TIE_OFFSET;
  const [a, b] = [from + TIE_LEAN * (to - from), to - TIE_LEAN * (to - from)];
  const outer = base + side * TIE_HEIGHT;
  const inner = base + side * (TIE_HEIGHT - TIE_THICKNESS);
  const [start, far, back] = [
    [from, base],
    [a, outer, b, outer, to, base],
    [b, inner, a, inner, from, base],
  ].map((values) => values.map(num).join(' '));

  return `<path d="M${start}C${far}C${back}Z"/>`;
}

function tiePaths(ties: Tie[], heads: Map<string, Point[]>, middles: number[]) {
  const paths: string[] = [];

  for (const { from, to } of ties) {
    const starts = [...(heads.get(from.join()) ?? [])].sort(
      (a, b) => a[1] - b[1],
    );
    const ends = [...(heads.get(to.join()) ?? [])].sort((a, b) => a[1] - b[1]);
    const isPaired =
      starts.length > 0 &&
      starts.length === ends.length &&
      starts.every(([, y], index) => Math.abs(y - ends[index][1]) < TIE_ROW);
    const middle = middles[from[0]];

    for (const staff of isPaired ? [true, false] : []) {
      const own = starts
        .map((start, index): [Point, Point] => [start, ends[index]])
        .filter(([[, y]]) => y < middle === staff);

      own.forEach(([[x0, y], [x1]], index) => {
        paths.push(
          tiePath(x0 + TIE_START, x1 - TIE_END, y, index < own.length / HALF),
        );
      });
    }
  }

  return paths;
}

function placementOf(row: Row, glyph: Glyph) {
  return row.away && glyph.x + GLYPH_CENTRE > row.awayStart
    ? row.away
    : row.home;
}

function drawShape(row: Row, shape: Shape, pedal: boolean) {
  const look =
    shape.stroke === null
      ? ''
      : ` fill="none" stroke="#000" stroke-width="${num(shape.stroke)}"`;
  const targets = [
    ...(!row.away || shape.left <= row.awayStart + 1 ? [row.home] : []),
    ...(row.away && shape.right > row.awayStart + 1 ? [row.away] : []),
  ];

  return targets.flatMap((placement) => {
    const d = placement ? mapShape(placement, shape, pedal) : null;
    const clip = placement?.clipName
      ? ` clip-path="url(#${placement.clipName})"`
      : '';

    return d ? [`<path${look}${clip} d="${d}"/>`] : [];
  });
}

function homeEdge(
  source: ScoreSource,
  system: StaffSystem,
  home: Placement,
  at: number,
) {
  const [barline] = source.pages[system.page].shapes.filter(
    (shape) =>
      isUpright(shape) &&
      Math.abs(shape.left - at) < BARLINE_REACH &&
      shape.bottom - shape.top >= BARLINE_HEIGHT &&
      shape.top >= system.y0 - SPACE &&
      shape.bottom <= system.y1 + SPACE,
  ) as (Shape | undefined)[];

  return barline
    ? mapX(home, barline.left) +
        (barline.stroke ?? barline.right - barline.left) / HALF +
        CLIP_SLACK
    : mapX(home, at) + HOME_CLIP_PAD;
}

function planRows(layout: Layout, hasPickup: boolean): Plan {
  const { systems, measures } = layout;
  const full = hasPickup ? measures.slice(1) : measures;
  const perRow = Math.ceil(full.length / systems.length);
  const rowOf = new Map(
    full.map((measure, index) => [measure.n, Math.floor(index / perRow)]),
  );
  const slotOf = new Map(
    full.map((measure, index) => [measure.n, index % perRow]),
  );
  const isGrid = systems.every((system) => {
    const rows = system.measures
      .filter((measure) => rowOf.has(measure.n))
      .map((measure) => rowOf.get(measure.n) ?? 0);
    const moved = rows.filter((row) => row === system.index + 1);
    const kept = rows.filter((row) => row === system.index);

    return (
      kept.length > 0 &&
      kept.length + moved.length === rows.length &&
      moved.length <= 1
    );
  });

  if (hasPickup) {
    rowOf.set(0, 0);
  }

  if (isGrid) {
    return {
      rowOf,
      slotOf,
      slotWidth: systems.map(() => MEASURE_WIDTH),
      perRow,
    };
  }

  const widest = Math.max(
    ...systems.map(
      (system) =>
        system.measures.filter((measure) => full.includes(measure)).length,
    ),
  );

  for (const system of systems) {
    system.measures
      .filter((measure) => full.includes(measure))
      .forEach((measure, index) => {
        rowOf.set(measure.n, system.index);
        slotOf.set(measure.n, index);
      });
  }

  return {
    rowOf,
    slotOf,
    slotWidth: systems.map(
      (system) =>
        (widest * MEASURE_WIDTH) /
        system.measures.filter((measure) => full.includes(measure)).length,
    ),
    perRow: widest,
  };
}

function liftsOf(layout: Layout) {
  const gaps = layout.systems.slice(1).flatMap((system, index) => {
    const previous = layout.systems[index];

    return previous.page === system.page ? [system.y0 - previous.y1] : [];
  });
  const gap = gaps.length ? median(gaps) : SYSTEM_GAP;
  const lifts: number[] = [];

  layout.systems.forEach((system, index) => {
    const previous = index > 0 ? layout.systems[index - 1] : null;

    if (!previous || previous.page === system.page) {
      lifts.push(index > 0 ? lifts[index - 1] : 0);
    } else {
      lifts.push(previous.y1 + lifts[index - 1] + gap - system.y0);
    }
  });

  return lifts;
}

function headerOf(source: ScoreSource, layout: Layout) {
  const [page] = source.pages;
  const right = Math.max(...layout.measures.map((measure) => measure.x1));
  const text = page.glyphs.filter(
    (glyph) =>
      glyph.font !== layout.notationFont && glyph.y < layout.headerLimit,
  );
  const largest = Math.max(0, ...text.map((glyph) => glyph.size));
  const title = text
    .filter((glyph) => Math.abs(glyph.size - largest) < TITLE_MATCH)
    .sort((a, b) => a.x - b.x);
  const rows = new Map<number, Glyph[]>();

  for (const glyph of text.filter((item) => !title.includes(item))) {
    rows.set(Math.round(glyph.y), [
      ...(rows.get(Math.round(glyph.y)) ?? []),
      glyph,
    ]);
  }

  const [composer] = [...rows.entries()]
    .filter(([, row]) =>
      row.some((glyph) => glyph.x + glyph.advance > right - RIGHT_ALIGNED),
    )
    .sort((a, b) => a[0] - b[0])
    .map(([, row]) => row) as (Glyph[] | undefined)[];
  const name = title
    .map((glyph, index) => {
      const previous = index > 0 ? title[index - 1] : null;
      const isSpaced =
        previous !== null &&
        glyph.x - previous.x - previous.advance > WORD_GAP * glyph.size;

      return (isSpaced ? ' ' : '') + String.fromCodePoint(glyph.code);
    })
    .join('');

  return { title, composer: composer ?? [], name };
}

function contentTop(source: ScoreSource, layout: Layout) {
  const [first] = layout.systems;
  const page = source.pages[first.page];
  const tops = [
    first.y0,
    ...page.shapes
      .filter((shape) => zoneOf(layout, first.page, middleOf(shape)) === first)
      .map((shape) => shape.top),
    ...page.glyphs
      .filter(
        (glyph) =>
          glyph.font === layout.notationFont &&
          zoneOf(layout, first.page, [glyph.x, glyph.y]) === first,
      )
      .map((glyph) => glyph.y - SPACE),
  ];

  return Math.min(...tops);
}

function contentBottom(source: ScoreSource, layout: Layout) {
  const last = layout.systems[layout.systems.length - 1];
  const page = source.pages[last.page];
  const bottoms = page.shapes
    .filter((shape) => zoneOf(layout, last.page, middleOf(shape)) === last)
    .map((shape) => shape.bottom);

  return Math.max(last.y1, ...bottoms);
}

export function engrave(
  source: ScoreSource,
  layout: Layout,
  hasPickup: boolean,
  ties: Tie[] = [],
  numbers: Glyph[] = [],
): Engraving {
  const { systems, measures } = layout;
  const header = headerOf(source, layout);
  const plan = planRows(layout, hasPickup);
  const pageWidth = source.pages[0].width;
  const left = Math.min(...measures.map((measure) => measure.x0));
  const margin = pageWidth - Math.max(...measures.map((measure) => measure.x1));
  const lifts = liftsOf(layout);
  const titleY = header.title.length ? header.title[0].y + TOP_PAD : TOP_PAD;
  const composerY = titleY + COMPOSER_DROP;
  const headerBottom = header.composer.length ? composerY : titleY;
  const drop =
    Math.max(
      titleY + SCORE_DROP,
      headerBottom +
        HEADER_CLEARANCE +
        systems[0].y0 -
        contentTop(source, layout),
    ) - systems[0].y0;
  const rows: Row[] = systems.map((system, index) => ({
    system,
    shift: left - system.measures[0].x0,
    lift: lifts[index] + drop,
    home: null,
    away: null,
    awayStart: 0,
  }));
  const grid = hasPickup
    ? measures[0].x1 + rows[0].shift
    : Math.min(...rows.map((row) => row.system.body + row.shift));
  const width = grid + plan.perRow * MEASURE_WIDTH + margin;
  const lastRow = rows[rows.length - 1];
  const height =
    Math.max(
      lastRow.system.y1 + BOTTOM_MARGIN,
      contentBottom(source, layout) + HALF * SPACE,
    ) + lastRow.lift;
  const clips: string[] = [];
  const clipped = (placement: Placement, [from, to]: Anchor) => {
    const x0 = Math.max(0, from);
    const x1 = Math.min(width, to);

    placement.clip = [from, to];
    placement.clipName = `clip${clips.length}`;
    clips.push(
      `<clipPath id="${placement.clipName}"><rect x="${num(x0)}" y="0" width="${num(x1 - x0)}" height="${num(height)}"/></clipPath>`,
    );
  };
  const slotEnd = (row: number, slot: number) =>
    grid + (slot + 1) * plan.slotWidth[row];

  rows.forEach((row, index) => {
    const { system } = row;
    const kept = system.measures.filter(
      (measure) => plan.rowOf.get(measure.n) === index,
    );
    const moved = system.measures.filter(
      (measure) => plan.rowOf.get(measure.n) === index + 1,
    );
    const entries = kept.map((measure): Entry => {
      const start = measure === system.measures[0] ? system.body : measure.x0;
      const slot = plan.slotOf.get(measure.n) ?? 0;

      if (hasPickup && measure.n === 0) {
        return {
          measure,
          start,
          cursor: start + row.shift,
          width: measure.x1 - start,
        };
      }

      const cursor = slot === 0 ? start + row.shift : slotEnd(index, slot - 1);

      return { measure, start, cursor, width: slotEnd(index, slot) - cursor };
    });

    row.home = place(entries, () => row.lift, [system.prefixEnd, row.shift]);

    if (moved.length) {
      const target = rows[index + 1];
      const top = target.system.y0 + target.lift - system.y0;
      const bottom = target.system.y1 + target.lift - system.y1;
      const middle = (system.y0 + system.y1) / HALF;
      const opening = target.system.body + target.shift;
      const end = slotEnd(index + 1, 0);

      row.awayStart = moved[0].x0;
      clipped(row.home, [
        -FAR,
        homeEdge(source, system, row.home, row.awayStart),
      ]);
      row.away = place(
        [
          {
            measure: moved[0],
            start: row.awayStart,
            cursor: opening,
            width: end - opening,
          },
        ],
        (y) => (y < middle ? top : bottom),
        null,
      );
      row.away.tall = TALL_SHARE * (system.y1 - system.y0);

      if (system.pedalY !== null && target.system.pedalY !== null) {
        row.away.pedalShift =
          target.system.pedalY + target.lift - system.pedalY;
      }

      clipped(row.away, [opening + AWAY_CLIP_START, end + AWAY_CLIP_END]);
    }
  });

  const body: string[] = [];
  const joined = new Set<Shape>();
  const joins: string[] = [];
  const arcsOf = (system: StaffSystem) =>
    source.pages[system.page].shapes.filter(
      (shape) =>
        isArc(shape) &&
        zoneOf(layout, system.page, middleOf(shape)) === system &&
        !isPedal(layout, system, shape),
    );

  rows.forEach((row, index) => {
    const next = rows[index + 1] as Row | undefined;
    const { away, awayStart, system } = row;
    const landing = next?.home;

    if (away && next && landing) {
      const edge = system.measures[system.measures.length - 1].x1 - ARC_OPEN;
      const openers = arcsOf(system)
        .filter((shape) => shape.left > awayStart + 1 && shape.right > edge)
        .map((shape) => arcOf(away, shape));
      const closers = arcsOf(next.system)
        .filter((shape) => shape.left < next.system.body + ARC_CLOSE)
        .map((shape) => arcOf(landing, shape));

      for (const [opener, closer] of pairArcs(openers, closers)) {
        joined.add(opener.shape).add(closer.shape);
        joins.push(joinArcs(opener, closer));
      }
    }
  });

  const used = new Set<string>();
  const tied = new Map<string, Point[]>(
    ties.flatMap(({ from, to }) => [
      [from.join(), []],
      [to.join(), []],
    ]),
  );
  const remember = (
    system: StaffSystem,
    glyph: Glyph,
    x: number,
    y: number,
  ) => {
    const half = glyph.advance / HALF;
    const centre = glyph.x + half;
    const measure = system.measures.find(
      (item) => item.x0 <= centre && centre < item.x1,
    );
    const column =
      measure?.cols.findIndex((at) => Math.abs(at - centre) < TIE_COLUMN) ?? -1;

    if (measure && NOTEHEADS.includes(glyph.code)) {
      tied.get(`${measure.n},${column}`)?.push([x + half, y]);
    }
  };
  const stamp = (glyph: Glyph, x: number, y: number) => {
    used.add(glyph.symbol);
    body.push(
      `<use href="#${glyph.symbol}" transform="matrix(${num(glyph.size)} 0 0 ${num(-glyph.tall)} ${num(x)} ${num(y)})"/>`,
    );
  };

  for (const glyph of header.title) {
    stamp(glyph, glyph.x + (width - pageWidth) / HALF, glyph.y + TOP_PAD);
  }

  for (const glyph of header.composer) {
    stamp(glyph, glyph.x + width - pageWidth, composerY);
  }

  source.pages.forEach((page, index) => {
    for (const shape of page.shapes) {
      const system = zoneOf(layout, index, middleOf(shape));

      if (system && !joined.has(shape)) {
        body.push(
          ...drawShape(
            rows[system.index],
            shape,
            isPedal(layout, system, shape),
          ),
        );
      }
    }

    for (const glyph of page.glyphs) {
      const system = zoneOf(layout, index, [glyph.x, glyph.y]);
      const placement = system ? placementOf(rows[system.index], glyph) : null;
      const isNotation =
        glyph.font === layout.notationFont && !within(glyph.code, DYNAMICS);
      const isNumber = numbers.includes(glyph);

      if ((isNotation || isNumber) && system && placement) {
        const x =
          glyph.x +
          (isNumber
            ? numberShift(placement, glyph)
            : glyphShift(placement, glyph));
        const y = glyph.y + placement.yShift(glyph.y);

        stamp(glyph, x, y);
        remember(system, glyph, x, y);
      }
    }
  });

  const placed: PlacedMeasure[] = [];

  rows.forEach((row, index) => {
    for (const [placement, target] of [
      [row.home, index],
      [row.away, index + 1],
    ] as [Placement | null, number][]) {
      const home = rows[target] as Row | undefined;

      for (const measure of home && placement ? placement.placed : []) {
        const isFirst =
          hasPickup && target === 0
            ? measure.n === 0
            : plan.slotOf.get(measure.n) === 0;

        placed.push({
          ...measure,
          x0: isFirst ? left : measure.x0,
          y0: (home?.system.y0 ?? 0) + (home?.lift ?? 0),
          y1: (home?.system.y1 ?? 0) + (home?.lift ?? 0),
        });
      }
    }
  });

  const middles: number[] = [];

  for (const measure of placed) {
    middles[measure.n] = (measure.y0 + measure.y1) / HALF;
  }

  body.push(...joins, ...tiePaths(ties, tied, middles));

  const defs = [...used].map(
    (symbol) =>
      `<path id="${symbol}" d="${source.outlines.get(symbol) ?? ''}"/>`,
  );
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}">`,
    '<defs>',
    ...defs,
    ...clips,
    '</defs>',
    ...body,
    '</svg>',
  ].join('\n');

  return {
    svg,
    width,
    height,
    title: header.name,
    measures: placed.sort((a, b) => a.n - b.n),
  };
}
