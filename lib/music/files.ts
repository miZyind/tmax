import { analyse } from '@/lib/music/analyse';
import { ANALYSIS_RATE } from '@/lib/music/audio';
import { ScoreError } from '@/lib/music/model';

import type { Stage } from '@/lib/music/analyse';
import type { Recording, StoredPiece } from '@/lib/music/model';

const YIELD_EVERY = 50;

async function decode(file: Blob): Promise<Recording> {
  const context = new OfflineAudioContext(1, 1, ANALYSIS_RATE);
  const buffer = await context
    .decodeAudioData(await file.arrayBuffer())
    .catch(() => {
      throw new ScoreError('The recording could not be decoded.');
    });

  return {
    channels: Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
      buffer.getChannelData(channel),
    ),
    sampleRate: buffer.sampleRate,
  };
}

export async function buildPiece(
  score: Blob,
  recording: Blob,
  report: (stage: Stage) => void,
): Promise<StoredPiece> {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  const pace = { yielded: performance.now() };

  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  report('score');

  const task = pdf.getDocument({
    data: new Uint8Array(await score.arrayBuffer()),
    disableFontFace: true,
    fontExtraProperties: true,
  });

  try {
    const [doc, sound] = await Promise.all([
      task.promise.catch(() => {
        throw new ScoreError('The score could not be opened as a PDF.');
      }),
      decode(recording),
    ]);
    const { piece, svg } = await analyse(doc, pdf.OPS, sound, async (stage) => {
      report(stage);

      if (performance.now() - pace.yielded > YIELD_EVERY) {
        pace.yielded = performance.now();
        await new Promise((resolve) => {
          setTimeout(resolve);
        });
      }
    });

    return { piece, svg, recording };
  } finally {
    void task.destroy();
  }
}
