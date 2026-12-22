import Head from 'next/head';

import { Gradus } from '@/components/gradus';
import { GRADUS_TITLE } from '@/lib/constant';

export default function GradusPage() {
  return (
    <>
      <Head>
        <title>{GRADUS_TITLE}</title>
        <meta name='robots' content='noindex' />
      </Head>
      <Gradus />
    </>
  );
}
