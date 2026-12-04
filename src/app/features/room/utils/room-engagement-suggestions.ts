import type { EngagementMode } from '../../../shared/models/voice-room.model';
import type {
  DiscussionMessage,
  MicroMicIntent,
  RoomListener,
  RoomSpeaker,
} from '../models/live-room.model';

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

export interface SmartQuizPreset {
  readonly id: string;
  readonly label: string;
  readonly question: string;
  readonly options: readonly [string, string, string, string];
  readonly answerIndex: 0 | 1 | 2 | 3;
}

export interface SmartWordCluePreset {
  readonly id: string;
  readonly clue: string;
  readonly answerText: string;
  readonly category: string;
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
  readonly hotSeatPrompts: readonly string[];
  readonly finishSentenceStems: readonly string[];
  readonly storyTwistStarters: readonly string[];
  readonly quizPresets: readonly SmartQuizPreset[];
  readonly wordCluePresets: readonly SmartWordCluePreset[];
  readonly pollPresets: readonly SmartPollPreset[];
  readonly twoTruthsTemplates: readonly SmartTruthsTemplate[];
  readonly inviteNotes: readonly string[];
  readonly smartSpark: SmartSparkSuggestion;
  readonly sparkDeck: readonly SmartSparkSuggestion[];
}

const THEME_PATTERNS: readonly { readonly theme: RoomTheme; readonly pattern: RegExp }[] = [
  {
    theme: 'coffee_food',
    pattern:
      /\b(coffee|espresso|latte|tea|cafe|bakery|brunch|snack|food|cook|cooking|dinner|breakfast|cuisine|restaurant|dish)\b/i,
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

export const STORY_TWIST_STARTERS: readonly string[] = [
  'Plot twist:',
  'Out of nowhere,',
  'Before I could react,',
  'Turns out,',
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

  const recommendedDurationMinutes: 1 | 2 | 3 = speakerCount >= 4 ? 1 : speakerCount >= 2 ? 2 : 3;

  const recommendedMode: EngagementMode =
    speakerCount >= 3 ? 'FINISH_SENTENCE' : speakerCount <= 1 ? 'TWO_TRUTHS' : 'HOT_SEAT';
  const recommendedTab: 'warmup' | 'poll' =
    listenerCount >= 4 && listenerCount > speakerCount * 1.5 ? 'poll' : 'warmup';

  const hotSeatByTheme: Record<RoomTheme, readonly string[]> = {
    coffee_food: [
      `What is your non-negotiable breakfast back home${langSuffix}?`,
      'What weird food combo do you swear actually works?',
      `Order your favorite street snack${langSuffix} like you are starving`,
    ],
    travel: [
      `Tell us about a travel moment that went completely sideways${langSuffix}`,
      'Two hours free in a new city before dark — where are you heading first?',
      'What local habit surprised you most the first time you visited somewhere new?',
    ],
    culture_slang: [
      lang
        ? `Share one ${lang} phrase people actually text friends — not from textbooks`
        : 'Share one phrase people actually say in real life that textbooks skip',
      'What word from your home language is impossible to translate cleanly?',
      'Tell us about a funny word mix-up you heard or said yourself',
    ],
    career_study: [
      `Describe what you do or study${langSuffix} in plain words — no jargon`,
      'What outside-the-classroom habit helped your speaking click?',
      'What small win made your week better?',
    ],
    entertainment: [
      `Recommend a song, show, or movie${langSuffix} in 20 seconds — no spoilers`,
      'Which fictional character would be terrible in a voice chat?',
      'What album or film do you wish you could hear or see for the first time again?',
    ],
    daily_life: [
      `Walk us through your morning${langSuffix} — honest version`,
      'What tiny everyday inconvenience annoys you way more than it should?',
      'Surprise free afternoon with zero plans — what are you doing?',
    ],
    general: [
      focusPhrase
        ? `Quick 20-second take on “${focusPhrase}”${langSuffix}`
        : `How is your week going so far${langSuffix}? Give us the 20-second version`,
      'What harmless food opinion will you defend every single time?',
      'Tell us about a small misunderstanding that turned into a good laugh',
    ],
  };

  const baseHotSeat = hotSeatByTheme[theme];
  const hotSeatPrompts = Array.from(
    new Set([
      ...baseHotSeat,
      `One new phrase you heard or used this week${langSuffix}`,
      `Sell us on something totally ordinary from your day${langSuffix}`,
    ]),
  ).slice(0, 4);

  const finishByTheme: Record<RoomTheme, readonly string[]> = {
    coffee_food: [
      'I pointed at something random on the menu, and five minutes later they brought out…',
      'I swore I could handle the hottest sauce on the table, right until…',
      'Everyone in the café looked over the second I tried to pronounce…',
    ],
    travel: [
      'The boarding call came three minutes early, right as my bag zipper…',
      'We turned down a quiet alley behind the station and walked straight into…',
      'Halfway through the train ride, I realized my seatmate was actually…',
    ],
    culture_slang: [
      'I dropped my brand-new local expression at the counter, and the cashier…',
      'What I thought meant “thank you” apparently meant…',
      'Everyone smiled at my accent until I accidentally asked for…',
    ],
    career_study: [
      'Two seconds after I shared my screen on the call, a tab popped open showing…',
      'My interviewer paused, smiled, and asked a question nobody expects:',
      'Five minutes before the deadline, we opened the file and saw…',
    ],
    entertainment: [
      'The cinema lights came back up halfway through the movie and someone shouted…',
      'The stadium sound cut out mid-chorus, so the whole crowd started…',
      'Just before the credits rolled, the main character opened the envelope and found…',
    ],
    daily_life: [
      'I stepped outside without my keys for ten seconds, and the door…',
      'My quick run to the corner shop took an unexpected turn when…',
      'What was supposed to be a 10-minute errand ended with…',
    ],
    general: [
      'The boarding call came three minutes early, right as my bag zipper…',
      'I pointed at something random on the menu, and five minutes later they brought out…',
      'I stepped outside without my keys for ten seconds, and the door…',
    ],
  };

  const finishSentenceStems = finishByTheme[theme];

  const quizPresets: readonly SmartQuizPreset[] = [
    {
      id: 'local-quiz-idiom-bite',
      label: 'Natural phrasing',
      question: 'If someone says “That hit the spot!”, what do they mean?',
      options: [
        'It was exactly what they wanted',
        'They dropped something on the floor',
        'They missed the train by seconds',
        'The music was way too loud',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-cold-feet',
      label: 'Everyday idiom',
      question: 'Right before going on stage, Maya said she was getting “cold feet.” She felt…',
      options: [
        'Suddenly nervous and hesitant',
        'Ready to sprint a marathon',
        'Annoyed about the room AC',
        'Proud of her new sneakers',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-spill-beans',
      label: 'Conversation cue',
      question: 'When friends tell you to “spill the tea” or “spill the beans,” they want you to…',
      options: [
        'Share the real story or secret',
        'Clean up the kitchen counter',
        'Speak more slowly and formally',
        'End the call early',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-tone-check',
      label: 'Polite tone',
      question: 'Which sounds warmest when you did not catch what a speaker just said?',
      options: [
        '“Repeat that.”',
        '“Sorry, I missed that last bit — could you say it once more?”',
        '“Your sentence was unclear.”',
        '“Speak louder next time.”',
      ],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-geo-istanbul',
      label: 'Geography',
      question: 'Which famous city spans across both Europe and Asia?',
      options: ['Istanbul', 'Lisbon', 'Vienna', 'Cairo'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-geo-japan',
      label: 'Geography',
      question: 'What is the highest mountain in Japan?',
      options: ['Mount Fuji', 'Mount Kita', 'Mount Aso', 'Mount Takao'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-sci-planet',
      label: 'Science & Nature',
      question: 'Which planet in our solar system is known for spinning on its side?',
      options: ['Uranus', 'Mercury', 'Mars', 'Jupiter'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-sci-sound',
      label: 'Science & Nature',
      question: 'Where does sound travel fastest?',
      options: ['Through solid steel', 'Through cold air', 'Through deep space', 'Through dry sand'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-food-coffee',
      label: 'Food & Coffee',
      question: 'Which Italian word literally translates to “marked” or “stained” for espresso with a dash of milk?',
      options: ['Macchiato', 'Ristretto', 'Lungo', 'Affogato'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-film-foley',
      label: 'Film & TV',
      question: 'What do filmmakers call the art of adding everyday sound effects after shooting?',
      options: ['Foley', 'Gaffer', 'Matte', 'Panning'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-music-tempo',
      label: 'Music',
      question: 'In sheet music, what does “allegro” tell musicians to play?',
      options: ['Briskly and lively', 'As slow as possible', 'Barely a whisper', 'Completely silent'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-tech-http',
      label: 'Technology',
      question: 'Which status code tells a browser that a web page was found and loaded normally?',
      options: ['200 OK', '301 Moved', '404 Not Found', '503 Unavailable'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-sports-marathon',
      label: 'Sports',
      question: 'Approximately how long is an official Olympic marathon?',
      options: ['42.2 km', '26.2 km', '35.0 km', '50.0 km'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-animals-octopus',
      label: 'Animals',
      question: 'How many hearts does an octopus have?',
      options: ['Three', 'One', 'Two', 'Five'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-history-printing',
      label: 'History',
      question: 'Which 15th-century invention sparked a rapid spread of printed books across Europe?',
      options: ['Movable-type printing press', 'Steam locomotive', 'Magnetic compass', 'Optical telegraph'],
      answerIndex: 0,
    },
  ];

  const wordClueByTheme: Record<RoomTheme, readonly SmartWordCluePreset[]> = {
    coffee_food: [
      {
        id: 'word-coffee-espresso',
        category: 'Café',
        clue: 'A tiny, bold shot of dark roast brewed fast under high pressure.',
        answerText: 'espresso',
      },
      {
        id: 'word-coffee-croissant',
        category: 'Bakery',
        clue: 'A flaky, crescent-shaped pastry with crisp golden layers.',
        answerText: 'croissant',
      },
      {
        id: 'word-coffee-takeaway',
        category: 'Ordering',
        clue: 'Food or drink packed up so you can eat it somewhere else.',
        answerText: 'takeaway',
      },
    ],
    travel: [
      {
        id: 'word-travel-layover',
        category: 'Transit',
        clue: 'A wait at an airport between two flights on your way somewhere else.',
        answerText: 'layover',
      },
      {
        id: 'word-travel-souvenir',
        category: 'Trip',
        clue: 'A small keepsake you bring home to remember a place you visited.',
        answerText: 'souvenir',
      },
      {
        id: 'word-travel-itinerary',
        category: 'Planning',
        clue: 'Your day-by-day route and schedule for a trip.',
        answerText: 'itinerary',
      },
    ],
    culture_slang: [
      {
        id: 'word-slang-idiom',
        category: 'Language',
        clue: 'An everyday expression whose real meaning cannot be guessed word by word.',
        answerText: 'idiom',
      },
      {
        id: 'word-slang-banter',
        category: 'Conversation',
        clue: 'Quick, playful back-and-forth teasing among friends.',
        answerText: 'banter',
      },
      {
        id: 'word-slang-fluency',
        category: 'Speaking',
        clue: 'Speaking smoothly and naturally without stopping to hunt for every word.',
        answerText: 'fluency',
      },
    ],
    career_study: [
      {
        id: 'word-career-deadline',
        category: 'Work',
        clue: 'The exact date or hour by which a task has to be finished.',
        answerText: 'deadline',
      },
      {
        id: 'word-career-mentor',
        category: 'Growth',
        clue: 'Someone with experience who guides you and gives honest feedback.',
        answerText: 'mentor',
      },
      {
        id: 'word-career-pitch',
        category: 'Speaking',
        clue: 'A short, punchy explanation meant to win people over to an idea.',
        answerText: 'pitch',
      },
    ],
    entertainment: [
      {
        id: 'word-ent-cliffhanger',
        category: 'Story',
        clue: 'An ending that cuts off right at the moment of maximum suspense.',
        answerText: 'cliffhanger',
      },
      {
        id: 'word-ent-encore',
        category: 'Live show',
        clue: 'An extra song the crowd cheers for after the main concert ends.',
        answerText: 'encore',
      },
      {
        id: 'word-ent-cameo',
        category: 'Film',
        clue: 'A brief surprise appearance by a famous guest in a movie or show.',
        answerText: 'cameo',
      },
    ],
    daily_life: [
      {
        id: 'word-daily-errand',
        category: 'Routine',
        clue: 'A quick trip out of the house to drop off, pick up, or buy something.',
        answerText: 'errand',
      },
      {
        id: 'word-daily-snooze',
        category: 'Morning',
        clue: 'The tempting alarm button that buys you nine more minutes of sleep.',
        answerText: 'snooze',
      },
      {
        id: 'word-daily-routine',
        category: 'Habits',
        clue: 'The familiar sequence of things you do around the same time every day.',
        answerText: 'routine',
      },
    ],
    general: [
      {
        id: 'word-gen-icebreaker',
        category: 'Room',
        clue: 'A playful question or game that gets quiet strangers talking fast.',
        answerText: 'icebreaker',
      },
      {
        id: 'word-gen-deja-vu',
        category: 'Feeling',
        clue: 'The eerie sensation that you have lived this exact moment before.',
        answerText: 'deja vu',
      },
      {
        id: 'word-gen-serendipity',
        category: 'Word play',
        clue: 'Stumbling onto something wonderful when you were not even looking for it.',
        answerText: 'serendipity',
      },
    ],
  };

  const wordCluePresets = wordClueByTheme[theme];

  const langPoll: SmartPollPreset = lang
    ? {
        label: `${lang} pace`,
        question: `How fast should we speak ${lang} right now?`,
        optionA: 'Natural & fast',
        optionB: 'Slow & clear',
      }
    : {
        label: 'Speaking vibe',
        question: 'Which vibe should we lean into?',
        optionA: 'Casual everyday talk',
        optionB: 'Clear & steady',
      };

  const pollPresets: readonly SmartPollPreset[] = [
    langPoll,
    {
      label: 'Feedback timing',
      question: 'When someone helps with phrasing, how do you prefer it?',
      optionA: 'Right in chat',
      optionB: 'Wait till I finish',
    },
    {
      label: 'Subtitles',
      question: lang
        ? `Watching a movie in ${lang}:`
        : 'Watching shows in your target language:',
      optionA: 'Target subtitles on',
      optionB: 'No subtitles',
    },
    {
      label: 'Next round',
      question: 'What should we do next?',
      optionA: 'Quick stories',
      optionB: 'Natural phrases',
    },
  ];

  const twoTruthsTemplates: readonly SmartTruthsTemplate[] = [
    {
      label: 'Spot the grammar slip',
      category: 'language',
      statements: [
        'Could you run that last line by me one more time?',
        'Give me a second to put my thoughts together.',
        'I am very agree with your take on street food.',
      ],
      oddIndex: 2,
      explanation: '“Agree” acts as a verb here — say “I totally agree” instead of “I am agree”.',
    },
    {
      label: 'Preposition trap',
      category: 'language',
      statements: [
        'We debated the weekend plan for twenty minutes.',
        'He explained me the joke right after the call.',
        'I am looking forward to hearing your story next.',
      ],
      oddIndex: 1,
      explanation: '“Explain” pairs with “to”: say “He explained the joke to me”.',
    },
    {
      label: 'Natural vs stiff',
      category: 'language',
      statements: [
        'It totally slipped my mind until you brought it up.',
        'Let’s wrap up after one quick lightning round.',
        'My phone alarm made a mistake and did not ring.',
      ],
      oddIndex: 2,
      explanation:
        'Devices don’t “make mistakes” — in everyday speech say “My alarm didn’t go off”.',
    },
    {
      label: 'Speaker confessions',
      category: 'facts',
      statements: [
        lang
          ? `I listen to ${lang} podcasts while doing dishes`
          : 'I practice speaking aloud while cooking dinner',
        'I once ordered a mystery dish by pointing blindly at the menu',
        'I have never accidentally replied “you too” to a waiter',
      ],
      oddIndex: 2,
      explanation: 'Everyone slips up with “you too” at least once!',
    },
    {
      label: 'Travel bluff',
      category: 'facts',
      statements: [
        'I have sprinted across a terminal to catch a boarding gate',
        'I always finish packing two full days before a flight',
        'I save local café spots on a map before picking a hotel',
      ],
      oddIndex: 1,
      explanation: 'Packing two whole days early? Most of us are still zipping bags at midnight.',
    },
  ];

  const inviteNotes: readonly string[] = [
    lang
      ? `Great point in chat — want to say it in ${lang}?`
      : 'Great point in chat — want to hop on mic?',
    'Grab the 30-second mic and chime in!',
    'Up for a quick 30-second take?',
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
    badge: 'Poll',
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
    contextLabel: focusPhrase || (lang ? `${lang} room` : 'Room games'),
    recommendedTab,
    recommendedMode,
    recommendedDurationMinutes,
    hotSeatPrompts,
    finishSentenceStems,
    storyTwistStarters: STORY_TWIST_STARTERS,
    quizPresets,
    wordCluePresets,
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
