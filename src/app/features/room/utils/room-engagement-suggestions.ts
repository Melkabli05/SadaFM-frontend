import type { EngagementMode } from '../../../shared/models/voice-room.model';
import type { EngagementCategoryId } from '../models/engagement-category.model';
import type {
  RoomEnergyState,
  RoomEngagementContext,
  RoomTheme,
  SmartAutoPickAction,
  SmartEngagementSuggestions,
  SmartSparkSuggestion,
} from '../models/room-engagement-suggestions.model';
import { getHotSeatPrompts } from '../data-access/engagement-suggestion-packs/hot-seat-prompts';
import {
  getFinishSentenceStems,
  STORY_CONTINUATIONS_BY_THEME,
  STORY_TWIST_STARTERS,
} from '../data-access/engagement-suggestion-packs/story-chain-prompts';
import { getQuizPresets } from '../data-access/engagement-suggestion-packs/quick-quiz-presets';
import { getWordCluePresets } from '../data-access/engagement-suggestion-packs/word-clue-presets';
import { getPollPresets } from '../data-access/engagement-suggestion-packs/poll-presets';
import { getTwoTruthsTemplates } from '../data-access/engagement-suggestion-packs/two-truths-templates';
import type {
  DiscussionMessage,
  MicroMicIntent,
  RoomListener,
  RoomSpeaker,
} from '../models/live-room.model';

const THEME_PATTERNS: readonly { readonly theme: RoomTheme; readonly pattern: RegExp }[] = [
  {
    theme: 'coffee_food',
    pattern:
      /\b(coffee|espresso|latte|tea|cafe|bakery|brunch|snack|food|cook|cooking|dinner|breakfast|cuisine|restaurant|dish)\b/i,
  },
  {
    theme: 'travel',
    pattern:
      /\b(travel|trip|flight|airport|city|country|vacation|commute|train|hotel|tokyo|kyoto|paris|london)\b/i,
  },
  {
    theme: 'science',
    pattern: /\b(science|physics|biology|chemistry|astronomy|space|climate|nature)\b/i,
  },
  {
    theme: 'history',
    pattern: /\b(history|historical|ancient|heritage|mythology|museum|tradition)\b/i,
  },
  {
    theme: 'animals',
    pattern: /\b(animal|animals|wildlife|bird|birds|pet|pets|species)\b/i,
  },
  {
    theme: 'sports',
    pattern: /\b(sport|sports|football|soccer|basketball|tennis|match|team)\b/i,
  },
  {
    theme: 'relationships',
    pattern: /\b(friend|friends|family|relationship|dating|neighbor|people)\b/i,
  },
  {
    theme: 'hobbies',
    pattern: /\b(hobby|hobbies|gardening|photography|craft|collecting|free time)\b/i,
  },
  {
    theme: 'wellness',
    pattern: /\b(wellness|health|sleep|exercise|stress|rest|mindfulness)\b/i,
  },
  {
    theme: 'technology',
    pattern: /\b(technology|computer|software|internet|coding|tech|phone|app)\b/i,
  },
  {
    theme: 'books_language',
    pattern: /\b(book|books|literature|language|idiom|accent|pronunciation|phrase)\b/i,
  },
  {
    theme: 'music',
    pattern: /\b(music|song|album|concert|singer|instrument|band)\b/i,
  },
  {
    theme: 'film_tv',
    pattern: /\b(movie|film|cinema|television|series|show|anime)\b/i,
  },
  {
    theme: 'culture_slang',
    pattern: /\b(slang|idiom|culture|accent|pronunciation|fluency|native|phrase|speaking)\b/i,
  },
  {
    theme: 'career_study',
    pattern: /\b(work|job|career|interview|study|school|exam|tech|coding|business)\b/i,
  },
  {
    theme: 'daily_life',
    pattern: /\b(daily|routine|morning|weekend|habit|life|home|hobby|hobbies)\b/i,
  },
];

const CATEGORY_THEMES: Readonly<Record<Exclude<EngagementCategoryId, 'all'>, RoomTheme>> = {
  science: 'science',
  geography: 'travel',
  history: 'history',
  tech: 'technology',
  film_tv: 'film_tv',
  music: 'music',
  books_language: 'books_language',
  sports: 'sports',
  animals: 'animals',
  food: 'coffee_food',
  daily_life: 'daily_life',
  work_study: 'career_study',
  relationships: 'relationships',
  hobbies: 'hobbies',
  wellness: 'wellness',
};

const TOPIC_FILLER_WORDS = new Set([
  'chat',
  'room',
  'practice',
  'practise',
  'practising',
  'club',
  'stories',
  'story',
  'tips',
  'talk',
  'talking',
  'session',
  'group',
  'morning',
  'evening',
  'night',
  'open',
  'q&a',
  'qa',
  'daily',
  'and',
  'with',
  'for',
  'the',
  'quick',
  'casual',
  'chill',
  'just',
  'chatting',
  'habits',
]);

function extractShortQuizTopic(focusPhrase: string, lang: string): string {
  const words = focusPhrase
    .split(/[\s,/|·:—-]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}&]+/gu, '').trim())
    .filter((w) => w.length >= 3 && !TOPIC_FILLER_WORDS.has(w.toLowerCase()));
  if (words[0]) return words[0];
  return lang || '';
}

function requireFirst<T>(items: readonly T[], label: string): T {
  const first = items[0];
  if (first === undefined) throw new Error(`Room engagement content is missing: ${label}`);
  return first;
}

export function detectRoomTheme(
  roomTitle = '',
  roomTopic = '',
  categoryId: EngagementCategoryId = 'all',
): RoomTheme {
  if (categoryId !== 'all') return CATEGORY_THEMES[categoryId];
  const combined = `${roomTitle} ${roomTopic}`.trim();
  if (!combined) return 'general';
  for (const entry of THEME_PATTERNS) {
    if (entry.pattern.test(combined)) {
      return entry.theme;
    }
  }
  return 'general';
}

export function getSmartEngagementSuggestions(
  ctx: RoomEngagementContext,
): SmartEngagementSuggestions {
  const title = ctx.roomTitle?.trim() ?? '';
  const topic = ctx.roomTopic?.trim() ?? '';
  const lang = ctx.practiseLang?.trim() ?? '';
  const speakerCount = Math.max(0, ctx.speakerCount ?? 0);
  const listenerCount = Math.max(0, ctx.listenerCount ?? 0);
  const microMicEnabled = Boolean(ctx.microMicEnabled);
  const theme = detectRoomTheme(title, topic, ctx.categoryId);
  const focusPhrase = topic || title;

  const energyState: RoomEnergyState =
    listenerCount >= 4 && listenerCount > speakerCount * 1.5
      ? 'crowded_audience'
      : speakerCount <= 1 || (speakerCount <= 2 && listenerCount <= 2)
        ? 'quiet_stage'
        : 'balanced';

  const recommendedDurationMinutes: 1 | 2 | 3 = speakerCount >= 4 ? 1 : speakerCount >= 2 ? 2 : 3;

  const recommendedMode: EngagementMode =
    speakerCount >= 3 ? 'FINISH_SENTENCE' : speakerCount <= 1 ? 'TWO_TRUTHS' : 'HOT_SEAT';
  const recommendedTab: 'warmup' | 'poll' =
    listenerCount >= 4 && listenerCount > speakerCount * 1.5 ? 'poll' : 'warmup';

  const hotSeatPrompts = getHotSeatPrompts(theme, lang, focusPhrase);

  const finishSentenceStems = getFinishSentenceStems(theme);

  const quizPresets = getQuizPresets(theme, focusPhrase, lang);

  const wordCluePresets = getWordCluePresets(theme);

  const pollPresets = getPollPresets(lang);

  const twoTruthsTemplates = getTwoTruthsTemplates(theme, lang);
  const firstPollPreset = requireFirst(pollPresets, 'poll preset');
  const firstHotSeatPrompt = requireFirst(hotSeatPrompts, 'hot-seat prompt');
  const firstFinishSentenceStem = requireFirst(finishSentenceStems, 'story stem');

  const inviteNotes: readonly string[] = [
    lang
      ? `Great point in chat — want to say it in ${lang}?`
      : 'Great point in chat — want to hop on mic?',
    'Grab the 30-second mic and chime in!',
    'Up for a quick 30-second take?',
  ];

  const shortQuizTopic = extractShortQuizTopic(focusPhrase, lang);
  const quizAutoLabel = shortQuizTopic
    ? `Play 3-question ${shortQuizTopic} quiz`
    : 'Play 3-question quiz';

  const quizAutoPick: SmartAutoPickAction = {
    kind: 'QUIZ_CHAIN',
    iconKind: 'QUIZ_ROUND',
    label: quizAutoLabel,
    reason:
      listenerCount >= 4
        ? `${listenerCount} listening · tap to play`
        : '3 rapid-fire questions · auto-advances',
    quizCount: 3,
    categoryLabel: shortQuizTopic || (theme === 'travel' ? 'Geography & Travel' : 'Room picks'),
    quizItems: quizPresets.slice(0, 3),
    durationSeconds: 15,
  };

  const pollAutoPick: SmartAutoPickAction = {
    kind: 'POLL',
    iconKind: 'POLL',
    label: 'Ask a quick poll',
    reason:
      listenerCount >= 4
        ? `${listenerCount} listening · 1-tap vote`
        : 'Fast room temperature check',
    poll: firstPollPreset,
  };

  const hotSeatAutoPick: SmartAutoPickAction = {
    kind: 'HOT_SEAT',
    iconKind: 'HOT_SEAT',
    label: 'Start hot seat',
    reason: `${recommendedDurationMinutes}m spotlight · auto-rotates speakers`,
    prompt: firstHotSeatPrompt,
    durationSeconds: recommendedDurationMinutes * 60,
  };

  const microMicAutoPick: SmartAutoPickAction = {
    kind: 'MICRO_MIC',
    iconKind: 'MIC',
    label: 'Open 30s mic',
    reason: 'Quiet stage · invite listeners for 30s',
  };

  const storyAutoPick: SmartAutoPickAction = {
    kind: 'FINISH_SENTENCE',
    iconKind: 'FINISH_SENTENCE',
    label: 'Start story chain',
    reason: 'Take turns or tap a line',
    stem: firstFinishSentenceStem,
  };

  const prefersPollFirst =
    energyState === 'crowded_audience' &&
    (/\bq&a|debate|chat|vibe/i.test(focusPhrase) || (theme === 'general' && !lang));

  let autoPickDeck: SmartAutoPickAction[];
  if (energyState === 'crowded_audience') {
    autoPickDeck = prefersPollFirst
      ? [pollAutoPick, quizAutoPick, hotSeatAutoPick, microMicAutoPick]
      : [quizAutoPick, pollAutoPick, hotSeatAutoPick, microMicAutoPick];
  } else if (energyState === 'quiet_stage') {
    autoPickDeck =
      speakerCount <= 1 && listenerCount >= 1 && !microMicEnabled
        ? [microMicAutoPick, hotSeatAutoPick, pollAutoPick, quizAutoPick]
        : [hotSeatAutoPick, microMicAutoPick, quizAutoPick, pollAutoPick];
  } else {
    autoPickDeck =
      speakerCount >= 3
        ? [storyAutoPick, quizAutoPick, hotSeatAutoPick, pollAutoPick]
        : [quizAutoPick, hotSeatAutoPick, pollAutoPick, storyAutoPick];
  }

  const autoPick = requireFirst(autoPickDeck, 'auto-pick action');

  const hotSeatSparks: SmartSparkSuggestion[] = hotSeatPrompts.map((promptText) => ({
    mode: 'HOT_SEAT' as const,
    badge: `${recommendedDurationMinutes}m Hot seat`,
    preview: promptText,
    prompt: promptText,
    durationSeconds: recommendedDurationMinutes * 60,
  }));

  const finishSparks: SmartSparkSuggestion[] = finishSentenceStems.map((stemText) => ({
    mode: 'FINISH_SENTENCE' as const,
    badge: 'Story chain',
    preview: stemText,
    stem: stemText,
  }));

  const pollSparks: SmartSparkSuggestion[] = pollPresets.slice(0, 2).map((preset) => ({
    mode: 'POLL' as const,
    badge: 'Poll',
    preview: preset.question,
    poll: preset,
  }));

  const firstHotSeatSpark = requireFirst(hotSeatSparks, 'hot-seat spark');
  const firstFinishSpark = requireFirst(finishSparks, 'story spark');
  const firstPollSpark = requireFirst(pollSparks, 'poll spark');
  const primarySpark: SmartSparkSuggestion =
    energyState === 'crowded_audience' && recommendedTab === 'poll'
      ? firstPollSpark
      : recommendedMode === 'FINISH_SENTENCE'
        ? firstFinishSpark
        : firstHotSeatSpark;

  const sparkDeck: SmartSparkSuggestion[] = [primarySpark];
  const maxLen = Math.max(hotSeatSparks.length, finishSparks.length, pollSparks.length);
  for (let i = 0; i < maxLen; i++) {
    for (const candidate of [hotSeatSparks[i], finishSparks[i], pollSparks[i]]) {
      if (candidate && !sparkDeck.some((item) => item.preview === candidate.preview)) {
        sparkDeck.push(candidate);
      }
    }
  }

  const storyContinuations = getSmartStoryContinuations({
    theme,
    roomTitle: title,
    roomTopic: topic,
  });

  return {
    theme,
    energyState,
    contextLabel: focusPhrase || (lang ? `${lang} room` : 'Room games'),
    recommendedTab,
    recommendedMode,
    recommendedDurationMinutes,
    autoPick,
    autoPickDeck,
    hotSeatPrompts,
    finishSentenceStems,
    storyTwistStarters: STORY_TWIST_STARTERS,
    storyContinuations,
    quizPresets,
    wordCluePresets,
    pollPresets,
    twoTruthsTemplates,
    inviteNotes,
    smartSpark: primarySpark,
    sparkDeck,
  };
}

export function getSmartStoryContinuations(options: {
  readonly theme?: RoomTheme;
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly prompt?: string | null;
  readonly existingLines?: readonly string[];
}): readonly string[] {
  const theme = options.theme ?? detectRoomTheme(options.roomTitle ?? '', options.roomTopic ?? '');
  const promptText = `${options.prompt ?? ''} ${options.roomTitle ?? ''}`.toLowerCase();
  const used = new Set((options.existingLines ?? []).map((line) => line.trim().toLowerCase()));

  const byTheme = STORY_CONTINUATIONS_BY_THEME;

  let pool = [...(byTheme[theme] ?? byTheme.general ?? [])];
  if (/train|airport|boarding|bag|flight|station/.test(promptText) && theme !== 'travel') {
    pool = [...(byTheme.travel ?? []), ...pool];
  } else if (/menu|sauce|cafe|coffee|dish|waiter/.test(promptText) && theme !== 'coffee_food') {
    pool = [...(byTheme.coffee_food ?? []), ...pool];
  } else if (/key|door|errand|shop/.test(promptText) && theme !== 'daily_life') {
    pool = [...(byTheme.daily_life ?? []), ...pool];
  }

  const deduped: string[] = [];
  for (const line of [...pool, ...(byTheme.general ?? [])]) {
    const clean = line.trim();
    if (!clean || used.has(clean.toLowerCase())) continue;
    if (!deduped.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      deduped.push(clean);
    }
    if (deduped.length >= 3) break;
  }
  return deduped;
}

export function hasDuplicateEntries(values: readonly string[]): boolean {
  const seen = new Set<string>();
  for (const raw of values) {
    const normalized = raw.trim().toLowerCase();
    if (!normalized) continue;
    if (seen.has(normalized)) return true;
    seen.add(normalized);
  }
  return false;
}

export function sortListenersForMicInvite(
  listeners: readonly RoomListener[],
  preselectedId?: string,
  query = '',
): readonly RoomListener[] {
  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? listeners.filter((listener) => listener.name.toLowerCase().includes(trimmed))
    : [...listeners];

  const priority = (listener: RoomListener): number => {
    if (preselectedId && listener.id === preselectedId) return 0;
    if (
      listener.stageRequest.kind === 'handRaised' ||
      listener.stageRequest.kind === 'handRaisedAndInvited'
    ) {
      return 1;
    }
    if (listener.stageRequest.kind === 'none') return 2;
    return 3; // already invited
  };

  return [...filtered].sort((a, b) => priority(a) - priority(b));
}

export function pickNextChainSpeaker(
  speakers: readonly RoomSpeaker[],
  currentSpeakerId?: string | null,
): RoomSpeaker | null {
  if (speakers.length === 0) return null;
  if (!currentSpeakerId) return speakers[0] ?? null;
  const idx = speakers.findIndex((speaker) => speaker.id === currentSpeakerId);
  if (idx === -1) return speakers[0] ?? null;
  if (speakers.length === 1) return speakers[0] ?? null;
  return speakers[(idx + 1) % speakers.length] ?? null;
}

export interface StoryChainEntry {
  readonly id: string;
  readonly authorId?: string;
  readonly author: string;
  readonly text: string;
  readonly isYou?: boolean;
}

export function extractStoryChainEntries(
  messages: readonly DiscussionMessage[],
  options: {
    readonly minTimestampMs?: number;
    readonly observedPreRoundIds?: ReadonlySet<string>;
    readonly currentUserId?: string;
    readonly limit?: number;
  } = {},
): readonly StoryChainEntry[] {
  const minTimestampMs = options.minTimestampMs ?? 0;
  const limit = options.limit ?? 8;
  const uid = options.currentUserId?.trim() ?? '';
  const entries: StoryChainEntry[] = [];
  for (const msg of messages) {
    if (msg.gifUrl || msg.correction || !msg.text) continue;
    if (options.observedPreRoundIds?.has(msg.id)) continue;
    if (
      msg.createdAtMs !== undefined &&
      minTimestampMs > 0 &&
      msg.createdAtMs < minTimestampMs - 1_500
    ) {
      continue;
    }
    const match = msg.text.match(/^\s*story:\s*(.+)$/i);
    if (match?.[1]) {
      const isYou = Boolean(msg.isYou || (uid && msg.authorId === uid));
      entries.push({
        id: msg.id,
        ...(msg.authorId ? { authorId: msg.authorId } : {}),
        author: msg.author,
        text: match[1].trim(),
        ...(isYou ? { isYou: true } : {}),
      });
    }
  }
  return limit > 0 ? entries.slice(-limit) : entries;
}

export function extractTruthsRevealExplanation(
  messages: readonly DiscussionMessage[],
  oddIndex: number | null | undefined,
): string | null {
  if (oddIndex === null || oddIndex === undefined) return null;
  const targetNum = oddIndex + 1;
  const pattern = new RegExp(`^\\s*Why #${targetNum} was odd:\\s*(.+)$`, 'i');
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.gifUrl || !msg.text) continue;
    const match = msg.text.match(pattern);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function formatWordMask(answerText: string): string {
  const trimmed = answerText.trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\s+/)
    .map((word) => word.replace(/./g, '_').split('').join(' '))
    .join('  /  ');
}

export function applyStoryTwist(currentDraft: string, twist: string): string {
  const cleanTwist = twist.trim();
  if (!cleanTwist) return currentDraft;
  const trimmed = currentDraft.trim();
  if (!trimmed) return `${cleanTwist} `;
  if (trimmed.toLowerCase().startsWith(cleanTwist.toLowerCase())) return currentDraft;
  return `${cleanTwist} ${trimmed}`;
}

export function microMicIntentLabel(intent: MicroMicIntent | null | undefined): string | null {
  switch (intent) {
    case 'question':
      return 'Question';
    case 'pronunciation':
      return 'Pronunciation';
    case 'one-liner':
      return 'Quick take';
    default:
      return null;
  }
}

export { STORY_TWIST_STARTERS };
export { shuffleQuizOptions } from './quiz-options.utils';
export type {
  RoomEnergyState,
  RoomEngagementContext,
  RoomTheme,
  SmartAutoPickAction,
  SmartEngagementSuggestions,
  SmartPollPreset,
  SmartQuizPreset,
  SmartSparkSuggestion,
  SmartTruthsTemplate,
  SmartWordCluePreset,
} from '../models/room-engagement-suggestions.model';
