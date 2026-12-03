import GSAP from 'gsap';
import Image from 'next/image';
import { useEffect, useRef } from 'react';

import { Spinner } from '@/components/ui/spinner';
import {
  FADE_VARS,
  LogoPath,
  SPINNER_PROP,
  SPINNER_SCALE_SIZE,
} from '@/lib/constant';
import { useUnit } from '@/lib/hooks';

interface Props {
  visible: boolean;
}

export function PageTransition({ visible }: Props) {
  const unit = useUnit() * SPINNER_PROP;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    GSAP.to(ref.current, { ...FADE_VARS, opacity: Number(visible) });
  }, [visible]);

  return (
    <div
      ref={ref}
      className='pointer-events-none absolute inset-0 z-999 flex items-center justify-center bg-background opacity-0'
    >
      <Spinner
        className='absolute text-primary'
        size={unit + SPINNER_SCALE_SIZE}
      />
      <Image
        alt='logo'
        title='logo'
        width={unit}
        height={unit}
        src={LogoPath.Alternate}
        className='rounded-full bg-white'
      />
    </div>
  );
}
