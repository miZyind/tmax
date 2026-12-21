import { useRouter } from 'next/router';
import { useCallback, useMemo } from 'react';

import {
  ELEMENT_PROP,
  ICON_SCALE_PROP,
  SINGULARITY_SCALE_PROP,
  SIZE_SCALE_PROP,
} from '@/components/hexind/constant';
import { Hexagon } from '@/components/hexind/hexagon';
import { Logo } from '@/components/hexind/logo';
import {
  DialogName,
  FACEBOOK_URL,
  GITHUB_URL,
  MEDIUM_URL,
  MUSIC_PATH,
} from '@/lib/constant';
import { useDialogs, useUnit } from '@/lib/hooks';
import { AnalyticsIcon } from '@/components/icons/analytics';
import { FacebookIcon } from '@/components/icons/facebook';
import { GithubIcon } from '@/components/icons/github';
import { HCTKIcon } from '@/components/icons/hctk';
import { MediumIcon } from '@/components/icons/medium';
import { SingularityIcon } from '@/components/icons/singularity';

const openInNewTab = (url: string) => () =>
  window.open(url, '_blank', 'noopener,noreferrer');
const onMediumClick = openInNewTab(MEDIUM_URL);
const onFacebookClick = openInNewTab(FACEBOOK_URL);
const onGitHubClick = openInNewTab(GITHUB_URL);
const onMusicClick = openInNewTab(MUSIC_PATH);

export function Hexind() {
  const router = useRouter();
  const { state, dispatch } = useDialogs();
  const unit = useUnit();
  const animate = useMemo(
    () => Boolean(Object.values(state).filter((isOpened) => isOpened).length),
    [state],
  );
  const isLoaded = Boolean(unit);
  const unitX = unit * ELEMENT_PROP;
  const unitY = unit;
  const width = unitX * SIZE_SCALE_PROP;
  const height = unitY * SIZE_SCALE_PROP;
  const iconSize = unitX * ICON_SCALE_PROP;
  const props = { width: unitX, height: unitY, animate };
  const onSingularityClick = useCallback(
    () => router.push('/singularity'),
    [router],
  );
  const onAnalyticsClick = useCallback(
    () => dispatch([DialogName.Analytics, true]),
    [dispatch],
  );
  const onHCTKClick = useCallback(
    () => dispatch([DialogName.HCTK, true]),
    [dispatch],
  );

  return (
    <div className='relative m-auto' style={{ width, height }}>
      {isLoaded ? (
        <>
          <Hexagon id={1} {...props} onClick={onSingularityClick}>
            <SingularityIcon
              className='animate-singularity'
              size={iconSize * SINGULARITY_SCALE_PROP}
            />
          </Hexagon>
          <Hexagon id={2} {...props} onClick={onMediumClick}>
            <MediumIcon size={iconSize} />
          </Hexagon>
          <Hexagon id={3} {...props} onClick={onFacebookClick}>
            <FacebookIcon size={iconSize} />
          </Hexagon>
          <Hexagon id={4} {...props} onClick={onAnalyticsClick}>
            <AnalyticsIcon size={iconSize} />
          </Hexagon>
          <Hexagon id={5} {...props} onClick={onHCTKClick}>
            <HCTKIcon size={iconSize} />
          </Hexagon>
          <Hexagon id={6} {...props} onClick={onGitHubClick}>
            <GithubIcon size={iconSize} />
          </Hexagon>
        </>
      ) : null}
      <Logo {...props} onClick={onMusicClick} />
    </div>
  );
}
