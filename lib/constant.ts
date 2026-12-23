export const SITE_URL = 'https://mizyind.dev';
export const SITE_TITLE = 'Turbulent miZyind at Xion';
export const OG_IMAGE_WIDTH = '1200';
export const OG_IMAGE_HEIGHT = '630';
export const MEDIUM_URL = 'https://medium.com/mizyind-singularity';
export const GITHUB_URL = 'https://github.com/miZyind';
export const GRADUS_PATH = '/gradus';
export const GRADUS_TITLE = 'Gradus';
export const GRADUS_MANIFEST_PATH = '/gradus.webmanifest';
export const GRADUS_WORKER_PATH = '/gradus-sw.js';
export const GRADUS_TOUCH_ICON_PATH = '/gradus-apple-touch-icon.png';
export const GRADUS_THEME_COLOR = '#252a31';
export const GRADUS_DESCRIPTION =
  'Piano practice viewer: add a MusicXML score and an MP3 recording, follow the cursor note by note, loop a passage and slow it down. Files stay in your browser.';
export const SITE_META = {
  title: SITE_TITLE,
  description: SITE_TITLE,
  image: `${SITE_URL}/og-image.jpg`,
};
export const PAGE_META: Partial<Record<string, typeof SITE_META>> = {
  [GRADUS_PATH]: {
    title: `${GRADUS_TITLE} - MusicXML Viewer`,
    description: GRADUS_DESCRIPTION,
    image: `${SITE_URL}/og-gradus.jpg`,
  },
};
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
