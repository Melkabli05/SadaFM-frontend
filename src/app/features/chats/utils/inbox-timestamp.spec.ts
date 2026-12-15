import { describe, expect, it } from 'vitest';
import { createInboxTimestampFormatter } from './inbox-timestamp';

describe('createInboxTimestampFormatter', () => {
  const now = Date.parse('2026-12-15T21:24:30Z');
  const format = createInboxTimestampFormatter('en-US', 'UTC');
  const label = (timestamp: string) => format(timestamp, now)?.label;

  it('uses contextual relative labels, weekdays and dates', () => {
    expect(label('2026-12-15T21:24:00Z')).toBe('Now');
    expect(label('2026-12-15T21:12:30Z')).toBe('12m');
    expect(label('2026-12-15T19:24:30Z')).toBe('2h');
    expect(label('2026-12-14T07:50:00Z')).toBe('Yesterday');
    expect(label('2026-12-12T07:50:00Z')).toBe('Sat');
    expect(label('2026-12-01T07:50:00Z')).toBe('Dec 1');
    expect(label('2025-12-01T07:50:00Z')).toBe('Dec 1, 2025');
  });

  it('uses local calendar dates across midnight and both DST shifts', () => {
    const ny = createInboxTimestampFormatter('en-US', 'America/New_York');
    expect(ny('2026-03-08T04:59:45Z', Date.parse('2026-03-08T05:00:15Z'))?.label).toBe('Yesterday');
    expect(ny('2026-03-08T19:00:00Z', Date.parse('2026-03-09T04:00:00Z'))?.label).toBe('Yesterday');
    expect(ny('2026-11-01T04:00:00Z', Date.parse('2026-11-02T05:00:00Z'))?.label).toBe('Yesterday');
  });

  it('localizes labels and returns exact accessible and machine-readable times', () => {
    const fr = createInboxTimestampFormatter('fr-FR', 'Europe/Paris');
    const stamp = fr('2026-12-15T20:12:30-01:00', now);
    expect(stamp?.label).toBe('12min');
    expect(stamp?.dateTime).toBe('2026-12-15T21:12:30.000Z');
    expect(stamp?.accessibleLabel).toContain('22:12:30');
    expect(stamp?.accessibleLabel).toContain('décembre');
  });

  it('updates from the supplied shared clock without creating its own timer', () => {
    const timestamp = '2026-12-15T21:24:00Z';
    expect(format(timestamp, now)?.label).toBe('Now');
    expect(format(timestamp, now + 60_000)?.label).toBe('1m');
    expect(format('broken', now)).toBeNull();
    expect(format(null, now)).toBeNull();
  });
});
