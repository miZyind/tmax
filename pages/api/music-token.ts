import { env } from 'cloudflare:workers';

import type { Handler } from '@/lib/model';

const UNAUTHORIZED = 401;
const METHOD_NOT_ALLOWED = 405;
const UNAVAILABLE = 503;

async function digest(value: string) {
  return new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
  );
}

async function matches(given: string, expected: string) {
  const [left, right] = await Promise.all([digest(given), digest(expected)]);

  return (
    left.reduce((sum, byte, at) => sum + Number(byte !== right[at]), 0) === 0
  );
}

function tokenOf(body: unknown) {
  const { token } = (typeof body === 'object' && body ? body : {}) as {
    token?: unknown;
  };

  return typeof token === 'string' ? token : '';
}

export default async function handler(...[req, res]: Handler) {
  const expected = env.MUSIC_TOKEN as string | undefined;
  const given = tokenOf(req.body);

  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res
      .status(METHOD_NOT_ALLOWED)
      .setHeader('Allow', 'POST')
      .json({ error: 'Method not allowed' });
  } else if (!expected) {
    res.status(UNAVAILABLE).json({ error: 'The music token is not set' });
  } else if (given && (await matches(given, expected))) {
    res.json({ ok: true });
  } else {
    res.status(UNAUTHORIZED).json({ error: 'The token is not valid' });
  }
}
