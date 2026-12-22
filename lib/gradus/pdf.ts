import type {
  Glyph,
  PageContent,
  Point,
  ScoreSource,
  Segment,
  Shape,
} from '@/lib/gradus/model';

type Matrix = [number, number, number, number, number, number];
type Handler = (args: unknown[]) => void;

interface OperatorList {
  fnArray: number[];
  argsArray: unknown[];
}

interface PdfObjects {
  has: (id: string) => boolean;
  get: (id: string) => unknown;
}

export interface PdfPage {
  view: number[];
  commonObjs: PdfObjects;
  getOperatorList: () => Promise<OperatorList>;
}

export interface PdfDocument {
  numPages: number;
  getPage: (index: number) => Promise<PdfPage>;
}

export type PdfOps = Record<string, number>;

interface TextGlyph {
  fontChar: string;
  unicode: string;
  width: number;
  isSpace: boolean;
}

interface State {
  matrix: Matrix;
  lineWidth: number;
  fill: string;
  stroke: string;
}

interface TextState {
  matrix: Matrix;
  line: Matrix;
  font: string;
  size: number;
  spacing: number;
  wordSpacing: number;
  leading: number;
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const DRAW_POINTS = [1, 1, 3, 2, 0];
const DRAW_CLOSE = 4;
const DRAW_QUADRATIC = 3;
const OUTLINE_OPS = ['M', 'L', 'C', 'Q', 'Z'];
const SEGMENT_OPS: Segment['op'][] = ['M', 'L', 'C', 'C', 'Z'];
const QUADRATIC_WEIGHT = 2 / 3;
const GLYPH_UNITS = 1000;
const OUTLINE_PRECISION = 4;
const HEX = 16;
const WHITE = '#ffffff';
const FILLS = ['fill', 'eoFill', 'fillStroke', 'eoFillStroke'];
const CLOSED_FILLS = ['closeFillStroke', 'closeEOFillStroke'];
const STROKES = ['stroke', 'closeStroke'];

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function apply(m: Matrix, [x, y]: Point): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function toMatrix(value: unknown): Matrix {
  return Array.from(value as ArrayLike<number>) as Matrix;
}

function readDraw(data: ArrayLike<number>) {
  const steps: { op: number; points: Point[] }[] = [];
  let index = 0;

  while (index < data.length) {
    const op = data[index];
    const count = DRAW_POINTS[op];
    const points: Point[] = [];

    for (let k = 0; k < count; k++) {
      points.push([data[index + 1 + 2 * k], data[index + 2 + 2 * k]]);
    }

    steps.push({ op, points });
    index += 1 + 2 * count;
  }

  return steps;
}

function toOutline(data: ArrayLike<number>) {
  return readDraw(data)
    .map(
      ({ op, points }) =>
        OUTLINE_OPS[op] +
        points
          .flat()
          .map((value) => Number(value.toFixed(OUTLINE_PRECISION)))
          .join(' '),
    )
    .join('');
}

function toSegments(data: ArrayLike<number>, place: (point: Point) => Point) {
  const segments: Segment[] = [];
  let current: Point = [0, 0];

  for (const { op, points } of readDraw(data)) {
    if (op === DRAW_QUADRATIC) {
      const [control, end] = points;
      const lean = (from: Point): Point => [
        from[0] + QUADRATIC_WEIGHT * (control[0] - from[0]),
        from[1] + QUADRATIC_WEIGHT * (control[1] - from[1]),
      ];

      segments.push({
        op: 'C',
        points: [lean(current), lean(end), end].map(place),
      });
    } else {
      segments.push({ op: SEGMENT_OPS[op], points: points.map(place) });
    }

    if (op !== DRAW_CLOSE) {
      current = points[points.length - 1];
    }
  }

  return segments;
}

function toShape(segments: Segment[], stroke: number | null): Shape | null {
  const points = segments.flatMap((segment) => segment.points);

  if (!points.length) {
    return null;
  }

  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);

  return {
    segments,
    stroke,
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

async function readPage(
  page: PdfPage,
  ops: PdfOps,
  outlines: Map<string, string>,
): Promise<PageContent> {
  const [left, bottom, right, top] = page.view;
  const height = top - bottom;
  const list = await page.getOperatorList();
  const glyphs: Glyph[] = [];
  const shapes: Shape[] = [];
  const stack: State[] = [];
  let state: State = {
    matrix: IDENTITY,
    lineWidth: 1,
    fill: '',
    stroke: '',
  };
  const text: TextState = {
    matrix: IDENTITY,
    line: IDENTITY,
    font: '',
    size: 0,
    spacing: 0,
    wordSpacing: 0,
    leading: 0,
  };
  const flip = ([x, y]: Point): Point => [x - left, height - (y - bottom)];
  const scaleOf = (m: Matrix) => Math.hypot(m[0], m[1]);
  const kindOf = (op: number) =>
    Object.keys(ops).find((name) => ops[name] === op) ?? '';

  const remember = (font: string, char: string) => {
    const symbol = `${font}_${(char.codePointAt(0) ?? 0).toString(HEX)}`;
    const id = `${font}_path_${char}`;

    if (!outlines.has(symbol) && page.commonObjs.has(id)) {
      const { path } = page.commonObjs.get(id) as { path: ArrayLike<number> };

      outlines.set(symbol, toOutline(path));
    }

    return symbol;
  };

  const showText = (items: (TextGlyph | number)[]) => {
    const matrix = multiply(state.matrix, text.matrix);
    const scale = scaleOf(matrix) * text.size;
    let cursor = 0;

    for (const item of items) {
      if (typeof item === 'number') {
        cursor -= (item / GLYPH_UNITS) * text.size;
      } else {
        const advance = (item.width / GLYPH_UNITS) * text.size;
        const [x, y] = flip(apply(matrix, [cursor, 0]));
        const visible = !item.isSpace && state.fill !== WHITE;

        if (visible && item.unicode.trim()) {
          glyphs.push({
            code: item.unicode.codePointAt(0) ?? 0,
            font: text.font,
            symbol: remember(text.font, item.fontChar),
            size: scale,
            tall: Math.hypot(matrix[2], matrix[3]) * text.size,
            x,
            y,
            advance: (advance * scale) / text.size,
          });
        }

        cursor +=
          advance + text.spacing + (item.isSpace ? text.wordSpacing : 0);
      }
    }

    text.matrix = multiply(text.matrix, [1, 0, 0, 1, cursor, 0]);
  };

  const constructPath = (op: number, data: ArrayLike<number> | null) => {
    const kind = kindOf(op);
    const filled = FILLS.includes(kind) || CLOSED_FILLS.includes(kind);
    const stroked = STROKES.includes(kind);
    const colour = filled ? state.fill : state.stroke;

    if (!data || !(filled || stroked) || colour === WHITE) {
      return;
    }

    const segments = toSegments(data, (point) =>
      flip(apply(state.matrix, point)),
    );

    if (kind.startsWith('close')) {
      segments.push({ op: 'Z', points: [] });
    }

    const shape = toShape(
      segments,
      filled ? null : state.lineWidth * scaleOf(state.matrix),
    );

    if (shape) {
      shapes.push(shape);
    }
  };

  const moveText = (x: number, y: number) => {
    text.line = multiply(text.line, [1, 0, 0, 1, x, y]);
    text.matrix = text.line;
  };

  const handlers: Record<number, Handler | undefined> = {
    [ops.save]: () => stack.push({ ...state }),
    [ops.restore]: () => {
      state = stack.pop() ?? state;
    },
    [ops.transform]: (args) => {
      state.matrix = multiply(state.matrix, args as Matrix);
    },
    [ops.paintFormXObjectBegin]: ([matrix]) => {
      stack.push({ ...state });

      if (matrix) {
        state.matrix = multiply(state.matrix, toMatrix(matrix));
      }
    },
    [ops.paintFormXObjectEnd]: () => {
      state = stack.pop() ?? state;
    },
    [ops.setLineWidth]: ([width]) => {
      state.lineWidth = width as number;
    },
    [ops.setFillRGBColor]: ([colour]) => {
      state.fill = String(colour).toLowerCase();
    },
    [ops.setStrokeRGBColor]: ([colour]) => {
      state.stroke = String(colour).toLowerCase();
    },
    [ops.beginText]: () => {
      text.matrix = IDENTITY;
      text.line = IDENTITY;
    },
    [ops.setFont]: ([font, size]) => {
      text.font = font as string;
      text.size = size as number;
    },
    [ops.setCharSpacing]: ([spacing]) => {
      text.spacing = spacing as number;
    },
    [ops.setWordSpacing]: ([spacing]) => {
      text.wordSpacing = spacing as number;
    },
    [ops.setTextMatrix]: ([matrix]) => {
      text.line = toMatrix(matrix);
      text.matrix = text.line;
    },
    [ops.moveText]: ([x, y]) => moveText(x as number, y as number),
    [ops.setLeading]: ([leading]) => {
      text.leading = leading as number;
    },
    [ops.setLeadingMoveText]: ([x, y]) => {
      text.leading = -(y as number);
      moveText(x as number, y as number);
    },
    [ops.nextLine]: () => moveText(0, -text.leading),
    [ops.showText]: ([items]) => showText(items as (TextGlyph | number)[]),
    [ops.constructPath]: ([op, data]) =>
      constructPath(
        op as number,
        (data as (ArrayLike<number> | null)[] | null)?.[0] ?? null,
      ),
  };

  list.fnArray.forEach((fn, index) => {
    handlers[fn]?.((list.argsArray[index] ?? []) as unknown[]);
  });

  return { width: right - left, height, glyphs, shapes };
}

export async function readScore(
  doc: PdfDocument,
  ops: PdfOps,
): Promise<ScoreSource> {
  const outlines = new Map<string, string>();
  const pages: PageContent[] = [];

  for (let index = 1; index <= doc.numPages; index++) {
    pages.push(await readPage(await doc.getPage(index), ops, outlines));
  }

  return { pages, outlines };
}
