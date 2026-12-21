import { alignRecording, eventsOf } from '@/lib/music/audio';
import { engrave } from '@/lib/music/engrave';
import { SPACE, findLayout, normalise } from '@/lib/music/layout';
import { beatTimes, readNotes, soundingNotes } from '@/lib/music/notes';
import { readScore } from '@/lib/music/pdf';

import type { AlignEvent } from '@/lib/music/audio';
import type { Piece, Recording, ScoreNotes, Tie } from '@/lib/music/model';
import type { PdfDocument, PdfOps } from '@/lib/music/pdf';

export type Stage = 'score' | 'recording' | 'layout';

interface Analysis {
  piece: Piece;
  svg: string;
}

const ATTACK = 0.012;

function heldOver(
  score: ScoreNotes,
  events: AlignEvent[],
  matched: boolean[],
): Tie[] {
  const columns = events.map((event, index) => {
    const first = events.findIndex((item) => item.measure === event.measure);

    return index - first;
  });

  return events.flatMap((event, index): Tie[] => {
    const previous = index > 0 ? events[index - 1] : event;
    const isHeld =
      index > 0 &&
      !matched[index] &&
      event.struck.length > 0 &&
      event.struck.length === previous.struck.length &&
      event.struck.every((note) => previous.struck.includes(note)) &&
      score.measures[previous.measure].notes
        .filter((note) => note.column === columns[index - 1])
        .every((note) => previous.position + note.length >= event.position);

    return isHeld
      ? [
          {
            from: [previous.measure, columns[index - 1]],
            to: [event.measure, columns[index]],
          },
        ]
      : [];
  });
}

export async function analyse(
  doc: PdfDocument,
  ops: PdfOps,
  recording: Recording,
  report: (stage: Stage) => Promise<void>,
): Promise<Analysis> {
  await report('score');

  const source = normalise(await readScore(doc, ops));
  const layout = findLayout(source);
  const score = readNotes(source, layout);
  const events = eventsOf(score);
  const length = score.measures.reduce(
    (sum, measure) => sum + measure.length,
    0,
  );

  await report('recording');

  const { onsets, end, matched } = await alignRecording(
    recording,
    events,
    length,
    async () => report('recording'),
  );

  await report('layout');

  const engraving = engrave(
    source,
    layout,
    score.measures[0].length < score.meter.barLength,
    heldOver(score, events, matched),
  );

  return {
    svg: engraving.svg,
    piece: {
      title: engraving.title,
      width: engraving.width,
      height: engraving.height,
      space: SPACE,
      noteWidth: layout.noteWidth,
      attack: ATTACK,
      end,
      measures: engraving.measures.map((measure) => ({
        ...measure,
        t: onsets[measure.n],
      })),
      notes: soundingNotes(score, onsets, end),
      beats: beatTimes(score, onsets, end),
    },
  };
}
