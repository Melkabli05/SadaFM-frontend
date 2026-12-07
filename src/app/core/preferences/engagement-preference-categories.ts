export const ENGAGEMENT_PREFERENCE_CATEGORIES = [
  { id: 'science', label: 'Science & Nature' },
  { id: 'geography', label: 'Geography & Travel' },
  { id: 'history', label: 'History & Culture' },
  { id: 'tech', label: 'Technology' },
  { id: 'film_tv', label: 'Film & TV' },
  { id: 'music', label: 'Music' },
  { id: 'books_language', label: 'Books & Language' },
  { id: 'sports', label: 'Sports' },
  { id: 'animals', label: 'Animals' },
  { id: 'food', label: 'Food & Everyday' },
  { id: 'daily_life', label: 'Daily Life' },
  { id: 'work_study', label: 'Work & Study' },
  { id: 'relationships', label: 'People & Relationships' },
  { id: 'hobbies', label: 'Hobbies & Free Time' },
  { id: 'wellness', label: 'Health & Wellbeing' },
] as const;

export type EngagementPreferenceCategoryId =
  (typeof ENGAGEMENT_PREFERENCE_CATEGORIES)[number]['id'];
