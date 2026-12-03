import { XIcon } from 'lucide-react';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';

import { cn } from '@/lib/utils';

import type { ComponentProps } from 'react';

export function Dialog(props: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot='dialog' {...props} />;
}

export function DialogContent({
  className,
  children,
  ...props
}: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop
        data-slot='dialog-backdrop'
        className='fixed inset-0 z-50 bg-black/70 duration-200 fill-mode-forwards data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0'
      />
      <DialogPrimitive.Popup
        data-slot='dialog-content'
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex max-h-dvh w-125 max-w-full -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-md bg-card text-card-foreground shadow-lg ring-1 ring-border duration-200 fill-mode-forwards outline-none data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot='dialog-header'
      className={cn(
        'flex min-h-10 shrink-0 items-center gap-2 rounded-t-md bg-card-header pr-1.5 pl-2.5 shadow-[0_1px_0_var(--border)]',
        className,
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        data-slot='dialog-close'
        className='ml-auto flex size-7.5 items-center justify-center rounded-md outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50'
      >
        <XIcon className='size-4' />
        <span className='sr-only'>Close</span>
      </DialogPrimitive.Close>
    </div>
  );
}

export function DialogTitle({
  className,
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot='dialog-title'
      className={cn('text-sm font-semibold', className)}
      {...props}
    />
  );
}
