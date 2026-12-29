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

export interface Recording {
  channels: Float32Array[];
  sampleRate: number;
}

export interface Pace {
  position: number;
  time: number;
}

export interface ScoreNotes {
  measures: MeasureNotes[];
  meter: Meter;
  pace: Pace[];
}

export interface Timing {
  onsets: number[][];
  end: number;
}

export interface PieceMeasure extends PlacedMeasure {
  t: number[];
}

export type PieceNote = [number, number, number, number?];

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
  recording?: Blob;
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
