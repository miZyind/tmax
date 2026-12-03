import '@/styles/globals.css';

import Head from 'next/head';
import { useRouter } from 'next/router';
import Script from 'next/script';
import { SWRConfig } from 'swr';

import { PageTransition } from '@/components/page-transition';
import {
  Config,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_URL,
  OG_IMAGE_WIDTH,
  SITE_TITLE,
  SITE_URL,
} from '@/lib/constant';
import { usePageTransition } from '@/lib/hooks';
import { fetcher } from '@/lib/utils';

import type { AppProps } from 'next/app';

const SWR_CONFIG = { fetcher, revalidateOnFocus: false };

export default function App({
  Component,
  pageProps,
}: AppProps<Record<string, unknown>>) {
  const { GA_ID } = Config;
  const { asPath } = useRouter();
  const { page, visible } = usePageTransition({ Component, pageProps });
  const canonicalUrl = `${SITE_URL}${asPath.split(/[?#]/u)[0]}`;

  return (
    <>
      <Head>
        <meta name='viewport' content='width=device-width, initial-scale=1.0' />
        <title>{SITE_TITLE}</title>
        <meta name='description' content={SITE_TITLE} />
        <link rel='canonical' href={canonicalUrl} />
        <meta property='og:type' content='website' />
        <meta property='og:site_name' content={SITE_TITLE} />
        <meta property='og:title' content={SITE_TITLE} />
        <meta property='og:description' content={SITE_TITLE} />
        <meta property='og:url' content={canonicalUrl} />
        <meta property='og:image' content={OG_IMAGE_URL} />
        <meta property='og:image:width' content={OG_IMAGE_WIDTH} />
        <meta property='og:image:height' content={OG_IMAGE_HEIGHT} />
        <meta name='twitter:card' content='summary_large_image' />
        <meta name='twitter:image' content={OG_IMAGE_URL} />
      </Head>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} />
      <Script id='google-analytics'>
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){window.dataLayer.push(arguments);}
          gtag('js', new Date());

          gtag('config', '${GA_ID}');
        `}
      </Script>
      <PageTransition visible={visible} />
      <SWRConfig value={SWR_CONFIG}>
        <page.Component {...page.pageProps} />
      </SWRConfig>
    </>
  );
}
