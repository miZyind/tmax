import { BaseIcon } from '@/components/icons/base';

import type { BaseIconProps } from '@/components/icons/base';

export function GradusIcon(props: BaseIconProps) {
  return (
    <BaseIcon {...props}>
      <path d='M5.6 10h8.4v2.2H7.2v6.6H5.6zM12.4 6.4h8.4v2.2h-6.8v6.7h-1.6zM19.2 2.8h3.6V5h-2v6.7h-1.6z' />
      <ellipse
        cx='4.6'
        cy='19.3'
        rx='2.7'
        ry='2'
        transform='rotate(-20 4.6 19.3)'
      />
      <ellipse
        cx='11.4'
        cy='15.8'
        rx='2.7'
        ry='2'
        transform='rotate(-20 11.4 15.8)'
      />
      <ellipse
        cx='18.2'
        cy='12.2'
        rx='2.7'
        ry='2'
        transform='rotate(-20 18.2 12.2)'
      />
    </BaseIcon>
  );
}
