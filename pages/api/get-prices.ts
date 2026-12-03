import { Code, Config, STOCK_CODES, STOCK_PRICE_URL } from '@/lib/constant';
import { fetcher, subYears, toISODate } from '@/lib/utils';

import type { Handler } from '@/lib/model';

const SUB_YEARS_OFFSET = 1;
const BAD_GATEWAY = 502;

export default async function handler(...[, res]: Handler) {
  const targetDate = subYears(new Date(), SUB_YEARS_OFFSET);
  const formattedDate = toISODate(targetDate);

  try {
    const prices = await Promise.all(
      STOCK_CODES.map(async (code) => {
        const type = code === Code.VNINDEX ? 'vnmarket_prices' : 'stock_prices';
        const url = `${STOCK_PRICE_URL}/${type}?sort=date:asc&size=500`;
        const { data } = await fetcher<{
          data: { date: string; close: number }[];
        }>(`${url}&q=code:${code}~date:gte:${formattedDate}`, {
          headers: { 'User-Agent': Config.USER_AGENT },
        });

        return data.map(({ date, close }) => ({ date, value: close }));
      }),
    );

    res.json(
      Object.fromEntries(
        STOCK_CODES.map((code, index) => [code, prices[index]]),
      ),
    );
  } catch {
    res
      .status(BAD_GATEWAY)
      .setHeader('Cache-Control', 'no-store')
      .json({ error: 'Upstream price feed is unavailable' });
  }
}
