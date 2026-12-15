export interface InboxTimestamp {
  readonly label: string;
  readonly dateTime: string;
  readonly accessibleLabel: string;
}

const minuteMs = 60_000;
const dayMs = 86_400_000;

/** Instantiate once per inbox; callers supply one shared, minute-level clock. */
export function createInboxTimestampFormatter(locale?: string, timeZone?: string) {
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const units = (unit: 'minute' | 'hour') =>
    new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'narrow' });
  const minutes = units('minute');
  const hours = units('hour');
  const calendar = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  const weekday = new Intl.DateTimeFormat(locale, { timeZone, weekday: 'short' });
  const monthDay = new Intl.DateTimeFormat(locale, { timeZone, month: 'short', day: 'numeric' });
  const date = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'medium' });
  const time = new Intl.DateTimeFormat(locale, { timeZone, timeStyle: 'short' });
  const exact = new Intl.DateTimeFormat(locale, {
    timeZone,
    dateStyle: 'full',
    timeStyle: 'long',
  });
  const calendarDay = (instant: number): readonly [number, number] => {
    const parts = calendar.formatToParts(instant);
    const readPart = (type: 'year' | 'month' | 'day') =>
      Number(parts.find((part) => part.type === type)?.value);
    const year = readPart('year');
    const day = new Date(0);
    day.setUTCFullYear(year, readPart('month') - 1, readPart('day'));
    return [day.getTime() / dayMs, year];
  };
  const standalone = (label: string) => label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
  let cachedNow: number | undefined;
  let today: readonly [number, number] = [0, 0];

  return (timestamp: string | null | undefined, nowMs: number): InboxTimestamp | null => {
    if (!timestamp || !Number.isFinite(nowMs)) return null;
    const instant = Date.parse(timestamp);
    if (!Number.isFinite(instant)) return null;
    if (cachedNow !== nowMs) {
      today = calendarDay(nowMs);
      cachedNow = nowMs;
    }
    const [day, year] = calendarDay(instant);
    const calendarDaysAgo = today[0] - day;
    const age = nowMs - instant;
    let label: string;

    if (calendarDaysAgo === 0 && age >= -minuteMs && age < minuteMs) {
      label = standalone(relative.format(0, 'second'));
    } else if (calendarDaysAgo === 0 && age >= minuteMs) {
      const elapsedMinutes = Math.floor(age / minuteMs);
      label =
        elapsedMinutes < 60
          ? minutes.format(elapsedMinutes)
          : hours.format(Math.floor(elapsedMinutes / 60));
    } else if (calendarDaysAgo === 0) {
      label = time.format(instant);
    } else if (calendarDaysAgo === 1) {
      label = standalone(relative.format(-1, 'day'));
    } else if (calendarDaysAgo > 1 && calendarDaysAgo < 7) {
      label = weekday.format(instant);
    } else {
      label = (year === today[1] ? monthDay : date).format(instant);
    }

    return {
      label,
      dateTime: new Date(instant).toISOString(),
      accessibleLabel: exact.format(instant),
    };
  };
}
