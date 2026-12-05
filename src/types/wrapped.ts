export type ThemeId = 'coral' | 'lavender' | 'lime' | 'sky' | 'gold' | 'pink';

export type ExportFormat = 'story' | 'card';

export interface SwirlTheme {
  name: string;
  accent: string;
  card: string;
  glow: [string, string, string];
  swirl: Array<[number, string]>;
}

export interface Card1State {
  title: string;
  theme: ThemeId;
  seed: number;
  listA: {
    label: string;
    items: [string, string, string, string, string];
  };
  listB: {
    label: string;
    items: [string, string, string, string, string];
  };
  statA: {
    label: string;
    value: string;
  };
  statB: {
    label: string;
    value: string;
  };
}

export interface Card2Block {
  label: string;
  value: string;
  sub: string;
}

export interface Card2State {
  title: string;
  theme: ThemeId;
  seed: number;
  images: string[];
  blocks: [Card2Block, Card2Block, Card2Block, Card2Block];
}

export interface WrappedState {
  active: 0 | 1;
  format: ExportFormat;
  name: string;
  link: string;
  header: string;
  bw: boolean;
  photo: string | null;
  c1: Card1State;
  c2: Card2State;
}

export interface ScrapeSource {
  title: string;
  uri: string;
}

export interface ScrapeResponse {
  profileSummary: string;
  dataConfidence: string;
  scrapeMethod: string;
  photoDataUrl: string | null;
  collageDataUrls?: string[];
  sources: ScrapeSource[];
  wrapped: {
    name: string;
    link: string;
    header: string;
    c1: Omit<Card1State, 'theme' | 'seed'>;
    c2: Omit<Card2State, 'theme' | 'seed' | 'images'>;
  };
}

export const THEMES: Record<ThemeId, SwirlTheme> = {
  coral: {
    name: 'Crimson',
    accent: '#D95B66',
    card: '#241418',
    glow: ['#8f1426', '#e2c27d', '#4f0913'],
    swirl: [
      [0, '#0f0709'],
      [0.16, '#420913'],
      [0.3, '#7d0a1a'],
      [0.44, '#c73a4b'],
      [0.54, '#e2c27d'],
      [0.66, '#a86f2d'],
      [0.8, '#5a0e19'],
      [0.92, '#22090e'],
      [1, '#090608'],
    ],
  },
  lavender: {
    name: 'Lavender',
    accent: '#A99BF7',
    card: '#27243A',
    glow: ['#7b6cff', '#c9df55', '#4c8dff'],
    swirl: [
      [0, '#14112a'],
      [0.15, '#2b2378'],
      [0.29, '#4a46e8'],
      [0.41, '#a89cf6'],
      [0.5, '#eef0ff'],
      [0.6, '#d4e05a'],
      [0.74, '#6c8a2c'],
      [0.87, '#28361a'],
      [1, '#121018'],
    ],
  },
  lime: {
    name: 'Lime',
    accent: '#C2F06E',
    card: '#1F2820',
    glow: ['#9cf05a', '#ffcf4a', '#2fc6a0'],
    swirl: [
      [0, '#0e1610'],
      [0.15, '#174d33'],
      [0.29, '#25b56c'],
      [0.41, '#c2f06e'],
      [0.5, '#f7f7c4'],
      [0.6, '#f2a33a'],
      [0.74, '#b2421f'],
      [0.87, '#3a160f'],
      [1, '#100d0c'],
    ],
  },
  sky: {
    name: 'Sky',
    accent: '#86D3FF',
    card: '#1B2331',
    glow: ['#4aa8ff', '#ff7ac8', '#62f0e0'],
    swirl: [
      [0, '#0b1322'],
      [0.15, '#123d78'],
      [0.29, '#2b86ef'],
      [0.41, '#86d3ff'],
      [0.5, '#f2f8ff'],
      [0.6, '#f37cc4'],
      [0.74, '#7a2276'],
      [0.87, '#2a0f30'],
      [1, '#0d0b16'],
    ],
  },
  gold: {
    name: 'Gold',
    accent: '#E2C27D',
    card: '#221C14',
    glow: ['#e2c27d', '#7d0a1a', '#b88b3a'],
    swirl: [
      [0, '#0d0b09'],
      [0.16, '#3b2412'],
      [0.3, '#8c6a2c'],
      [0.43, '#e2c27d'],
      [0.52, '#fff0c4'],
      [0.63, '#b84238'],
      [0.77, '#6b0c18'],
      [0.9, '#240b10'],
      [1, '#090708'],
    ],
  },
  pink: {
    name: 'Pink',
    accent: '#FF9FD6',
    card: '#2B1F2A',
    glow: ['#ff5ab8', '#8a7cff', '#ffb36a'],
    swirl: [
      [0, '#170b16'],
      [0.15, '#5e1752'],
      [0.29, '#dc44a4'],
      [0.41, '#ff9fd6'],
      [0.5, '#ffe4f3'],
      [0.6, '#8b7dff'],
      [0.74, '#2c2b94'],
      [0.87, '#11123a'],
      [1, '#0c0b18'],
    ],
  },
};

export const THEME_ORDER: ThemeId[] = ['coral', 'lavender', 'lime', 'sky', 'gold', 'pink'];

export const STORAGE_KEY = 'li-wrapped-2026-scraped-v1';

export function createInitialState(): WrappedState {
  return {
    active: 0,
    format: 'story',
    name: '',
    link: '',
    header: 'My Year on LinkedIn',
    bw: true,
    photo: null,
    c1: {
      title: 'My Year in Review',
      theme: 'gold',
      seed: 4127,
      listA: {
        label: 'Top Focus Areas',
        items: ['', '', '', '', ''],
      },
      listB: {
        label: 'Top 5 Highlights',
        items: ['', '', '', '', ''],
      },
      statA: { label: 'Highlight', value: '' },
      statB: { label: 'Top Domain', value: '' },
    },
    c2: {
      title: 'My Top Moments',
      theme: 'coral',
      seed: 9050,
      images: [],
      blocks: [
        { label: 'Headline Role', value: '', sub: '' },
        { label: 'Key Milestone', value: '', sub: '' },
        { label: 'Network Reach', value: '', sub: '' },
        { label: 'Defining Focus', value: '', sub: '' },
      ],
    },
  };
}
