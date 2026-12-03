import { cva } from 'class-variance-authority';

import { Button as ButtonPrimitive } from '@base-ui/react/button';

import { cn } from '@/lib/utils';

import type { VariantProps } from 'class-variance-authority';

const buttonVariants = cva(
  'relative inline-flex shrink-0 items-center justify-center rounded-md font-normal whitespace-nowrap shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)] transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-muted',
        success:
          'bg-success text-primary-foreground hover:bg-success-hover active:bg-success-hover',
      },
      size: {
        default: 'h-7.5 gap-1.5 px-2.5 text-sm',
        lg: 'h-10 gap-2 px-4 text-base',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot='button'
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
