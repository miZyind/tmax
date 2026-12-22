type Zone = [number, number];

type Knot = [number, number];

interface Span {
  zone: Zone;
  isLead: boolean;
}

interface Bar {
  start: number;
  end: number;
  lead: number;
  zones: Zone[];
  rigid: number;
}

interface Mapper {
  map: (x: number) => number;
  stems: number[];
}

export interface RowPlan {
  perRow: number;
  pickup: number | null;
  room: number;
}

const BOX = 'bounding-box';
const UNITS = [
  'chord',
  'note',
  'rest',
  'mRest',
  'multiRest',
  'mRpt',
  'beatRpt',
  'clef',
  'keySig',
  'meterSig',
  'barLine',
];
const RIGID = [...UNITS, 'stem', 'accid', 'dots', 'flag', 'artic'];
const LEADS = ['clef', 'keySig', 'meterSig'];
const BOUND = 'arpeg';
const PARTS = [...RIGID, BOUND];
const TIGHTEST = 0.4;
const PAIR = 2;
const STEM_REACH = 15;
const NUMBER = /-?\d+(?:\.\d+)?/gu;
const UNMAPPED = /[^MLCQSTZ\d\s,.-]/u;
const ORIGIN = /translate\(\s*(?<x>-?\d+(?:\.\d+)?)/u;
const BREAK = /<(?:sb|pb)\b[^>]*\/>/gu;
const MEASURE = /<measure\b/gu;

function numbersIn(text: string | null) {
  return (text ?? '').match(NUMBER)?.map(Number) ?? [];
}

function hasAny(element: Element, names: string[]) {
  return names.some((name) => element.classList.contains(name));
}

function drawn(root: Element, name: string) {
  return Array.from(root.querySelectorAll(`g.${name}:not(.${BOX})`));
}

function boxOf(owner: Element): Zone | null {
  const rect = Array.from(owner.children)
    .find((child) => child.classList.contains(BOX))
    ?.querySelector('rect');
  const [x] = numbersIn(rect?.getAttribute('x') ?? null);
  const [width] = numbersIn(rect?.getAttribute('width') ?? null) as (
    number | undefined
  )[];

  return width !== undefined && width > 0 ? [x, x + width] : null;
}

function unitOf(part: Element, measure: Element) {
  let unit: Element | null = null;

  for (
    let element: Element | null = part;
    element && element !== measure;
    element = element.parentElement
  ) {
    if (hasAny(element, UNITS)) {
      unit = element;
    }
  }

  return unit;
}

function extentOf(measure: Element): Zone {
  const staff = Array.from(measure.children).find(
    (child) =>
      child.classList.contains('staff') && !child.classList.contains(BOX),
  );
  const ends = Array.from(staff?.children ?? [])
    .filter((child) => child.tagName === 'path')
    .flatMap((line) => {
      const [x0, , x1] = numbersIn(line.getAttribute('d'));

      return [x0, x1];
    });

  return [Math.min(...ends), Math.max(...ends)];
}

function spansOf(measure: Element) {
  const units = new Map<Element, Span>();
  const bound: Span[] = [];

  for (const part of Array.from(measure.querySelectorAll('g'))) {
    const zone =
      !part.classList.contains(BOX) && hasAny(part, PARTS) ? boxOf(part) : null;
    const unit = zone ? unitOf(part, measure) : null;
    const known = unit ? units.get(unit) : null;

    if (zone && known) {
      known.zone = [
        Math.min(known.zone[0], zone[0]),
        Math.max(known.zone[1], zone[1]),
      ];
    } else if (zone && unit) {
      units.set(unit, { zone, isLead: hasAny(unit, LEADS) });
    } else if (zone && part.classList.contains(BOUND)) {
      bound.push({ zone, isLead: false });
    }
  }

  const ledgers = Array.from(
    measure.querySelectorAll('g.ledgerLines path'),
    (line): Span => {
      const [x0, , x1] = numbersIn(line.getAttribute('d'));

      return { zone: [x0, x1], isLead: false };
    },
  );
  const spans = [...units.values(), ...ledgers].sort(
    (a, b) => a.zone[0] - b.zone[0],
  );

  for (const { zone } of bound) {
    const host = spans.find((span) => span.zone[1] > zone[1]);

    if (host) {
      host.zone = [Math.min(host.zone[0], zone[0]), host.zone[1]];
    }
  }

  return spans.sort((a, b) => a.zone[0] - b.zone[0]);
}

function barOf(measure: Element, isFirst: boolean): Bar {
  const [start, end] = extentOf(measure);
  const spans = spansOf(measure);
  const opening = spans.findIndex((span) => !span.isLead);
  const leads = isFirst
    ? spans.slice(0, opening < 0 ? spans.length : opening)
    : [];
  const lead = leads.length
    ? Math.max(...leads.map((span) => span.zone[1])) - start
    : 0;
  const zones: Zone[] = lead > 0 ? [[start, start + lead]] : [];

  for (const { zone } of spans) {
    const from = Math.max(start, zone[0]);
    const to = Math.min(end, zone[1]);
    const last = zones.length ? zones[zones.length - 1] : null;

    if (last && from <= last[1]) {
      last[1] = Math.max(last[1], to);
    } else if (to > from) {
      zones.push([from, to]);
    }
  }

  return {
    start,
    end,
    lead,
    zones,
    rigid: zones.reduce((sum, [from, to]) => sum + to - from, 0),
  };
}

function barsOf(root: Element) {
  return drawn(root, 'measure').map((measure, index) =>
    barOf(measure, index === 0),
  );
}

function knotsOf(bar: Bar, from: number, to: number) {
  const flex = bar.end - bar.start - bar.rigid;
  const ratio = flex > 0 ? Math.max(0, (to - from - bar.rigid) / flex) : 0;
  const knots: Knot[] = [[bar.start, from]];
  let source = bar.start;
  let target = from;

  for (const [left, right] of bar.zones) {
    target += (left - source) * ratio;
    knots.push([left, target]);
    target += right - left;
    knots.push([right, target]);
    source = right;
  }

  knots.push([bar.end, target + (bar.end - source) * ratio]);

  return knots;
}

function mapperOf(knots: Knot[], stems: number[]): Mapper {
  const [first] = knots;
  const last = knots[knots.length - 1];
  const before = (x: number) => {
    let low = 0;
    let high = knots.length - 1;

    while (high - low > 1) {
      const middle = Math.floor((low + high) / PAIR);

      if (knots[middle][0] <= x) {
        low = middle;
      } else {
        high = middle;
      }
    }

    return low;
  };

  return {
    stems,
    map: (x) => {
      if (x <= first[0] || x >= last[0]) {
        const [source, target] = x <= first[0] ? first : last;

        return x + target - source;
      }

      const index = before(x);
      const [x0, y0] = knots[index];
      const [x1, y1] = knots[index + 1];

      return x1 > x0 ? y0 + ((x - x0) * (y1 - y0)) / (x1 - x0) : y0;
    },
  };
}

function moved(text: string, to: (x: number) => number) {
  let index = 0;

  return text.replace(NUMBER, (value) => {
    const isAcross = index % PAIR === 0;

    index += 1;

    return isAcross ? String(Math.round(to(Number(value)))) : value;
  });
}

function setNumber(element: Element, name: string, value: number) {
  element.setAttribute(name, String(Math.round(value)));
}

function moveOutline(element: Element, { map, stems }: Mapper) {
  const points = element.getAttribute('points') ?? '';
  const across = numbersIn(points).filter((_, index) => index % PAIR === 0);
  const ends = [Math.min(...across), Math.max(...across)];
  const held = ends.filter((x) =>
    stems.some((stem) => Math.abs(stem - x) <= STEM_REACH),
  );
  const isStub = element.tagName === 'polygon' && held.length === 1;
  const shift = isStub ? map(held[0]) - held[0] : 0;

  element.setAttribute(
    'points',
    moved(points, isStub ? (x) => x + shift : map),
  );
}

function moveOne(element: Element, mapper: Mapper) {
  const { map } = mapper;
  const { tagName } = element;
  const read = (name: string) => numbersIn(element.getAttribute(name))[0];

  if (tagName === 'use') {
    const transform = element.getAttribute('transform') ?? '';
    const x = ORIGIN.exec(transform)?.groups?.x;

    if (x !== undefined) {
      element.setAttribute(
        'transform',
        transform.replace(ORIGIN, `translate(${Math.round(map(Number(x)))}`),
      );
    }
  } else if (tagName === 'path') {
    const outline = element.getAttribute('d') ?? '';

    if (!UNMAPPED.test(outline)) {
      element.setAttribute('d', moved(outline, map));
    }
  } else if (tagName === 'polygon' || tagName === 'polyline') {
    moveOutline(element, mapper);
  } else if (tagName === 'ellipse' || tagName === 'circle') {
    setNumber(element, 'cx', map(read('cx')));
  } else if (tagName === 'rect') {
    const x = read('x');
    const left = map(x);

    setNumber(element, 'x', left);
    setNumber(element, 'width', map(x + read('width')) - left);
  } else if (
    (tagName === 'text' || tagName === 'tspan') &&
    element.hasAttribute('x')
  ) {
    setNumber(element, 'x', map(read('x')));
  }
}

export function planRows(
  page: Document,
  hasPickup: boolean,
  room: number,
): RowPlan {
  const bars = barsOf(page.documentElement);
  const [first] = bars as (Bar | undefined)[];
  const pickup = hasPickup && first ? first.end - first.start : null;
  const needs = bars
    .slice(hasPickup ? 1 : 0)
    .map(
      (bar) =>
        bar.rigid - bar.lead + TIGHTEST * (bar.end - bar.start - bar.rigid),
    );
  const widest = Math.max(...needs);

  return {
    perRow:
      needs.length && widest > 0
        ? Math.max(
            1,
            Math.floor((room - (pickup ?? first?.lead ?? 0)) / widest),
          )
        : 1,
    pickup,
    room,
  };
}

export function breakRows(mei: string, { perRow, pickup }: RowPlan) {
  let count = pickup === null ? 0 : -1;

  return mei.replace(BREAK, '').replace(MEASURE, (tag) => {
    const isBroken = count > 0 && count % perRow === 0;

    count += 1;

    return isBroken ? `<sb/>${tag}` : tag;
  });
}

export function evenOut(pages: Document[], { perRow, pickup, room }: RowPlan) {
  const rows = pages
    .flatMap((page) => drawn(page.documentElement, 'system'))
    .map((system) => ({ system, bars: barsOf(system) }))
    .filter(({ bars }) => bars.length > 0);
  const lead = Math.max(
    0,
    ...rows.slice(pickup === null ? 0 : 1).map(({ bars }) => bars[0].lead),
  );

  for (const page of pages) {
    for (const box of Array.from(page.querySelectorAll(`g.${BOX}`))) {
      box.remove();
    }
  }

  rows.forEach(({ system, bars }, row) => {
    const opened = pickup !== null && row === 0 ? pickup : null;
    const [{ start }] = bars;
    const body = start + (opened ?? lead);
    const width = (room - (opened ?? lead)) / perRow;
    const mapper = mapperOf(
      bars.flatMap((bar, index) => {
        const slot = opened === null ? index : index - 1;

        const isOpening = slot < 0 || (slot === 0 && opened === null);

        return knotsOf(
          bar,
          isOpening ? start : body + slot * width,
          slot < 0 ? body : body + (slot + 1) * width,
        );
      }),
      Array.from(
        system.querySelectorAll('g.stem path'),
        (stem) => numbersIn(stem.getAttribute('d'))[0],
      ),
    );

    for (const element of Array.from(system.querySelectorAll('*'))) {
      moveOne(element, mapper);
    }
  });
}
