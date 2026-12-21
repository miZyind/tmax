import { useCallback, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { buildPiece } from '@/lib/music/files';
import { ScoreError } from '@/lib/music/model';

import type { Stage } from '@/lib/music/analyse';
import type { StoredPiece } from '@/lib/music/model';
import type { ChangeEvent, SyntheticEvent } from 'react';

interface Props {
  onDone: (piece: StoredPiece) => Promise<void>;
  onCancel: (() => void) | null;
}

interface PickerProps {
  name: string;
  label: string;
  accept: string;
  disabled: boolean;
  onPick: (file: File | null) => void;
}

const SPINNER_SIZE = 18;
const STAGES: Record<Stage, string> = {
  score: 'Reading the score…',
  recording: 'Matching the recording to the score…',
  layout: 'Laying out the score…',
};

function Picker({ name, label, accept, disabled, onPick }: PickerProps) {
  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onPick(event.target.files?.item(0) ?? null),
    [onPick],
  );

  return (
    <label className='flex flex-col gap-1.5'>
      {label}
      <input
        required
        type='file'
        name={name}
        accept={accept}
        disabled={disabled}
        onChange={onChange}
        className='w-full rounded-md bg-input p-1.5 text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)] file:mr-3 file:rounded-sm file:bg-secondary file:px-2.5 file:py-1 file:text-secondary-foreground disabled:opacity-60'
      />
    </label>
  );
}

export function Upload({ onDone, onCancel }: Props) {
  const [score, setScore] = useState<File | null>(null);
  const [recording, setRecording] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = stage !== null;
  const onSubmit = useCallback(
    async (event: SyntheticEvent) => {
      event.preventDefault();

      if (score && recording) {
        setError(null);
        setStage('score');

        try {
          await onDone(await buildPiece(score, recording, setStage));
        } catch (cause) {
          setError(
            cause instanceof ScoreError
              ? cause.message
              : 'The files could not be analysed.',
          );
        } finally {
          setStage(null);
        }
      }
    },
    [score, recording, onDone],
  );

  return (
    <div className='flex h-full items-center justify-center overflow-auto p-4'>
      <form onSubmit={onSubmit} className='flex w-full max-w-sm flex-col gap-4'>
        <p className='text-muted-foreground'>
          Choose a piano score exported as a PDF from notation software and a
          recording of the same piece. Both stay in this browser.
        </p>
        <Picker
          name='score'
          label='Score (PDF)'
          accept='application/pdf,.pdf'
          disabled={busy}
          onPick={setScore}
        />
        <Picker
          name='recording'
          label='Recording (audio)'
          accept='audio/*'
          disabled={busy}
          onPick={setRecording}
        />
        {error ? (
          <p role='alert' className='text-danger-foreground'>
            {error}
          </p>
        ) : null}
        {stage ? (
          <div role='status' className='flex items-center gap-2'>
            <Spinner size={SPINNER_SIZE} />
            {STAGES[stage]}
          </div>
        ) : null}
        <div className='flex gap-2'>
          <Button
            size='lg'
            type='submit'
            className='flex-1'
            disabled={busy || !score || !recording}
          >
            Analyse
          </Button>
          {onCancel ? (
            <Button
              size='lg'
              variant='secondary'
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
