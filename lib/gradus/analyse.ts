import { alignRecording, eventsOf } from '@/lib/gradus/audio';
import { beatTimes, soundingNotes } from '@/lib/gradus/sounding';

import type { Engraving, Recording, Sheet } from '@/lib/gradus/model';
import type { Notation } from '@/lib/gradus/notation';

export type Stage = 'score' | 'recording';

interface Analysis extends Sheet {
  even?: Sheet;
}

const ATTACK = 0.012;

export async function analyse(
  notation: Notation,
  recording: Recording,
  report: (stage: Stage) => Promise<void>,
): Promise<Analysis> {
  const { score, space, noteWidth, engraving, even } = notation;
  const length = score.measures.reduce(
    (sum, measure) => sum + measure.length,
    0,
  );

  await report('recording');

  const { onsets, end } = await alignRecording(
    recording,
    eventsOf(score),
    length,
    async () => report('recording'),
  );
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
      attack: ATTACK,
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
