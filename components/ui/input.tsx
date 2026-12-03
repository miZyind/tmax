import { Input as InputPrimitive } from '@base-ui/react/input';

import { cn } from '@/lib/utils';

import type { ComponentProps } from 'react';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <InputPrimitive
      data-slot='input'
      className={cn(
        'h-10 w-full min-w-0 rounded-md bg-input px-3 text-base shadow-[inset_0_0_0_1px_var(--border)] transition-shadow outline-none select-text placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}
