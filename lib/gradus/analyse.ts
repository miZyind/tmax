import { alignRecording, eventsOf } from '@/lib/gradus/audio';
import { engrave } from '@/lib/gradus/engrave';
import { SPACE, findLayout, normalise } from '@/lib/gradus/layout';
import { readNotes } from '@/lib/gradus/notes';
import { readScore } from '@/lib/gradus/pdf';
import { beatTimes, soundingNotes } from '@/lib/gradus/sounding';

import type { AlignEvent } from '@/lib/gradus/audio';
import type {
  Engraving,
  Recording,
  ScoreNotes,
  Sheet,
  Tie,
} from '@/lib/gradus/model';
import type { Notation } from '@/lib/gradus/notation';
import type { PdfDocument, PdfOps } from '@/lib/gradus/pdf';

export type Stage = 'score' | 'recording' | 'layout';

interface Analysis extends Sheet {
  even?: Sheet;
}

interface Source {
  score: ScoreNotes;
  space: number;
  noteWidth: number;
  even: Engraving | null;
  engrave: (events: AlignEvent[], matched: boolean[]) => Engraving;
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

async function build(
  source: Source,
  recording: Recording,
  report: (stage: Stage) => Promise<void>,
): Promise<Analysis> {
  const { score, space, noteWidth, even } = source;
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

  const notes = soundingNotes(score, onsets, end);
  const beats = beatTimes(score, onsets, end);
  const sheetOf = (engraving: Engraving): Sheet => ({
    svg: engraving.svg,
    piece: {
      title: engraving.title,
      width: engraving.width,
      height: engraving.height,
      space,
      noteWidth,
      attack: ATTACK,
      end,
      measures: engraving.measures.map((measure) => ({
        ...measure,
        t: onsets[measure.n],
      })),
      notes,
      beats,
    },
  });

  return {
    ...sheetOf(source.engrave(events, matched)),
    ...(even ? { even: sheetOf(even) } : {}),
  };
}

export async function analysePdf(
  doc: PdfDocument,
  ops: PdfOps,
  recording: Recording,
  report: (stage: Stage) => Promise<void>,
): Promise<Analysis> {
  await report('score');

  const source = normalise(await readScore(doc, ops));
  const layout = findLayout(source);
  const score = readNotes(source, layout);

  return build(
    {
      score,
      space: SPACE,
      noteWidth: layout.noteWidth,
      even: null,
      engrave: (events, matched) =>
        engrave(
          source,
          layout,
          score.measures[0].length < score.meter.barLength,
          heldOver(score, events, matched),
          score.numbers,
        ),
    },
    recording,
    report,
  );
}

export async function analyseNotation(
  notation: Notation,
  recording: Recording,
  report: (stage: Stage) => Promise<void>,
): Promise<Analysis> {
  return build(
    {
      score: notation.score,
      space: notation.space,
      noteWidth: notation.noteWidth,
      even: notation.even,
      engrave: () => notation.engraving,
    },
    recording,
    report,
  );
}
