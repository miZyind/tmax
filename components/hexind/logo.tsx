import { LOGO_SCALE_PROP } from '@/components/hexind/constant';

export interface Props {
  width: number;
  height: number;
  onClick: () => void;
}

export function Logo({ width, height, onClick }: Props) {
  const imageSize = width * LOGO_SCALE_PROP;

  return (
    <button
      type='button'
      title='Music'
      aria-label='Music'
      onClick={onClick}
      className='absolute flex items-center justify-center bg-white clip-hexagon'
      style={{ width, height, left: width, top: height }}
    >
      <div
        className="rounded-full bg-[url('/logo.webp')] bg-cover"
        style={{ width: imageSize, height: imageSize }}
      />
    </button>
  );
}
