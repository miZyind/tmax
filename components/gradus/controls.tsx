import {
  CircleMinus,
  CirclePlus,
  Metronome,
  Pause,
  Play,
  Repeat,
  SkipBack,
  VolumeOff,
} from 'lucide-react';

import { usePlayerState } from '@/lib/gradus/hooks';
import { SPEED_MAX, SPEED_MIN } from '@/lib/gradus/player';
import { cn } from '@/lib/utils';

import type { Player } from '@/lib/gradus/player';
import type { ComponentProps, ReactNode } from 'react';

interface Props {
  player: Player;
  menu: ReactNode;
  vertical: boolean;
  disabled?: boolean;
  className?: string;
}

export const BAR_ICON = { size: 21, strokeWidth: 2.2 };
export const BAR_SHELL =
  'rounded-full bg-popover text-popover-foreground shadow-[inset_0_0_0_1px_var(--border),0_3px_10px_rgb(0_0_0/0.3)]';

const ICON = BAR_ICON;
const SOLID = { size: 21, strokeWidth: 0, fill: 'currentColor' };
const BADGE = { size: 10, strokeWidth: 2.6 };
const PERCENT = 100;
const SPEED_SLACK = 0.001;

export function BarButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type='button'
      className={cn(
        'grid size-9 flex-none place-items-center rounded-full outline-offset-2 outline-gradus-tint focus-visible:outline-2 disabled:opacity-35 max-[420px]:size-8 max-[350px]:size-7',
        className,
      )}
      {...props}
    />
  );
}

export function Controls({
  player,
  menu,
  vertical,
  disabled = false,
  className,
}: Props) {
  const { playing, speed, metro, solo, loop, picking } = usePlayerState(player);

  return (
    <div
      role='toolbar'
      aria-label='Playback'
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cn(
        BAR_SHELL,
        vertical
          ? 'flex w-13 flex-col items-center py-3'
          : 'grid grid-cols-[1fr_auto_1fr] items-center px-3 py-1.25 max-[350px]:px-2',
        className,
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-0.5',
          vertical && 'flex-col',
        )}
      >
        {menu}
        <BarButton
          title={solo ? 'Metronome only' : 'Metronome'}
          aria-label={
            solo ? 'Metronome only: the recording is muted' : 'Metronome'
          }
          aria-pressed={metro}
          disabled={disabled}
          onClick={player.toggleMetro}
          className='relative aria-pressed:bg-gradus-tint aria-pressed:text-popover'
        >
          <Metronome {...ICON} />
          {solo ? (
            <span className='absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-popover text-gradus-tint shadow-[0_0_0_1px_var(--border)]'>
              <VolumeOff {...BADGE} />
            </span>
          ) : null}
        </BarButton>
        <BarButton
          title='Repeat'
          aria-label='Repeat: pick the first and the last note on the score'
          aria-pressed={loop.on}
          disabled={disabled}
          onClick={player.toggleLoop}
          className={cn(
            'aria-pressed:bg-gradus-loop aria-pressed:text-popover',
            picking &&
              'text-gradus-loop shadow-[inset_0_0_0_2px_var(--gradus-loop)]',
          )}
        >
          <Repeat {...ICON} />
        </BarButton>
        <BarButton
          title='Back to the start'
          aria-label='Back to the start or to the repeat start'
          disabled={disabled}
          onClick={player.back}
        >
          <SkipBack {...ICON} fill='currentColor' />
        </BarButton>
      </div>
      <BarButton
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={disabled}
        onClick={player.togglePlay}
        className={cn(
          'size-10.5 bg-foreground text-popover',
          vertical
            ? 'my-2'
            : 'mx-2 max-[420px]:size-10 max-[350px]:mx-1 max-[350px]:size-9',
        )}
      >
        {playing ? <Pause {...SOLID} /> : <Play {...SOLID} />}
      </BarButton>
      <div
        className={cn(
          'flex items-center justify-between gap-0.5 text-gradus-tint',
          vertical && 'flex-col-reverse',
        )}
      >
        <BarButton
          title='Slower'
          aria-label='Slower'
          disabled={disabled || speed <= SPEED_MIN + SPEED_SLACK}
          onClick={player.slower}
        >
          <CircleMinus {...ICON} />
        </BarButton>
        <output
          aria-label='Playback speed'
          className={cn(
            'min-w-[2.9em] text-center text-[13px] font-semibold tabular-nums',
            vertical && 'py-1',
            disabled && 'opacity-35',
          )}
        >
          {Math.round(speed * PERCENT)}%
        </output>
        <BarButton
          title='Faster'
          aria-label='Faster'
          disabled={disabled || speed >= SPEED_MAX - SPEED_SLACK}
          onClick={player.faster}
        >
          <CirclePlus {...ICON} />
        </BarButton>
      </div>
    </div>
  );
}
