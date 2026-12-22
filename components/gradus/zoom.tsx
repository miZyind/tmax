import { ZoomIn } from 'lucide-react';

import { BAR_ICON, BAR_SHELL } from '@/components/gradus/controls';
import { Slider } from '@/components/ui/slider';
import { useScale } from '@/lib/gradus/hooks';
import { cn } from '@/lib/utils';

import type { Player } from '@/lib/gradus/player';

interface Props {
  player: Player;
  className?: string;
}

const PERCENT = 100;

export function Zoom({ player, className }: Props) {
  const { zoom, min } = useScale(player);
  const percent = Math.round(zoom * PERCENT);
  const low = Math.round(min * PERCENT);

  return (
    <div
      role='group'
      aria-label='Zoom'
      className={cn(
        BAR_SHELL,
        'flex w-13 flex-col items-center gap-2.5 py-3 text-gradus-tint',
        className,
      )}
    >
      <ZoomIn {...BAR_ICON} aria-hidden='true' />
      <Slider
        label='Zoom'
        orientation='vertical'
        className='h-24 text-gradus-tint'
        min={Math.min(low, PERCENT - 1)}
        max={PERCENT}
        value={percent}
        disabled={low >= PERCENT}
        onValueChange={(value) =>
          player.zoom(value <= low ? min : value / PERCENT)
        }
        onValueCommitted={player.settle}
      />
      <output
        aria-label='Zoom level'
        className='text-[13px] font-semibold tabular-nums'
      >
        {percent}%
      </output>
    </div>
  );
}
