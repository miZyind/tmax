import { bindings, defineConfig, defineWorker, triggers } from 'cf/config';

export default defineConfig({
  worker: defineWorker({
    name: 'tmax',
    entrypoint: './worker.ts',
    compatibilityDate: '2026-12-03',
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
    },
    domains: ['mizyind.dev', 'www.mizyind.dev'],
    triggers: [triggers.scheduled({ schedule: '0 * * * *' })],
    env: {
      ASSETS: bindings.assets(),
      STATS: bindings.kv({ id: 'c9209cbb19af4b40b5356ad9eb9a9383' }),
      GAME_ASSETS: bindings.r2({ name: 'tmax-game-assets' }),
      GH_TOKEN: bindings.secret(),
      MUSIC_TOKEN: bindings.secret(),
    },
  }),
});
