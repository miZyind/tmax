import type { Code } from '@/lib/constant';
import type { NextApiRequest, NextApiResponse } from 'next';

export interface Price {
  date: string;
  value: number;
}

export type Cedict = Record<string, string>;

export type StockCode = Exclude<Code, Code.GOLD>;

export type StockPrices = Record<StockCode, Price[]>;

export type Prices = Record<Code, Price[]>;

export type Handler = [
  Omit<NextApiRequest, 'body' | 'query'> & {
    query: Record<string, string>;
    body: unknown;
  },
  NextApiResponse,
];
