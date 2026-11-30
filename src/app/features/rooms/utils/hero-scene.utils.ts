import {
  DEFAULT_HERO_SCENE,
  HERO_PERIOD_SUBTITLES,
  HERO_SCENES,
  SEASONAL_HERO_SCENES,
} from '../constants/hero-scenes.constants';
import { DayPeriod, HeroScene, HeroSeason } from '../models/hero-scene.model';
import { RoomLangFilter } from '../constants/rooms.constants';

// Evenings follow the sunset: in autumn and winter it is dark early, so the
// sunny evening pictures stop at 19:00; in spring and summer they run later.
const EVENING_START: Readonly<Record<HeroSeason, number>> = {
  winter: 17,
  spring: 18,
  summer: 18,
  autumn: 17,
};

const NIGHT_START: Readonly<Record<HeroSeason, number>> = {
  winter: 19,
  spring: 21,
  summer: 22,
  autumn: 19,
};

export function resolveDayPeriod(hour: number, season: HeroSeason = 'summer'): DayPeriod {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < EVENING_START[season]) return 'afternoon';
  if (hour >= EVENING_START[season] && hour < NIGHT_START[season]) return 'evening';
  return 'night';
}

export function resolveHeroSeason(date: Date): HeroSeason {
  const month = date.getMonth();
  if (month === 11 || month <= 1) return 'winter';
  if (month <= 4) return 'spring';
  if (month <= 7) return 'summer';
  return 'autumn';
}

export function getScenesForPeriod(period: DayPeriod): readonly HeroScene[] {
  return HERO_SCENES.filter((scene) => scene.period === period);
}

export function getScenesForContext(
  period: DayPeriod,
  season: HeroSeason | null = null,
): readonly HeroScene[] {
  const base = getScenesForPeriod(period);
  if (!season) return base;
  return [
    ...base,
    ...SEASONAL_HERO_SCENES.filter((scene) => scene.season === season && scene.period === period),
  ];
}

export function selectHeroScene(date: Date, offset = 0): HeroScene {
  const season = resolveHeroSeason(date);
  const pool = getScenesForContext(resolveDayPeriod(date.getHours(), season), season);
  if (pool.length === 0) return DEFAULT_HERO_SCENE;

  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  const index = (((dayNumber + offset) % pool.length) + pool.length) % pool.length;
  return pool[index] ?? DEFAULT_HERO_SCENE;
}

export function formatHeroStatusPill(
  liveCount: number,
  filter: RoomLangFilter,
  filterLabel: string,
): string {
  const scope = filter === 'all' ? 'live now' : `in ${filterLabel}`;
  if (liveCount <= 0) return `No rooms ${scope}`;
  return `${liveCount} ${liveCount === 1 ? 'room' : 'rooms'} ${scope}`;
}

export function formatHeroSubtitle(
  scene: HeroScene,
  liveCount: number,
  filter: RoomLangFilter,
  filterLabel: string,
): string {
  if (liveCount <= 0) {
    return filter === 'all'
      ? 'Nothing live right now — start one.'
      : `No ${filterLabel} rooms right now — start one.`;
  }
  return scene.subtitle ?? HERO_PERIOD_SUBTITLES[scene.period];
}
