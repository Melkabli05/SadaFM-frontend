import type { AvailabilityEntry, AvailabilitySlot } from '../../../core/auth/auth.models';
import {
  AVAILABILITY_PRESETS,
  AVAILABILITY_SLOTS,
  type AvailabilityPresetId,
  WEEK_DAYS,
} from '../constants/profile-details.constants';
import { formatTimezoneCity } from '../ui/profile-preferences/profile-preferences.utils';

export interface AvailabilityPreset {
  readonly id: AvailabilityPresetId;
  readonly label: string;
  readonly icon: string;
  readonly entries: readonly AvailabilityEntry[];
}

export interface AvailabilitySummary {
  readonly headline: string;
  readonly days: string;
  readonly periods: string;
  readonly timezone: string;
  readonly details: readonly string[];
}

const WEEKDAY_NUMBERS = [1, 2, 3, 4, 5] as const;
const WEEKEND_NUMBERS = [6, 7] as const;

function entryKey(entry: AvailabilityEntry): string {
  return `${entry.dayOfWeek}:${entry.slot}`;
}

function normalizedKeys(entries: readonly AvailabilityEntry[]): readonly string[] {
  return [...new Set(entries.map(entryKey))].sort();
}

function entriesForDaysAndSlots(
  days: readonly number[],
  slots: readonly AvailabilitySlot[],
): readonly AvailabilityEntry[] {
  return days.flatMap((dayOfWeek) => slots.map((slot) => ({ dayOfWeek, slot })));
}

function createAvailabilityPresets(): readonly AvailabilityPreset[] {
  const allDays = WEEK_DAYS.map((day) => day.dayOfWeek);
  const allSlots = AVAILABILITY_SLOTS.map((slot) => slot.code);
  return AVAILABILITY_PRESETS.map((preset) => ({
    ...preset,
    entries:
      preset.id === 'WEEKDAY_EVENINGS'
        ? entriesForDaysAndSlots(WEEKDAY_NUMBERS, ['EVENING'])
        : preset.id === 'WEEKENDS'
          ? entriesForDaysAndSlots(WEEKEND_NUMBERS, allSlots)
          : preset.id === 'EVERY_EVENING'
            ? entriesForDaysAndSlots(allDays, ['EVENING'])
            : entriesForDaysAndSlots(allDays, allSlots),
  }));
}

const AVAILABILITY_PRESET_OPTIONS = createAvailabilityPresets();

export function availabilityPresets(): readonly AvailabilityPreset[] {
  return AVAILABILITY_PRESET_OPTIONS;
}

export function matchAvailabilityPreset(
  entries: readonly AvailabilityEntry[],
): AvailabilityPresetId | null {
  if (!entries.length) return null;
  const keys = normalizedKeys(entries);
  return (
    AVAILABILITY_PRESET_OPTIONS.find((preset) => {
      const presetKeys = normalizedKeys(preset.entries);
      return (
        keys.length === presetKeys.length && keys.every((key, index) => key === presetKeys[index])
      );
    })?.id ?? null
  );
}

export function availabilityTimezoneLabel(timezone: string, locale?: string): string {
  if (!timezone) return '';
  const city = formatTimezoneCity(timezone);
  let localizedName = '';
  try {
    localizedName =
      new Intl.DateTimeFormat(locale, {
        timeZone: timezone,
        timeZoneName: 'longGeneric',
      })
        .formatToParts(new Date())
        .find((part) => part.type === 'timeZoneName')?.value ?? '';
  } catch {
    return city === 'Local time' ? timezone : `${city} time`;
  }
  if (city === 'UTC') return localizedName || 'UTC';
  if (city === 'Local time') return localizedName || timezone;
  return localizedName &&
    localizedName.toLocaleLowerCase(locale) !== `${city} time`.toLocaleLowerCase(locale)
    ? `${city} · ${localizedName}`
    : `${city} time`;
}

export function formatAvailabilitySlot(slot: AvailabilitySlot): string {
  switch (slot) {
    case 'MORNING':
      return '7 AM–12 PM';
    case 'AFTERNOON':
      return '12 PM–6 PM';
    case 'EVENING':
      return '6 PM–11 PM';
    case 'NIGHT':
      return '11 PM–7 AM (overnight)';
  }
}

function dayRangeLabel(dayNumbers: readonly number[]): string {
  const sorted = [...new Set(dayNumbers)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 5 && sorted.every((day, index) => day === index + 1)) {
    return 'Monday – Friday';
  }
  if (sorted.length === 2 && sorted[0] === 6 && sorted[1] === 7) return 'Weekends';
  return sorted
    .map((dayNumber) => WEEK_DAYS.find((day) => day.dayOfWeek === dayNumber)?.long)
    .filter((day): day is string => !!day)
    .join(', ');
}

function sameSlotsForDay(
  entries: readonly AvailabilityEntry[],
  dayOfWeek: number,
): readonly AvailabilitySlot[] {
  return AVAILABILITY_SLOTS.map((slot) => slot.code).filter((slot) =>
    entries.some((entry) => entry.dayOfWeek === dayOfWeek && entry.slot === slot),
  );
}

function customDetails(entries: readonly AvailabilityEntry[]): readonly string[] {
  const groups = new Map<string, number[]>();
  for (const day of WEEK_DAYS) {
    const slots = sameSlotsForDay(entries, day.dayOfWeek);
    if (!slots.length) continue;
    const key = slots.join(',');
    groups.set(key, [...(groups.get(key) ?? []), day.dayOfWeek]);
  }
  return [...groups.entries()].map(([key, days]) => {
    const periods = key
      .split(',')
      .map((slotCode) => {
        const slot = slotCode as AvailabilitySlot;
        const label = AVAILABILITY_SLOTS.find((candidate) => candidate.code === slot)?.label;
        return `${label?.toLowerCase() ?? slot.toLowerCase()} (${formatAvailabilitySlot(slot).replace(' (overnight)', ' overnight')})`;
      })
      .join(', ');
    return `${dayRangeLabel(days)} · ${periods}`;
  });
}

export function describeAvailability(
  entries: readonly AvailabilityEntry[],
  timezone: string,
  locale?: string,
): AvailabilitySummary | null {
  const keys = normalizedKeys(entries);
  if (!keys.length) return null;
  const preset = matchAvailabilityPreset(entries);
  const details = customDetails(entries);

  if (preset === 'WEEKDAY_EVENINGS') {
    return {
      headline: 'Usually free in the evenings',
      days: 'Monday – Friday',
      periods: formatAvailabilitySlot('EVENING'),
      timezone: availabilityTimezoneLabel(timezone, locale),
      details,
    };
  }
  if (preset === 'EVERY_EVENING') {
    return {
      headline: 'Usually free in the evenings',
      days: 'Every day',
      periods: formatAvailabilitySlot('EVENING'),
      timezone: availabilityTimezoneLabel(timezone, locale),
      details,
    };
  }
  if (preset === 'WEEKENDS') {
    return {
      headline: 'Usually free on weekends',
      days: 'Saturday – Sunday',
      periods: 'All day, including overnight',
      timezone: availabilityTimezoneLabel(timezone, locale),
      details,
    };
  }
  if (preset === 'ANYTIME') {
    return {
      headline: 'Usually flexible',
      days: 'Every day',
      periods: 'All day',
      timezone: availabilityTimezoneLabel(timezone, locale),
      details,
    };
  }

  const uniqueSlots = [...new Set(entries.map((entry) => entry.slot))];
  const singleSlotHeadlines: Partial<Record<AvailabilitySlot, string>> = {
    MORNING: 'Usually free in the mornings',
    AFTERNOON: 'Usually free in the afternoons',
    EVENING: 'Usually free in the evenings',
    NIGHT: 'Usually free overnight',
  };
  const singleSlot = uniqueSlots.length === 1 ? uniqueSlots.at(0) : undefined;
  return {
    headline:
      singleSlot !== undefined
        ? (singleSlotHeadlines[singleSlot] ?? 'Usually free at selected times')
        : 'Usually free at selected times',
    days: details.map((detail) => detail.split(' · ')[0]).join(' · '),
    periods: uniqueSlots.map(formatAvailabilitySlot).join(' · '),
    timezone: availabilityTimezoneLabel(timezone, locale),
    details,
  };
}
