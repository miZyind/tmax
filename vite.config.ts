import vinext from 'vinext';
import { defineConfig } from 'vite';

import { cloudflare } from '@cloudflare/vite-plugin';
import { staticAssetsAdapter } from '@vinext/cloudflare/cache/static-assets-adapter';

import { offline } from './plugins/offline';

export default defineConfig({
  build: { outDir: '.cloudflare/dist' },
  plugins: [
    vinext({
      cache: { cdn: staticAssetsAdapter() },
      prerender: { routes: '*' },
    }),
    cloudflare(),
    offline({
      worker: 'gradus-sw.js',
      pages: ['pages/_app.tsx', 'pages/gradus.tsx'],
    }),
  ],
});
