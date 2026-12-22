import Head from 'next/head';

import { Gradus } from '@/components/gradus';
import {
  GRADUS_DESCRIPTION,
  GRADUS_MANIFEST_PATH,
  GRADUS_PATH,
  GRADUS_THEME_COLOR,
  GRADUS_TITLE,
  GRADUS_TOUCH_ICON_PATH,
  SITE_URL,
} from '@/lib/constant';

const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: GRADUS_TITLE,
  url: `${SITE_URL}${GRADUS_PATH}`,
  description: GRADUS_DESCRIPTION,
  applicationCategory: 'MusicApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  author: { '@type': 'Person', name: 'miZyind', url: SITE_URL },
});

export default function GradusPage() {
  return (
    <>
      <Head>
        <link rel='manifest' href={GRADUS_MANIFEST_PATH} />
        <link rel='apple-touch-icon' href={GRADUS_TOUCH_ICON_PATH} />
        <meta name='theme-color' content={GRADUS_THEME_COLOR} />
        <meta name='mobile-web-app-capable' content='yes' />
        <meta name='apple-mobile-web-app-capable' content='yes' />
        <meta name='apple-mobile-web-app-title' content={GRADUS_TITLE} />
        <meta name='apple-mobile-web-app-status-bar-style' content='black' />
        <script type='application/ld+json'>{STRUCTURED_DATA}</script>
      </Head>
      <Gradus />
    </>
  );
}
