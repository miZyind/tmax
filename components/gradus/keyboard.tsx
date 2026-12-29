import { useMemo } from 'react';

import { usePlayerState } from '@/lib/gradus/hooks';
import { keyRange, readLit } from '@/lib/gradus/timeline';
import { cn } from '@/lib/utils';

import type { Player } from '@/lib/gradus/player';

interface Props {
  player: Player;
  silent?: number[];
}

const OCTAVE = 12;
const BLACK_KEYS = [1, 3, 6, 8, 10];
const BLACK_WIDTH = 0.62;
const PERCENT = 100;
const NONE: number[] = [];

export function Keyboard({ player, silent = NONE }: Props) {
  const { lit, wide } = usePlayerState(player);
  const { whites, blacks } = useMemo(() => {
    const [low, high] = keyRange(player.timeline, wide);
    const pitches = Array.from({ length: high - low + 1 }, (_, at) => low + at);
    const isBlack = (midi: number) => BLACK_KEYS.includes(midi % OCTAVE);

    return {
      whites: pitches.filter((midi) => !isBlack(midi)),
      blacks: pitches.filter(isBlack),
    };
  }, [player, wide]);
  const pressed = readLit(lit, silent);
  const share = (value: number) => `${(value / whites.length) * PERCENT}%`;

  return (
    <>
      {whites.map((midi) => (
        <div
          key={midi}
          className={cn(
            'flex-1 rounded-b-[3px] border-l border-muted-foreground bg-gradus-key first:border-l-0',
            pressed.has(midi) && 'bg-ring',
            pressed.get(midi) && 'bg-gradus-loop',
          )}
        />
      ))}
      {blacks.map((midi) => (
        <div
          key={midi}
          style={{
            left: share(whites.indexOf(midi - 1) + 1),
            width: share(BLACK_WIDTH),
          }}
          className={cn(
            'absolute top-0 h-[62%] -translate-x-1/2 rounded-b-sm bg-input',
            pressed.has(midi) && 'bg-primary',
            pressed.get(midi) && 'bg-gradus-loop-edge',
          )}
        />
      ))}
    </>
  );
}
