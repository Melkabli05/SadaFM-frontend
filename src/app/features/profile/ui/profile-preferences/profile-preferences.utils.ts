import type { UserPreferences } from '../../../../core/preferences/preferences.store';

export type AllowRoomInvitesPolicy = UserPreferences['privacy']['allowRoomInvites'];
export type NotificationToggleKey =
  | 'hostWentLive'
  | 'roomDirectInvite'
  | 'commentMentions'
  | 'commentReply'
  | 'newFollower'
  | 'stageHandRaiseSound'
  | 'stageHandRaiseVibration'
  | 'privateMessages'
  | 'messageRequests'
  | 'messagePreviews'
  | 'messageSounds';

export interface QuietHoursPreset {
  readonly id: 'night' | 'late' | 'focus';
  readonly label: string;
  readonly rangeLabel: string;
  readonly start: string;
  readonly end: string;
}

export const QUIET_HOURS_PRESETS: readonly QuietHoursPreset[] = [
  { id: 'night', label: 'Overnight', rangeLabel: '22:00–07:00', start: '22:00', end: '07:00' },
  { id: 'late', label: 'Late night', rangeLabel: '23:30–08:00', start: '23:30', end: '08:00' },
  { id: 'focus', label: 'Workday', rangeLabel: '09:00–17:00', start: '09:00', end: '17:00' },
] as const;

export const DEFAULT_QUIET_START = '22:00';
export const DEFAULT_QUIET_END = '07:00';

export interface QuietWindowInfo {
  readonly valid: boolean;
  readonly overnight: boolean;
  readonly durationMinutes: number;
  readonly durationLabel: string;
  readonly activeNow: boolean;
}

function parseMinutes(value: string): number | null {
  const trimmed = value.trim().slice(0, 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return null;
  const hours = Number(trimmed.slice(0, 2));
  const minutes = Number(trimmed.slice(3, 5));
  return hours * 60 + minutes;
}

export function formatTimeOfDay(time: Date | null): string {
  if (!time || Number.isNaN(time.getTime())) return '';
  return [time.getHours(), time.getMinutes()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function parseTimeOfDay(value: string): Date | null {
  const minutes = parseMinutes(value);
  if (minutes === null) return null;
  return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
}

export function formatTimezoneCity(timezone: string): string {
  const trimmed = timezone.trim();
  if (!trimmed) return 'Local time';
  const lastSegment = trimmed.split('/').pop() ?? trimmed;
  return lastSegment.replaceAll('_', ' ');
}

export function currentMinutesInTimezone(now: Date, timezone?: string): number {
  if (timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(now);
      const hourPart = parts.find((part) => part.type === 'hour')?.value;
      const minutePart = parts.find((part) => part.type === 'minute')?.value;
      if (hourPart !== undefined && minutePart !== undefined) {
        const h = Number(hourPart) % 24;
        const m = Number(minutePart);
        if (Number.isFinite(h) && Number.isFinite(m)) {
          return h * 60 + m;
        }
      }
    } catch {
      // Fall back to browser local clock when timezone identifier is invalid.
    }
  }
  return now.getHours() * 60 + now.getMinutes();
}

export function formatDurationLabel(totalMinutes: number): string {
  if (totalMinutes <= 0) return '';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function computeQuietWindowInfo(
  start: string,
  end: string,
  now = new Date(),
  timezone?: string,
): QuietWindowInfo {
  const startMin = parseMinutes(start);
  const endMin = parseMinutes(end);
  if (startMin === null || endMin === null || startMin === endMin) {
    return {
      valid: false,
      overnight: false,
      durationMinutes: 0,
      durationLabel: '',
      activeNow: false,
    };
  }

  const overnight = startMin > endMin;
  const durationMinutes = overnight ? 24 * 60 - startMin + endMin : endMin - startMin;
  const currentMin = currentMinutesInTimezone(now, timezone);
  const activeNow = overnight
    ? currentMin >= startMin || currentMin < endMin
    : currentMin >= startMin && currentMin < endMin;

  return {
    valid: true,
    overnight,
    durationMinutes,
    durationLabel: formatDurationLabel(durationMinutes),
    activeNow,
  };
}

export function matchQuietPreset(start: string, end: string): QuietHoursPreset['id'] | 'custom' {
  const s = start.trim().slice(0, 5);
  const e = end.trim().slice(0, 5);
  const match = QUIET_HOURS_PRESETS.find((preset) => preset.start === s && preset.end === e);
  return match?.id ?? 'custom';
}

export function countEnabledNotificationTypes(
  notifications: Pick<
    UserPreferences['notifications'],
    | 'hostWentLive'
    | 'roomDirectInvite'
    | 'commentMentions'
    | 'commentReply'
    | 'newFollower'
    | 'stageHandRaiseSound'
    | 'stageHandRaiseVibration'
  >,
): number {
  let count = 0;
  if (notifications.hostWentLive) count += 1;
  if (notifications.roomDirectInvite) count += 1;
  if (notifications.commentMentions) count += 1;
  if (notifications.commentReply) count += 1;
  if (notifications.newFollower) count += 1;
  if (notifications.stageHandRaiseSound) count += 1;
  if (notifications.stageHandRaiseVibration) count += 1;
  return count;
}

export function describeInvitePolicy(policy: AllowRoomInvitesPolicy): string {
  switch (policy) {
    case 'EVERYONE':
      return 'Anyone on SadaFM can invite you to a room.';
    case 'FOLLOWING':
      return 'Only people you follow can send you room invites.';
    case 'NOBODY':
      return 'Room invites are turned off for everyone.';
  }
}
