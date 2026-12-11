import { describe, expect, it } from 'vitest';
import type { AvailabilityEntry } from '../../../core/auth/auth.models';
import {
  availabilityPresets,
  availabilityTimezoneLabel,
  describeAvailability,
  formatAvailabilitySlot,
  matchAvailabilityPreset,
} from './profile-availability.utils';

describe('profile availability helpers', () => {
  it('maps one-tap presets into the existing weekly day and slot representation', () => {
    const presets = availabilityPresets();
    const weekdayEvenings = presets.find((preset) => preset.id === 'WEEKDAY_EVENINGS');
    const weekends = presets.find((preset) => preset.id === 'WEEKENDS');
    const everyEvening = presets.find((preset) => preset.id === 'EVERY_EVENING');
    const anytime = presets.find((preset) => preset.id === 'ANYTIME');

    expect(weekdayEvenings?.entries).toHaveLength(5);
    expect(weekdayEvenings?.entries.every((entry) => entry.slot === 'EVENING')).toBe(true);
    expect(weekends?.entries).toHaveLength(8);
    expect(weekends?.entries.every((entry) => entry.dayOfWeek >= 6)).toBe(true);
    expect(everyEvening?.entries).toHaveLength(7);
    expect(anytime?.entries).toHaveLength(28);
    expect(matchAvailabilityPreset(weekdayEvenings?.entries ?? [])).toBe('WEEKDAY_EVENINGS');
  });

  it('recognizes restored preset schedules regardless of ordering or duplicate entries', () => {
    const weekendEntries = availabilityPresets().find(
      (preset) => preset.id === 'WEEKENDS',
    )!.entries;
    const restored = [...weekendEntries].reverse();
    expect(matchAvailabilityPreset(restored)).toBe('WEEKENDS');
    expect(matchAvailabilityPreset([...restored, restored.at(0)!])).toBe('WEEKENDS');
    expect(matchAvailabilityPreset([])).toBeNull();
  });

  it('keeps overnight slots attached to their stored day and describes the overnight range', () => {
    const fridayNight: AvailabilityEntry = { dayOfWeek: 5, slot: 'NIGHT' };
    const summary = describeAvailability([fridayNight], 'Africa/Casablanca');

    expect(formatAvailabilitySlot('NIGHT')).toContain('11 PM–7 AM');
    expect(formatAvailabilitySlot('NIGHT')).toContain('overnight');
    expect(summary?.details[0]).toContain('Friday · night');
    expect(summary?.details[0]).toContain('11 PM–7 AM overnight');
    expect(summary?.periods).toContain('overnight');
    expect(fridayNight.dayOfWeek).toBe(5);
  });

  it('uses friendly IANA timezone names and keeps DST interpretation tied to the IANA zone', () => {
    expect(availabilityTimezoneLabel('Africa/Casablanca', 'en')).toContain('Casablanca');
    expect(availabilityTimezoneLabel('America/New_York', 'en')).toContain('Eastern Time');

    const offsetAt = (date: string) =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        timeZoneName: 'shortOffset',
      })
        .formatToParts(new Date(date))
        .find((part) => part.type === 'timeZoneName')?.value;

    expect(offsetAt('2026-01-15T12:00:00Z')).not.toBe(offsetAt('2026-07-15T12:00:00Z'));
  });

  it('creates a compact public summary for the weekday evening preset', () => {
    const weekdayEvenings = availabilityPresets().find(
      (preset) => preset.id === 'WEEKDAY_EVENINGS',
    )!;
    const summary = describeAvailability(weekdayEvenings.entries, 'Africa/Casablanca', 'en');

    expect(summary?.headline).toBe('Usually free in the evenings');
    expect(summary?.days).toBe('Monday – Friday');
    expect(summary?.periods).toBe('6 PM–11 PM');
    expect(summary?.timezone).toContain('Casablanca');
  });
});
