export type BackendRoomRole = 'HOST' | 'SPEAKER' | 'LISTENER';

export type NetworkMode = 'OPTIMAL' | 'LOW_BANDWIDTH';

export type CommentType = 'TEXT' | 'CORRECTION' | 'GIF';

/** Where a suggested correction stands with the person it corrects; absent on older corrections means PENDING. */
export type CorrectionStatus = 'PENDING' | 'ACCEPTED' | 'DISMISSED';

export interface GifItem {
  readonly id: string;
  readonly previewUrl: string;
  readonly url: string;
  readonly title: string;
  /** Feed rendition size, so the chat can reserve space and avoid layout shift. */
  readonly width?: number;
  readonly height?: number;
}

export const BACKEND_REACTIONS = [
  'HEART',
  'CLAP',
  'THUMBS_UP',
  'SMILE',
  'SPARKLES',
  'FIRE',
  'PARTY',
  'LAUGH',
  'WOW',
  'THANKS',
] as const;

export type BackendReaction = (typeof BACKEND_REACTIONS)[number];

export interface ReactionPresentation {
  readonly code: BackendReaction;
  readonly emoji: string;
  readonly label: string;
}

export const REACTION_CATALOG: readonly ReactionPresentation[] = [
  { code: 'THUMBS_UP', emoji: '👍', label: 'Thumbs up' },
  { code: 'HEART', emoji: '❤️', label: 'Heart' },
  { code: 'LAUGH', emoji: '😂', label: 'Laughter' },
  { code: 'CLAP', emoji: '👏', label: 'Applause' },
  { code: 'FIRE', emoji: '🔥', label: 'Fire' },
  { code: 'PARTY', emoji: '🎉', label: 'Celebration' },
  { code: 'SMILE', emoji: '😊', label: 'Smile' },
  { code: 'SPARKLES', emoji: '✨', label: 'Sparkles' },
  { code: 'WOW', emoji: '😮', label: 'Wow' },
  { code: 'THANKS', emoji: '🙏', label: 'Thanks' },
];

const REACTION_BY_CODE = new Map<string, ReactionPresentation>(
  REACTION_CATALOG.map((item) => [item.code, item]),
);

export function isBackendReaction(value: unknown): value is BackendReaction {
  return typeof value === 'string' && REACTION_BY_CODE.has(value);
}

export function emojiForReaction(code: BackendReaction): string {
  return REACTION_BY_CODE.get(code)?.emoji ?? '👍';
}

export function labelForReaction(code: BackendReaction): string {
  return REACTION_BY_CODE.get(code)?.label ?? 'Reaction';
}

export interface RoomSpeakerSummary {
  readonly id: string;
  readonly username?: string | null;
  readonly displayName?: string | null;
  readonly avatarUrl?: string | null;
  readonly countryCode?: string | null;
  readonly nativeLanguage?: string | null;
}

/** The discovery feed discloses only what is running, never game or poll content. */
export interface RoomDirectoryEngagement {
  readonly revision: number;
  readonly activity?: string | null;
  readonly pollOpen: boolean;
  readonly pollEndsAt?: number | null;
}

export interface VoiceRoomDto {
  readonly id: string;
  readonly title: string;
  readonly topic?: string | null;
  readonly hostId: string;
  readonly targetLanguage: string;
  readonly nativeLanguage: string;
  readonly maxStageSeats: number;
  readonly speakers: readonly string[];
  readonly participantCount: number;
  readonly handRaiseCount: number;
  readonly createdAt?: string;
  readonly host?: RoomSpeakerSummary | null;
  readonly speakerProfiles?: readonly RoomSpeakerSummary[] | null;
  readonly participantProfiles?: readonly RoomSpeakerSummary[] | null;
  readonly engagement?: RoomDirectoryEngagement | null;
}

export interface RoomSessionDto {
  readonly room: VoiceRoomDto;
  readonly mediaUrl: string;
  readonly mediaToken: string;
  readonly role: BackendRoomRole;
  readonly isModerator?: boolean;
  readonly canPublishAudio: boolean;
  readonly isChatMuted?: boolean;
  readonly isSelfMuted?: boolean;
  readonly isMutedByHost?: boolean;
  readonly snapshot?: RoomJoinSnapshot;
}

export interface ParticipantPreview {
  readonly userId: string;
  readonly displayName?: string | null;
  readonly avatarUrl?: string | null;
  readonly nativeLanguage?: string | null;
  readonly isReconnecting: boolean;
}

export interface AudiencePage {
  readonly audiencePreview: readonly ParticipantPreview[];
  readonly hasMoreAudience: boolean;
  readonly nextCursor: string | null;
}

export interface StageInviteInfoDto {
  readonly userId: string;
  readonly inviteId: string;
  readonly inviterId?: string | null;
  readonly expiresAt?: string | null;
}

export type EngagementMode =
  'HOT_SEAT' | 'TWO_TRUTHS' | 'FINISH_SENTENCE' | 'QUIZ_ROUND' | 'WORD_CHALLENGE';
export type PollChoice = 'A' | 'B';

export interface EngagementPlayerStats {
  readonly userId: string;
  readonly points: number;
  readonly quizPoints: number;
  readonly quizCorrectCount: number;
  readonly quizRank?: number | null;
  readonly quizRoundsPlayed?: number;
  readonly quizStreak: number;
  readonly quizBestStreak: number;
  readonly truthsPoints: number;
  readonly truthsRank?: number | null;
  readonly truthsSpottedCount: number;
  readonly truthsStreak: number;
  readonly truthsBluffWinsCount: number;
  readonly truthsRoundsPlayed?: number;
  readonly pollsVotedCount: number;
  readonly storyPoints: number;
  readonly storyRank?: number | null;
  readonly storyLinesCount: number;
  readonly hotSeatTurnsCount: number;
  readonly wordPoints: number;
  readonly wordRank?: number | null;
  readonly wordSolvesCount: number;
  readonly wordChallengesPlayed?: number;
  readonly wordStreak: number;
  readonly wordBestStreak: number;
  readonly wordFastestSolveSec?: number | null;
}

export interface EngagementGamification {
  readonly players: readonly EngagementPlayerStats[];
  readonly leaderboard?: readonly EngagementLeaderboardEntry[];
}

export interface EngagementLeaderboardEntry {
  readonly userId: string;
  readonly rank: number;
  readonly points: number;
}

export interface EngagementPlayerOutcome {
  readonly userId: string;
  readonly activityId: string;
  readonly type: EngagementMode;
  readonly role: 'AUTHOR' | 'GUESSER';
  readonly correct: boolean;
  readonly bluffWin: boolean;
  readonly points: number;
  readonly totalPoints: number;
  readonly basePoints: number;
  readonly streakBonus: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly totalVotes: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly accuracyPercent: number;
  readonly rank?: number | null;
  readonly elapsedSeconds?: number | null;
}

export interface EngagementRoundSummary {
  readonly totalVotes: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly accuracyPercent: number;
}

export interface EngagementStorySummary {
  readonly lineCount: number;
  readonly targetBeats: number;
  readonly progressPercent: number;
  readonly goalReached: boolean;
  readonly contributorCount: number;
  readonly totalPoints: number;
  readonly contributors: readonly EngagementStoryContributor[];
}

export interface EngagementStoryContributor {
  readonly userId: string;
  readonly lineCount: number;
  readonly twistCount: number;
  readonly points: number;
}

export type StoryConsent = 'INCLUDE_NAME' | 'ANONYMOUS' | 'EXCLUDE';
export type StoryStatus = 'ACTIVE' | 'COMPLETED';

export interface EngagementStoryLine {
  readonly id: string;
  readonly userId: string;
  readonly author: string;
  readonly text: string;
  readonly points: number;
  readonly usedTwist: boolean;
  readonly createdAt: number;
}

export interface EngagementWordGuess {
  readonly id: string;
  readonly userId: string;
  readonly author?: string | null;
  readonly text?: string | null;
  readonly result: 'miss' | 'solved';
  readonly rank?: number | null;
  readonly points?: number | null;
  readonly elapsedSeconds?: number | null;
  readonly createdAt: number;
}

export interface EngagementProgressEvent {
  readonly eventId: string;
  readonly userId: string;
  readonly activityId: string;
  readonly kind: string;
  readonly correct: boolean;
  readonly points: number;
  readonly elapsedSeconds?: number | null;
  readonly rank?: number | null;
  readonly createdAt: number;
}

export interface RoomActivity {
  readonly id: string;
  readonly type: EngagementMode;
  readonly authorId: string;
  readonly startedAt: number;
  readonly endsAt?: number | null;
  readonly quizReviewEndsAt?: number | null;
  readonly prompt?: string | null;
  readonly statements?: readonly string[] | null;
  readonly speakerUserId?: string | null;
  readonly turn?: number | null;
  readonly oddIndex?: number | null;
  readonly oddExplanation?: string | null;
  readonly counts?: readonly number[] | null;
  readonly options?: readonly string[] | null;
  readonly answerIndex?: number | null;
  readonly explanation?: string | null;
  readonly flagAssetId?: string | null;
  readonly answerText?: string | null;
  readonly outcomes?: readonly EngagementPlayerOutcome[] | null;
  readonly storyLines?: readonly EngagementStoryLine[] | null;
  readonly wordGuesses?: readonly EngagementWordGuess[] | null;
  readonly wordMask?: string | null;
  readonly revealedLettersCount?: number | null;
  readonly canRevealWordHint?: boolean | null;
  readonly roundSummary?: EngagementRoundSummary | null;
  readonly storySummary?: EngagementStorySummary | null;
  readonly storyLineSubmitted?: boolean | null;
  /** Hot Seat pack metadata, visible to every participant. */
  readonly difficulty?: 'easy' | 'medium' | 'hard' | null;
  readonly categoryLabel?: string | null;
  readonly packLabel?: string | null;
  readonly followUps?: readonly string[] | null;
  readonly vocabHint?: string | null;
  /** Story Chain only; absent on older payloads = ACTIVE. */
  readonly status?: StoryStatus | null;
  readonly completedAt?: number | null;
  /** userId -> consent; a missing entry means EXCLUDE for shared/export copies. */
  readonly storyConsents?: Readonly<Record<string, StoryConsent>> | null;
  readonly quizChain?: QuizChainProgress | null;
  readonly wordChain?: WordChainProgress | null;
}

export interface QuizChainProgress {
  readonly currentNumber: number;
  readonly totalCount: number;
  readonly remainingCount: number;
  readonly categoryLabel: string;
}

export interface WordChainProgress {
  readonly currentNumber: number;
  readonly totalCount: number;
  readonly remainingCount: number;
  readonly categoryLabel: string;
}

export interface RoomPoll {
  readonly id: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
  readonly status: 'OPEN' | 'CLOSED';
  readonly countA: number;
  readonly countB: number;
  /** Absent on polls opened before the flag existed; treat as true. */
  readonly anonymous?: boolean | null;
  readonly hideResultsUntilClose?: boolean | null;
  /**
   * Server-masked live results: while true, countA/countB are sent as zero
   * and voter lists are withheld, so the running split is not readable.
   */
  readonly resultsHidden?: boolean | null;
  /** Optional server deadline (epoch millis); votes after it do not count. */
  readonly endsAt?: number | null;
  /** Named mode only (anonymous === false); omitted when empty or hidden. */
  readonly votersA?: readonly string[] | null;
  readonly votersB?: readonly string[] | null;
}

export interface PollOpenOptions {
  readonly anonymous?: boolean;
  readonly hideResultsUntilClose?: boolean;
  readonly durationSeconds?: number;
}

export interface RoomMicInvite {
  readonly id: string;
  readonly inviterId: string;
  readonly expiresAt: number;
  readonly note?: string | null;
}

export interface EngagementSnapshot {
  readonly revision: number;
  readonly serverNow: number;
  readonly activity?: RoomActivity | null;
  readonly poll?: RoomPoll | null;
  readonly myPollVote?: PollChoice | null;
  readonly myGuess?: number | null;
  readonly microMicEnabled: boolean;
  readonly gamification?: EngagementGamification | null;
  readonly progressEvents?: readonly EngagementProgressEvent[] | null;
}

export interface EngagementUpdate {
  readonly revision: number;
  readonly serverNow: number;
  readonly activity?: RoomActivity | null;
  readonly poll?: RoomPoll | null;
  readonly microMicEnabled?: boolean | null;
  readonly invite?: RoomMicInvite | null;
  readonly gamification?: EngagementGamification | null;
  readonly progressEvents?: readonly EngagementProgressEvent[] | null;
}

export type QueueIntent = 'QUESTION' | 'PRONUNCIATION' | 'ONE_LINER';
export type QueueSeatMode = 'STANDARD' | 'MICRO_MIC';

/**
 * One hand-raise queue entry as broadcast to every participant.
 * `intent` is present only when the queued user opted in (`shareIntent`),
 * or for the queued user / moderators; position and requested mode are public.
 */
export interface QueueEntryDto {
  readonly userId: string;
  readonly position: number;
  readonly intent?: QueueIntent | null;
  readonly requestedMode: QueueSeatMode;
  readonly shareIntent: boolean;
}

export interface RoomJoinSnapshot {
  readonly speakers: readonly ParticipantPreview[];
  readonly audienceCount: number;
  readonly audience: AudiencePage;
  readonly handRaiseQueue: readonly string[];
  readonly queue?: readonly QueueEntryDto[];
  readonly handRaiseProfiles?: readonly ParticipantPreview[];
  readonly hostMuted?: readonly string[];
  readonly moderators?: readonly string[];
  readonly pendingInvites?: readonly string[];
  readonly pendingInviteDetails?: readonly StageInviteInfoDto[];
  readonly chat: ChatStateDto;
  readonly engagement?: EngagementSnapshot | null;
}

export interface RoomSnapshotDto {
  readonly room: VoiceRoomDto;
  readonly role: BackendRoomRole;
  readonly isModerator?: boolean;
  readonly snapshot: RoomJoinSnapshot;
}

export interface StageDto {
  readonly speakers: readonly string[];
  readonly handRaiseQueue: readonly string[];
  readonly queue?: readonly QueueEntryDto[];
  readonly moderators?: readonly string[];
  readonly hostMuted?: readonly string[];
  readonly pendingInvites?: readonly string[];
  readonly pendingInviteDetails?: readonly StageInviteInfoDto[];
}

export interface CommentMentionDto {
  readonly userId: string;
  readonly offset: number;
  readonly length: number;
  readonly username?: string | null;
  readonly displayName?: string | null;
}

export interface RoomCommentDto {
  readonly id: string;
  readonly authorId: string;
  readonly type: CommentType;
  readonly content: string;
  readonly correctedContent?: string;
  readonly correctionStatus?: CorrectionStatus;
  readonly tip?: string;
  readonly pinnedAt?: string;
  readonly replyTo?: string;
  readonly mentions?: readonly CommentMentionDto[];
  readonly createdAt: string;
  /** GIF feed rendition size (GIF comments only). */
  readonly width?: number;
  readonly height?: number;
}

export interface CommentReactionTallyDto {
  readonly counts: Readonly<Partial<Record<BackendReaction, number>>>;
  readonly mine: BackendReaction | null;
}

export interface ChatStateDto {
  readonly comments: readonly RoomCommentDto[];
  readonly topic: string | null;
  readonly muted: boolean;
  readonly mutedUsers: readonly string[];
  readonly reactions: readonly {
    readonly commentId: string;
    readonly counts: CommentReactionTallyDto['counts'];
    readonly mine?: BackendReaction | null;
  }[];
}

export interface CreateVoiceRoomPayload {
  readonly title: string;
  readonly topic?: string | null;
  readonly targetLanguage: string;
  readonly nativeLanguage: string;
  readonly maxStageSeats?: number;
}

export interface UpdateVoiceRoomPayload {
  readonly title?: string;
  readonly topic?: string;
  readonly maxStageSeats?: number;
}

export interface PostCommentPayload {
  readonly type: CommentType;
  readonly content: string;
  readonly correctedContent?: string | null;
  readonly replyTo?: string | null;
  readonly tip?: string | null;
  readonly mentions?: readonly CommentMentionDto[] | null;
  /** GIF feed rendition size (GIF comments only). */
  readonly width?: number | null;
  readonly height?: number | null;
}

export interface ReactionBurstDto {
  readonly userId: string;
  readonly reaction: BackendReaction;
}

export interface RoomRealtimeEvent {
  readonly type:
    | 'STAGE_UPDATED'
    | 'ACTIVITY_UPDATED'
    | 'ACTIVITY_REVEALED'
    | 'ACTIVITY_CLEARED'
    | 'POLL_OPENED'
    | 'POLL_UPDATED'
    | 'POLL_CLOSED'
    | 'MIC_INVITE'
    | 'MIC_INVITE_DECLINED'
    | 'MICRO_MIC_UPDATED'
    | 'STAGE_INVITED'
    | 'STAGE_INVITE_DECLINED'
    | 'STAGE_INVITE_CANCELLED'
    | 'STAGE_INVITE_EXPIRED'
    | 'HAND_RAISED'
    | 'HAND_LOWERED'
    | 'HAND_RAISE_APPROVED'
    | 'SPEAKER_RECONNECTING'
    | 'SPEAKER_RECONNECTED'
    | 'SPEAKER_MUTED'
    | 'SPEAKER_UNMUTED'
    | 'PRESENCE_CHANGED'
    | 'ROOM_UPDATED'
    | 'REACTIONS'
    | 'PARTICIPANT_PROFILE_UPDATED'
    | 'COMMENT_PINNED'
    | 'COMMENT_UNPINNED'
    | 'HOST_RECONNECTING'
    | 'HOST_RECONNECTED'
    | 'HOST_TRANSFERRED'
    | 'ROOM_IDLE_WARNING'
    | 'MODERATOR_ASSIGNED'
    | 'MODERATOR_REVOKED'
    | 'ROOM_CLOSED_HOST_ABSENT';
  readonly roomId?: string;
  readonly targetUserId?: string | null;
  readonly timestamp?: string;
  readonly stage?: StageDto | null;
  readonly presence?: {
    readonly participantCount: number;
    readonly audienceCount?: number;
    readonly joined: readonly string[];
    readonly left: readonly string[];
  } | null;
  readonly reactions?: readonly ReactionBurstDto[] | null;
  readonly settings?: {
    readonly title: string;
    readonly topic?: string | null;
    readonly maxStageSeats: number;
    readonly hostId?: string;
  } | null;
  readonly expiresAt?: string | null;
  readonly profileUpdate?: {
    readonly userId: string;
    readonly avatarUrl?: string | null;
    readonly displayName?: string | null;
  } | null;
  readonly commentId?: string | null;
  readonly engagement?: EngagementUpdate | null;
}

export interface CommentTranslationDto {
  readonly commentId: string;
  /** UNAVAILABLE while no translation provider is configured server-side; not an error. */
  readonly status: 'TRANSLATED' | 'UNAVAILABLE';
  readonly targetLanguage: string;
  readonly translatedText?: string;
  readonly detectedSourceLanguage?: string;
}

export interface ChatRealtimeEvent {
  readonly type:
    | 'COMMENT_POSTED'
    | 'COMMENT_DELETED'
    | 'COMMENT_REACTED'
    | 'COMMENT_PINNED'
    | 'COMMENT_UNPINNED'
    | 'CORRECTION_RESOLVED'
    | 'CHAT_MUTED'
    | 'CHAT_UNMUTED'
    | 'TOPIC_CHANGED';
  readonly roomId?: string;
  readonly timestamp?: string;
  readonly comment?: RoomCommentDto | null;
  readonly commentId?: string | null;
  readonly targetUserId?: string | null;
  readonly topic?: string | null;
  readonly reaction?: BackendReaction | null;
  readonly previous?: BackendReaction | null;
  /** For CORRECTION_RESOLVED: the correction's new status (commentId is the correction). */
  readonly correctionStatus?: CorrectionStatus | null;
}

