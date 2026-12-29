import { useCallback, useState } from 'react';

import { Chooser } from '@/components/gradus/chooser';
import { Pieces } from '@/components/gradus/pieces';
import { Viewer } from '@/components/gradus/viewer';
import { Spinner } from '@/components/ui/spinner';
import { useLibrary, useOffline, useView } from '@/lib/gradus/hooks';
import { hasHands } from '@/lib/gradus/timeline';

import type { StoredPiece } from '@/lib/gradus/model';
import type { View } from '@/lib/gradus/view';

const LAYOUT_OPTIONS: (keyof View)[] = ['plain', 'even'];
const HAND_OPTIONS: (keyof View)[] = ['muteRight', 'muteLeft'];
const NO_OPTIONS: (keyof View)[] = [];

function optionsOf(stored: StoredPiece) {
  return [
    ...(stored.even ? LAYOUT_OPTIONS : NO_OPTIONS),
    ...(!stored.recording && hasHands(stored.piece)
      ? HAND_OPTIONS
      : NO_OPTIONS),
  ];
}

export function Gradus() {
  const { entries, stored, loading, kept, keep, open, remove } = useLibrary();
  const [adding, setAdding] = useState(false);
  const view = useView();

  useOffline();

  const onDone = useCallback(
    async (piece: StoredPiece) => {
      await keep(piece);
      setAdding(false);
    },
    [keep],
  );
  const onAdd = useCallback(() => setAdding(true), []);
  const onOpen = useCallback(
    async (id: string) => {
      await open(id);
      setAdding(false);
    },
    [open],
  );

  if (loading) {
    return <Spinner className='h-full' />;
  }

  return stored && !adding ? (
    <Viewer
      key={stored.id}
      stored={stored}
      view={view}
      kept={kept}
      menu={
        <Pieces
          entries={entries}
          current={stored.id}
          view={view}
          options={optionsOf(stored)}
          onAdd={onAdd}
          onOpen={open}
          onRemove={remove}
        />
      }
    />
  ) : (
    <Chooser
      menu={
        <Pieces
          entries={entries}
          current=''
          view={view}
          options={NO_OPTIONS}
          onAdd={null}
          onOpen={onOpen}
          onRemove={remove}
        />
      }
      onDone={onDone}
    />
  );
}
