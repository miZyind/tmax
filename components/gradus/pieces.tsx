import { Check, FileUp, ListMusic, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';

import { BAR_ICON, BarButton } from '@/components/gradus/controls';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useRail } from '@/lib/gradus/hooks';
import { toggleView } from '@/lib/gradus/view';
import { cn, toISODateTime } from '@/lib/utils';

import type { PieceEntry } from '@/lib/gradus/model';
import type { View } from '@/lib/gradus/view';

interface Props {
  entries: PieceEntry[];
  current: string;
  view: View;
  options: (keyof View)[];
  onAdd: (() => void) | null;
  onOpen: (id: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}

const ROW_ICON = 16;
const MENU_OFFSET = 12;
const UNTITLED = 'Untitled';
const TICK = { size: 12, strokeWidth: 3.2 };
const GROUPS: { option: keyof View; label: string }[][] = [
  [
    { option: 'plain', label: 'Hide text' },
    { option: 'even', label: 'Equal measures' },
  ],
  [
    { option: 'muteRight', label: 'Mute the right hand' },
    { option: 'muteLeft', label: 'Mute the left hand' },
  ],
];

export function Pieces({
  entries,
  current,
  view,
  options,
  onAdd,
  onOpen,
  onRemove,
}: Props) {
  const rail = useRail();
  const [open, setOpen] = useState(false);
  const [doomed, setDoomed] = useState<string | null>(null);
  const groups = GROUPS.map((group) =>
    group.filter(({ option }) => options.includes(option)),
  ).filter((group) => group.length > 0);
  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    setDoomed(null);
  }, []);
  const onUpload = useCallback(() => {
    setOpen(false);
    onAdd?.();
  }, [onAdd]);
  const pick = (id: string) => {
    setOpen(false);

    if (id !== current) {
      void onOpen(id);
    }
  };
  const discard = (id: string) => {
    if (doomed === id) {
      setDoomed(null);
      void onRemove(id);
    } else {
      setDoomed(id);
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <BarButton
            title='Pieces'
            aria-label='Pieces'
            disabled={!onAdd && entries.length === 0}
            className='data-popup-open:bg-secondary'
          />
        }
      >
        <ListMusic {...BAR_ICON} />
      </PopoverTrigger>
      <PopoverContent
        side={rail ? 'left' : 'top'}
        align='start'
        sideOffset={MENU_OFFSET}
        aria-label='Pieces'
        className='flex w-72 max-w-[calc(100vw-1rem)] flex-col gap-1 rounded-xl p-1.5 select-none'
      >
        <ul className='flex max-h-[40vh] flex-col gap-0.5 overflow-y-auto'>
          {entries.map(({ id, title, added: at }) => (
            <li key={id} className='flex items-center gap-1'>
              <button
                type='button'
                aria-current={id === current ? 'true' : undefined}
                onClick={() => pick(id)}
                className='min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-left outline-offset-2 outline-gradus-tint hover:bg-secondary focus-visible:outline-2 aria-[current=true]:bg-secondary'
              >
                <span className='block truncate font-semibold'>
                  {title || UNTITLED}
                </span>
                <span className='block text-xs text-muted-foreground'>
                  {toISODateTime(new Date(at))}
                </span>
              </button>
              <button
                type='button'
                title={doomed === id ? 'Confirm' : 'Delete'}
                aria-label={`${doomed === id ? 'Confirm deleting' : 'Delete'} ${title || UNTITLED}`}
                onClick={() => discard(id)}
                className={cn(
                  'grid size-8 flex-none place-items-center rounded-full text-muted-foreground outline-offset-2 outline-gradus-tint hover:bg-secondary focus-visible:outline-2',
                  doomed === id && 'bg-danger text-foreground hover:bg-danger',
                )}
              >
                {doomed === id ? (
                  <Check size={ROW_ICON} />
                ) : (
                  <Trash2 size={ROW_ICON} />
                )}
              </button>
            </li>
          ))}
        </ul>
        {onAdd ? (
          <button
            type='button'
            onClick={onUpload}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-gradus-tint outline-offset-2 outline-gradus-tint hover:bg-secondary focus-visible:outline-2',
              entries.length > 0 && 'mt-0.5',
            )}
          >
            <FileUp size={ROW_ICON} />
            Upload a new piece
          </button>
        ) : null}
        {groups.map((group) => (
          <div
            key={group[0].option}
            className='mt-0.5 flex flex-col gap-0.5 border-t border-border pt-1.5'
          >
            {group.map(({ option, label }) => (
              <button
                key={option}
                type='button'
                role='switch'
                aria-checked={view[option]}
                onClick={() => toggleView(option)}
                className='group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left outline-offset-2 outline-gradus-tint hover:bg-secondary focus-visible:outline-2'
              >
                {label}
                <span className='grid size-4.5 flex-none place-items-center rounded-[5px] text-popover shadow-[inset_0_0_0_1.5px_var(--muted-foreground)] group-aria-checked:bg-gradus-tint group-aria-checked:shadow-none'>
                  {view[option] ? <Check {...TICK} /> : null}
                </span>
              </button>
            ))}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
