import { useEffect, useMemo, useRef, useState } from 'react';

import { Controls } from '@/components/music/controls';
import { Keyboard } from '@/components/music/keyboard';
import { Overlay } from '@/components/music/overlay';
import { Zoom } from '@/components/music/zoom';
import { useObjectUrl, usePlayerState, useRail } from '@/lib/music/hooks';
import { createPlayer } from '@/lib/music/player';
import { cn } from '@/lib/utils';

import type { StoredPiece } from '@/lib/music/model';
import type { Player } from '@/lib/music/player';
import type { ReactNode } from 'react';

interface Props {
  stored: StoredPiece;
  kept: boolean;
  menu: ReactNode;
}

interface NoticeProps {
  player: Player;
  kept: boolean;
}

function Notice({ player, kept }: NoticeProps) {
  const { failed } = usePlayerState(player);
  const message = failed
    ? 'The recording could not be played.'
    : 'This browser could not keep the piece: it has to be chosen again next time.';

  return failed || !kept ? (
    <p
      role='alert'
      className='mt-2 rounded-full bg-music-loop px-3.5 py-1 text-[13px] font-semibold text-popover'
    >
      {message}
    </p>
  ) : null;
}

export function Viewer({ stored, kept, menu }: Props) {
  const { piece, svg, recording } = stored;
  const audio = useRef<HTMLAudioElement>(null);
  const stage = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const keys = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const rail = useRail();
  const image = useMemo(
    () => new Blob([svg], { type: 'image/svg+xml' }),
    [svg],
  );
  const score = useObjectUrl(image);
  const sound = useObjectUrl(recording);

  useEffect(() => {
    const created =
      audio.current &&
      stage.current &&
      sheet.current &&
      page.current &&
      cursor.current &&
      keys.current &&
      dock.current &&
      side.current
        ? createPlayer(piece, {
            audio: audio.current,
            stage: stage.current,
            sheet: sheet.current,
            page: page.current,
            cursor: cursor.current,
            keys: keys.current,
            dock: dock.current,
            rail: side.current,
          })
        : null;

    setPlayer(created);

    return () => created?.destroy();
  }, [piece]);

  return (
    <div className='relative h-full'>
      <main
        ref={stage}
        aria-label='Score'
        className='h-full touch-pan-x touch-pan-y overflow-auto overscroll-contain [scrollbar-gutter:stable]'
      >
        <div className='flex min-h-full w-max min-w-full flex-col'>
          <div className={cn('flex flex-1 flex-col', !rail && 'justify-end')}>
            <div ref={sheet}>
              <div
                ref={page}
                className='relative overflow-hidden rounded-sm bg-music-paper shadow-lg'
                style={{ aspectRatio: `${piece.width} / ${piece.height}` }}
              >
                <div
                  role='img'
                  aria-label={piece.title}
                  className='absolute inset-0 bg-size-[100%_100%]'
                  style={score ? { backgroundImage: `url(${score})` } : {}}
                />
                {player ? <Overlay piece={piece} player={player} /> : null}
                <div
                  ref={cursor}
                  className='pointer-events-none absolute min-w-[3px] rounded-[3px] bg-primary/60 transition-[box-shadow,background-color] duration-200 ease-out data-beat:bg-primary data-beat:transition-none data-wait:opacity-45 data-[beat=strong]:ring-9 data-[beat=strong]:ring-primary/50 data-[beat=weak]:ring-5 data-[beat=weak]:ring-primary/40'
                />
              </div>
            </div>
          </div>
          <footer
            ref={dock}
            className='sticky bottom-0 left-0 z-10 grid justify-items-center bg-background'
          >
            {player ? <Notice player={player} kept={kept} /> : null}
            {player && !rail ? (
              <Controls
                player={player}
                menu={menu}
                vertical={false}
                className='mt-1.5'
              />
            ) : null}
            <div
              ref={keys}
              aria-hidden='true'
              className={cn(
                'relative box-content flex h-[clamp(52px,11vh,88px)] max-w-full overflow-hidden rounded-t border-t-3 border-popover bg-input pb-[env(safe-area-inset-bottom)]',
                rail ? 'mt-2' : 'mt-1.5',
              )}
            >
              {player ? <Keyboard player={player} /> : null}
            </div>
          </footer>
        </div>
      </main>
      <div
        ref={side}
        className={
          rail
            ? 'pointer-events-none absolute inset-y-0 left-0 z-20 grid grid-rows-[1fr_auto_1fr] gap-3 py-3 transition-[translate] duration-200 ease-out'
            : 'hidden'
        }
      >
        {player && rail ? (
          <>
            <Controls
              player={player}
              menu={menu}
              vertical
              className='pointer-events-auto row-start-2'
            />
            <Zoom
              player={player}
              className='pointer-events-auto row-start-3 self-end'
            />
          </>
        ) : null}
      </div>
      <audio ref={audio} preload='auto' src={sound ?? undefined} />
    </div>
  );
}
