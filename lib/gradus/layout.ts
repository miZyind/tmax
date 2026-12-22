import { ScoreError } from '@/lib/gradus/model';

import type {
  Glyph,
  Layout,
  Measure,
  PageContent,
  Point,
  Reach,
  ScoreSource,
  Shape,
  StaffSystem,
} from '@/lib/gradus/model';

export const SPACE = 100;
export const UNIT = SPACE / 82.7;
export const NOTEHEADS = [0xe0a2, 0xe0a3, 0xe0a4];
export const BLACK_HEAD = 0xe0a4;
export const LEDGER_LENGTH = 400 * UNIT;
export const LEDGER_GRID = 0.15;

interface Attachment {
  stem: Shape | null;
  centre: number;
}

const STAFF_LINES = 5;
const SYSTEM_LINES = 10;
const FLAT_SLOPE = 0.002;
const LONG_LINE = 0.05;
const LINE_KEY = 20000;
const COVERAGE = 0.3;
const EVEN_GAPS = 0.05;
const COLUMN_GAP = 0.75;
const STEM_REACH = 15 * UNIT;
const STEM_PAD = 25 * UNIT;
const REACH_ROOM = 150 * UNIT;
const REACH_BEFORE = 300 * UNIT;
const REACH_AFTER = 200 * UNIT;
const HEADER_GAP = 450 * UNIT;
const PREFIX_GAP = 20 * UNIT;
const PREFIX_REACH = 60 * UNIT;
const PREFIX_PAD = 130 * UNIT;
const GLYPH_CENTRE = 50 * UNIT;
const PEDAL_DROP = 60 * UNIT;
const STROKE_MATCH = 0.1;
const FULL_SIZE = 0.9;
const HALF = 2;

export function isFlat(shape: Shape) {
  return (
    shape.stroke !== null &&
    shape.segments.length === 2 &&
    shape.bottom - shape.top <= FLAT_SLOPE * (shape.right - shape.left)
  );
}

export function isUpright(shape: Shape) {
  return (
    shape.stroke !== null &&
    shape.segments.length === 2 &&
    shape.right - shape.left <= FLAT_SLOPE * (shape.bottom - shape.top)
  );
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.floor(sorted.length / HALF)];
}

function isEvenlySpaced(ys: number[]) {
  const gaps = ys.slice(1).map((y, index) => y - ys[index]);
  const mean = (ys[ys.length - 1] - ys[0]) / gaps.length;

  return gaps.every((gap) => Math.abs(gap - mean) < EVEN_GAPS * mean);
}

function staffLines(page: PageContent) {
  const key = (y: number) => Math.round((y / page.height) * LINE_KEY);
  const coverage = new Map<number, { y: number; length: number }>();

  for (const shape of page.shapes) {
    if (isFlat(shape) && shape.right - shape.left > LONG_LINE * page.width) {
      const entry = coverage.get(key(shape.top)) ?? { y: shape.top, length: 0 };

      entry.length += shape.right - shape.left;
      coverage.set(key(shape.top), entry);
    }
  }

  const longest = Math.max(0, ...[...coverage.values()].map((e) => e.length));
  const candidates = [...coverage.values()]
    .filter((entry) => entry.length > COVERAGE * longest)
    .map((entry) => entry.y)
    .sort((a, b) => a - b);
  const lines: number[] = [];
  let index = 0;

  while (index + STAFF_LINES <= candidates.length) {
    const staff = candidates.slice(index, index + STAFF_LINES);

    if (isEvenlySpaced(staff)) {
      lines.push(...staff);
      index += STAFF_LINES;
    } else {
      index += 1;
    }
  }

  return lines;
}

function staffSpace(source: ScoreSource) {
  const spaces: number[] = [];

  for (const page of source.pages) {
    const lines = staffLines(page);

    if (lines.length % SYSTEM_LINES !== 0) {
      throw new ScoreError(
        'Only piano scores with two staves per system are supported.',
      );
    }

    for (let top = 0; top < lines.length; top += STAFF_LINES) {
      spaces.push(
        (lines[top + STAFF_LINES - 1] - lines[top]) / (STAFF_LINES - 1),
      );
    }
  }

  if (!spaces.length) {
    throw new ScoreError('No staff lines were found in this PDF.');
  }

  return median(spaces);
}

export function normalise(source: ScoreSource): ScoreSource {
  const scale = SPACE / staffSpace(source);
  const pages = source.pages.map((page): PageContent => ({
    width: page.width * scale,
    height: page.height * scale,
    glyphs: page.glyphs.map((glyph) => ({
      ...glyph,
      size: glyph.size * scale,
      tall: glyph.tall * scale,
      x: glyph.x * scale,
      y: glyph.y * scale,
      advance: glyph.advance * scale,
    })),
    shapes: page.shapes.map((shape) => ({
      segments: shape.segments.map(({ op, points }) => ({
        op,
        points: points.map(([x, y]): [number, number] => [
          x * scale,
          y * scale,
        ]),
      })),
      stroke: shape.stroke === null ? null : shape.stroke * scale,
      left: shape.left * scale,
      right: shape.right * scale,
      top: shape.top * scale,
      bottom: shape.bottom * scale,
    })),
  }));

  return { pages, outlines: source.outlines };
}

export function isHead(layout: Layout, glyph: Glyph) {
  return (
    glyph.font === layout.notationFont &&
    NOTEHEADS.includes(glyph.code) &&
    glyph.size > FULL_SIZE * layout.glyphSize
  );
}

function notationFontOf(source: ScoreSource) {
  const counts = new Map<string, number>();

  for (const glyph of source.pages.flatMap((page) => page.glyphs)) {
    if (NOTEHEADS.includes(glyph.code)) {
      counts.set(glyph.font, (counts.get(glyph.font) ?? 0) + 1);
    }
  }

  const [font] = [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);

  if (!font) {
    throw new ScoreError(
      'No note heads were found. The PDF must be exported from notation software, not scanned.',
    );
  }

  return font;
}

export function stemOf(stems: Shape[], head: Glyph) {
  const reach = (shape: Shape) =>
    Math.min(
      Math.abs(shape.left - head.x),
      Math.abs(shape.left - head.x - head.advance),
    );
  const [stem] = stems
    .filter(
      (shape) =>
        reach(shape) < STEM_REACH &&
        shape.top - STEM_PAD <= head.y &&
        head.y <= shape.bottom + STEM_PAD,
    )
    .sort((a, b) => reach(a) - reach(b)) as (Shape | undefined)[];

  return stem ?? null;
}

export function attach(heads: Glyph[], stems: Shape[]) {
  const centreOf = (head: Glyph) => head.x + head.advance / HALF;
  const chords = new Map<Shape, Glyph[]>();
  const attachments = new Map<Glyph, Attachment>();

  for (const head of heads) {
    const stem = stemOf(stems, head);

    attachments.set(head, { stem, centre: centreOf(head) });

    if (stem) {
      chords.set(stem, [...(chords.get(stem) ?? []), head]);
    }
  }

  for (const [stem, chord] of chords) {
    const ys = chord.map((head) => head.y);
    const isUp = stem.bottom - Math.max(...ys) < Math.min(...ys) - stem.top;
    const [regular] = chord.filter(
      (head) => centreOf(head) < stem.left === isUp,
    ) as (Glyph | undefined)[];

    if (regular) {
      for (const head of chord) {
        attachments.set(head, { stem, centre: centreOf(regular) });
      }
    }
  }

  return attachments;
}

function columnsOf(centres: number[], noteWidth: number) {
  const groups: number[][] = [];

  for (const x of [...centres].sort((a, b) => a - b)) {
    const last = groups[groups.length - 1] as number[] | undefined;

    if (last && x - last[last.length - 1] < noteWidth * COLUMN_GAP) {
      last.push(x);
    } else {
      groups.push([x]);
    }
  }

  return groups.map(
    (group) => group.reduce((sum, x) => sum + x, 0) / group.length,
  );
}

function boundariesOf(page: PageContent, y: number) {
  const pairs = new Map<string, [number, number]>();

  for (const shape of page.shapes) {
    if (isFlat(shape) && shape.top === y) {
      const pair: [number, number] = [
        Math.round(shape.left),
        Math.round(shape.right),
      ];

      pairs.set(pair.join(), pair);
    }
  }

  const sorted = [...pairs.values()].sort((a, b) => a[0] - b[0]);

  return [sorted[0][0], ...sorted.map(([, end]) => end)];
}

function reachesOf(source: ScoreSource, systems: StaffSystem[]) {
  const isOn = (y: number, line: number) => {
    const level = Math.abs(y - line) / SPACE;

    return Math.abs(level - Math.round(level)) < LEDGER_GRID;
  };

  return systems.flatMap((above, index): Reach[] => {
    const below = systems[index + 1] as StaffSystem | undefined;

    if (below?.page !== above.page) {
      return [];
    }

    const middle = (above.y1 + below.y0) / HALF;
    const ledgers = source.pages[above.page].shapes.filter(
      (shape) =>
        isFlat(shape) &&
        shape.right - shape.left < LEDGER_LENGTH &&
        shape.top > above.y1 &&
        shape.top < below.y0,
    );

    return ledgers.flatMap((ledger): Reach[] => {
      const span = {
        page: above.page,
        left: ledger.left - REACH_BEFORE,
        right: ledger.right + REACH_AFTER,
      };
      const isLower =
        isOn(ledger.top, below.y0) &&
        (!isOn(ledger.top, above.y1) || ledger.top > middle);

      if (isLower && ledger.top - REACH_ROOM < middle) {
        return [
          {
            ...span,
            system: below.index,
            top: ledger.top - REACH_ROOM,
            bottom: middle,
          },
        ];
      }

      if (
        !isLower &&
        isOn(ledger.top, above.y1) &&
        ledger.top + REACH_ROOM > middle
      ) {
        return [
          {
            ...span,
            system: above.index,
            top: middle,
            bottom: ledger.top + REACH_ROOM,
          },
        ];
      }

      return [];
    });
  });
}

export function middleOf(shape: Shape): Point {
  return [(shape.left + shape.right) / HALF, (shape.top + shape.bottom) / HALF];
}

export function zoneOf(layout: Layout, page: number, [x, y]: Point) {
  const own = layout.systems.filter((system) => system.page === page);
  const reach = layout.reaches.find(
    (area) =>
      area.page === page &&
      area.left <= x &&
      x <= area.right &&
      area.top <= y &&
      y <= area.bottom,
  );

  if (!own.length || (page === 0 && y < layout.headerLimit)) {
    return null;
  }

  if (reach) {
    return layout.systems[reach.system];
  }

  return (
    own.find(
      (system, index) =>
        index + 1 < own.length && y < (system.y1 + own[index + 1].y0) / HALF,
    ) ?? own[own.length - 1]
  );
}

function measuresOf(
  source: ScoreSource,
  layout: Layout,
  system: StaffSystem,
): Measure[] {
  const page = source.pages[system.page];
  const bounds = boundariesOf(page, system.y0);
  const heads = page.glyphs.filter(
    (glyph) =>
      isHead(layout, glyph) &&
      zoneOf(layout, system.page, [glyph.x, glyph.y]) === system,
  );
  const centres = [
    ...attach(heads, page.shapes.filter(isUpright)).values(),
  ].map(({ centre }) => centre);

  return bounds.slice(1).map((end, index) => {
    const start = bounds[index];
    const inside = centres.filter((centre) => centre > start && centre < end);
    const cols = columnsOf(inside, layout.noteWidth);

    return {
      n: 0,
      page: system.page,
      x0: start,
      x1: end,
      y0: system.y0,
      y1: system.y1,
      cols: cols.length ? cols : [(start + end) / HALF],
    };
  });
}

export function isPedal(layout: Layout, system: StaffSystem, shape: Shape) {
  return (
    shape.stroke !== null &&
    Math.abs(shape.stroke - layout.staffStroke) < STROKE_MATCH * UNIT &&
    shape.top > system.y1 + PEDAL_DROP
  );
}

function frame(source: ScoreSource, layout: Layout, system: StaffSystem) {
  const page = source.pages[system.page];
  const limit = system.body - PREFIX_GAP;
  const edges = page.glyphs
    .filter(
      (glyph) =>
        glyph.font === layout.notationFont &&
        zoneOf(layout, system.page, [glyph.x, glyph.y]) === system &&
        glyph.x + GLYPH_CENTRE < system.body - PREFIX_REACH,
    )
    .map((glyph) => Math.min(limit, glyph.x + PREFIX_PAD));
  const pedals = page.shapes
    .filter(
      (shape) =>
        isPedal(layout, system, shape) &&
        zoneOf(layout, system.page, middleOf(shape)) === system,
    )
    .map((shape) => shape.bottom);

  return {
    prefixEnd: edges.length ? Math.max(...edges) : limit,
    pedalY: pedals.length ? Math.max(...pedals) : null,
  };
}

export function findLayout(source: ScoreSource): Layout {
  const notationFont = notationFontOf(source);
  const heads = source.pages
    .flatMap((page) => page.glyphs)
    .filter(
      (glyph) => glyph.font === notationFont && NOTEHEADS.includes(glyph.code),
    );
  const systems: StaffSystem[] = [];
  const strokes: number[] = [];

  source.pages.forEach((page, index) => {
    const lines = staffLines(page);

    for (let top = 0; top < lines.length; top += SYSTEM_LINES) {
      const own = lines.slice(top, top + SYSTEM_LINES);

      systems.push({
        index: systems.length,
        page: index,
        lines: own,
        y0: own[0],
        y1: own[SYSTEM_LINES - 1],
        measures: [],
        body: 0,
        prefixEnd: 0,
        pedalY: null,
      });
    }

    for (const shape of page.shapes) {
      if (isFlat(shape) && lines.includes(shape.top)) {
        strokes.push(shape.stroke ?? 0);
      }
    }
  });

  const layout: Layout = {
    systems,
    reaches: reachesOf(source, systems),
    measures: [],
    notationFont,
    glyphSize: median(heads.map((head) => head.size)),
    noteWidth: median(heads.map((head) => head.advance)),
    staffStroke: median(strokes),
    headerLimit: systems[0].y0 - HEADER_GAP,
  };

  for (const system of systems) {
    system.measures = measuresOf(source, layout, system);
    layout.measures.push(...system.measures);
  }

  layout.measures.forEach((measure, n) => {
    measure.n = n;
  });

  const leads = systems.flatMap((system) =>
    system.measures
      .slice(1)
      .filter((measure) => measure.n > 0)
      .map((measure) => measure.cols[0] - measure.x0),
  );
  const lead = leads.length ? median(leads) : layout.noteWidth;

  for (const system of systems) {
    system.body = system.measures[0].cols[0] - lead;
    Object.assign(system, frame(source, layout, system));
  }

  return layout;
}
