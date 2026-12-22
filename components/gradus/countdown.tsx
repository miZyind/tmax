import { usePlayerState } from '@/lib/gradus/hooks';

import type { Player } from '@/lib/gradus/player';

interface Props {
  player: Player;
}

export function Countdown({ player }: Props) {
  const { countdown } = usePlayerState(player);

  return countdown === null ? null : (
    <div
      aria-hidden='true'
      className='absolute inset-0 grid animate-in place-items-center bg-gradus-veil duration-150 fade-in'
    >
      {countdown > 0 ? (
        <span
          key={countdown}
          className='animate-in text-[min(40cqmin,14rem)] leading-none font-bold text-foreground tabular-nums duration-200 text-shadow-lg zoom-in-125 fade-in'
        >
          {countdown}
        </span>
      ) : null}
    </div>
  );
}
