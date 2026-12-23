const ASSETS = [];
const VERSION = 'development';
const PAGE = '/gradus';
const PREFIX = 'gradus-';
const CACHE = `${PREFIX}${VERSION}`;
const PATIENCE = 3000;
const PAGE_ASSET = /\/_next\/static\/[^"'\s]+/gu;

async function download(url, options) {
  const response = await fetch(url, options);

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}.`);
  }

  return response;
}

async function findCached(url) {
  const cache = await caches.open(CACHE);

  return cache.match(url, { ignoreVary: true });
}

async function install() {
  const page = await download(PAGE, { cache: 'reload' });
  const html = await page.clone().text();
  const foreign = html
    .match(PAGE_ASSET)
    ?.find((asset) => !ASSETS.includes(asset));

  if (foreign) {
    throw new Error(`${foreign} belongs to another version.`);
  }

  const cache = await caches.open(CACHE);

  await Promise.all(
    ASSETS.map(async (asset) => {
      const known = await caches.match(asset, { ignoreVary: true });

      await cache.put(asset, known ?? (await download(asset)));
    }),
  );
  await cache.put(PAGE, page);
}

async function activate() {
  const names = await caches.keys();

  await Promise.all(
    names
      .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)),
  );
  await self.clients.claim();
}

async function openPage(request) {
  const network = fetch(request).catch(() => null);
  const deadline = new Promise((resolve) => {
    setTimeout(resolve, PATIENCE, null);
  });
  const response = await Promise.race([network, deadline]);

  if (response?.ok) {
    return response;
  }

  return (await findCached(PAGE)) ?? (await network) ?? Response.error();
}

async function openAsset(request, pathname) {
  return (await findCached(pathname)) ?? fetch(request);
}

self.addEventListener('install', (event) => {
  event.waitUntil(install());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(activate());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);

  if (request.method !== 'GET' || origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate' && pathname === PAGE) {
    event.respondWith(openPage(request));
  } else if (ASSETS.includes(pathname)) {
    event.respondWith(openAsset(request, pathname));
  }
});
