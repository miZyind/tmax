import { LogOutIcon } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';

import { Input } from '@/components/ui/input';
import { Popover, PopoverContent } from '@/components/ui/popover';

import type { MouseEvent } from 'react';

interface Props {
  value: string;
  isValidOutput: boolean;
}

export function Output({ value, isValidOutput }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const onClick = useCallback(
    (e: MouseEvent<HTMLInputElement>) => {
      e.currentTarget.select();
      setCopied(true);

      return navigator.clipboard.writeText(value);
    },
    [value],
  );

  return (
    <div className='flex flex-col gap-1.5'>
      <label htmlFor='hctk-output' className='text-base select-none'>
        Output
      </label>
      <div className='relative'>
        <LogOutIcon className='pointer-events-none absolute top-3 left-3 size-4' />
        <Input
          readOnly
          ref={ref}
          value={value}
          id='hctk-output'
          onClick={onClick}
          disabled={!isValidOutput}
          className='cursor-copy pl-10'
          placeholder='Output keyboard keys...'
        />
        <Popover open={copied && isValidOutput} onOpenChange={setCopied}>
          <PopoverContent
            side='left'
            anchor={ref}
            initialFocus={false}
            className='p-1.25 select-none'
          >
            Copied!
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
