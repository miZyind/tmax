export const SITE_URL = 'https://mizyind.dev';
export const SITE_TITLE = 'Turbulent miZyind at Xion';
export const OG_IMAGE_URL = `${SITE_URL}/og-image.jpg`;
export const OG_IMAGE_WIDTH = '1200';
export const OG_IMAGE_HEIGHT = '630';
export const MEDIUM_URL = 'https://medium.com/mizyind-singularity';
export const FACEBOOK_URL = 'https://www.facebook.com/miZyind';
export const GITHUB_URL = 'https://github.com/miZyind';
export const MUSIC_PATH = '/music';
export const STOCK_PRICE_URL = 'https://api-finfo.vndirect.com.vn/v4';
export const GOLD_PRICE_URL =
  'https://sjc.com.vn/GoldPrice/Services/PriceService.ashx';
export const swrKeys = {
  cedict: '/cedict.json',
  stockPrices: '/api/get-prices',
  goldPrices: GOLD_PRICE_URL,
};
export const SPINNER_PROP = 0.8;
export const SPINNER_SCALE_SIZE = 20;
export const FADE_VARS = { duration: 1, ease: 'expo.inOut' };
export const Config = {
  GA_ID: 'G-50LPRQPF4H',
  GH_API_URL: 'https://api.github.com',
  USER_AGENT: 'miZyind',
};
export enum Code {
  GOLD = 'GOLD',
  E1VFVN30 = 'E1VFVN30',
  VNINDEX = 'VNINDEX',
  VCB = 'VCB',
}
export enum DialogName {
  Analytics = 'ANALYTICS',
  HCTK = 'HCTK',
}
export enum LogoPath {
  Alternate = '/logo-alternate.webp',
  Singularity = '/logo-singularity.webp',
}

export const CODES = Object.values(Code);
export const STOCK_CODES = CODES.filter(
  (code): code is Exclude<Code, Code.GOLD> => code !== Code.GOLD,
);
