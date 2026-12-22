export type Point = [number, number];

export interface Segment {
  op: 'M' | 'L' | 'C' | 'Z';
  points: Point[];
}

export interface Shape {
  segments: Segment[];
  stroke: number | null;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Glyph {
  code: number;
  font: string;
  symbol: string;
  size: number;
  tall: number;
  x: number;
  y: number;
  advance: number;
}

export interface PageContent {
  width: number;
  height: number;
  glyphs: Glyph[];
  shapes: Shape[];
}

export interface ScoreSource {
  pages: PageContent[];
  outlines: Map<string, string>;
}

export interface Measure {
  n: number;
  page: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  cols: number[];
}

export interface StaffSystem {
  index: number;
  page: number;
  lines: number[];
  y0: number;
  y1: number;
  measures: Measure[];
  body: number;
  prefixEnd: number;
  pedalY: number | null;
}

export interface Reach {
  page: number;
  system: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Layout {
  systems: StaffSystem[];
  reaches: Reach[];
  measures: Measure[];
  notationFont: string;
  glyphSize: number;
  noteWidth: number;
  staffStroke: number;
  headerLimit: number;
}

export interface ScoreNote {
  column: number;
  staff: number;
  midi: number;
  length: number;
}

export interface MeasureNotes {
  length: number;
  positions: number[];
  notes: ScoreNote[];
}

export interface Meter {
  barLength: number;
  beatLength: number;
}

export interface PlacedMeasure {
  n: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  x: number[];
}

export interface Engraving {
  svg: string;
  width: number;
  height: number;
  title: string;
  measures: PlacedMeasure[];
}

export interface Tie {
  from: [number, number];
  to: [number, number];
}

export interface Recording {
  channels: Float32Array[];
  sampleRate: number;
}

export interface ScoreNotes {
  measures: MeasureNotes[];
  meter: Meter;
}

export interface Timing {
  onsets: number[][];
  end: number;
}

export interface PieceMeasure extends PlacedMeasure {
  t: number[];
}

export type PieceNote = [number, number, number];

export interface PieceBeat {
  t: number;
  strong: boolean;
}

export interface Piece {
  title: string;
  width: number;
  height: number;
  space: number;
  noteWidth: number;
  attack: number;
  end: number;
  measures: PieceMeasure[];
  notes: PieceNote[];
  beats: PieceBeat[];
}

export interface Sheet {
  piece: Piece;
  svg: string;
}

export interface StoredPiece extends Sheet {
  recording: Blob;
  even?: Sheet;
}

export interface SavedPiece extends StoredPiece {
  id: string;
  added: number;
}

export interface PieceEntry {
  id: string;
  title: string;
  added: number;
}

export interface Library {
  entries: PieceEntry[];
  current: SavedPiece | null;
}

export class ScoreError extends Error {}
