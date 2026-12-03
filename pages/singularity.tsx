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
import init from '@/wasm/loader';

const LOADING_DELAY = 5000;

export default function Singularity() {
  const ref = useRef<HTMLDivElement>(null);
  const unit = useUnit() * SPINNER_PROP;

  useEffect(() => {
    const canvas = document.querySelector('#singularity');

    GSAP.to(ref.current, { ...FADE_VARS, opacity: 1 });

    void init(canvas, {
      dataUrl: '/WebGL.data',
      frameworkUrl: '/WebGL.framework.js',
      codeUrl: '/WebGL.wasm',
      streamingAssetsUrl: 'StreamingAssets',
      companyName: 'miZyind Studio',
      productName: 'Singularity',
      productVersion: '0.1',
    }).catch(() => null);
    setTimeout(
      () => GSAP.to(ref.current, { ...FADE_VARS, opacity: 0 }),
      LOADING_DELAY,
    );
  }, []);

  return (
    <div className='flex size-full items-center justify-center bg-singularity'>
      <div
        ref={ref}
        className='pointer-events-none absolute inset-0 z-999 flex items-center justify-center bg-singularity-loader opacity-0'
      >
        <Spinner
          size={unit + SPINNER_SCALE_SIZE}
          className='absolute text-singularity-accent'
        />
        <Image
          preload
          alt='logo'
          title='logo'
          width={unit}
          height={unit}
          className='rounded-full'
          src={LogoPath.Singularity}
        />
        <div className='absolute bottom-[10%] text-base text-singularity-gold'>
          Loading game assets...
        </div>
      </div>
      <canvas id='singularity' className='aspect-video size-full' />
    </div>
  );
}
