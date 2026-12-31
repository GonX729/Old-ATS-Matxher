export type ColorwayId = 'red' | 'mono' | 'butter';

export interface Colorway {
  id: ColorwayId;
  name: string;
  swatch: [string, string];
  primary: string; accent: string; leather: string; midsole: string; outsole: string; lace: string;
  thread: string; insole: string; logo: string; tongueLogo: string; foam: string; lining: string;
}

/** Racing red comes from the site brief; the other two are the launch posters. */
export const COLORWAYS: Record<ColorwayId, Colorway> = {
  red: {
    id: 'red', name: 'Racing red', swatch: ['#a30f14', '#d9d6cf'],
    primary: '#a30f14', accent: '#121213', leather: '#d9d6cf', midsole: '#d8d4ca', outsole: '#141414', lace: '#141414',
    thread: '#6d0a0e', insole: '#1a1a1a', logo: '#121213', tongueLogo: '#e8e4da', foam: '#a30f14', lining: '#1b1b1c',
  },
  mono: {
    id: 'mono', name: 'Black and white', swatch: ['#131314', '#e4e2dd'],
    primary: '#131314', accent: '#131314', leather: '#e4e2dd', midsole: '#e2e0db', outsole: '#141414', lace: '#121212',
    thread: '#3a3a3a', insole: '#c9c6bf', logo: '#131314', tongueLogo: '#131314', foam: '#8d8d8d', lining: '#d8d5ce',
  },
  butter: {
    id: 'butter', name: 'Brown, white and butter yellow', swatch: ['#5a3018', '#dfc05c'],
    primary: '#5a3018', accent: '#dfc05c', leather: '#ebe6da', midsole: '#d9ccb0', outsole: '#4a2816', lace: '#4a2715',
    thread: '#4a2816', insole: '#d9ccb0', logo: '#4a2816', tongueLogo: '#4a2816', foam: '#dfc05c', lining: '#e6e0d2',
  },
};
export const COLORWAY_LIST = Object.values(COLORWAYS);
