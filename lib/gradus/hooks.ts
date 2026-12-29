import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { enableOffline } from '@/lib/gradus/offline';
import { createPiano } from '@/lib/gradus/piano';
import {
  deletePiece,
  loadLibrary,
  loadPiece,
  requestPersistence,
  savePiece,
  selectPiece,
  stampPiece,
} from '@/lib/gradus/store';
import { buildTimeline } from '@/lib/gradus/timeline';
import { getFullView, getView, watchView } from '@/lib/gradus/view';

import type {
  Piece,
  PieceEntry,
  SavedPiece,
  StoredPiece,
} from '@/lib/gradus/model';
import type { Piano } from '@/lib/gradus/piano';
import type { Player } from '@/lib/gradus/player';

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

export function useView() {
  return useSyncExternalStore(watchView, getView, getFullView);
}

export function useOffline() {
  useEffect(() => {
    if (import.meta.env.PROD) {
      void enableOffline();
    }
  }, []);
}

export function useLibrary() {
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
      void requestPersistence();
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
    let active = true;

    void loadLibrary()
      .catch(() => null)
      .then((library) => {
        if (active) {
          setEntries(library?.entries ?? []);
          setStored(library?.current ?? null);
          setLoading(false);
        }

        if (library?.current) {
          void requestPersistence();
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return { entries, stored, loading, kept, keep, open, remove };
}

export function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const created = blob ? URL.createObjectURL(blob) : null;

    setUrl(created);

    return () => {
      if (created) {
        URL.revokeObjectURL(created);
      }
    };
  }, [blob]);

  return url;
}

export function usePiano(piece: Piece | null) {
  const [piano, setPiano] = useState<Piano | null>(null);

  useEffect(() => {
    const created = piece ? createPiano(buildTimeline(piece)) : null;

    setPiano(created);

    return () => created?.close();
  }, [piece]);

  return piano;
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
