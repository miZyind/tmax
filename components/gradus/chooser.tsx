import { AudioLines, Check, FileMusic } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';

import { Controls } from '@/components/gradus/controls';
import { Keyboard } from '@/components/gradus/keyboard';
import { Title } from '@/components/gradus/title';
import { Zoom } from '@/components/gradus/zoom';
import { Spinner } from '@/components/ui/spinner';
import { buildPiece } from '@/lib/gradus/files';
import { useRail } from '@/lib/gradus/hooks';
import { ScoreError } from '@/lib/gradus/model';
import { createIdlePlayer } from '@/lib/gradus/player';
import { cn } from '@/lib/utils';

import type { Stage } from '@/lib/gradus/analyse';
import type { StoredPiece } from '@/lib/gradus/model';
import type { LucideIcon } from 'lucide-react';
import type { ChangeEvent, ReactNode } from 'react';

interface Props {
  menu: ReactNode;
  onDone: (piece: StoredPiece) => Promise<void>;
}

interface Kind {
  title: string;
  format: string;
  accept: string;
  types: string[];
  extensions: string[];
  icon: LucideIcon;
  delay: string;
}

interface DiscProps {
  kind: Kind;
  file: File | null;
  disabled: boolean;
  onPick: (file: File) => void;
  onReject: (message: string) => void;
}

const SPINNER_SIZE = 18;
const DISC_ICON = { size: 34, strokeWidth: 1.8 };
const CHECK_ICON = { size: 12, strokeWidth: 3.2 };
const PULSE =
  'animate-gradus-breath group-hover:animate-none motion-reduce:animate-none';
const SCORE: Kind = {
  title: 'Score',
  format: 'MusicXML',
  accept:
    '.musicxml,.mxl,.xml,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml',
  types: [
    'application/vnd.recordare.musicxml+xml',
    'application/vnd.recordare.musicxml',
  ],
  extensions: ['.musicxml', '.mxl', '.xml'],
  icon: FileMusic,
  delay: '[animation-delay:1.4s]',
};
const RECORDING: Kind = {
  title: 'Recording',
  format: 'MP3',
  accept: 'audio/mpeg,.mp3',
  types: ['audio/mpeg'],
  extensions: ['.mp3'],
  icon: AudioLines,
  delay: '[animation-delay:1.8s]',
};
const STAGES: Record<Stage, string> = {
  score: 'Reading the score…',
  recording: 'Matching the recording to the score…',
};

function Disc({ kind, file, disabled, onPick, onReject }: DiscProps) {
  const { title, format, accept, types, extensions, icon: Icon, delay } = kind;
  const pulse = file ? null : [PULSE, delay];
  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const picked = event.target.files?.item(0) ?? null;
      const name = picked?.name.toLowerCase() ?? '';
      const fits =
        types.includes(picked?.type ?? '') ||
        extensions.some((extension) => name.endsWith(extension));

      event.target.value = '';

      if (picked && fits) {
        onPick(picked);
      } else if (picked) {
        onReject(`Only ${format} files work for the ${title.toLowerCase()}.`);
      }
    },
    [title, format, types, extensions, onPick, onReject],
  );

  return (
    <label
      className={cn(
        'group relative grid size-[min(9.5rem,38vw)] cursor-pointer place-items-center rounded-full border-2 border-transparent text-muted-foreground outline-offset-4 outline-gradus-tint transition duration-200 ease-out hover:scale-105 hover:border-gradus-tint hover:bg-popover hover:text-gradus-tint hover:ring-6 hover:ring-gradus-tint/20 has-focus-visible:outline-2 active:scale-100',
        file && 'text-gradus-tint',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <input
        type='file'
        accept={accept}
        disabled={disabled}
        aria-label={`${title} (${format})`}
        onChange={onChange}
        className='sr-only'
      />
      <span
        className={cn(
          'grid w-full justify-items-center gap-1 px-4 text-center [--gradus-rest:var(--muted-foreground)]',
          pulse,
        )}
      >
        <span className='relative'>
          <Icon {...DISC_ICON} aria-hidden='true' />
          {file ? (
            <span className='absolute -top-2 -right-4 grid size-5 place-items-center rounded-full bg-gradus-tint text-popover'>
              <Check {...CHECK_ICON} aria-hidden='true' />
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            'font-semibold text-foreground [--gradus-rest:var(--foreground)]',
            pulse,
          )}
        >
          {title}
        </span>
        <span className='max-w-full truncate text-xs'>
          {file ? file.name : format}
        </span>
      </span>
    </label>
  );
}

export function Chooser({ menu, onDone }: Props) {
  const rail = useRail();
  const player = useMemo(createIdlePlayer, []);
  const [score, setScore] = useState<File | null>(null);
  const [recording, setRecording] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = stage !== null;
  const analyse = useCallback(
    async (sheet: File, sound: File | null) => {
      setError(null);
      setStage('score');

      try {
        await onDone(await buildPiece(sheet, sound, setStage));
      } catch (cause) {
        setError(
          cause instanceof ScoreError
            ? cause.message
            : 'The files could not be analysed.',
        );
      } finally {
        setStage(null);
      }
    },
    [onDone],
  );
  const onScore = useCallback(
    (file: File) => {
      setError(null);
      setScore(file);

      if (recording) {
        void analyse(file, recording);
      }
    },
    [recording, analyse],
  );
  const onPiano = useCallback(() => {
    if (score) {
      void analyse(score, null);
    }
  }, [score, analyse]);
  const onRecording = useCallback(
    (file: File) => {
      setError(null);
      setRecording(file);

      if (score) {
        void analyse(score, file);
      }
    },
    [score, analyse],
  );

  return (
    <div className='relative flex h-full flex-col select-none'>
      <main
        aria-label='Score'
        className={cn(
          'flex min-h-0 flex-1 flex-col items-center overflow-auto px-4 pt-[max(2.5rem,10vh)] pb-4',
          rail && 'pr-19',
        )}
      >
        <Title />
        <div className='flex flex-1 flex-col items-center justify-center gap-5 py-4'>
          <div className='flex gap-5'>
            <Disc
              kind={SCORE}
              file={score}
              disabled={busy}
              onPick={onScore}
              onReject={setError}
            />
            <Disc
              kind={RECORDING}
              file={recording}
              disabled={busy}
              onPick={onRecording}
              onReject={setError}
            />
          </div>
          <div className='flex min-h-10 max-w-sm items-start justify-center text-center text-sm text-muted-foreground'>
            {stage ? (
              <div role='status' className='flex items-center gap-2'>
                <Spinner size={SPINNER_SIZE} />
                {STAGES[stage]}
              </div>
            ) : null}
            {error && !stage ? (
              <p role='alert' className='text-danger-foreground'>
                {error}
              </p>
            ) : null}
            {score && !recording && !stage && !error ? (
              <button
                type='button'
                onClick={onPiano}
                className='rounded-full px-3.5 py-1.5 font-semibold text-gradus-tint shadow-[inset_0_0_0_1px_var(--border)] outline-offset-2 outline-gradus-tint hover:bg-popover focus-visible:outline-2'
              >
                Play it with the built-in piano
              </button>
            ) : null}
          </div>
        </div>
      </main>
      <footer
        className={cn(
          'grid justify-items-center bg-background',
          rail && 'pr-19 pl-3',
        )}
      >
        {rail ? null : (
          <Controls
            disabled
            player={player}
            menu={menu}
            vertical={false}
            className='mt-1.5'
          />
        )}
        <div
          aria-hidden='true'
          className={cn(
            'relative box-content flex h-[clamp(52px,11vh,88px)] overflow-hidden rounded-t border-t-3 border-popover bg-input pb-[env(safe-area-inset-bottom)]',
            rail ? 'mt-2 w-full' : 'mt-1.5 w-[calc(100%-1.5rem)]',
          )}
        >
          <Keyboard player={player} />
        </div>
      </footer>
      {rail ? (
        <div className='absolute inset-y-0 right-3 grid grid-rows-[1fr_auto_1fr] gap-3 py-3'>
          <Controls
            disabled
            vertical
            player={player}
            menu={menu}
            className='row-start-2'
          />
          <Zoom player={player} className='row-start-3 self-end' />
        </div>
      ) : null}
    </div>
  );
}
