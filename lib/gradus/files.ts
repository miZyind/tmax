import { analyse } from '@/lib/gradus/analyse';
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

export async function buildPiece(
  score: Blob,
  recording: Blob | null,
  report: (stage: Stage) => void,
): Promise<StoredPiece> {
  report('score');

  const head = new Uint8Array(
    await score.slice(0, ZIP_MAGIC.length).arrayBuffer(),
  );
  const isPacked = ZIP_MAGIC.every((byte, index) => head[index] === byte);
  const [{ default: engine }, { VerovioToolkit }, data, sound] =
    await Promise.all([
      import('verovio/wasm?url'),
      import('verovio/esm'),
      isPacked ? score.arrayBuffer() : score.text(),
      recording ? decode(recording) : null,
    ]);
  const { default: createModule } = (await import(
    /* @vite-ignore */ engine
  )) as Engine;
  const toolkit = new VerovioToolkit(await createModule());

  try {
    const analysis = await analyse(
      readNotation(toolkit, data),
      sound,
      paced(report),
    );

    return recording ? { ...analysis, recording } : analysis;
  } finally {
    toolkit.destroy();
  }
}
