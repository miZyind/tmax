import vinext from 'vinext';
import { defineConfig } from 'vite';

import { cloudflare } from '@cloudflare/vite-plugin';
import { staticAssetsAdapter } from '@vinext/cloudflare/cache/static-assets-adapter';

export default defineConfig({
  build: { outDir: '.cloudflare/dist' },
  plugins: [
    vinext({
      cache: { cdn: staticAssetsAdapter() },
      prerender: { routes: '*' },
    }),
    cloudflare(),
  ],
});
