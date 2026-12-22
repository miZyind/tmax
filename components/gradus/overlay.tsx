import { useMemo } from 'react';

import { usePlayerState } from '@/lib/gradus/hooks';
import { bandOf, loopBands, markBand } from '@/lib/gradus/timeline';
import { cn } from '@/lib/utils';

import type { Piece } from '@/lib/gradus/model';
import type { Player } from '@/lib/gradus/player';

interface Props {
  piece: Piece;
  player: Player;
}

export function Overlay({ piece, player }: Props) {
  const { timeline } = player;
  const { loop, picking, first, hover, measure } = usePlayerState(player);
  const bands = useMemo(
    () => (loop.on ? loopBands(piece, timeline, loop) : []),
    [piece, timeline, loop],
  );
  const measures = useMemo(
    () => piece.measures.map((item) => bandOf(piece, item, item.x0, item.x1)),
    [piece],
  );
  const marks = [
    { name: 'first', index: first },
    { name: 'hover', index: hover },
  ];

  return (
    <>
      {bands.map((item) => (
        <div
          key={item.measure}
          style={item.band}
          className={cn(
            'pointer-events-none absolute bg-gradus-loop-edge/12 shadow-[inset_0_2px_0_var(--gradus-loop-edge),inset_0_-2px_0_var(--gradus-loop-edge)]',
            item.opens && 'rounded-l-[5px] border-l-3 border-gradus-loop-edge',
            item.closes && 'rounded-r-[5px] border-r-3 border-gradus-loop-edge',
          )}
        />
      ))}
      {measures.map((band, index) => (
        <button
          key={piece.measures[index].n}
          type='button'
          style={band}
          aria-label={`Measure ${index + 1}`}
          className={cn(
            'absolute rounded',
            index === measure && 'bg-primary/7',
            picking &&
              'cursor-crosshair outline-1 -outline-offset-2 outline-gradus-loop-edge outline-dashed',
          )}
          onClick={(event) =>
            player.tap(index, event.detail ? event.clientX : null)
          }
          onPointerMove={(event) =>
            event.pointerType === 'mouse' && player.hover(index, event.clientX)
          }
        />
      ))}
      {marks.map(({ name, index }) =>
        index === null ? null : (
          <div
            key={name}
            style={markBand(piece, timeline, index)}
            className={cn(
              'pointer-events-none absolute rounded-md outline-2 -outline-offset-2 outline-gradus-loop-edge',
              name === 'hover' && 'outline-dashed',
            )}
          />
        ),
      )}
    </>
  );
}
