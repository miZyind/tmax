import { analyseNotation, analysePdf } from '@/lib/gradus/analyse';
import { ANALYSIS_RATE } from '@/lib/gradus/audio';
import { ScoreError } from '@/lib/gradus/model';
import { readNotation } from '@/lib/gradus/notation';

import type { Stage } from '@/lib/gradus/analyse';
import type { Recording, StoredPiece } from '@/lib/gradus/model';
import type createVerovioModule from 'verovio/wasm';

interface Engine {
  default: typeof createVerovioModule;
}

const YIELD_EVERY = 50;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46];
const ZIP_MAGIC = [0x50, 0x4b];

function paced(report: (stage: Stage) => void) {
  const pace = { yielded: performance.now() };

  return async (stage: Stage) => {
    report(stage);

    if (performance.now() - pace.yielded > YIELD_EVERY) {
      pace.yielded = performance.now();
      await new Promise((resolve) => {
        setTimeout(resolve);
      });
    }
  };
}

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

async function fromPdf(
  score: Blob,
  recording: Blob,
  report: (stage: Stage) => void,
): Promise<StoredPiece> {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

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
    const { piece, svg } = await analysePdf(doc, pdf.OPS, sound, paced(report));

    return { piece, svg, recording };
  } finally {
    void task.destroy();
  }
}

async function fromNotation(
  score: Blob,
  recording: Blob,
  isPacked: boolean,
  report: (stage: Stage) => void,
): Promise<StoredPiece> {
  report('score');

  const [{ default: engine }, { VerovioToolkit }, data, sound] =
    await Promise.all([
      import('verovio/wasm?url'),
      import('verovio/esm'),
      isPacked ? score.arrayBuffer() : score.text(),
      decode(recording),
    ]);
  const { default: createModule } = (await import(
    /* @vite-ignore */ engine
  )) as Engine;
  const toolkit = new VerovioToolkit(await createModule());

  try {
    const analysis = await analyseNotation(
      readNotation(toolkit, data),
      sound,
      paced(report),
    );

    return { ...analysis, recording };
  } finally {
    toolkit.destroy();
  }
}

export async function buildPiece(
  score: Blob,
  recording: Blob,
  report: (stage: Stage) => void,
): Promise<StoredPiece> {
  const head = new Uint8Array(
    await score.slice(0, PDF_MAGIC.length).arrayBuffer(),
  );
  const startsWith = (magic: number[]) =>
    magic.every((byte, index) => head[index] === byte);

  return startsWith(PDF_MAGIC)
    ? fromPdf(score, recording, report)
    : fromNotation(score, recording, startsWith(ZIP_MAGIC), report);
}
