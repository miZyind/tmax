import { breakRows, evenOut, planRows } from '@/lib/gradus/even';
import { ScoreError } from '@/lib/gradus/model';

import type {
  Engraving,
  MeasureNotes,
  Meter,
  Pace,
  PlacedMeasure,
  ScoreNote,
  ScoreNotes,
} from '@/lib/gradus/model';
import type { VerovioToolkit } from 'verovio/esm';

type VerovioOptions = Parameters<VerovioToolkit['setOptions']>[0];

export interface Notation {
  score: ScoreNotes;
  engraving: Engraving;
  even: Engraving | null;
  space: number;
  noteWidth: number;
}

interface Mark {
  id: string;
  x: number;
  staff: number;
}

interface Drawn {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  marks: Mark[];
}

interface Page {
  svg: string;
  top: number;
  width: number;
  height: number;
  space: number;
  scale: number;
  measures: Drawn[];
}

interface Lead {
  id: string;
  isAccented: boolean;
}

interface Head {
  title: string;
  credits: string[];
  meter: Meter;
  next: Map<string, string>;
  held: Set<string>;
  graces: Set<string>;
  leads: Map<string, Lead>;
  groups: string[][];
}

interface Sounded extends Mark {
  position: number;
  length: number;
  isHeld: boolean;
}

interface Clock {
  starts: Map<string, number>;
  on: Map<string, number>;
  off: Map<string, number>;
  pace: Pace[];
  end: number;
}

interface Column {
  length: number;
  positions: number[];
  sounded: Sounded[];
}

const HALF = 2;
const WHOLE = 8;
const COMPOUND = 3;
const COMPOUND_UNIT = 8;
const COMMON = { count: 4, unit: 4 };
const HEAD_WIDTH = 1.18;
const PRECISION = 10000;
const MILLISECONDS = 1000;
const PAGE_WIDTH = 2100;
const PAGE_HEIGHT = 60000;
const SIDE_MARGIN = 60;
const TOP_MARGIN = 40;
const BOTTOM_MARGIN = 70;
const TEXT_FONT = 'Times, Tinos, serif';
const TITLE_SIZE = 60;
const TITLE_Y = 118;
const CREDIT_SIZE = 30;
const CREDIT_Y = 176;
const CREDIT_LINE = 38;
const HEADER_HEIGHT = 200;
const ARRANGED = 'arranged by';
const UNTITLED = 'Untitled';
const NUMBER = /-?\d+(?:\.\d+)?/gu;
const RESERVED = /[&<>"]/gu;
const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
const OPTIONS: VerovioOptions = {
  pageWidth: PAGE_WIDTH,
  pageHeight: PAGE_HEIGHT,
  pageMarginLeft: SIDE_MARGIN,
  pageMarginRight: SIDE_MARGIN,
  pageMarginTop: TOP_MARGIN,
  pageMarginBottom: BOTTOM_MARGIN,
  adjustPageHeight: true,
  breaks: 'auto',
  header: 'none',
  footer: 'none',
  svgViewBox: true,
  svgFormatRaw: true,
};
const UNBROKEN: VerovioOptions = {
  breaks: 'none',
  noJustification: true,
  adjustPageWidth: true,
  svgBoundingBoxes: true,
};
const ROWS: VerovioOptions = {
  breaks: 'encoded',
  noJustification: false,
  adjustPageWidth: false,
  svgBoundingBoxes: true,
};
const UNREADABLE = 'The score could not be read as MusicXML.';
const UNDRAWN = 'The score could not be laid out.';

function numbersIn(text: string | null | undefined) {
  return (text ?? '').match(NUMBER)?.map(Number) ?? [];
}

function childrenOf(element: Element, isWanted: (child: Element) => boolean) {
  return Array.from(element.children).filter(isWanted);
}

function meterOf(count: number, unit: number): Meter {
  const isCompound =
    unit === COMPOUND_UNIT && count > COMPOUND && count % COMPOUND === 0;

  return {
    barLength: (count * WHOLE) / unit,
    beatLength: isCompound ? COMPOUND : WHOLE / unit,
  };
}

function idsOf(element: Element) {
  const notes =
    element.tagName === 'chord'
      ? Array.from(element.querySelectorAll('note'))
      : [element];

  return notes.map((note) => note.getAttribute('xml:id') ?? '');
}

function isGrace(element: Element) {
  return (
    element.hasAttribute('grace') ||
    element.parentElement?.hasAttribute('grace') === true
  );
}

function principalIn(element: Element) {
  const candidates = element.matches('note, chord')
    ? [element]
    : Array.from(element.querySelectorAll('chord, note'));

  return candidates.find((candidate) => !isGrace(candidate)) ?? null;
}

function principalOf(grace: Element) {
  let current: Element | null = grace;

  while (current && current.tagName !== 'layer') {
    let sibling = current.nextElementSibling;

    while (sibling) {
      const principal = principalIn(sibling);

      if (principal) {
        return principal;
      }

      sibling = sibling.nextElementSibling;
    }

    current = current.parentElement;
  }

  return null;
}

function readLeads(doc: Document) {
  const leads = new Map<string, Lead>();

  for (const grace of Array.from(doc.querySelectorAll('[grace]'))) {
    const principal = principalOf(grace);
    const [id] = idsOf(grace);
    const isAccented = grace.getAttribute('grace') === 'acc';

    for (const note of principal ? idsOf(principal) : []) {
      if (!leads.has(note)) {
        leads.set(note, { id, isAccented });
      }
    }
  }

  return leads;
}

function readGroups(doc: Document) {
  const sounding = new Map(
    Array.from(doc.querySelectorAll('chord, note'), (element) => [
      element.getAttribute('xml:id') ?? '',
      element,
    ]),
  );
  const rolled = Array.from(doc.querySelectorAll('arpeg[plist]'), (arpeggio) =>
    (arpeggio.getAttribute('plist') ?? '')
      .split(/\s+/u)
      .flatMap((reference) => {
        const member = sounding.get(reference.replace('#', ''));

        return member ? idsOf(member) : [];
      }),
  );

  return [...Array.from(doc.querySelectorAll('chord'), idsOf), ...rolled];
}

function readHead(mei: string): Head {
  const doc = new DOMParser().parseFromString(mei, 'application/xml');
  const textOf = (selector: string) =>
    doc.querySelector(selector)?.textContent.trim() ?? '';
  const composer = textOf('persName[role="composer"]');
  const arranger = textOf('persName[role="arranger"]');
  const sign = doc.querySelector('meterSig[count][unit]');
  const counts = numbersIn(sign?.getAttribute('count'));
  const [unit] = numbersIn(sign?.getAttribute('unit'));
  const next = new Map<string, string>();
  const idOf = (reference: string | null) => (reference ?? '').replace('#', '');

  for (const tie of Array.from(doc.querySelectorAll('tie'))) {
    next.set(
      idOf(tie.getAttribute('startid')),
      idOf(tie.getAttribute('endid')),
    );
  }

  return {
    title: textOf('titleStmt > title'),
    credits: [composer, arranger ? `${ARRANGED} ${arranger}` : ''].filter(
      Boolean,
    ),
    meter: counts.length
      ? meterOf(
          counts.reduce((sum, count) => sum + count, 0),
          unit,
        )
      : meterOf(COMMON.count, COMMON.unit),
    next,
    held: new Set(next.values()),
    graces: new Set(
      Array.from(
        doc.querySelectorAll('note[grace], chord[grace] note'),
        (note) => note.getAttribute('xml:id') ?? '',
      ),
    ),
    leads: readLeads(doc),
    groups: readGroups(doc),
  };
}

function parse(svg: string) {
  return new DOMParser().parseFromString(svg, 'image/svg+xml');
}

function readPage(doc: Document, svg: string, top: number): Page {
  const root = doc.documentElement;
  const [, , width, height] = numbersIn(root.getAttribute('viewBox'));
  const [, , extent] = numbersIn(
    root.querySelector('svg')?.getAttribute('viewBox'),
  );
  const [left, above] = numbersIn(
    root.querySelector('g.page-margin')?.getAttribute('transform'),
  );
  const scale = extent / width;
  const spaces: number[] = [];
  const measures = Array.from(
    root.querySelectorAll('g.measure'),
    (measure): Drawn => {
      const staves = childrenOf(measure, (child) =>
        child.classList.contains('staff'),
      );
      const lines = staves.flatMap((staff) =>
        childrenOf(staff, (child) => child.tagName === 'path').map((path) =>
          numbersIn(path.getAttribute('d')),
        ),
      );
      const [first, second] = lines as (number[] | undefined)[];
      const last = lines[lines.length - 1] as number[] | undefined;

      if (!first || !second || !last) {
        throw new ScoreError(UNDRAWN);
      }

      spaces.push((second[1] - first[1]) / scale);

      return {
        id: measure.getAttribute('id') ?? '',
        x0: (first[0] + left) / scale,
        x1: (first[HALF] + left) / scale,
        y0: (first[1] + above) / scale + top,
        y1: (last[1] + above) / scale + top,
        marks: Array.from(measure.querySelectorAll('g.note')).flatMap(
          (note): Mark[] => {
            const [x] = numbersIn(
              note.querySelector('g.notehead use')?.getAttribute('transform'),
            ) as (number | undefined)[];

            return x === undefined
              ? []
              : [
                  {
                    id: note.getAttribute('id') ?? '',
                    x: (x + left) / scale,
                    staff: Math.max(
                      0,
                      staves.findIndex((staff) => staff.contains(note)),
                    ),
                  },
                ];
          },
        ),
      };
    },
  );

  if (!measures.length || !Number.isFinite(scale) || !(height > 0)) {
    throw new ScoreError(UNDRAWN);
  }

  return { svg, top, width, height, space: spaces[0], scale, measures };
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.floor((sorted.length - 1) / HALF)];
}

function readClock(toolkit: VerovioToolkit, head: Head): Clock {
  const map = toolkit.renderToTimemap({
    includeMeasures: true,
    includeRests: false,
  });
  const starts = new Map<string, number>();
  const on = new Map<string, number>();
  const off = new Map<string, number>();
  const pace: Pace[] = [];

  for (const entry of map) {
    const at = entry.qstamp ?? 0;
    const last = pace.length ? pace[pace.length - 1] : null;

    if (!last || at * HALF > last.position) {
      pace.push({ position: at * HALF, time: entry.tstamp / MILLISECONDS });
    }

    if (entry.measureOn && !starts.has(entry.measureOn)) {
      starts.set(entry.measureOn, at);
    }

    for (const id of entry.on ?? []) {
      if (!on.has(id)) {
        on.set(id, at);
      }
    }

    for (const id of entry.off ?? []) {
      off.set(id, at);
    }
  }

  for (const group of head.groups) {
    const together = Math.min(
      ...group.flatMap((id) => {
        const at = on.get(id);

        return at === undefined ? [] : [at];
      }),
    );

    for (const id of group) {
      if (on.has(id)) {
        on.set(id, together);
      }
    }
  }

  return {
    starts,
    on,
    off,
    pace,
    end: map.length ? (map[map.length - 1].qstamp ?? 0) : 0,
  };
}

function columnsOf(
  { starts, on, off, end }: Clock,
  head: Head,
  drawn: Drawn[],
): Column[] {
  const lastOf = (id: string): string => {
    const tied = head.next.get(id);

    return tied === undefined || tied === id ? id : lastOf(tied);
  };

  return drawn.map((measure, n) => {
    const start = starts.get(measure.id);
    const after = n + 1 < drawn.length ? starts.get(drawn[n + 1].id) : end;

    if (start === undefined || after === undefined) {
      throw new ScoreError(UNDRAWN);
    }

    const sounded = measure.marks.flatMap((mark): Sounded[] => {
      const own = on.get(mark.id);
      const lead = head.leads.get(mark.id);
      const early = on.get(lead?.id ?? '');
      const isDelayed =
        own !== undefined &&
        early !== undefined &&
        early < own &&
        (lead?.isAccented === true || early - start < own - early);
      const at = isDelayed ? early : own;

      return at === undefined || head.graces.has(mark.id)
        ? []
        : [
            {
              ...mark,
              position: Math.round((at - start) * HALF * PRECISION) / PRECISION,
              length: ((off.get(lastOf(mark.id)) ?? at) - at) * HALF,
              isHeld: head.held.has(mark.id),
            },
          ];
    });

    return {
      length: (after - start) * HALF,
      positions: [...new Set(sounded.map((note) => note.position))].sort(
        (a, b) => a - b,
      ),
      sounded,
    };
  });
}

function notesOf(toolkit: VerovioToolkit, columns: Column[]) {
  return columns.map(({ length, positions, sounded }): MeasureNotes => ({
    length,
    positions: positions.length ? positions : [0],
    notes: sounded
      .filter((note) => !note.isHeld)
      .map((note): ScoreNote => ({
        column: positions.indexOf(note.position),
        staff: note.staff,
        midi: toolkit.getMIDIValuesForElement(note.id).pitch,
        length: note.length,
      }))
      .sort(
        (a, b) => a.column - b.column || a.staff - b.staff || a.midi - b.midi,
      ),
  }));
}

function place(drawn: Drawn[], columns: Column[], noteWidth: number) {
  return drawn.map((measure, n): PlacedMeasure => {
    const { positions, sounded } = columns[n];

    return {
      n,
      x0: measure.x0,
      x1: measure.x1,
      y0: measure.y0,
      y1: measure.y1,
      x: positions.length
        ? positions.map(
            (position) =>
              median(
                sounded
                  .filter((note) => note.position === position)
                  .map((note) => note.x),
              ) +
              noteWidth / HALF,
          )
        : [(measure.x0 + measure.x1) / HALF],
    };
  });
}

function escape(text: string) {
  return text.replace(RESERVED, (character) => ENTITIES[character]);
}

function compose(head: Head, pages: Page[], width: number, height: number) {
  const text = [
    head.title
      ? `<text x="${width / HALF}" y="${TITLE_Y}" text-anchor="middle" font-family="${TEXT_FONT}" font-size="${TITLE_SIZE}">${escape(head.title)}</text>`
      : '',
    ...head.credits.map(
      (credit, line) =>
        `<text x="${width - SIDE_MARGIN}" y="${CREDIT_Y + line * CREDIT_LINE}" text-anchor="end" font-family="${TEXT_FONT}" font-size="${CREDIT_SIZE}">${escape(credit)}</text>`,
    ),
  ];
  const sheets = pages.map((page) =>
    page.svg.replace(
      '<svg ',
      `<svg y="${page.top}" width="${page.width}" height="${page.height}" `,
    ),
  );

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    ...text,
    ...sheets,
    '</svg>',
  ].join('');
}

function stack(docs: Document[], svgs: string[], top: number) {
  return docs.reduce<Page[]>((pages, doc, index) => {
    const previous = pages.length ? pages[pages.length - 1] : null;

    return [
      ...pages,
      readPage(
        doc,
        svgs[index],
        previous ? previous.top + previous.height : top,
      ),
    ];
  }, []);
}

function render(toolkit: VerovioToolkit) {
  return Array.from({ length: toolkit.getPageCount() }, (_, index) =>
    toolkit.renderToSVG(index + 1),
  );
}

function drawEven(
  toolkit: VerovioToolkit,
  mei: string,
  hasPickup: boolean,
  top: number,
  room: number,
) {
  try {
    toolkit.setOptions({ ...OPTIONS, ...UNBROKEN });
    toolkit.redoLayout();

    const plan = planRows(parse(toolkit.renderToSVG(1)), hasPickup, room);

    toolkit.setOptions({ ...OPTIONS, ...ROWS });

    if (!toolkit.loadData(breakRows(mei, plan))) {
      return null;
    }

    const docs = render(toolkit).map(parse);
    const serializer = new XMLSerializer();

    evenOut(docs, plan);

    return stack(
      docs,
      docs.map((doc) => serializer.serializeToString(doc.documentElement)),
      top,
    );
  } catch {
    return null;
  }
}

export function readNotation(
  toolkit: VerovioToolkit,
  data: string | ArrayBuffer,
): Notation {
  toolkit.setOptions(OPTIONS);

  const isLoaded =
    typeof data === 'string'
      ? toolkit.loadData(data)
      : toolkit.loadZipDataBuffer(data);

  if (!isLoaded || toolkit.getPageCount() < 1) {
    throw new ScoreError(UNREADABLE);
  }

  const mei = toolkit.getMEI();
  const head = readHead(mei);
  const header =
    HEADER_HEIGHT + Math.max(0, head.credits.length - 1) * CREDIT_LINE;
  const svgs = render(toolkit);
  const pages = stack(svgs.map(parse), svgs, header);
  const [{ width, space, scale }] = pages;
  const noteWidth = space * HEAD_WIDTH;
  const clock = readClock(toolkit, head);
  const engravingOf = (sheets: Page[]): Engraving => {
    const drawn = sheets.flatMap((page) => page.measures);
    const last = sheets[sheets.length - 1];
    const height = last.top + last.height;

    return {
      svg: compose(head, sheets, width, height),
      width,
      height,
      title: head.title || UNTITLED,
      measures: place(drawn, columnsOf(clock, head, drawn), noteWidth),
    };
  };
  const measures = notesOf(
    toolkit,
    columnsOf(
      clock,
      head,
      pages.flatMap((page) => page.measures),
    ),
  );
  const engraving = engravingOf(pages);
  const even = drawEven(
    toolkit,
    mei,
    measures.length > 1 && measures[0].length < head.meter.barLength,
    header,
    (width - SIDE_MARGIN * HALF) * scale,
  );

  return {
    score: { measures, meter: head.meter, pace: clock.pace },
    engraving,
    even: even?.length ? engravingOf(even) : null,
    space,
    noteWidth,
  };
}
