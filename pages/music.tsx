import Head from 'next/head';

import { Music } from '@/components/music';

export default function MusicPage() {
  return (
    <>
      <Head>
        <meta name='robots' content='noindex' />
      </Head>
      <Music />
    </>
  );
}
