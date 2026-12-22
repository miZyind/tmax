# AGENTS.md

## Overview

TMAX ("Turbulent miZyind at Xion") is miZyind's personal website (https://mizyind.dev): a **Pages Router** app that runs on **vinext** (the Next.js API surface on Vite) and deploys to **Cloudflare Workers**. The home page is a hexagonal navigation hub that opens tools/pages and dialogs; its centre logo opens the token-gated music practice viewer (`/music`).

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
  music/      score and recording analysis, player engine, token and storage helpers (see Music practice viewer)
pages/        index, singularity, music, _app, _document, api/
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
- **Settings cookie**: `getSettings` / `setSettings` in `lib/utils.ts` own the browser-only `SETTINGS` cookie, read through `useAnimateSetting`. The site has no accounts and sets no server cookie; the only gate is the music token (see Music practice viewer).
- **Home hexagons** (`components/hexind`): in-site pages navigate with `router.push` (the only client-side navigation, so the only one that plays the page transition); external links open a new tab with `noopener,noreferrer`; the rest open dialogs. The centre logo is a button that opens `/music` in a new tab the same way.

### Music practice viewer

`/music` (`pages/music.tsx`, `components/music/`, `lib/music/`) shows a piano score with a playback cursor that follows a recording, a note-accurate repeat range, 80-120% speed, a metronome and a keyboard indicator. The page is `noindex` and absent from the sitemap.

- **No media in the repo or on the server**: the visitor chooses a score PDF and a recording; both are analysed in the browser and kept only in IndexedDB (database `music`, `lib/music/store.ts`) together with the result. The store keeps every uploaded piece (`piece-<id>`) and the id of the open one (`current-v2`), and adopts a `current-v1` entry left by the first version; the `Pieces` popover in the control bar (`components/music/pieces.tsx`) opens, deletes and adds pieces. Never add scores or recordings to `public/`, R2 or the repo, and never send them to an API route.
- **Token gate**: `Gate` posts the token to `/api/music-token`, which compares it with the `MUSIC_TOKEN` secret (SHA-256 digests, constant work) and answers 200, 401, or 503 when the secret is missing. `useAccess` keeps a valid token in `localStorage` and re-checks it on every load. The page and its scripts are static and public, so the gate only decides whether the UI opens: nothing secret may live in the client code.
- **Analysis** (`buildPiece` in `lib/music/files.ts`, orchestrated by `lib/music/analyse.ts`): `pdf.ts` turns pdf.js operator lists into glyphs and shapes, `layout.ts` finds staves, systems, measures and note columns, `notes.ts` reads pitches, durations and the meter, `audio.ts` aligns the score events to the recording (per-pitch spectral evidence, then a tempo-aware path search), `engrave.ts` redraws the score as one SVG page with equal measure widths and without text other than the title and the composer; where a system break of the source ends up inside a row, it joins the two halves of each slur or tie that the source split there. It reads vector PDFs exported by notation software (SMuFL music font) with two-staff piano systems and one rhythm per staff; anything else fails with a `ScoreError`, whose message is shown to the visitor.
- **pdf.js** (`pdfjs-dist`) is imported dynamically inside `buildPiece` with its worker as a `?url` asset, so it never runs during prerender. The recording is decoded with `OfflineAudioContext` at `ANALYSIS_RATE`; channels are analysed separately and their energy combined, because averaging a stereo recording cancels out-of-phase content and breaks the alignment.
- **Player** (`lib/music/player.ts`): `createPlayer` is an imperative engine that owns the `<audio>` element, the animation loop, zoom, scrolling, the metronome (`metronome.ts`) and the `music-settings` entry in `localStorage`. The stage (`main`) fills the page so that its scrollbar runs the full height; the dock (notice, phone controls, keyboard) is a sticky footer inside it, and the player subtracts its height wherever it needs the visible part of the stage. The player also places the sheet, aligns the keyboard to it and moors the rail next to its right edge, all from measured rectangles, because a scrollbar that takes up width (Windows) moves the sheet off the centre of the page. The stage keeps `scrollbar-gutter: stable`: the layout depends on the stage width, so a scrollbar that comes and goes near the minimum zoom would make the page flip between two widths on every frame. Components read its state through `usePlayerState` (`useSyncExternalStore`) and call its methods; the zoom level is a separate snapshot (`useScale`), so zooming re-renders only the zoom bar (`components/music/zoom.tsx`). `useRail` (`lib/music/hooks.ts`) tells a computer-sized viewport from a phone-sized one: on the former the control bar and the zoom bar are vertical and sit in a rail beside the right edge of the sheet (controls centred on the viewport height, zoom bar at the bottom), which stays put while the zoom slider is dragged and glides to the sheet on release (`player.settle`); on the latter the control bar is horizontal above the keyboard and there is no zoom bar. A zoom of 1 is the sheet at the full width of the stage and the lower limit is the whole page in view; only the phone layout zooms in past 1 (up to `READABLE_WIDTH`), because a page that already fits a portrait phone would otherwise leave a pinch nothing to do, so there the stage also scrolls sideways and the cursor is followed on both axes; per-frame work (cursor position, beat flash) is written straight to the DOM and must not go through React state.
- **Count-in**: with the metronome on, starting playback (`begin` in `player.ts`) first clicks `COUNT_IN` beats at the tempo of the beats that follow (`countIn` in `lib/music/timeline.ts`), in phase with the next beat of the recording, so the first note lands on the beat after the count; a repeat that wraps around does not count in again, and pausing, seeking or changing the speed during the count cancels or restarts it. The count runs on wall-clock timers while the regular clicks follow `audio.currentTime`, so three things keep the two in step: the engine first plays the element muted until it moves and pauses it again (after a seek the start-up delay varies between 60 and 170 ms, a primed element starts within 30-70 ms, and this `play()` inside the gesture is also what lets a phone browser accept the later one from a timer), it starts the recording early by a measured delay (`gauge`), and it schedules the click of the first real beat itself, because `currentTime` runs ahead right after a start.
- All times in a `Piece` are recording seconds without the `attack` offset; `buildTimeline` (`lib/music/timeline.ts`) adds it once.
- There is no test framework: after changing `lib/music/` re-check a real score and recording end to end in the browser (analysis, cursor, repeat, metronome).

### Cloudflare

- `cloudflare.config.ts` (typed config for the `cf` CLI, not `wrangler.jsonc`) declares the Worker: entry, custom domains, the hourly cron, and the bindings `ASSETS`, `STATS` (KV), `GAME_ASSETS` (R2), `GH_TOKEN` and `MUSIC_TOKEN` (secrets).
- **Domains**: `worker.ts` redirects `www.mizyind.dev` to the apex with a 301; `workers.dev` is off because `workersDev` is not set.
- **Deploy** only through `npm run deploy` (`vite build && cf deploy --prebuilt`). Do not switch it to `vinext-cloudflare deploy`: with this Pages Router + typed `cf` config its own prerender step fails (`No build output found in .cloudflare/dist`), while `vite build` prerenders correctly.
- **CI**: production deploys are meant to run on Cloudflare Workers Builds (git-connected in the dashboard, triggers on a push to `master`): build command `npx cf build`, deploy command `npx cf deploy --prebuilt`, variable `NODE_VERSION=26`. There is no GitHub Actions workflow.
- **Bindings**: read them with `import { env } from 'cloudflare:workers'` inside API routes; `worker.ts` receives `env` as an argument. Never read a binding at module top level of a page: pages render on the build machine.
- **`worker.ts`** wraps `vinext/server/fetch-handler`. `fetch` streams `/WebGL.data` and `/WebGL.wasm` from R2 (both exceed the 25 MiB static-asset limit and are excluded from upload by `public/.assetsignore`), falling through to the app when the object is missing. `scheduled` refreshes the stats in KV through `refreshStats` (`@/lib/stats`).
- **Game assets**: brotli-capable clients get the pre-compressed `WebGL.data.br` object instead of `WebGL.data`, because the edge does not compress `application/octet-stream`. A stale `.br` wins over a fresh `WebGL.data`, so upload `WebGL.data`, `WebGL.data.br` and `WebGL.wasm` together whenever the game build changes.
- **Stats** (`pages/api/stats.ts`) must always answer 200, because GitHub camo renders anything else as a broken image. It never waits for GitHub on the request path (the query takes 3s+ and camo times out): it reads KV with a short timeout and strict shape validation. When KV holds no valid value it answers with a briefly cached placeholder SVG and refreshes KV in the background through `waitUntil` (`refreshStats`, shared with the cron). The `X-Stats-Source` header (`kv` / `placeholder`) tells which one was served.

## Styling

- **Tailwind CSS v4** only, configured in `styles/globals.css`. No CSS-in-JS and no CSS modules.
- Colours are design tokens: CSS variables on `:root` mapped in `@theme inline` (`bg-background`, `text-foreground`, `bg-primary`, `text-success-foreground`, ...). Add a token rather than a palette literal or an arbitrary hex.
- Breakpoints are the max-width custom variants `laptop:` (<=1024px) and `tablet:` (<=768px); `clip-hexagon`, `animate-cloud` and `animate-singularity` are defined in the same file, as are the `music-*` colour tokens of the practice viewer.
- UI primitives in `components/ui/` follow the shadcn "base-nova" style on **`@base-ui/react`**: `data-slot` attributes, `class-variance-authority` variants, classes merged with `cn` from `@/lib/utils`. Icons come from `lucide-react` or `components/icons/`.
- Animations use **GSAP**.

## Environment

- `GH_TOKEN` and `MUSIC_TOKEN` are the only environment variables. Public values such as the GA ID are constants in `Config` (`@/lib/constant`), not env variables.
- `GH_TOKEN` (secret, used by the stats cron) is a fine-grained PAT: query `stargazerCount`, never the `stargazers` connection (FORBIDDEN → null repository nodes). Locally it comes from `.env` (git-ignored; copy `.env.example`); in production it is a Worker secret: pass it with `--secrets-file` on the first deploy of a new Worker, and update it with `npx cf workers secrets update GH_TOKEN --worker tmax --type secret_text`.
- `MUSIC_TOKEN` (secret) is the access token of the music practice viewer: use a long random value. Locally it comes from `.env`; in production set it with `npx cf workers secrets update MUSIC_TOKEN --worker tmax --type secret_text`. Until it is set, `/api/music-token` answers 503 and the viewer stays locked.
- vinext copies no `.env` value into the Worker: declare any new server-only variable in `cloudflare.config.ts`.
