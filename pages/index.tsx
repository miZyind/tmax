import { DialogAnalytics } from '@/components/dialog-analytics';
import { DialogHCTK } from '@/components/dialog-hctk';
import { DialogsProvider } from '@/components/dialogs-provider';
import { Hexind } from '@/components/hexind';
import { AnimationIcon } from '@/components/icons/animation';
import { Button } from '@/components/ui/button';
import { useAnimateSetting } from '@/lib/hooks';

export default function Index() {
  const [, toggleAnimate] = useAnimateSetting();

  return (
    <div className="relative flex h-full items-center bg-[url('/background.webp')] bg-cover bg-no-repeat after:pointer-events-none after:absolute after:inset-0 after:animate-cloud after:bg-[url('/cloud.webp')] after:bg-size-[auto_100%] after:opacity-30">
      <DialogsProvider>
        <Hexind />
        <DialogHCTK />
        <DialogAnalytics />
        <Button
          size='icon-lg'
          onClick={toggleAnimate}
          title='Toggle animation'
          aria-label='Toggle animation'
          className='absolute top-0 right-0 mx-2.5 my-1.25 still:bg-secondary still:text-secondary-foreground still:hover:bg-secondary-hover still:active:bg-muted'
        >
          <AnimationIcon size={20} color='currentColor' />
        </Button>
      </DialogsProvider>
    </div>
  );
}
