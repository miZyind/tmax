# AGENTS.md

## Overview

TMAX ("Turbulent miZyind at Xion") is miZyind's personal website (https://mizyind.dev): a **Pages Router** app that runs on **vinext** (the Next.js API surface on Vite) and deploys to **Cloudflare Workers**. The home page is a hexagonal navigation hub that opens tools/pages and dialogs.

The `next` package is **not installed**. Every `next/*` import is shimmed by vinext and typed by `vinext/types`; there is no `next.config`, and `next dev` / `next build` do not exist here. Check an API against the vinext docs (https://vinext.dev) before assuming Next.js behaviour.

## Commands

```bash
npm run dev      # vite dev server with the Worker runtime (http://localhost:3000)
npm run build    # vite build + prerender into .cloudflare/output (metadata in .cloudflare/dist)
npm start        # serve the built Worker locally (vite preview)
npm run lint     # eslint
npm run types    # regenerate .cloudflare/types (binding types)
npm run deploy   # build, then deploy the prebuilt Worker
npm run clean    # remove .cloudflare (build output, binding types, local KV/R2 state), .vinext, .next
```

- Package manager is **npm** (`package-lock.json`); Node `>=26`.
- There is **no test framework** in this repo. Type-check with `npx tsc --noEmit` (run `npm run types` first on a fresh checkout or after `npm run clean`).
- Lint a single file: `npx eslint path/to/file.tsx --max-warnings 0`.
- There are no git hooks: run `npm run lint` before committing. Commit messages follow conventional commits (`feat:`, `fix:`, `chore:`, `ci:`, ...).
- While `npm run dev` or `npm start` is running, `/cdn-cgi/local/explorer/api` exposes the local KV/R2 state and can invoke the cron: `POST /cdn-cgi/local/explorer/api/local/scheduled?worker=tmax` with `{"cron":"0 * * * *"}`.

## Layout

```
components/   one folder per feature, dialogs-provider.tsx, page-transition.tsx
  ui/         Base UI primitives
  icons/      SVG icon components
lib/          constants (incl. `Config`, `swrKeys`), models, hooks (incl. the dialogs context), utils, stats
pages/        index, singularity, _app, _document, api/
wasm/         Unity-generated WebGL loader (loader.js), not linted
worker.ts     Worker entry (see Cloudflare)
styles/       globals.css
public/       static assets
```

- The only path alias is `@/*` (repo root). Always import through it, never with relative paths.
- Components are named exports (`export function Name`); only `pages/*` use default exports.
- `lib/` holds `.ts` files only: anything with JSX goes to `components/`.
- No code comments (tool directives excepted).

## Architecture

- **Pages** are statically prerendered at build time and served from Workers Static Assets (`prerender: { routes: '*' }` in `vite.config.ts`). Do not add `getServerSideProps`/`getInitialProps` to a page or to `_app`.
- **Static pages and the router**: `router.query` is empty on the first render and filled in after hydration, so never read it into initial state — derive from it on every render (see `useDialogsValue` in `lib/hooks.ts`).
- **Page transition**: `usePageTransition` (`lib/hooks.ts`) keeps the previous page mounted for `PAGE_TRANSITION_DELAY` after `routeChangeStart` while `PageTransition` fades in, so the animation stays visible although pages load instantly.
- **API routes** (`pages/api/`) are Node-style `(req, res)` handlers typed with the `Handler` tuple from `@/lib/model` and run in the Worker. Route files hold only the handler; anything the browser also needs lives in `lib/constant.ts` (values), `lib/model.ts` (types), `lib/utils.ts` (fetch functions) and `lib/hooks.ts` (SWR hooks).
- **Outbound `fetch` from the Worker sends no `User-Agent`**. GitHub's API and the vndirect price feed reject such requests with 403, so every server-side upstream call sets one (`Config.USER_AGENT`). Check this first when an upstream that works from Node or a browser fails in the Worker.
- **`fetcher`** (`@/lib/utils`, set globally in `pages/_app.tsx` with `revalidateOnFocus: false`) throws on a non-2xx response, so SWR retries; `/api/get-prices` answers 502 when any upstream call fails instead of returning partial data.
- **Gold prices** are not fetched by `/api/get-prices`: sjc.com.vn sits behind a Cloudflare challenge that blocks server-side clients, so `fetchGoldPrices` in `@/lib/utils` fetches them from the visitor's browser and `usePrices` merges them with the stock data.
- **Settings cookie**: `getSettings` / `setSettings` in `lib/utils.ts` own the browser-only `SETTINGS` cookie, read through `useAnimateSetting`. The site has no sign-in and sets no server cookie.
- **Home hexagons** (`components/hexind`): in-site pages navigate with `router.push` (the only client-side navigation, so the only one that plays the page transition); external links open a new tab with `noopener,noreferrer`; the rest open dialogs.

### Cloudflare

- `cloudflare.config.ts` (typed config for the `cf` CLI, not `wrangler.jsonc`) declares the Worker: entry, custom domains, the hourly cron, and the bindings `ASSETS`, `STATS` (KV), `GAME_ASSETS` (R2) and `GH_TOKEN` (secret).
- **Domains**: `worker.ts` redirects `www.mizyind.dev` to the apex with a 301; `workers.dev` is off because `workersDev` is not set.
- **Deploy** only through `npm run deploy` (`vite build && cf deploy --prebuilt`). Do not switch it to `vinext-cloudflare deploy`: with this Pages Router + typed `cf` config its own prerender step fails (`No build output found in .cloudflare/dist`), while `vite build` prerenders correctly.
- **CI**: production deploys are meant to run on Cloudflare Workers Builds (git-connected in the dashboard, triggers on a push to `master`): build command `npx cf build`, deploy command `npx cf deploy --prebuilt`, variables `NEXT_PUBLIC_GA_ID` and `NODE_VERSION=26`. There is no GitHub Actions workflow.
- **Bindings**: read them with `import { env } from 'cloudflare:workers'` inside API routes; `worker.ts` receives `env` as an argument. Never read a binding at module top level of a page: pages render on the build machine.
- **`worker.ts`** wraps `vinext/server/fetch-handler`. `fetch` streams `/WebGL.data` and `/WebGL.wasm` from R2 (both exceed the 25 MiB static-asset limit and are excluded from upload by `public/.assetsignore`), falling through to the app when the object is missing. `scheduled` refreshes the stats in KV through `refreshStats` (`@/lib/stats`).
- **Game assets**: brotli-capable clients get the pre-compressed `WebGL.data.br` object instead of `WebGL.data`, because the edge does not compress `application/octet-stream`. A stale `.br` wins over a fresh `WebGL.data`, so upload `WebGL.data`, `WebGL.data.br` and `WebGL.wasm` together whenever the game build changes.
- **Stats** (`pages/api/stats.ts`) must always answer 200, because GitHub camo renders anything else as a broken image. It never waits for GitHub on the request path (the query takes 3s+ and camo times out): it reads KV with a short timeout and strict shape validation. When KV holds no valid value it answers with a briefly cached placeholder SVG and refreshes KV in the background through `waitUntil` (`refreshStats`, shared with the cron). The `X-Stats-Source` header (`kv` / `placeholder`) tells which one was served.

## Styling

- **Tailwind CSS v4** only, configured in `styles/globals.css`. No CSS-in-JS and no CSS modules.
- Colours are design tokens: CSS variables on `:root` mapped in `@theme inline` (`bg-background`, `text-foreground`, `bg-primary`, `text-success-foreground`, ...). Add a token rather than a palette literal or an arbitrary hex.
- Breakpoints are the max-width custom variants `laptop:` (<=1024px) and `tablet:` (<=768px); `clip-hexagon`, `animate-cloud` and `animate-singularity` are defined in the same file.
- UI primitives in `components/ui/` follow the shadcn "base-nova" style on **`@base-ui/react`**: `data-slot` attributes, `class-variance-authority` variants, classes merged with `cn` from `@/lib/utils`. Icons come from `lucide-react` or `components/icons/`.
- Animations use **GSAP**.

## Environment

- `NEXT_PUBLIC_GA_ID` is public and inlined at build time. `.env.example` (the only committed env file) holds its real value: copy it to `.env` (git-ignored), or export the variable before building. Read it through `Config` in `@/lib/constant`.
- `GH_TOKEN` (secret, used by the stats cron) is a fine-grained PAT: query `stargazerCount`, never the `stargazers` connection (FORBIDDEN → null repository nodes). Locally it comes from `.env`; in production it is a Worker secret: pass it with `--secrets-file` on the first deploy of a new Worker, and update it with `npx cf workers secrets update GH_TOKEN --worker tmax --type secret_text`.
- vinext copies no `.env` value into the Worker: declare any new server-only variable in `cloudflare.config.ts`.
