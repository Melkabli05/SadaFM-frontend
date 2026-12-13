export type BannerPreference = 'smart' | 'daily' | 'minimal' | 'hidden';
export type BannerVariant =
  | 'social' | 'for-you' | 'welcome' | 'starter' | 'language' | 'activity' | 'greeting';
export type TimePeriod = 'morning' | 'afternoon' | 'evening' | 'night';
export type DailyKind = 'starter' | 'language' | 'activity';

export interface BannerPolicyInput {
  readonly preference: BannerPreference;
  readonly loaded: boolean;
  readonly unavailable: boolean;
  readonly followedHostLive: boolean;
  readonly relevantRooms: boolean;
  readonly isNewUser: boolean;
  readonly roomCount: number;
  readonly date: Date;
}

export function timePeriodFor(date: Date): TimePeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 22) return 'evening';
  return 'night';
}

export function dailyKindFor(date: Date): DailyKind {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return (['starter', 'language', 'activity'] as const)[((day % 3) + 3) % 3]!;
}

/** Pure, deterministic selection. Social/relevant always beat decoration. */
export function selectBannerVariant(input: BannerPolicyInput): BannerVariant | null {
  if (input.preference === 'hidden' || !input.loaded || input.unavailable) return null;
  if (input.preference === 'minimal') return 'greeting';
  if (input.followedHostLive) return 'social';
  if (input.preference === 'daily') return dailyKindFor(input.date);
  if (input.relevantRooms) return 'for-you';
  if (input.isNewUser && input.roomCount > 0) return 'welcome';
  if (input.roomCount === 0) return 'starter';
  return dailyKindFor(input.date);
}

export const TIME_GREETINGS: Readonly<Record<TimePeriod, { headline: string; meta: string; icon: string }>> = {
  morning: { headline: 'Good morning', meta: 'A little conversation to start the day.', icon: 'wb_sunny' },
  afternoon: { headline: 'Good afternoon', meta: 'Find a conversation.', icon: 'light_mode' },
  evening: { headline: 'Good evening', meta: 'What shall we talk about?', icon: 'wb_twilight' },
  night: { headline: 'Still awake?', meta: 'Explore late-night conversations.', icon: 'dark_mode' },
};
