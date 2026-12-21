const TOKEN_URL = '/api/music-token';
const TOKEN_KEY = 'music-token';
const UNAUTHORIZED = 401;

export function savedToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function rememberToken(token: string | null) {
  try {
    if (token === null) {
      localStorage.removeItem(TOKEN_KEY);
    } else {
      localStorage.setItem(TOKEN_KEY, token);
    }

    return true;
  } catch {
    return false;
  }
}

export async function verifyToken(token: string) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });

  if (!response.ok && response.status !== UNAUTHORIZED) {
    throw new Error(`${TOKEN_URL} responded ${response.status}`);
  }

  return response.ok;
}
