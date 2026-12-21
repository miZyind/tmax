import { useCallback, useState } from 'react';

import { Gate } from '@/components/music/gate';
import { Pieces } from '@/components/music/pieces';
import { Upload } from '@/components/music/upload';
import { Viewer } from '@/components/music/viewer';
import { Spinner } from '@/components/ui/spinner';
import { useAccess, useLibrary } from '@/lib/music/hooks';

import type { StoredPiece } from '@/lib/music/model';

export function Music() {
  const { access, error, busy, submit } = useAccess();
  const { entries, stored, loading, kept, keep, open, remove } = useLibrary(
    access === 'open',
  );
  const [adding, setAdding] = useState(false);
  const onDone = useCallback(
    async (piece: StoredPiece) => {
      await keep(piece);
      setAdding(false);
    },
    [keep],
  );
  const onAdd = useCallback(() => setAdding(true), []);
  const onCancel = useCallback(() => setAdding(false), []);

  if (access === 'locked') {
    return <Gate error={error} busy={busy} onSubmit={submit} />;
  }

  if (access === 'checking' || loading) {
    return <Spinner className='h-full' />;
  }

  return stored && !adding ? (
    <Viewer
      key={stored.id}
      stored={stored}
      kept={kept}
      menu={
        <Pieces
          entries={entries}
          current={stored.id}
          onAdd={onAdd}
          onOpen={open}
          onRemove={remove}
        />
      }
    />
  ) : (
    <Upload onDone={onDone} onCancel={stored ? onCancel : null} />
  );
}
