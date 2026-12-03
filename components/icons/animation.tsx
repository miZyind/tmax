import { BaseIcon } from '@/components/icons/base';

import type { BaseIconProps } from '@/components/icons/base';

export function AnimationIcon(props: BaseIconProps) {
  return (
    <BaseIcon {...props}>
      <path
        fill='none'
        stroke='currentColor'
        strokeWidth='2.4'
        strokeLinecap='round'
        d='M13.39 4.12A8 8 0 0 1 19.97 12.7M18.13 17.14A8 8 0 0 1 7.41 18.55M4.48 14.74A8 8 0 0 1 8.62 4.75'
      />
      <circle cx='13.39' cy='4.12' r='2.7' />
      <circle cx='18.13' cy='17.14' r='2.7' />
      <circle cx='4.48' cy='14.74' r='2.7' />
    </BaseIcon>
  );
}
