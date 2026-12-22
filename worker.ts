import vinextHandler from 'vinext/server/fetch-handler';

import { SITE_URL } from '@/lib/constant';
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
const BROTLI_ASSETS = new Set(['/WebGL.data']);
const BROTLI_SUFFIX = '.br';
const NOT_MODIFIED = 304;
const MOVED = 301;
const NOT_FOUND = 404;
const UNCACHED = 'no-store';
const LEADING_SLASH = 1;
const hasBody = (object: R2Object): object is R2ObjectBody =>
  typeof (object as Partial<R2ObjectBody>).body !== 'undefined';
const acceptsBrotli = ({ cf, headers }: Request) => {
  const encoding =
    typeof cf?.clientAcceptEncoding === 'string'
      ? cf.clientAcceptEncoding
      : headers.get('Accept-Encoding');

  return /\bbr\b/u.test(encoding ?? '');
};

async function getGameAsset(request: Request, env: Env, pathname: string) {
  const key = pathname.slice(LEADING_SLASH);
  const options = { onlyIf: request.headers };

  if (BROTLI_ASSETS.has(pathname) && acceptsBrotli(request)) {
    const compressed = await env.GAME_ASSETS.get(
      `${key}${BROTLI_SUFFIX}`,
      options,
    );

    if (compressed !== null) {
      return compressed;
    }
  }

  return env.GAME_ASSETS.get(key, options);
}

async function serveGameAsset(request: Request, env: Env, pathname: string) {
  const object = await getGameAsset(request, env, pathname);

  if (object === null) {
    return null;
  }

  const headers = new Headers({
    'Content-Type': GAME_ASSET_TYPES[pathname] ?? 'application/octet-stream',
    'Cache-Control': GAME_ASSET_CACHE_CONTROL,
    ETag: object.httpEtag,
  });

  if (BROTLI_ASSETS.has(pathname)) {
    headers.set('Vary', 'Accept-Encoding');
  }

  if (!hasBody(object)) {
    return new Response(null, { status: NOT_MODIFIED, headers });
  }

  headers.set('Content-Length', String(object.size));

  if (object.key.endsWith(BROTLI_SUFFIX)) {
    headers.set('Content-Encoding', 'br');

    return new Response(object.body, { headers, encodeBody: 'manual' });
  }

  return new Response(object.body, { headers });
}

const WWW_HOSTNAME = `www.${new URL(SITE_URL).hostname}`;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { hostname, pathname, search } = new URL(request.url);

    if (hostname === WWW_HOSTNAME) {
      return Response.redirect(`${SITE_URL}${pathname}${search}`, MOVED);
    }

    if (typeof GAME_ASSET_TYPES[pathname] === 'string') {
      const response = await serveGameAsset(request, env, pathname);

      if (response) {
        return response;
      }
    }

    const response = await handler.fetch(request, env, ctx);

    if (response.status !== NOT_FOUND) {
      return response;
    }

    const headers = new Headers(response.headers);

    headers.set('Cache-Control', UNCACHED);

    return new Response(response.body, { status: NOT_FOUND, headers });
  },
  async scheduled(_controller: ScheduledController, env: Env) {
    await refreshStats(env.STATS, env.GH_TOKEN);
  },
} satisfies ExportedHandler<Env>;
