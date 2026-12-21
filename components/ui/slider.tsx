import { Slider as SliderPrimitive } from '@base-ui/react/slider';

import { cn } from '@/lib/utils';

interface Props extends SliderPrimitive.Root.Props<number> {
  label: string;
}

export function Slider({ className, label, ...props }: Props) {
  return (
    <SliderPrimitive.Root
      data-slot='slider'
      thumbAlignment='edge'
      className={cn('text-primary', className)}
      {...props}
    >
      <SliderPrimitive.Control className='flex touch-none items-center justify-center select-none data-disabled:opacity-40 data-[orientation=horizontal]:h-5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-5'>
        <SliderPrimitive.Track
          data-slot='slider-track'
          className='relative rounded-full bg-secondary select-none data-[orientation=horizontal]:h-1 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1'
        >
          <SliderPrimitive.Indicator
            data-slot='slider-range'
            className='rounded-full bg-current select-none'
          />
          <SliderPrimitive.Thumb
            data-slot='slider-thumb'
            getAriaLabel={() => label}
            className='size-3.5 rounded-full bg-foreground shadow-sm outline-offset-2 outline-current select-none has-focus-visible:outline-2'
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}
