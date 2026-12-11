import { expect, test } from 'vitest';
import {
  computeQuietWindowInfo,
  countEnabledNotificationTypes,
  describeInvitePolicy,
  formatTimeOfDay,
  formatTimezoneCity,
  matchQuietPreset,
  parseTimeOfDay,
} from './profile-preferences.utils';

test('formats and parses 24h time strings cleanly', () => {
  const parsed = parseTimeOfDay('22:30');
  expect(parsed).toBeInstanceOf(Date);
  expect(formatTimeOfDay(parsed)).toBe('22:30');
  expect(parseTimeOfDay('99:00')).toBeNull();
  expect(formatTimeOfDay(null)).toBe('');
});

test('computes overnight and same-day quiet windows with active status', () => {
  const lateNight = new Date('2026-12-03T23:15:00Z');
  const daytime = new Date('2026-12-03T12:00:00Z');

  const overnight = computeQuietWindowInfo('22:00', '07:00', lateNight, 'UTC');
  expect(overnight.valid).toBe(true);
  expect(overnight.overnight).toBe(true);
  expect(overnight.durationMinutes).toBe(540);
  expect(overnight.durationLabel).toBe('9h');
  expect(overnight.activeNow).toBe(true);

  const inactiveOvernight = computeQuietWindowInfo('22:00', '07:00', daytime, 'UTC');
  expect(inactiveOvernight.activeNow).toBe(false);

  const workday = computeQuietWindowInfo('09:00', '17:30', daytime, 'UTC');
  expect(workday.valid).toBe(true);
  expect(workday.overnight).toBe(false);
  expect(workday.durationLabel).toBe('8h 30m');
  expect(workday.activeNow).toBe(true);

  const equal = computeQuietWindowInfo('22:00', '22:00', daytime, 'UTC');
  expect(equal.valid).toBe(false);
});

test('matches quiet presets, formats timezone cities, counts alerts, and describes invite policies', () => {
  expect(matchQuietPreset('22:00:00', '07:00:00')).toBe('night');
  expect(matchQuietPreset('09:00', '17:00')).toBe('focus');
  expect(matchQuietPreset('21:00', '06:00')).toBe('custom');

  expect(formatTimezoneCity('Africa/Casablanca')).toBe('Casablanca');
  expect(formatTimezoneCity('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
  expect(formatTimezoneCity('')).toBe('Local time');

  expect(
    countEnabledNotificationTypes({
      hostWentLive: true,
      roomDirectInvite: false,
      commentMentions: true,
      commentReply: false,
      newFollower: false,
      stageHandRaiseSound: false,
      stageHandRaiseVibration: false,
    }),
  ).toBe(2);

  expect(describeInvitePolicy('FOLLOWING')).toBe(
    'Only people you follow can send you room invites.',
  );
  expect(describeInvitePolicy('NOBODY')).toBe('Room invites are turned off for everyone.');
});
