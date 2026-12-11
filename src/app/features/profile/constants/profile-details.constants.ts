import type {
  AvailabilitySlot,
  InterestCode,
  LearningObjectiveCode,
} from '../../../core/auth/auth.models';

export const PROFILE_MAX_INTERESTS = 8;
export const PROFILE_MAX_OBJECTIVES = 4;

export const INTEREST_OPTIONS: readonly { code: InterestCode; label: string }[] = [
  { code: 'MUSIC', label: 'Music' },
  { code: 'FILM_TV', label: 'Film & TV' },
  { code: 'BOOKS', label: 'Books' },
  { code: 'SPORT', label: 'Sport' },
  { code: 'FOOTBALL', label: 'Football' },
  { code: 'RUNNING', label: 'Running' },
  { code: 'COOKING', label: 'Cooking' },
  { code: 'TRAVEL', label: 'Travel' },
  { code: 'TECHNOLOGY', label: 'Technology' },
  { code: 'SCIENCE', label: 'Science' },
  { code: 'HISTORY', label: 'History' },
  { code: 'ART', label: 'Art' },
  { code: 'PHOTOGRAPHY', label: 'Photography' },
  { code: 'GAMING', label: 'Gaming' },
  { code: 'BUSINESS', label: 'Business' },
  { code: 'CAREER', label: 'Career' },
  { code: 'EDUCATION', label: 'Education' },
  { code: 'FAMILY', label: 'Family' },
  { code: 'NATURE', label: 'Nature' },
  { code: 'FASHION', label: 'Fashion' },
  { code: 'COMEDY', label: 'Comedy' },
  { code: 'NEWS_POLITICS', label: 'News & politics' },
  { code: 'RELIGION_CULTURE', label: 'Religion & culture' },
  { code: 'HEALTH_FITNESS', label: 'Health & fitness' },
];

export const OBJECTIVE_OPTIONS: readonly { code: LearningObjectiveCode; label: string }[] = [
  { code: 'TRAVEL', label: 'Travel' },
  { code: 'WORK', label: 'Work' },
  { code: 'STUDY_EXAMS', label: 'Study & exams' },
  { code: 'MOVING_ABROAD', label: 'Moving abroad' },
  { code: 'FAMILY_FRIENDS', label: 'Family & friends' },
  { code: 'CULTURE_MEDIA', label: 'Culture & media' },
  { code: 'CONFIDENCE_SPEAKING', label: 'Speaking confidence' },
  { code: 'JUST_FOR_FUN', label: 'Just for fun' },
];

export const AVAILABILITY_SLOTS: readonly {
  code: AvailabilitySlot;
  label: string;
  hours: string;
}[] = [
  { code: 'MORNING', label: 'Morning', hours: '7–12' },
  { code: 'AFTERNOON', label: 'Afternoon', hours: '12–18' },
  { code: 'EVENING', label: 'Evening', hours: '18–23' },
  { code: 'NIGHT', label: 'Night', hours: '23–7' },
];

export const AVAILABILITY_PRESETS = [
  { id: 'WEEKDAY_EVENINGS', label: 'Weekday evenings', icon: 'bedtime' },
  { id: 'WEEKENDS', label: 'Weekends', icon: 'calendar_month' },
  { id: 'EVERY_EVENING', label: 'Every evening', icon: 'wb_twilight' },
  { id: 'ANYTIME', label: 'Anytime', icon: 'schedule' },
] as const;

export type AvailabilityPresetId = (typeof AVAILABILITY_PRESETS)[number]['id'];

/** ISO-8601 order, matching the backend dayOfWeek. */
export const WEEK_DAYS: readonly { dayOfWeek: number; short: string; long: string }[] = [
  { dayOfWeek: 1, short: 'Mon', long: 'Monday' },
  { dayOfWeek: 2, short: 'Tue', long: 'Tuesday' },
  { dayOfWeek: 3, short: 'Wed', long: 'Wednesday' },
  { dayOfWeek: 4, short: 'Thu', long: 'Thursday' },
  { dayOfWeek: 5, short: 'Fri', long: 'Friday' },
  { dayOfWeek: 6, short: 'Sat', long: 'Saturday' },
  { dayOfWeek: 7, short: 'Sun', long: 'Sunday' },
];

export function interestLabel(code: string): string {
  return INTEREST_OPTIONS.find((option) => option.code === code)?.label ?? code;
}

export function objectiveLabel(code: string): string {
  return OBJECTIVE_OPTIONS.find((option) => option.code === code)?.label ?? code;
}

export function slotLabel(code: AvailabilitySlot): string {
  return AVAILABILITY_SLOTS.find((slot) => slot.code === code)?.label ?? code;
}
