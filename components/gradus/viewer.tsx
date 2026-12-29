import { useEffect, useMemo, useRef, useState } from 'react';

import { Controls } from '@/components/gradus/controls';
import { Countdown } from '@/components/gradus/countdown';
import { Keyboard } from '@/components/gradus/keyboard';
import { Overlay } from '@/components/gradus/overlay';
import { Zoom } from '@/components/gradus/zoom';
import {
  useObjectUrl,
  usePiano,
  usePlayerState,
  useRail,
} from '@/lib/gradus/hooks';
import { createPlayer } from '@/lib/gradus/player';
import { LEFT_HAND, RIGHT_HAND, hasHands } from '@/lib/gradus/timeline';
import { withoutText } from '@/lib/gradus/view';
import { cn } from '@/lib/utils';

import type { StoredPiece } from '@/lib/gradus/model';
import type { Player } from '@/lib/gradus/player';
import type { View } from '@/lib/gradus/view';
import type { ReactNode } from 'react';

interface Props {
  stored: StoredPiece;
  view: View;
  kept: boolean;
  menu: ReactNode;
}

interface NoticeProps {
  player: Player;
  kept: boolean;
  recorded: boolean;
}

const UNPLAYED = 'The recording could not be played.';
const UNLOADED = 'The piano sound could not be loaded.';
const UNKEPT =
  'This browser could not keep the piece: it has to be chosen again next time.';

function Notice({ player, kept, recorded }: NoticeProps) {
  const { failed } = usePlayerState(player);
  const failure = recorded ? UNPLAYED : UNLOADED;
  const message = failed ? failure : UNKEPT;

  return failed || !kept ? (
    <p
      role='alert'
      className='mt-2 rounded-full bg-gradus-loop px-3.5 py-1 text-[13px] font-semibold text-popover'
    >
      {message}
    </p>
  ) : null;
}

export function Viewer({ stored, view, kept, menu }: Props) {
  const recording = stored.recording ?? null;
  const { piece, svg } = view.even && stored.even ? stored.even : stored;
  const audio = useRef<HTMLAudioElement>(null);
  const stage = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const keys = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const rail = useRail();
  const image = useMemo(
    () =>
      new Blob([view.plain ? withoutText(svg) : svg], {
        type: 'image/svg+xml',
      }),
    [svg, view.plain],
  );
  const score = useObjectUrl(image);
  const sound = useObjectUrl(recording);
  const piano = usePiano(recording ? null : stored.piece);
  const hands = useMemo(
    () => !recording && hasHands(stored.piece),
    [recording, stored.piece],
  );
  const silent = useMemo(
    () => [
      ...(hands && view.muteRight ? [RIGHT_HAND] : []),
      ...(hands && view.muteLeft ? [LEFT_HAND] : []),
    ],
    [hands, view.muteRight, view.muteLeft],
  );

  useEffect(() => {
    piano?.hush(RIGHT_HAND, silent.includes(RIGHT_HAND));
    piano?.hush(LEFT_HAND, silent.includes(LEFT_HAND));
  }, [piano, silent]);

  useEffect(() => {
    const created =
      (recording ?? piano) &&
      audio.current &&
      stage.current &&
      sheet.current &&
      page.current &&
      cursor.current &&
      keys.current &&
      dock.current &&
      side.current &&
      veil.current
        ? createPlayer(piece, {
            piano,
            audio: audio.current,
            stage: stage.current,
            sheet: sheet.current,
            page: page.current,
            cursor: cursor.current,
            keys: keys.current,
            dock: dock.current,
            rail: side.current,
            veil: veil.current,
          })
        : null;

    setPlayer(created);

    return () => created?.destroy();
  }, [piece, recording, piano]);

  return (
    <div className='relative h-full select-none'>
      <main
        ref={stage}
        aria-label='Score'
        className='h-full touch-pan-x touch-pan-y overflow-auto overscroll-contain [scrollbar-gutter:stable]'
      >
        <div className='flex min-h-full w-max min-w-full flex-col'>
          <div className='flex flex-1 flex-col'>
            <div ref={sheet}>
              <div
                ref={page}
                className='relative overflow-hidden rounded-sm bg-gradus-paper shadow-lg'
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
            {player ? (
              <Notice
                player={player}
                kept={kept}
                recorded={recording !== null}
              />
            ) : null}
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
              {player ? <Keyboard player={player} silent={silent} /> : null}
            </div>
          </footer>
        </div>
      </main>
      <div
        ref={veil}
        className='pointer-events-none absolute z-5 overflow-hidden rounded-sm [container-type:size]'
      >
        {player ? <Countdown player={player} /> : null}
      </div>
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
