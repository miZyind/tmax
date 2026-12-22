import '@/styles/globals.css';

import Head from 'next/head';
import { useRouter } from 'next/router';
import Script from 'next/script';
import { SWRConfig } from 'swr';

import { PageTransition } from '@/components/page-transition';
import {
  Config,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  PAGE_META,
  SITE_META,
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
  const [path] = asPath.split(/[?#]/u);
  const canonicalUrl = `${SITE_URL}${path}`;
  const { title, description, image } = PAGE_META[path] ?? SITE_META;

  return (
    <>
      <Head>
        <meta name='viewport' content='width=device-width, initial-scale=1.0' />
        <title>{title}</title>
        <meta name='description' content={description} />
        <link rel='canonical' href={canonicalUrl} />
        <meta property='og:type' content='website' />
        <meta property='og:site_name' content={SITE_TITLE} />
        <meta property='og:title' content={title} />
        <meta property='og:description' content={description} />
        <meta property='og:url' content={canonicalUrl} />
        <meta property='og:image' content={image} />
        <meta property='og:image:width' content={OG_IMAGE_WIDTH} />
        <meta property='og:image:height' content={OG_IMAGE_HEIGHT} />
        <meta property='og:image:alt' content={title} />
        <meta name='twitter:card' content='summary_large_image' />
        <meta name='twitter:title' content={title} />
        <meta name='twitter:description' content={description} />
        <meta name='twitter:image' content={image} />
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
