import { useCallback, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import type { ChangeEvent, SyntheticEvent } from 'react';

interface Props {
  error: string | null;
  busy: boolean;
  onSubmit: (token: string) => Promise<void>;
}

export function Gate({ error, busy, onSubmit }: Props) {
  const [token, setToken] = useState('');
  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setToken(event.target.value),
    [],
  );
  const onFormSubmit = useCallback(
    async (event: SyntheticEvent) => {
      event.preventDefault();
      await onSubmit(token.trim());
    },
    [onSubmit, token],
  );

  return (
    <div className='flex h-full items-center justify-center p-4'>
      <form
        onSubmit={onFormSubmit}
        className='flex w-full max-w-xs flex-col gap-3'
      >
        <label htmlFor='music-token' className='text-muted-foreground'>
          Enter the access token to open the practice viewer.
        </label>
        <Input
          required
          autoFocus
          id='music-token'
          type='password'
          autoComplete='current-password'
          value={token}
          onChange={onChange}
        />
        {error ? (
          <p role='alert' className='text-danger-foreground'>
            {error}
          </p>
        ) : null}
        <Button type='submit' size='lg' disabled={busy || !token.trim()}>
          Unlock
        </Button>
      </form>
    </div>
  );
}
