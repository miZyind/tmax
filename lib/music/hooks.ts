import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import {
  deletePiece,
  loadLibrary,
  loadPiece,
  savePiece,
  selectPiece,
  stampPiece,
} from '@/lib/music/store';
import { rememberToken, savedToken, verifyToken } from '@/lib/music/token';

import type { PieceEntry, SavedPiece, StoredPiece } from '@/lib/music/model';
import type { Player } from '@/lib/music/player';

export type Access = 'checking' | 'locked' | 'open';

const RAIL_QUERY = '(min-width: 769px) and (min-height: 560px)';

function watchRail(listener: () => void) {
  const media = matchMedia(RAIL_QUERY);

  media.addEventListener('change', listener);

  return () => media.removeEventListener('change', listener);
}

function fitsRail() {
  return matchMedia(RAIL_QUERY).matches;
}

function fitsNoRail() {
  return false;
}

export function useRail() {
  return useSyncExternalStore(watchRail, fitsRail, fitsNoRail);
}

export function useAccess() {
  const [access, setAccess] = useState<Access>('checking');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const check = useCallback(async (token: string, isTyped: boolean) => {
    setBusy(true);

    try {
      const isValid = await verifyToken(token);

      rememberToken(isValid ? token : null);
      setAccess(isValid ? 'open' : 'locked');
      setError(isValid || !isTyped ? null : 'The token is not valid.');
    } catch {
      setAccess('locked');
      setError('The token could not be checked. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);
  const submit = useCallback(
    async (token: string) => check(token, true),
    [check],
  );

  useEffect(() => {
    const token = savedToken();

    if (token) {
      void check(token, false);
    } else {
      setAccess('locked');
    }
  }, [check]);

  return { access, error, busy, submit };
}

export function useLibrary(enabled: boolean) {
  const [entries, setEntries] = useState<PieceEntry[]>([]);
  const [stored, setStored] = useState<SavedPiece | null>(null);
  const [loading, setLoading] = useState(true);
  const [kept, setKept] = useState(true);
  const keep = useCallback(async (piece: StoredPiece) => {
    const saved = stampPiece(piece);

    setStored(saved);

    const library = await savePiece(saved)
      .then(loadLibrary)
      .catch(() => null);

    setKept(library !== null);

    if (library) {
      setEntries(library.entries);
    }
  }, []);
  const open = useCallback(async (id: string) => {
    const saved = await loadPiece(id).catch(() => null);

    if (saved) {
      setStored(saved);
      setKept(true);
      await selectPiece(id).catch(() => null);
    }
  }, []);
  const remove = useCallback(async (id: string) => {
    const library = await deletePiece(id)
      .then(loadLibrary)
      .catch(() => null);

    if (library) {
      setEntries(library.entries);
      setStored((shown) => (shown?.id === id ? library.current : shown));
    }
  }, []);

  useEffect(() => {
    let active = enabled;

    if (enabled) {
      void loadLibrary()
        .catch(() => null)
        .then((library) => {
          if (active) {
            setEntries(library?.entries ?? []);
            setStored(library?.current ?? null);
            setLoading(false);
          }
        });
    }

    return () => {
      active = false;
    };
  }, [enabled]);

  return { entries, stored, loading, kept, keep, open, remove };
}

export function useObjectUrl(blob: Blob) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const created = URL.createObjectURL(blob);

    setUrl(created);

    return () => URL.revokeObjectURL(created);
  }, [blob]);

  return url;
}

export function usePlayerState(player: Player) {
  return useSyncExternalStore(
    player.subscribe,
    player.getState,
    player.getState,
  );
}

export function useScale(player: Player) {
  return useSyncExternalStore(
    player.subscribe,
    player.getScale,
    player.getScale,
  );
}
