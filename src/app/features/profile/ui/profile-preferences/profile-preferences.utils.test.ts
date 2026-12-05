import test from 'node:test';
import assert from 'node:assert/strict';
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
  assert.ok(parsed instanceof Date);
  assert.equal(formatTimeOfDay(parsed), '22:30');
  assert.equal(parseTimeOfDay('99:00'), null);
  assert.equal(formatTimeOfDay(null), '');
});

test('computes overnight and same-day quiet windows with active status', () => {
  const lateNight = new Date('2026-12-03T23:15:00Z');
  const daytime = new Date('2026-12-03T12:00:00Z');

  const overnight = computeQuietWindowInfo('22:00', '07:00', lateNight, 'UTC');
  assert.equal(overnight.valid, true);
  assert.equal(overnight.overnight, true);
  assert.equal(overnight.durationMinutes, 540);
  assert.equal(overnight.durationLabel, '9h');
  assert.equal(overnight.activeNow, true);

  const inactiveOvernight = computeQuietWindowInfo('22:00', '07:00', daytime, 'UTC');
  assert.equal(inactiveOvernight.activeNow, false);

  const workday = computeQuietWindowInfo('09:00', '17:30', daytime, 'UTC');
  assert.equal(workday.valid, true);
  assert.equal(workday.overnight, false);
  assert.equal(workday.durationLabel, '8h 30m');
  assert.equal(workday.activeNow, true);

  const equal = computeQuietWindowInfo('22:00', '22:00', daytime, 'UTC');
  assert.equal(equal.valid, false);
});

test('matches quiet presets, formats timezone cities, counts alerts, and describes invite policies', () => {
  assert.equal(matchQuietPreset('22:00:00', '07:00:00'), 'night');
  assert.equal(matchQuietPreset('09:00', '17:00'), 'focus');
  assert.equal(matchQuietPreset('21:00', '06:00'), 'custom');

  assert.equal(formatTimezoneCity('Africa/Casablanca'), 'Casablanca');
  assert.equal(formatTimezoneCity('America/Argentina/Buenos_Aires'), 'Buenos Aires');
  assert.equal(formatTimezoneCity(''), 'Local time');

  assert.equal(
    countEnabledNotificationTypes({
      hostWentLive: true,
      roomDirectInvite: false,
      commentMentions: true,
      newFollower: false,
      stageHandRaiseSound: false,
      stageHandRaiseVibration: false,
    }),
    2,
  );

  assert.equal(
    describeInvitePolicy('FOLLOWING'),
    'Only people you follow can send you room invites.',
  );
  assert.equal(
    describeInvitePolicy('NOBODY'),
    'Room invites are turned off for everyone.',
  );
});
