import { dailyKindFor, selectBannerVariant, timePeriodFor, type BannerPolicyInput } from './discovery-banner-policy';

const base: BannerPolicyInput = {
  preference: 'smart', loaded: true, unavailable: false, followedHostLive: false,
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
    expect(selectBannerVariant({ ...base, unavailable: true })).toBeNull();
    expect(selectBannerVariant({ ...base, loaded: false })).toBeNull();
  });
  it('daily is deterministic and social still wins', () => {
    const daily = { ...base, preference: 'daily' as const, roomCount: 3 };
    expect(selectBannerVariant(daily)).toBe(dailyKindFor(base.date));
    expect(selectBannerVariant({ ...daily, followedHostLive: true })).toBe('social');
  });
  it('maps local time periods', () => {
    expect(timePeriodFor(new Date(2026, 0, 1, 5))).toBe('morning');
    expect(timePeriodFor(new Date(2026, 0, 1, 12))).toBe('afternoon');
    expect(timePeriodFor(new Date(2026, 0, 1, 18))).toBe('evening');
    expect(timePeriodFor(new Date(2026, 0, 1, 23))).toBe('night');
    expect(timePeriodFor(new Date(2026, 0, 1, 4))).toBe('night');
  });
});
