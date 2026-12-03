import vinextHandler from 'vinext/server/fetch-handler';

import { refreshStats } from '@/lib/stats';

interface AppHandler {
  fetch: (
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ) => Promise<Response>;
}

const handler = vinextHandler as AppHandler;
const GAME_ASSET_TYPES: Partial<Record<string, string>> = {
  '/WebGL.data': 'application/octet-stream',
  '/WebGL.wasm': 'application/wasm',
};
const GAME_ASSET_CACHE_CONTROL = 'public, max-age=86400';
const NOT_MODIFIED = 304;
const LEADING_SLASH = 1;
const hasBody = (object: R2Object): object is R2ObjectBody =>
  typeof (object as Partial<R2ObjectBody>).body !== 'undefined';

async function serveGameAsset(request: Request, env: Env, pathname: string) {
  const object = await env.GAME_ASSETS.get(pathname.slice(LEADING_SLASH), {
    onlyIf: request.headers,
  });

  if (object === null) {
    return null;
  }

  const headers = new Headers({
    'Content-Type': GAME_ASSET_TYPES[pathname] ?? 'application/octet-stream',
    'Cache-Control': GAME_ASSET_CACHE_CONTROL,
    ETag: object.httpEtag,
  });

  if (!hasBody(object)) {
    return new Response(null, { status: NOT_MODIFIED, headers });
  }

  headers.set('Content-Length', String(object.size));

  return new Response(object.body, { headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { pathname } = new URL(request.url);

    if (typeof GAME_ASSET_TYPES[pathname] === 'string') {
      const response = await serveGameAsset(request, env, pathname);

      if (response) {
        return response;
      }
    }

    return handler.fetch(request, env, ctx);
  },
  async scheduled(_controller: ScheduledController, env: Env) {
    await refreshStats(env.STATS, env.GH_TOKEN);
  },
} satisfies ExportedHandler<Env>;
