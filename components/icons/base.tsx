import type { ReactNode } from 'react';

interface Props {
  className?: string;
  size: number;
  color?: string;
  viewBox?: string;
  children: ReactNode;
}

export type BaseIconProps = Pick<Props, 'className' | 'color' | 'size'>;

export function BaseIcon({
  className,
  size,
  color = 'white',
  viewBox = '0 0 24 24',
  children,
}: Props) {
  return (
    <svg
      className={className}
      xmlns='http://www.w3.org/2000/svg'
      width={size}
      height={size}
      fill={color}
      viewBox={viewBox}
    >
      {children}
    </svg>
  );
}
