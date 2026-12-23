import type { Library, SavedPiece, StoredPiece } from '@/lib/gradus/model';

const DATABASE = 'gradus';
const STORE = 'pieces';
const LEGACY = 'current-v1';
const CURRENT = 'current-v2';
const PREFIX = 'piece-';
const LAST = '\uffff';

async function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('The browser storage failed.'));
    };
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const opening = indexedDB.open(DATABASE);

  opening.onupgradeneeded = () => {
    opening.result.createObjectStore(STORE);
  };

  const database = await settle(opening);

  try {
    return await settle(
      action(database.transaction(STORE, mode).objectStore(STORE)),
    );
  } finally {
    database.close();
  }
}

export async function requestPersistence() {
  try {
    return (
      (await navigator.storage.persisted()) ||
      (await navigator.storage.persist())
    );
  } catch {
    return false;
  }
}

export function stampPiece(stored: StoredPiece): SavedPiece {
  return { ...stored, id: crypto.randomUUID(), added: Date.now() };
}

export async function selectPiece(id: string) {
  await withStore('readwrite', (store) => store.put(id, CURRENT));
}

export async function savePiece(saved: SavedPiece) {
  await withStore('readwrite', (store) =>
    store.put(saved, `${PREFIX}${saved.id}`),
  );
  await selectPiece(saved.id);
}

export async function loadPiece(id: string) {
  const saved = await withStore(
    'readonly',
    (store) =>
      store.get(`${PREFIX}${id}`) as IDBRequest<SavedPiece | undefined>,
  );

  return saved ?? null;
}

export async function deletePiece(id: string) {
  await withStore('readwrite', (store) => store.delete(`${PREFIX}${id}`));
}

async function adoptLegacy() {
  const legacy = await withStore(
    'readonly',
    (store) => store.get(LEGACY) as IDBRequest<StoredPiece | undefined>,
  );

  if (legacy) {
    await savePiece(stampPiece(legacy));
    await withStore('readwrite', (store) => store.delete(LEGACY));
  }
}

export async function loadLibrary(): Promise<Library> {
  await adoptLegacy();

  const [saved, current] = await Promise.all([
    withStore(
      'readonly',
      (store) =>
        store.getAll(
          IDBKeyRange.bound(PREFIX, `${PREFIX}${LAST}`),
        ) as IDBRequest<SavedPiece[]>,
    ),
    withStore(
      'readonly',
      (store) => store.get(CURRENT) as IDBRequest<string | undefined>,
    ),
  ]);
  const pieces = saved.sort((a, b) => b.added - a.added) as (
    SavedPiece | undefined
  )[];

  return {
    entries: saved.map(({ id, added, piece }) => ({
      id,
      added,
      title: piece.title,
    })),
    current: pieces.find((item) => item?.id === current) ?? pieces[0] ?? null,
  };
}
