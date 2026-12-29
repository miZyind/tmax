import vinext from 'vinext';
import { defineConfig } from 'vite';

import { cloudflare } from '@cloudflare/vite-plugin';
import { staticAssetsAdapter } from '@vinext/cloudflare/cache/static-assets-adapter';

import { offline } from './plugins/offline';
import { samples } from './plugins/samples';

export default defineConfig({
  build: { outDir: '.cloudflare/dist' },
  plugins: [
    samples({
      module: 'virtual:piano',
      folder: 'node_modules/@audio-samples/piano-mp3-velocity8/audio',
    }),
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
