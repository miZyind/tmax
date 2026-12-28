import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { GOLD_PRICE_URL } from '@/lib/constant';

import type { Cedict, Price } from '@/lib/model';
import type { ClassValue } from 'clsx';

interface Settings {
  animate: boolean;
}

interface GoldPriceHistory {
  data: { GroupDate: string; SellValue: number }[];
}

const PAD_LENGTH = 2;
const MONTH_OFFSET = 1;
const SETTINGS_KEY = 'SETTINGS';
const STILL_ATTRIBUTE = 'data-still';
const COOKIE_MAX_AGE = 31536000;
const GOLD_PRICE_ID = '49';
const GOLD_SUB_DAYS_OFFSET = 89;
const GOLD_DATE_IDX = 0;
const GOLD_VALUE_OFFSET = 1000;
const goldDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export const DEFAULT_SETTINGS: Settings = { animate: true };
export const SETTINGS_SCRIPT = `try{if(JSON.parse(decodeURIComponent(/(?:^|; )${SETTINGS_KEY}=([^;]*)/.exec(document.cookie)[1])).animate===false)document.documentElement.setAttribute(\`${STILL_ATTRIBUTE}\`,\`\`)}catch{}`;

function pad(value: number) {
  return String(value).padStart(PAD_LENGTH, '0');
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export async function fetcher<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);

  if (!response.ok) {
    throw new Error(`${url} responded ${response.status}`);
  }

  return response.json<T>();
}

export function toISODate(date: Date) {
  return [
    date.getFullYear(),
    pad(date.getMonth() + MONTH_OFFSET),
    pad(date.getDate()),
  ].join('-');
}

export function toISODateTime(date: Date) {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(pad)
    .join(':');

  return `${toISODate(date)} ${time}`;
}

export function subDays(date: Date, amount: number) {
  const result = new Date(date);

  result.setDate(result.getDate() - amount);

  return result;
}

export function subYears(date: Date, amount: number) {
  const result = new Date(date);

  result.setFullYear(result.getFullYear() - amount);

  return result;
}

export function decodeHCTK(input: string, cedict: Cedict = {}) {
  return /\w+/u.test(input)
    ? ''
    : input
        .split('')
        .map((char) => cedict[char])
        .join('');
}

export function getSettings(): Settings {
  if (typeof document === 'undefined') {
    return DEFAULT_SETTINGS;
  }

  const prefix = `${SETTINGS_KEY}=`;
  const entry = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(prefix));

  if (typeof entry === 'undefined') {
    return DEFAULT_SETTINGS;
  }

  try {
    return {
      ...DEFAULT_SETTINGS,
      ...(JSON.parse(
        decodeURIComponent(entry.slice(prefix.length)),
      ) as Partial<Settings>),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function setSettings(settings: Partial<Settings>) {
  const next = { ...getSettings(), ...settings };

  document.cookie = [
    `${SETTINGS_KEY}=${encodeURIComponent(JSON.stringify(next))}`,
    'Path=/',
    `Max-Age=${COOKIE_MAX_AGE}`,
    'SameSite=Lax',
  ].join('; ');
  document.documentElement.toggleAttribute(STILL_ATTRIBUTE, !next.animate);
}

export async function fetchGoldPrices(): Promise<Price[]> {
  const now = new Date();

  try {
    const response = await fetch(GOLD_PRICE_URL, {
      method: 'POST',
      body: new URLSearchParams({
        method: 'GetGoldPriceHistory',
        goldPriceId: GOLD_PRICE_ID,
        fromDate: goldDateFormatter.format(subDays(now, GOLD_SUB_DAYS_OFFSET)),
        toDate: goldDateFormatter.format(now),
      }),
    });

    if (!response.ok) {
      return [];
    }

    const { data } = await response.json<GoldPriceHistory>();

    return data.map(({ GroupDate, SellValue }) => ({
      date: toISODate(
        new Date(Number(GroupDate.match(/\d+/gu)?.[GOLD_DATE_IDX])),
      ),
      value: SellValue / GOLD_VALUE_OFFSET,
    }));
  } catch {
    return [];
  }
}
