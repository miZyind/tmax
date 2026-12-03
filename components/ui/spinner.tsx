import { cn } from '@/lib/utils';

interface Props {
  className?: string;
  size?: number;
}

const VIEW_BOX_SIZE = 100;
const STROKE_WIDTH = 8;
const DEFAULT_SIZE = 50;
const CENTER = VIEW_BOX_SIZE / 2;
const RADIUS = CENTER - STROKE_WIDTH / 2;

export function Spinner({ className, size = DEFAULT_SIZE }: Props) {
  return (
    <div
      role='progressbar'
      data-slot='spinner'
      className={cn(
        'flex items-center justify-center text-muted-foreground',
        className,
      )}
    >
      <svg
        fill='none'
        width={size}
        height={size}
        strokeWidth={STROKE_WIDTH}
        className='animate-spin [animation-duration:500ms]'
        viewBox={`0 0 ${VIEW_BOX_SIZE} ${VIEW_BOX_SIZE}`}
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          className='stroke-foreground/20'
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          pathLength={100}
          stroke='currentColor'
          strokeLinecap='round'
          strokeDasharray='25 75'
        />
      </svg>
    </div>
  );
}
