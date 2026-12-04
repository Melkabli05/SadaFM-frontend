import type { EngagementMode } from '../../../shared/models/voice-room.model';
import type { DiscussionMessage, MicroMicIntent, RoomListener, RoomSpeaker } from '../models/live-room.model';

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
  readonly category: 'facts' | 'language';
  readonly statements: readonly [string, string, string];
  readonly oddIndex: 0 | 1 | 2;
  readonly explanation?: string;
}

export interface SmartSparkSuggestion {
  readonly mode: 'HOT_SEAT' | 'FINISH_SENTENCE' | 'POLL';
  readonly badge: string;
  readonly preview: string;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly poll?: SmartPollPreset;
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
  readonly sparkDeck: readonly SmartSparkSuggestion[];
}

const THEME_PATTERNS: readonly { readonly theme: RoomTheme; readonly pattern: RegExp }[] = [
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
      label: 'Spot awkward phrasing',
      category: 'language',
      statements: [
        'Could you repeat that a bit more slowly?',
        'Let me think for a second before I answer.',
        'I am very agree with your coffee opinion.',
      ],
      oddIndex: 2,
      explanation: 'In English, "agree" is a verb—say "I totally agree" instead of "I am agree".',
    },
    {
      label: 'Preposition trap',
      category: 'language',
      statements: [
        'We discussed the travel plan for ten minutes.',
        'She explained me the idiom after class.',
        'I look forward to practicing with you again.',
      ],
      oddIndex: 1,
      explanation: '"Explain" needs "to"—say "She explained the idiom to me".',
    },
    {
      label: 'Natural idiom check',
      category: 'language',
      statements: [
        'It completely slipped my mind until noon.',
        'Let’s call it a day after one more round.',
        'My alarm made a mistake and did not ring.',
      ],
      oddIndex: 2,
      explanation: 'Alarms don’t "make mistakes"—natives usually say "My alarm failed to go off" or "didn’t ring".',
    },
    {
      label: 'Language habit',
      category: 'facts',
      statements: [
        lang ? `I practice ${lang} almost every morning` : 'I practice speaking almost every morning',
        'I once ordered the wrong food by mistake',
        'I never look up new idioms after calls',
      ],
      oddIndex: 2,
    },
    {
      label: 'Travel & daily',
      category: 'facts',
      statements: [
        'I have missed a train or flight at least once',
        'I always pack two days early',
        'I prefer tea or coffee over water in the morning',
      ],
      oddIndex: 1,
    },
  ];

  const inviteNotes: readonly string[] = [
    lang
      ? `Great point in chat—want to try it aloud in ${lang}?`
      : 'Great chat note—want to share it aloud?',
    'Care to hop on mic for 30 seconds?',
    'No pressure—want to say your line out loud?',
  ];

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
    badge: 'Quick poll',
    preview: preset.question,
    poll: preset,
  }));

  const primarySpark: SmartSparkSuggestion =
    recommendedMode === 'FINISH_SENTENCE'
      ? (finishSparks[0] ?? hotSeatSparks[0]!)
      : (hotSeatSparks[0] ?? finishSparks[0]!);

  const sparkDeck: SmartSparkSuggestion[] = [primarySpark];
  const maxLen = Math.max(hotSeatSparks.length, finishSparks.length, pollSparks.length);
  for (let i = 0; i < maxLen; i++) {
    for (const candidate of [hotSeatSparks[i], finishSparks[i], pollSparks[i]]) {
      if (candidate && !sparkDeck.some((item) => item.preview === candidate.preview)) {
        sparkDeck.push(candidate);
      }
    }
  }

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
    smartSpark: primarySpark,
    sparkDeck,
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

export interface StoryChainEntry {
  readonly id: string;
  readonly author: string;
  readonly text: string;
}

export function extractStoryChainEntries(
  messages: readonly DiscussionMessage[],
): readonly StoryChainEntry[] {
  const entries: StoryChainEntry[] = [];
  for (const msg of messages) {
    if (msg.gifUrl || msg.correction || !msg.text) continue;
    const match = msg.text.match(/^\s*story:\s*(.+)$/i);
    if (match?.[1]) {
      entries.push({
        id: msg.id,
        author: msg.author,
        text: match[1].trim(),
      });
    }
  }
  return entries.slice(-4);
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

export function microMicIntentLabel(intent: MicroMicIntent | null | undefined): string | null {
  switch (intent) {
    case 'question':
      return 'Question';
    case 'pronunciation':
      return 'Pronunciation';
    case 'one-liner':
      return '1-line take';
    default:
      return null;
  }
}
