import { useRef, useState } from 'react';

import { Input } from '@/components/dialog-hctk/input';
import { Output } from '@/components/dialog-hctk/output';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DialogName } from '@/lib/constant';
import { useCedict, useDialog } from '@/lib/hooks';
import { HCTKIcon } from '@/components/icons/hctk';
import { decodeHCTK } from '@/lib/utils';

export function DialogHCTK() {
  const [open, onOpenChange] = useDialog(DialogName.HCTK);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const cedict = useCedict();
  const output = decodeHCTK(text, cedict);
  const isValidOutput = Boolean(output.length);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent initialFocus={inputRef}>
        <DialogHeader>
          <HCTKIcon size={20} />
          <DialogTitle>HCTK</DialogTitle>
        </DialogHeader>
        <div className='flex flex-col gap-4 p-4 pb-6'>
          <Input
            value={text}
            onChange={setText}
            inputRef={inputRef}
            isValidOutput={isValidOutput}
          />
          <Output value={output} isValidOutput={isValidOutput} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
