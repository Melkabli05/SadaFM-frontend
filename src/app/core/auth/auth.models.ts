export const MAX_LEARNING_LANGUAGES = 2;
export const LEARNING_LANGUAGE_LIMIT_MESSAGE = 'You can learn up to two languages.';

export type ProficiencyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'FLUENT';
export type LanguageType = 'NATIVE' | 'LEARNING';
export type ProfileGender = 'MALE' | 'FEMALE';

export interface LearningLanguageEntry {
  readonly languageCode: string;
  readonly proficiencyLevel?: ProficiencyLevel | null;
}

export interface LanguageMatrixResponse {
  readonly userId: string;
  readonly nativeLanguages: readonly string[];
  readonly learningLanguages: readonly LearningLanguageEntry[];
}

export type InterestCode =
  | 'MUSIC' | 'FILM_TV' | 'BOOKS' | 'SPORT' | 'FOOTBALL' | 'RUNNING' | 'COOKING' | 'TRAVEL'
  | 'TECHNOLOGY' | 'SCIENCE' | 'HISTORY' | 'ART' | 'PHOTOGRAPHY' | 'GAMING' | 'BUSINESS'
  | 'CAREER' | 'EDUCATION' | 'FAMILY' | 'NATURE' | 'FASHION' | 'COMEDY' | 'NEWS_POLITICS'
  | 'RELIGION_CULTURE' | 'HEALTH_FITNESS';

export type LearningObjectiveCode =
  | 'TRAVEL' | 'WORK' | 'STUDY_EXAMS' | 'MOVING_ABROAD' | 'FAMILY_FRIENDS'
  | 'CULTURE_MEDIA' | 'CONFIDENCE_SPEAKING' | 'JUST_FOR_FUN';

export type AvailabilitySlot = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

export interface AvailabilityEntry {
  /** ISO-8601 day of week: 1 = Monday .. 7 = Sunday, in the user's own timezone. */
  readonly dayOfWeek: number;
  readonly slot: AvailabilitySlot;
}

export type MatchReasonCode =
  | 'NATIVE_TARGET_MATCH'
  | 'TARGET_NATIVE_MATCH'
  | 'SIMILAR_LEVEL'
  | 'SHARED_INTERESTS'
  | 'SHARED_OBJECTIVES'
  | 'AVAILABILITY_OVERLAP';

export interface MatchReason {
  readonly code: MatchReasonCode;
  /** Language codes, interest/objective codes, or overlap hours, depending on the code. */
  readonly values: readonly string[];
}

export interface MatchExplanation {
  /** Deterministic 0-100 fit for the signed-in viewer; only compares candidates for that viewer. */
  readonly score: number;
  readonly reasons: readonly MatchReason[];
}

export interface DailyDiscoveryCard {
  readonly id: string;
  readonly type: 'CONVERSATION_STARTER' | 'CULTURAL_DISCOVERY' | 'EXPRESSION' | 'ACTIVITY';
  readonly category: string;
  readonly language: string;
  readonly title: string;
  readonly description?: string | null;
  readonly descriptionLanguage?: string | null;
  readonly visualKey: string;
  readonly action: {
    readonly type: 'CREATE_ROOM';
    readonly payload: { readonly language: string; readonly title: string };
  };
}

export interface DailyDiscovery {
  readonly localDate: string;
  readonly primaryLanguage: string;
  readonly dailyKind: 'starter' | 'language' | 'activity';
  readonly byLanguage: Readonly<Record<string, {
    readonly conversation: DailyDiscoveryCard;
    readonly expression?: DailyDiscoveryCard | null;
    readonly activity: DailyDiscoveryCard;
  }>>;
}

export interface UserProfileResponse {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly bio?: string | null;
  readonly avatarUrl?: string | null;
  readonly countryCode?: string | null;
  readonly nativeLanguage: string;
  readonly gender?: ProfileGender | null;
  readonly learningLanguages: readonly LearningLanguageEntry[];
  readonly nativeLanguages: readonly string[];
  readonly createdAt: string;
  readonly socialStats?: SocialStatsResponse | null;
  readonly interests?: readonly InterestCode[];
  readonly learningObjectives?: readonly LearningObjectiveCode[];
  readonly availability?: readonly AvailabilityEntry[];
  readonly timezone?: string | null;
  /** Private daily content bundled only with the viewer’s own opted-in profile response. */
  readonly dailyDiscovery?: DailyDiscovery | null;
  /** Present only when viewing someone else's profile while signed in. */
  readonly matchExplanation?: MatchExplanation | null;
}

export interface UserSummaryResponse {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly avatarUrl?: string | null;
  readonly countryCode?: string | null;
  readonly nativeLanguage: string;
}

export interface ConnectionUserResponse extends UserSummaryResponse {
  readonly followedByMe: boolean;
  readonly followsMe: boolean;
}

export interface DiscoveredUserResponse extends UserSummaryResponse {
  readonly followedByMe: boolean;
  /** Present on matchmaking results; absent on plain search results. */
  readonly matchExplanation?: MatchExplanation | null;
}

export interface UserPageResponse {
  readonly content: readonly DiscoveredUserResponse[];
  readonly hasNext: boolean;
  readonly nextAfterCreatedAt: string | null;
  readonly nextAfterId: string | null;
}

export interface FollowListResponse {
  readonly content: readonly ConnectionUserResponse[];
  readonly page: number;
  readonly size: number;
  readonly total: number;
}

export interface SocialStatsResponse {
  readonly followerCount: number;
  readonly followingCount: number;
  readonly followedByMe: boolean;
  readonly followsMe: boolean;
}

export interface NewFollowerNotice {
  readonly id: string;
  readonly notificationId?: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly createdAt?: string;
}

export interface CreateProfileRequest {
  readonly username?: string;
  readonly displayName: string;
  readonly bio?: string | null;
  readonly avatarUrl?: string | null;
  readonly countryCode?: string | null;
  readonly nativeLanguage: string;
  readonly gender: ProfileGender;
  readonly learningLanguages?: readonly LearningLanguageEntry[];
  readonly interests?: readonly InterestCode[];
  readonly learningObjectives?: readonly LearningObjectiveCode[];
  readonly availability?: readonly AvailabilityEntry[];
  readonly timezone?: string | null;
}

export interface UpdateProfileRequest {
  readonly username?: string;
  readonly displayName?: string;
  readonly bio?: string;
  readonly avatarUrl?: string;
  readonly countryCode?: string;
  readonly nativeLanguage?: string;
  readonly gender?: ProfileGender;
  readonly learningLanguages?: readonly LearningLanguageEntry[];
  /** Present replaces the whole list (empty clears it); absent leaves it alone. */
  readonly interests?: readonly InterestCode[];
  readonly learningObjectives?: readonly LearningObjectiveCode[];
  readonly availability?: readonly AvailabilityEntry[];
  /** Null keeps the stored zone; an empty string clears it. */
  readonly timezone?: string | null;
}

export interface AddLanguageRequest {
  readonly languageCode: string;
  readonly languageType: LanguageType;
  readonly proficiencyLevel?: ProficiencyLevel;
}

export type ProfileLoadStatus = 'unauthenticated' | 'loading' | 'ready' | 'missing' | 'error';

export interface ProfileSaveInput {
  readonly displayName: string;
  readonly username?: string;
  readonly nativeLanguage: string;
  readonly gender: ProfileGender;
  readonly learningLanguage: string | null;
  readonly learningLanguages?: readonly LearningLanguageEntry[];
  readonly countryCode: string | null;
  readonly bio: string;
  readonly interests?: readonly InterestCode[];
  readonly learningObjectives?: readonly LearningObjectiveCode[];
  readonly availability?: readonly AvailabilityEntry[];
  readonly timezone?: string | null;
  readonly avatarUrl?: string | null;
}

export interface ProfileSaveResult {
  readonly ok: boolean;
  readonly avatarUploadFailed?: boolean;
  readonly profile?: UserProfileResponse;
  readonly error?: string;
  readonly errorType?: string;
}

export interface AccountActionResult {
  readonly ok: boolean;
  readonly error?: string;
}
