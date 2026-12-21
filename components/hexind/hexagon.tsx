import GSAP, { Expo } from 'gsap';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  BEGIN_GAP,
  FINAL_GAP,
  HEXAGON_SET,
  MIDDLE_GAP,
} from '@/components/hexind/constant';
import { useAnimateSetting } from '@/lib/hooks';
import { cn } from '@/lib/utils';

import type { MouseEventHandler, ReactNode } from 'react';

interface Props {
  id: keyof typeof HEXAGON_SET;
  width: number;
  height: number;
  animate: boolean;
  onClick?: MouseEventHandler<HTMLDivElement>;
  children: ReactNode;
}

const bypassTimeline = (target: gsap.TweenTarget, vars: gsap.TweenVars) =>
  GSAP.set(target, {
    ...vars,
    rotate: 0,
    opacity: 1,
    filter: 'brightness(100%)',
  });

export function Hexagon({
  id,
  width,
  height,
  animate,
  onClick,
  children,
}: Props) {
  const [enabled] = useAnimateSetting();
  const { x, y, color } = HEXAGON_SET[id];
  const ref = useRef<HTMLDivElement>(null);
  const [timeline, setTimeline] = useState<gsap.core.Timeline | null>(null);
  const [playing, setPlaying] = useState(enabled && !animate);
  const getPos = useCallback(
    (gap = FINAL_GAP) => ({
      left: width + width * x * gap,
      top: height + height * y * gap,
    }),
    [width, height, x, y],
  );

  useEffect(() => {
    if (!enabled || animate) {
      timeline?.progress(1);
      bypassTimeline(ref.current, getPos());
    } else if (timeline === null) {
      GSAP.set(ref.current, { ...getPos(BEGIN_GAP), filter: 'brightness(0%)' });
      setTimeline(
        GSAP.timeline({
          defaults: { duration: 1, ease: Expo.easeOut },
          onComplete: () => setPlaying(false),
        })
          .to(ref.current, { opacity: 1 })
          .to(ref.current, {
            ...getPos(MIDDLE_GAP),
            rotate: 90,
            repeat: 1,
            yoyo: true,
            easeReverse: Expo.easeOut,
          })
          .to(ref.current, {
            ...getPos(),
            filter: 'brightness(100%)',
            duration: 0.8,
            ease: Expo.easeInOut,
          })
          .pause(),
      );
    } else if (timeline.isActive() && timeline.parent !== null) {
      timeline.kill();
      bypassTimeline(ref.current, getPos());
    } else if (!timeline.isActive()) {
      timeline.play();
    }
  }, [enabled, animate, timeline, getPos]);

  return (
    <div
      ref={ref}
      className={cn(
        'absolute flex cursor-pointer items-center justify-center clip-hexagon hover:brightness-120!',
        playing && 'pointer-events-none cursor-default',
      )}
      style={{
        width,
        height,
        ...getPos(),
        opacity: 0,
        backgroundColor: color,
      }}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
