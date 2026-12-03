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
    triggers: [triggers.scheduled({ schedule: '0 * * * *' })],
    env: {
      ASSETS: bindings.assets(),
      STATS: bindings.kv(),
      GAME_ASSETS: bindings.r2({ name: 'tmax-game-assets' }),
      GH_TOKEN: bindings.secret(),
    },
  }),
});
