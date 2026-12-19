import { dailyKindFor, dailyRoomLanguage, selectBannerVariant, timePeriodFor, type BannerPolicyInput } from './discovery-banner-policy';

const base: BannerPolicyInput = {
  preference: 'smart', online: true, liveConfirmed: true, followedHostLive: false,
  relevantRooms: false, isNewUser: false, roomCount: 0, date: new Date(2026, 11, 13, 19),
};

describe('discovery banner policy', () => {
  it('prioritizes social, then relevant, then welcome, then starter', () => {
    expect(selectBannerVariant({ ...base, followedHostLive: true, relevantRooms: true })).toBe('social');
    expect(selectBannerVariant({ ...base, relevantRooms: true, roomCount: 2 })).toBe('for-you');
    expect(selectBannerVariant({ ...base, isNewUser: true, roomCount: 2 })).toBe('welcome');
    expect(selectBannerVariant(base)).toBe('starter');
  });
  it('honours preferences and unavailable state', () => {
    expect(selectBannerVariant({ ...base, preference: 'hidden' })).toBeNull();
    expect(selectBannerVariant({ ...base, preference: 'minimal' })).toBe('greeting');
    expect(selectBannerVariant({ ...base, online: false })).toBeNull();
    expect(selectBannerVariant({ ...base, activeRoom: true, followedHostLive: true })).toBeNull();
  });
  it('falls back to a starter and never advertises stale live rooms while the feed settles', () => {
    expect(selectBannerVariant({
      ...base,
      liveConfirmed: false,
      followedHostLive: true,
      relevantRooms: true,
      roomCount: 3,
    })).toBe('starter');
  });
  it('daily mode explicitly opts out of live suggestions', () => {
    const daily = { ...base, preference: 'daily' as const, roomCount: 3 };
    expect(selectBannerVariant(daily)).toBe(dailyKindFor(base.date));
    expect(selectBannerVariant({ ...daily, followedHostLive: true })).toBe(dailyKindFor(base.date));
  });
  it('rotates distinct learning languages by local day and keeps an explicit filter', () => {
    const today = new Date(2026, 11, 13, 0, 1);
    const tonight = new Date(2026, 11, 13, 23, 59);
    const tomorrow = new Date(2026, 11, 14, 0, 1);
    const first = dailyRoomLanguage('all', ['en', 'fr', 'en'], 'ar', today);
    expect(dailyRoomLanguage('all', ['fr', 'en'], 'ar', tonight)).toBe(first);
    expect(dailyRoomLanguage('all', ['en', 'fr'], 'ar', tomorrow)).not.toBe(first);
    expect(dailyRoomLanguage('ja', ['en', 'fr'], 'ar', tomorrow)).toBe('ja');
    expect(dailyRoomLanguage('all', [], 'ar', tomorrow)).toBe('ar');
    expect(dailyRoomLanguage('all', [], 'all', tomorrow)).toBe('en');
  });
  it('maps local time periods', () => {
    expect(timePeriodFor(new Date(2026, 0, 1, 5))).toBe('morning');
    expect(timePeriodFor(new Date(2026, 0, 1, 12))).toBe('afternoon');
    expect(timePeriodFor(new Date(2026, 0, 1, 18))).toBe('evening');
    expect(timePeriodFor(new Date(2026, 0, 1, 23))).toBe('night');
    expect(timePeriodFor(new Date(2026, 0, 1, 4))).toBe('night');
  });
});
