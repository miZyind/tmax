import { LogInIcon } from 'lucide-react';
import { useCallback } from 'react';

import { Input as InputPrimitive } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import type { ChangeEvent, RefObject } from 'react';

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  isValidOutput: boolean;
  onChange: (value: string) => void;
}

export function Input({
  inputRef,
  value,
  isValidOutput,
  onChange: onChangeRef,
}: Props) {
  const intent = isValidOutput
    ? 'text-success-foreground [&_input]:ring-2 [&_input]:ring-success'
    : 'text-danger-foreground [&_input]:ring-2 [&_input]:ring-danger';
  const onChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => onChangeRef(e.target.value),
    [onChangeRef],
  );

  return (
    <div className='flex flex-col gap-1.5'>
      <label htmlFor='hctk-input' className='text-base select-none'>
        Input
      </label>
      <div className={cn('relative', value.length && intent)}>
        <LogInIcon className='pointer-events-none absolute top-3 left-3 size-4' />
        <InputPrimitive
          value={value}
          ref={inputRef}
          id='hctk-input'
          onChange={onChange}
          className='pl-10 text-foreground'
          placeholder='Input HantChar...'
        />
      </div>
    </div>
  );
}
