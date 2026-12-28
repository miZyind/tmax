import { Head, Html, Main, NextScript } from 'next/document';

import { SETTINGS_SCRIPT } from '@/lib/utils';

export default function Document() {
  return (
    <Html lang='en'>
      <Head>
        <script>{SETTINGS_SCRIPT}</script>
      </Head>
      <body className='antialiased'>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
