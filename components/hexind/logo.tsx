import { LOGO_SCALE_PROP } from '@/components/hexind/constant';

export interface Props {
  width: number;
  height: number;
}

export function Logo({ width, height }: Props) {
  const imageSize = width * LOGO_SCALE_PROP;

  return (
    <div
      className='absolute flex items-center justify-center bg-white clip-hexagon'
      style={{ width, height, left: width, top: height }}
    >
      <div
        className="rounded-full bg-[url('/logo.webp')] bg-cover"
        style={{ width: imageSize, height: imageSize }}
      />
    </div>
  );
}
