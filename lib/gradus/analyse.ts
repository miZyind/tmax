import { alignRecording, eventsOf } from '@/lib/gradus/audio';
import { beatTimes, soundingNotes, writtenTiming } from '@/lib/gradus/sounding';

import type {
  Engraving,
  Recording,
  ScoreNotes,
  Sheet,
  Timing,
} from '@/lib/gradus/model';
import type { Notation } from '@/lib/gradus/notation';

export type Stage = 'score' | 'recording';

interface Analysis extends Sheet {
  even?: Sheet;
}

const ATTACK = 0.012;

async function follow(
  score: ScoreNotes,
  recording: Recording,
  report: (stage: Stage) => Promise<void>,
): Promise<Timing> {
  const length = score.measures.reduce(
    (sum, measure) => sum + measure.length,
    0,
  );

  await report('recording');

  return alignRecording(recording, eventsOf(score), length, async () =>
    report('recording'),
  );
}

export async function analyse(
  notation: Notation,
  recording: Recording | null,
  report: (stage: Stage) => Promise<void>,
): Promise<Analysis> {
  const { score, space, noteWidth, engraving, even } = notation;
  const { onsets, end } = recording
    ? await follow(score, recording, report)
    : writtenTiming(score);
  const notes = soundingNotes(score, onsets, end);
  const beats = beatTimes(score, onsets, end);
  const sheetOf = (drawn: Engraving): Sheet => ({
    svg: drawn.svg,
    piece: {
      title: drawn.title,
      width: drawn.width,
      height: drawn.height,
      space,
      noteWidth,
      attack: recording ? ATTACK : 0,
      end,
      measures: drawn.measures.map((measure) => ({
        ...measure,
        t: onsets[measure.n],
      })),
      notes,
      beats,
    },
  });

  return {
    ...sheetOf(engraving),
    ...(even ? { even: sheetOf(even) } : {}),
  };
}
