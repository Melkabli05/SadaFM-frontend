import type { EngagementMode } from '../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../models/live-room.model';

export type RoomTheme =
  | 'coffee_food'
  | 'travel'
  | 'culture_slang'
  | 'daily_life'
  | 'career_study'
  | 'entertainment'
  | 'general';

export interface RoomEngagementContext {
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly practiseLang?: string;
  readonly speakerCount?: number;
  readonly listenerCount?: number;
}

export interface SmartPollPreset {
  readonly label: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
}

export interface SmartTruthsTemplate {
  readonly label: string;
  readonly statements: readonly [string, string, string];
  readonly oddIndex: 0 | 1 | 2;
}

export interface SmartSparkSuggestion {
  readonly mode: 'HOT_SEAT' | 'FINISH_SENTENCE';
  readonly badge: string;
  readonly preview: string;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
}

export interface SmartEngagementSuggestions {
  readonly theme: RoomTheme;
  readonly contextLabel: string;
  readonly recommendedTab: 'warmup' | 'poll';
  readonly recommendedMode: EngagementMode;
  readonly recommendedDurationMinutes: 1 | 2 | 3;
  readonly recommendedDurationReason: string;
  readonly hotSeatPrompts: readonly string[];
  readonly finishSentenceStems: readonly string[];
  readonly pollPresets: readonly SmartPollPreset[];
  readonly twoTruthsTemplates: readonly SmartTruthsTemplate[];
  readonly inviteNotes: readonly string[];
  readonly smartSpark: SmartSparkSuggestion;
}

const THEME_PATTERNS: ReadonlyArray<{ readonly theme: RoomTheme; readonly pattern: RegExp }> = [
  {
    theme: 'coffee_food',
    pattern: /\b(coffee|tea|cafe|food|cook|cooking|dinner|breakfast|cuisine|restaurant|dish)\b/i,
  },
  {
    theme: 'travel',
    pattern: /\b(travel|trip|flight|airport|city|country|vacation|commute|train|hotel)\b/i,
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
    theme: 'entertainment',
    pattern: /\b(movie|film|music|book|series|podcast|anime|game|gaming)\b/i,
  },
  {
    theme: 'daily_life',
    pattern: /\b(daily|routine|morning|weekend|habit|life|home|hobby|hobbies)\b/i,
  },
];

export function detectRoomTheme(roomTitle = '', roomTopic = ''): RoomTheme {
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
  const theme = detectRoomTheme(title, topic);
  const focusPhrase = topic || title;
  const langSuffix = lang ? ` in ${lang}` : '';

  const recommendedDurationMinutes: 1 | 2 | 3 =
    speakerCount >= 4 ? 1 : speakerCount >= 2 ? 2 : 3;
  const recommendedDurationReason =
    speakerCount >= 4
      ? `1 min · fast turns for ${speakerCount} speakers`
      : speakerCount >= 2
        ? `2 min · balanced for ${speakerCount} speakers`
        : '3 min · relaxed solo / pair pace';

  const recommendedMode: EngagementMode =
    speakerCount >= 3 ? 'FINISH_SENTENCE' : speakerCount <= 1 ? 'TWO_TRUTHS' : 'HOT_SEAT';
  const recommendedTab: 'warmup' | 'poll' =
    listenerCount >= 4 && listenerCount > speakerCount * 1.5 ? 'poll' : 'warmup';

  const hotSeatByTheme: Record<RoomTheme, readonly string[]> = {
    coffee_food: [
      `Describe your comfort meal${langSuffix} without naming its ingredients`,
      'Unpopular opinion about coffee, tea, or breakfast',
      'A local dish everyone visiting your city must try',
    ],
    travel: [
      `Your funniest travel or commute mistake${langSuffix}`,
      'Window seat or aisle seat—defend your choice in 60 seconds',
      'One city you would return to tomorrow and why',
    ],
    culture_slang: [
      lang
        ? `Teach the room one ${lang} phrase or idiom textbooks skip`
        : 'Share one everyday idiom textbooks never teach',
      'A polite phrase that sounds surprisingly natural in real life',
      'One pronunciation trick that suddenly clicked for you',
    ],
    career_study: [
      `Explain what you do or study${langSuffix} to a 10-year-old`,
      'Best study habit that saved you time this month',
      'Morning deep focus vs. late-night study sprint',
    ],
    entertainment: [
      `Pitch a movie or song you love${langSuffix} in 3 short sentences`,
      'Do subtitles help you learn or distract you?',
      'A book, film, or show you wish you could watch for the first time',
    ],
    daily_life: [
      `Describe your morning${langSuffix} without saying 'good' or 'busy'`,
      'One small daily habit you changed this year',
      'Ideal zero-plan Sunday afternoon in 3 sentences',
    ],
    general: [
      focusPhrase
        ? `Quick take on “${focusPhrase}”${langSuffix}`
        : `Describe your day in 3 sentences${langSuffix} without saying 'good' or 'nice'`,
      'Unpopular opinion about coffee or tea',
      'Your funniest travel or commute mistake',
      'One small habit you changed this year',
    ],
  };

  const baseHotSeat = hotSeatByTheme[theme];
  const hotSeatPrompts = Array.from(
    new Set([
      ...baseHotSeat,
      `One small win from your week${langSuffix}`,
      "Describe your day in 3 sentences without 'good' or 'nice'",
    ]),
  ).slice(0, 4);

  const finishByTheme: Record<RoomTheme, readonly string[]> = {
    coffee_food: [
      'I took one sip of the mystery cup and immediately realized…',
      'The chef promised it was mild, until…',
      'Everyone at the café went silent when I ordered…',
    ],
    travel: [
      'I was five minutes late to the station when…',
      'Halfway through the flight, I realized my bag belonged to…',
      'The map said turn left, so we ended up…',
    ],
    culture_slang: [
      'I tried using a new idiom with a local, and they replied…',
      'What I thought was a compliment actually meant…',
      'My accent fooled everyone at the market until I said…',
    ],
    career_study: [
      'Right before my presentation started, the screen showed…',
      'I forgot one key word in my interview, so I improvised…',
      'Five minutes before the deadline, we discovered…',
    ],
    entertainment: [
      'The movie theater lights came on, and the person next to me whispered…',
      'We paused the song because we heard…',
      'Nobody expected the ending when the hero opened…',
    ],
    daily_life: [
      'My alarm never rang this morning, so instead I…',
      'Just as I locked my door without keys, my neighbor…',
      'What started as a 5-minute errand turned into…',
    ],
    general: [
      'I was five minutes late to the station when…',
      'The strangest dish I ever ordered was…',
      'Halfway through the flight, I realized my bag belonged to…',
    ],
  };

  const finishSentenceStems = finishByTheme[theme];

  const langPoll: SmartPollPreset = lang
    ? {
        label: `${lang} pace`,
        question: `How should we practice ${lang} right now?`,
        optionA: 'Natural slang & fast pace',
        optionB: 'Clear & slower phrasing',
      }
    : {
        label: 'Speaking style',
        question: 'What do you want more of in this room?',
        optionA: 'Natural slang',
        optionB: 'Formal phrasing',
      };

  const pollPresets: readonly SmartPollPreset[] = [
    langPoll,
    {
      label: 'Morning vs. Night',
      question: 'When is your brain sharpest for language practice?',
      optionA: 'Morning practice',
      optionB: 'Late-night practice',
    },
    {
      label: 'Corrections',
      question: 'How do you prefer gentle corrections?',
      optionA: 'Right away in chat',
      optionB: 'After I finish speaking',
    },
    {
      label: 'Subtitles',
      question: lang
        ? `Watching shows in ${lang}:`
        : 'Watching movies in your target language:',
      optionA: 'Target subtitles on',
      optionB: 'No subtitles at all',
    },
  ];

  const twoTruthsTemplates: readonly SmartTruthsTemplate[] = [
    {
      label: 'Language habit',
      statements: [
        lang ? `I practice ${lang} almost every morning` : 'I practice speaking almost every morning',
        'I once ordered the wrong food by mistake',
        'I never look up new idioms after calls',
      ],
      oddIndex: 2,
    },
    {
      label: 'Travel & daily',
      statements: [
        'I have missed a train or flight at least once',
        'I always pack two days early',
        'I prefer tea or coffee over water in the morning',
      ],
      oddIndex: 1,
    },
    {
      label: 'Spot awkward phrasing',
      statements: [
        'Could you repeat that a bit more slowly?',
        'Let me think for a second before I answer.',
        'I am very agree with your coffee opinion.',
      ],
      oddIndex: 2,
    },
  ];

  const inviteNotes: readonly string[] = [
    lang
      ? `Great point in chat—want to try it aloud in ${lang}?`
      : 'Great chat note—want to share it aloud?',
    'Care to hop on mic for 30 seconds?',
    'No pressure—want to say your line out loud?',
  ];

  const smartSpark: SmartSparkSuggestion =
    recommendedMode === 'FINISH_SENTENCE'
      ? {
          mode: 'FINISH_SENTENCE',
          badge: 'Story chain',
          preview: finishSentenceStems[0] ?? 'I was five minutes late to the station when…',
          stem: finishSentenceStems[0] ?? 'I was five minutes late to the station when…',
        }
      : {
          mode: 'HOT_SEAT',
          badge: `${recommendedDurationMinutes}m Hot seat`,
          preview: hotSeatPrompts[0] ?? 'Unpopular opinion about coffee or tea',
          prompt: hotSeatPrompts[0] ?? 'Unpopular opinion about coffee or tea',
          durationSeconds: recommendedDurationMinutes * 60,
        };

  return {
    theme,
    contextLabel: focusPhrase || (lang ? `${lang} practice` : 'Room warm-up'),
    recommendedTab,
    recommendedMode,
    recommendedDurationMinutes,
    recommendedDurationReason,
    hotSeatPrompts,
    finishSentenceStems,
    pollPresets,
    twoTruthsTemplates,
    inviteNotes,
    smartSpark,
  };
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
