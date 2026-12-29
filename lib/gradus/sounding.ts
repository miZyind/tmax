import type {
  Pace,
  PieceBeat,
  PieceNote,
  ScoreNotes,
  Timing,
} from '@/lib/gradus/model';

const HALF = 2;
const TENTHS = 10;
const MILLISECONDS = 1000;
const LEAD_IN = 0.2;
const DEFAULT_PACE: Pace[] = [
  { position: 0, time: 0 },
  { position: 1, time: 0.25 },
];

function round(time: number) {
  return Math.round(time * MILLISECONDS) / MILLISECONDS;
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

    return round(Math.min(time, after));
  };
}

export function writtenTiming({ measures, pace }: ScoreNotes): Timing {
  const anchors = pace.length > 1 ? pace : DEFAULT_PACE;
  const timeAt = (position: number) => {
    const index = Math.max(
      1,
      anchors.findIndex((anchor, k) => k > 0 && anchor.position >= position),
    );
    const [from, to] = [anchors[index - 1], anchors[index]];
    const share = (position - from.position) / (to.position - from.position);

    return round(LEAD_IN + from.time + share * (to.time - from.time));
  };
  const origins = measures.reduce<number[]>(
    (starts, _, n) => [
      ...starts,
      n > 0 ? starts[n - 1] + measures[n - 1].length : 0,
    ],
    [],
  );
  const last = measures.length - 1;

  return {
    onsets: measures.map(({ positions }, n) =>
      positions.map((position) => timeAt(origins[n] + position)),
    ),
    end: timeAt(origins[last] + measures[last].length),
  };
}

export function soundingNotes(
  score: ScoreNotes,
  onsets: number[][],
  end: number,
): PieceNote[] {
  const origins: number[] = [];
  const clocks = score.measures.map((_, n) => {
    origins.push(n > 0 ? origins[n - 1] + score.measures[n - 1].length : 0);

    return timeline(score, onsets, end, n);
  });
  const timeAt = (position: number) => {
    const later = origins.findIndex((origin) => origin >= position);
    const n = Math.max(0, (later < 0 ? origins.length : later) - 1);

    return clocks[n](Math.min(position - origins[n], score.measures[n].length));
  };

  return score.measures.flatMap((measure, n) =>
    measure.notes
      .map((note): PieceNote => [
        onsets[n][note.column],
        timeAt(origins[n] + measure.positions[note.column] + note.length),
        note.midi,
        note.staff,
      ])
      .sort((a, b) => a[0] - b[0] || a[HALF] - b[HALF]),
  );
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
