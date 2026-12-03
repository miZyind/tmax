import { useEffect, useState } from 'react';

import { useDialog, usePrices } from '@/lib/hooks';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { CODES, DialogName } from '@/lib/constant';
import { AnalyticsIcon } from '@/components/icons/analytics';
import { cn } from '@/lib/utils';

import { PriceChart } from '@/components/dialog-analytics/price-chart';

const CHARTS_RENDER_DELAY = 500;
const COLORS = ['#f0b726', '#af855a', '#4c90f0', '#3fa6da'];

export function DialogAnalytics() {
  const data = usePrices();
  const [loading, setLoading] = useState(true);
  const [open, onOpenChange] = useDialog(DialogName.Analytics);

  useEffect(() => {
    if (data && open && loading) {
      setTimeout(() => setLoading(false), CHARTS_RENDER_DELAY);
    }
  }, [data, open, loading]);

  return (
    <>
      {open && loading ? (
        <Spinner
          size={80}
          className='pointer-events-none fixed inset-0 z-60 text-white'
        />
      ) : null}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className={cn(
            'w-3/5 transition-opacity duration-300 laptop:w-4/5 tablet:min-h-dvh tablet:w-full tablet:rounded-none',
            loading && 'opacity-0',
          )}
        >
          <DialogHeader>
            <AnalyticsIcon size={20} />
            <DialogTitle>Analytics</DialogTitle>
          </DialogHeader>
          <div className='flex max-w-[100vw] flex-wrap items-center justify-center p-4 tablet:p-0'>
            {data
              ? CODES.map((code, index) => (
                  <PriceChart
                    key={code}
                    code={code}
                    prices={data[code]}
                    color={COLORS[index]}
                  />
                ))
              : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
