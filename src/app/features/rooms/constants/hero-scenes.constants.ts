import { DayPeriod, HeroScene, HeroSeason } from '../models/hero-scene.model';

export const HERO_PERIOD_META: Readonly<Record<DayPeriod, { greeting: string; subtitle: string }>> =
  {
    morning: { greeting: 'Good morning', subtitle: 'Start the day with a chat.' },
    afternoon: { greeting: 'Good afternoon', subtitle: 'Take a quick break and talk.' },
    evening: { greeting: 'Good evening', subtitle: 'Wind down with an easy chat.' },
    night: { greeting: 'Good night', subtitle: 'Quiet hours. Small rooms, chill talk.' },
  };

export const HERO_PERIOD_SUBTITLES: Readonly<Record<DayPeriod, string>> = {
  morning: HERO_PERIOD_META.morning.subtitle,
  afternoon: HERO_PERIOD_META.afternoon.subtitle,
  evening: HERO_PERIOD_META.evening.subtitle,
  night: HERO_PERIOD_META.night.subtitle,
};

type BaseSceneTuple = readonly [id: string, src: string, alt: string];

const BASE_SCENES_BY_PERIOD: Readonly<Record<DayPeriod, readonly BaseSceneTuple[]>> = {
  morning: [
    [
      'morning-1',
      '/assets/aistudio/morning_a135c675.jpg',
      'Golden sunrise behind lakeside trees over calm water',
    ],
    [
      'morning-2',
      '/assets/aistudio/morning-2_89f96d9a.jpg',
      'Morning mist over a quiet lake at sunrise',
    ],
    [
      'morning-3',
      '/assets/aistudio/morning-3_924a2170.jpg',
      'Early sun rising through fog over a forest lake',
    ],
    [
      'morning-4',
      '/assets/aistudio/image_ae2a0458.png',
      'Pink sunrise over a calm lake and pine trees',
    ],
    [
      'morning-5',
      '/assets/aistudio/image_deb5993a.png',
      'Morning sunlight through low mist over calm water',
    ],
    [
      'morning-6',
      '/assets/aistudio/image_a10b4c99.png',
      'Misty lake at dawn with orange clouds above tall pines',
    ],
  ],
  afternoon: [
    [
      'afternoon-1',
      '/assets/aistudio/afternoon_95ab713a.jpg',
      'Bright afternoon sunlight on a clear blue lake',
    ],
    [
      'afternoon-2',
      '/assets/aistudio/afternoon-2_9952f98a.jpg',
      'Green trees beside calm lake water under a blue sky',
    ],
    [
      'afternoon-3',
      '/assets/aistudio/afternoon-3_dd1537db.jpg',
      'Oak tree and white wildflowers overlooking a mountain lake',
    ],
    [
      'afternoon-4',
      '/assets/aistudio/image_c6e89141.png',
      'Mountain lake with a rocky peak and clouds on clear water',
    ],
    [
      'afternoon-5',
      '/assets/aistudio/image_36379cc2.png',
      'Green forested mountains beside a lake under blue sky',
    ],
    [
      'afternoon-6',
      '/assets/aistudio/image_88c65136.png',
      'Sunlit mountain peaks and pines reflected in a lake',
    ],
  ],
  evening: [
    [
      'evening-1',
      '/assets/aistudio/evening_63b5d34c.jpg',
      'Pink evening sky reflected through lakeside pines',
    ],
    [
      'evening-2',
      '/assets/aistudio/evening-2_33d63ddc.jpg',
      'Sunset clouds reflected across an evening lake',
    ],
    [
      'evening-3',
      '/assets/aistudio/evening-3_b983df64.jpg',
      'Golden-orange dusk sky over quiet lake islands',
    ],
    ['evening-4', '/assets/hero-lake.jpg', 'Sunset over a mountain lake'],
    [
      'evening-5',
      '/assets/aistudio/image_65850946.png',
      'Orange sunset behind trees reflected on rippling water',
    ],
    [
      'evening-6',
      '/assets/aistudio/image_0f621251.jpg',
      'Warm golden dusk over a calm lake with a glowing lakeside cabin',
    ],
  ],
  night: [
    [
      'night-1',
      '/assets/night/night-1.jpg',
      'Milky Way across a starry night sky over a lake',
    ],
    [
      'night-2',
      '/assets/night/night-2.jpg',
      'Warm lights from lakeside houses and string lights under a starry night sky',
    ],
    [
      'night-3',
      '/assets/night/night-3.jpg',
      'Full moon reflected in a quiet mountain lake',
    ],
    [
      'night-4',
      '/assets/night/night-4.jpg',
      'Milky Way above snowy peaks reflected in a dark lake',
    ],
    [
      'night-5',
      '/assets/night/night-5.jpg',
      'Green northern lights over a snowy fjord lake at night',
    ],
    [
      'night-6',
      '/assets/night/night-6.jpg',
      'Mount Fuji reflected in Lake Kawaguchi at night',
    ],
  ],
};

type SeasonalSceneTuple = readonly [season: HeroSeason, period: DayPeriod, alt: string];

const SEASONAL_SCENE_DEFS: readonly SeasonalSceneTuple[] = [
  ['winter', 'morning', 'Frozen mountain lake framed by snowy peaks at sunrise'],
  ['winter', 'afternoon', 'Bright winter afternoon over a frozen snow-covered lake'],
  ['winter', 'evening', 'Snowy lakeshore glowing in warm evening light'],
  ['winter', 'night', 'Cozy lakeside cabin glowing warm under a winter night sky'],
  ['spring', 'morning', 'Fresh spring green trees along a calm lakeside in the morning'],
  ['spring', 'afternoon', 'Spring lake reflecting a clear blue afternoon sky'],
  ['spring', 'evening', 'Spring lake under a soft pink evening sky'],
  ['spring', 'night', 'Valley lake and mountain silhouettes on a spring night'],
  ['summer', 'morning', 'Summer sunrise over a mountain lake'],
  ['summer', 'afternoon', 'Green summer lake surrounded by sunlit forest trees'],
  ['summer', 'evening', 'Warm summer sunset over a mountain lake'],
  ['summer', 'night', 'Still mountain lake under a starry summer night sky'],
  ['autumn', 'morning', 'Autumn trees and golden morning light beside calm water'],
  ['autumn', 'afternoon', 'Autumn lake surrounded by colorful fall trees'],
  ['autumn', 'evening', 'Wooden gazebo over an autumn lake at sunset'],
  ['autumn', 'night', 'Bare autumn trees against a starry night sky'],
];

const PERIODS: readonly DayPeriod[] = ['morning', 'afternoon', 'evening', 'night'];

export const HERO_SCENES: readonly HeroScene[] = PERIODS.flatMap((period) =>
  BASE_SCENES_BY_PERIOD[period].map(([id, src, alt]) => ({
    id,
    period,
    src,
    alt,
    ...HERO_PERIOD_META[period],
  })),
);

export const SEASONAL_HERO_SCENES: readonly HeroScene[] = SEASONAL_SCENE_DEFS.map(
  ([season, period, alt]) => ({
    id: `${season}-${period}`,
    period,
    season,
    src: `/assets/seasonal/${season}-${period}.jpg`,
    alt,
    ...HERO_PERIOD_META[period],
  }),
);

const FALLBACK_HERO_SCENE: HeroScene = {
  id: 'evening-4',
  period: 'evening',
  src: '/assets/hero-lake.jpg',
  alt: 'Sunset over a calm mountain lake',
  ...HERO_PERIOD_META.evening,
};

export const DEFAULT_HERO_SCENE: HeroScene =
  HERO_SCENES.find((scene) => scene.id === 'evening-4') ?? HERO_SCENES[0] ?? FALLBACK_HERO_SCENE;
