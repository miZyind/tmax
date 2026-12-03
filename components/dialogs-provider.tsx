import { DialogsContext, useDialogsValue } from '@/lib/hooks';

import type { ReactNode } from 'react';

export function DialogsProvider({ children }: { children: ReactNode }) {
  const value = useDialogsValue();

  return (
    <DialogsContext.Provider value={value}>{children}</DialogsContext.Provider>
  );
}
