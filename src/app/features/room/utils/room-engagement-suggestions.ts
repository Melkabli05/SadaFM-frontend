import type { EngagementMode } from '../../../shared/models/voice-room.model';
import type { EngagementDifficulty } from '../models/engagement-suggestion.model';
import type { EngagementCategoryId } from './engagement-categories';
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
  | 'books_language'
  | 'film_tv'
  | 'music'
  | 'technology'
  | 'science'
  | 'history'
  | 'sports'
  | 'animals'
  | 'relationships'
  | 'hobbies'
  | 'wellness'
  | 'general';

export type RoomEnergyState = 'quiet_stage' | 'crowded_audience' | 'balanced';

export interface RoomEngagementContext {
  readonly roomTitle?: string;
  readonly roomTopic?: string;
  readonly practiseLang?: string;
  readonly categoryId?: EngagementCategoryId;
  readonly speakerCount?: number;
  readonly listenerCount?: number;
  readonly microMicEnabled?: boolean;
}

export interface SmartPollPreset {
  readonly label: string;
  readonly question: string;
  readonly optionA: string;
  readonly optionB: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartTruthsTemplate {
  readonly label: string;
  readonly category: 'facts' | 'language';
  readonly statements: readonly [string, string, string];
  readonly oddIndex: 0 | 1 | 2;
  readonly explanation?: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartQuizPreset {
  readonly id: string;
  readonly label: string;
  readonly question: string;
  readonly options: readonly [string, string, string, string];
  readonly answerIndex: 0 | 1 | 2 | 3;
  readonly difficulty?: 'easy' | 'medium' | 'hard';
}

export function shuffleQuizOptions<T extends readonly string[]>(
  options: T,
  answerIndex: number,
): { readonly options: readonly string[]; readonly answerIndex: number } {
  const correct = options[answerIndex];
  const indices = options.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]!] = [indices[j]!, indices[i]!];
  }
  const shuffled = indices.map((i) => options[i]!);
  const nextAnswer =
    correct !== undefined ? Math.max(0, shuffled.indexOf(correct)) : Math.max(0, answerIndex);
  return { options: shuffled, answerIndex: nextAnswer };
}

export interface SmartWordCluePreset {
  readonly id: string;
  readonly clue: string;
  readonly answerText: string;
  readonly category: string;
  readonly difficulty?: EngagementDifficulty;
}

export interface SmartAutoPickAction {
  readonly kind: 'QUIZ_CHAIN' | 'HOT_SEAT' | 'POLL' | 'MICRO_MIC' | 'FINISH_SENTENCE';
  readonly iconKind: EngagementMode | 'POLL' | 'MIC';
  readonly label: string;
  readonly reason: string;
  readonly quizCount?: number;
  readonly categoryLabel?: string;
  readonly quizItems?: readonly SmartQuizPreset[];
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly poll?: SmartPollPreset;
}

export interface SmartSparkSuggestion {
  readonly mode: 'HOT_SEAT' | 'FINISH_SENTENCE' | 'POLL' | 'QUIZ_ROUND' | 'MICRO_MIC';
  readonly badge: string;
  readonly preview: string;
  readonly prompt?: string;
  readonly stem?: string;
  readonly durationSeconds?: number;
  readonly quizItems?: readonly SmartQuizPreset[];
  readonly categoryLabel?: string;
  readonly poll?: SmartPollPreset;
}

export interface SmartEngagementSuggestions {
  readonly theme: RoomTheme;
  readonly energyState: RoomEnergyState;
  readonly contextLabel: string;
  readonly recommendedTab: 'warmup' | 'poll';
  readonly recommendedMode: EngagementMode;
  readonly recommendedDurationMinutes: 1 | 2 | 3;
  readonly autoPick: SmartAutoPickAction;
  readonly autoPickDeck: readonly SmartAutoPickAction[];
  readonly hotSeatPrompts: readonly string[];
  readonly finishSentenceStems: readonly string[];
  readonly storyTwistStarters: readonly string[];
  readonly storyContinuations: readonly string[];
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

export const STORY_TWIST_STARTERS: readonly string[] = [
  'Plot twist:',
  'Out of nowhere,',
  'Before I could react,',
  'Turns out,',
];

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
  const langSuffix = lang ? ` in ${lang}` : '';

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

  const hotSeatByTheme: Partial<Record<RoomTheme, readonly string[]>> = {
    coffee_food: [
      `What is your non-negotiable breakfast back home${langSuffix}?`,
      'What weird food combo do you swear actually works?',
      `Order your favorite street snack${langSuffix} like you are starving`,
      'Does a meal taste better because of the food or the people at the table?',
      'Which food opinion would you defend even if the whole room disagreed?',
      'What dish would you save if one recipe from home had to survive forever?',
    ],
    travel: [
      `Tell us about a travel moment that went completely sideways${langSuffix}`,
      'Two hours free in a new city before dark — where are you heading first?',
      'What local habit surprised you most the first time you visited somewhere new?',
      'Would you rather know one place deeply or see ten places briefly?',
      'When has getting lost turned into the best part of a trip?',
      'What makes a place feel welcoming when you arrive alone?',
    ],
    culture_slang: [
      lang
        ? `Share one ${lang} phrase people actually text friends — not from textbooks`
        : 'Share one phrase people actually say in real life that textbooks skip',
      'What word from your home language is impossible to translate cleanly?',
      'Tell us about a funny word mix-up you heard or said yourself',
      'Can you feel at home in a place before you understand every word?',
      'Which phrase do you use differently from how a textbook would teach it?',
      'When should people follow language rules, and when should they bend them?',
    ],
    career_study: [
      `Describe what you do or study${langSuffix} in plain words — no jargon`,
      'What outside-the-classroom habit helped your speaking click?',
      'What small win made your week better?',
      'Would you choose work you love or work that leaves you energy for life?',
      'What did you learn the hard way that no class could have taught you?',
      'Is being busy the same thing as making progress?',
    ],
    books_language: [
      'Which word in English sounds better than it needs to?',
      'Can you feel at home in a place before you understand every word?',
      'What phrase from a book, film, or song has stayed with you?',
      'When should people follow grammar rules, and when should they bend them?',
    ],
    film_tv: [
      'Which story changed how you see an ordinary part of life?',
      'Should a good ending comfort you or leave you thinking?',
      'What show or film do you wish you could watch again with fresh eyes?',
      'Which fictional character would be the worst person to share a flat with?',
    ],
    music: [
      'Which song takes you straight back to a particular day?',
      'Can a song belong to you even if you dislike the artist?',
      'What makes a live version better than the recording—or worse?',
      'What music do you put on when you need to change your mood?',
    ],
    technology: [
      'Which app saves you time, then quietly takes it back?',
      'What piece of technology would you happily give up for a month?',
      'When does convenience start making a decision for you?',
      'Which old tool did people replace before they understood its value?',
    ],
    science: [
      'What everyday thing still feels a little like magic when you think about it?',
      'Would you rather explore the deepest ocean or the farthest planet?',
      'What scientific discovery would most change an ordinary Tuesday?',
      'Should every useful discovery be put to practical use?',
    ],
    history: [
      'Which old custom would make modern life better if we brought it back?',
      'What should a city remember, even when its history is uncomfortable?',
      'Would you rather witness one ordinary day a hundred years ago or one famous event?',
      'Which part of history is usually told from the wrong person’s point of view?',
    ],
    sports: [
      'What makes a match worth watching when your team is losing?',
      'Is being a fan more about the game or the people you watch it with?',
      'Which sport looks easy until you try it yourself?',
      'Would you rather win once or keep playing with a team you love?',
    ],
    animals: [
      'What can an animal do better than people, with no training at all?',
      'Which animal would make the best neighbor, and which the worst?',
      'What animal behavior do you wish people would copy?',
      'Should every animal be treated like a pet, or do some belong at a distance?',
    ],
    relationships: [
      'What small act of kindness do you still remember years later?',
      'Is it easier to make a new friend or keep an old friendship alive?',
      'When is honest advice helpful, and when does someone just need a listener?',
      'What makes a place feel welcoming when you arrive alone?',
    ],
    hobbies: [
      'What do you enjoy doing badly enough that you keep doing it?',
      'Would you rather get good at a hobby or keep being surprised by it?',
      'Which hobby is better with other people, and which needs quiet?',
      'What did you love doing before you started worrying about being good at it?',
    ],
    wellness: [
      'Which piece of popular health advice needs a little more context?',
      'What small routine helps you feel like yourself again?',
      'Is rest something you earn, or something you need whether you earned it or not?',
      'What does a genuinely good day feel like in your body?',
    ],
    daily_life: [
      `Walk us through your morning${langSuffix} — honest version`,
      'What tiny everyday inconvenience annoys you way more than it should?',
      'Surprise free afternoon with zero plans — what are you doing?',
      'What small ritual makes a regular day feel like your own?',
      'Which convenience would be hardest for you to give up for a month?',
      'What ordinary thing do you wish people appreciated more?',
    ],
    general: [
      focusPhrase
        ? `Quick 20-second take on “${focusPhrase}”${langSuffix}`
        : `How is your week going so far${langSuffix}? Give us the 20-second version`,
      'What harmless food opinion will you defend every single time?',
      'Tell us about a small misunderstanding that turned into a good laugh',
      'What belief have you changed your mind about, even a little?',
      'Would you rather be remembered for being right or for being kind?',
      'What question do you wish people asked you more often?',
    ],
  };

  const baseHotSeat = hotSeatByTheme[theme] ?? hotSeatByTheme.general!;
  const hotSeatPrompts = Array.from(
    new Set([
      ...baseHotSeat,
      `One new phrase you heard or used this week${langSuffix}`,
      `Sell us on something totally ordinary from your day${langSuffix}`,
    ]),
  ).slice(0, 8);

  const finishByTheme: Partial<Record<RoomTheme, readonly string[]>> = {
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
    film_tv: [
      'The cinema lights came back up halfway through the movie and someone shouted…',
      'Just before the credits rolled, the main character opened the envelope and found…',
      'The actor forgot their next line, so the person across the table…',
    ],
    music: [
      'The band stopped playing halfway through the chorus, but the crowd kept…',
      'A song from the next room sounded familiar until I realized…',
      'The quietest person at the table knew every word to…',
    ],
    books_language: [
      'In the margin of a secondhand novel, a faded pencil note from an unknown reader warned…',
      'I searched three languages for a word that holds both grief and gratitude, and finally realized…',
      'To tell a flawless lie takes cleverness, my old teacher smiled, whereas telling the naked truth requires…',
    ],
    technology: [
      'My phone suggested a reminder for something I had already forgotten when…',
      'The app said the quickest route was through a place nobody recognized…',
      'We fixed the problem by switching the device off, except it came back…',
    ],
    science: [
      'The experiment worked perfectly until someone asked what would happen if…',
      'We looked up at the night sky and noticed one light moving…',
      'The small plant on the windowsill had changed overnight, and then…',
    ],
    history: [
      'The old photograph looked ordinary until someone noticed the corner where…',
      'We found a handwritten note inside the book, dated the day before…',
      'The guide stopped mid-story and said, “That version leaves out…”',
    ],
    sports: [
      'The match was nearly over when the substitute spotted a gap nobody else…',
      'Our team was losing, but the crowd started singing when…',
      'The referee blew the whistle, then had to explain why…',
    ],
    animals: [
      'The dog kept returning to the same corner of the park, where…',
      'A bird landed beside us and dropped something that looked like…',
      'The cat ignored its expensive new bed and chose…',
    ],
    relationships: [
      'We mistook each other’s pride for coldness for years, only because neither of us dared say…',
      'My friend said “I’m fine” in a way that forced both of us to confront…',
      'I spent an hour rehearsing my prideful silence, yet the second they knocked at my door…',
    ],
    hobbies: [
      'I brought my half-finished project to the table, and everyone immediately…',
      'The beginner’s version looked simple until we tried to…',
      'I went out to take one photo and came home with…',
    ],
    wellness: [
      'I finally took the afternoon off, but the first thing I noticed was…',
      'The walk was meant to clear my head until I heard…',
      'I tried the routine everyone recommended, and the part that helped was…',
    ],
    daily_life: [
      'Standing by the rain-streaked window at dusk, I suddenly realized how long I had been pretending…',
      'If no law could judge me and no memory outside my own mind remained, my conscience would still…',
      'Between a comforting illusion and a sharp truth, my hand hovered over the truth only because…',
    ],
    general: [
      'In the feverish hush past midnight, the person in the mirror asked why freedom feels heaviest when…',
      'Every confession begins as an argument with oneself, yet the instant I spoke mine aloud…',
      'Over two glasses of cooling tea after closing time, we stopped making small talk and admitted…',
    ],
  };

  const finishSentenceStems = finishByTheme[theme] ?? finishByTheme.general!;

  const rawQuizPresets: readonly SmartQuizPreset[] = [
    {
      id: 'local-quiz-idiom-bite',
      label: 'Books & Language',
      difficulty: 'easy',
      question: 'If someone says “That hit the spot!”, what do they mean?',
      options: [
        'They dropped something on the floor',
        'It was exactly what they wanted',
        'They missed the train by seconds',
        'The music was way too loud',
      ],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-cold-feet',
      label: 'Books & Language',
      difficulty: 'easy',
      question: 'Right before going on stage, Maya said she was getting “cold feet.” She felt…',
      options: [
        'Ready to sprint a marathon',
        'Annoyed about the room AC',
        'Suddenly nervous and hesitant',
        'Proud of her new sneakers',
      ],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-spill-beans',
      label: 'Books & Language',
      difficulty: 'easy',
      question: 'When friends tell you to “spill the tea” or “spill the beans,” they want you to…',
      options: [
        'Clean up the kitchen counter',
        'Speak more slowly and formally',
        'End the call early',
        'Share the real story or secret',
      ],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-tone-check',
      label: 'Books & Language',
      difficulty: 'medium',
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
      difficulty: 'easy',
      question: 'Which famous city spans across both Europe and Asia?',
      options: ['Lisbon', 'Istanbul', 'Vienna', 'Cairo'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-geo-japan',
      label: 'Geography',
      difficulty: 'easy',
      question: 'What is the highest mountain in Japan?',
      options: ['Mount Kita', 'Mount Aso', 'Mount Fuji', 'Mount Takao'],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-geo-tokyo-station',
      label: 'Travel & Transit',
      difficulty: 'easy',
      question:
        'Which world rail network is famous for Shinkansen bullet trains linking Tokyo and Kyoto?',
      options: ['Eurostar', 'Amtrak Acela', 'TGV Sud-Est', 'Japan Railways'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-geo-nile',
      label: 'Geography',
      difficulty: 'medium',
      question: 'Which country has the longest coastline in the world?',
      options: ['Canada', 'Indonesia', 'Australia', 'Norway'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-sci-planet',
      label: 'Science & Nature',
      difficulty: 'medium',
      question: 'Which planet in our solar system is known for spinning on its side?',
      options: ['Mercury', 'Uranus', 'Mars', 'Jupiter'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-sci-sound',
      label: 'Science & Nature',
      difficulty: 'medium',
      question: 'Where does sound travel fastest?',
      options: [
        'Through cold air',
        'Through deep space',
        'Through solid steel',
        'Through dry sand',
      ],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-sci-element',
      label: 'Science & Nature',
      difficulty: 'easy',
      question: 'Which gas makes up roughly 78% of the air we breathe on Earth?',
      options: ['Oxygen', 'Carbon dioxide', 'Argon', 'Nitrogen'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-food-coffee',
      label: 'Food & Coffee',
      difficulty: 'easy',
      question:
        'Which Italian word literally translates to “marked” or “stained” for espresso with a dash of milk?',
      options: ['Ristretto', 'Macchiato', 'Lungo', 'Affogato'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-food-saffron',
      label: 'Food & Coffee',
      difficulty: 'medium',
      question: 'Which fragrant red spice comes from the stigmas of a crocus flower?',
      options: ['Paprika', 'Turmeric', 'Saffron', 'Cardamom'],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-food-umami',
      label: 'Food & Coffee',
      difficulty: 'medium',
      question: 'In culinary traditions, what does the Japanese word “umami” describe?',
      options: [
        'Crispness in fried dough',
        'Cooling menthol aroma',
        'Mild sweetness in tea',
        'Savory broth-like depth',
      ],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-film-foley',
      label: 'Film & TV',
      difficulty: 'medium',
      question: 'What do filmmakers call the art of adding everyday sound effects after shooting?',
      options: ['Gaffer', 'Foley', 'Matte', 'Panning'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-film-aspect',
      label: 'Film & TV',
      difficulty: 'easy',
      question: 'In filmmaking, what is a brief surprise appearance by a well-known guest called?',
      options: ['Monologue', 'Voiceover', 'Cameo', 'Table read'],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-film-continuity',
      label: 'Film & TV',
      difficulty: 'medium',
      question: 'Who on a film set checks that props and wardrobe match between camera takes?',
      options: ['Key grip', 'Colorist', 'Location scout', 'Script supervisor'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-music-tempo',
      label: 'Music',
      difficulty: 'easy',
      question: 'In sheet music, what does “allegro” tell musicians to play?',
      options: [
        'Briskly and lively',
        'As slow as possible',
        'Barely a whisper',
        'Completely silent',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-music-acoustic',
      label: 'Music',
      difficulty: 'easy',
      question: 'How many keys does a full-size modern concert piano normally have?',
      options: ['76', '88', '92', '64'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-music-cello',
      label: 'Music',
      difficulty: 'medium',
      question: 'Which instrument sits between a viola and a double bass in an orchestra string section?',
      options: ['Piccolo', 'Harp', 'Cello', 'Oboe'],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-tech-http',
      label: 'Technology',
      difficulty: 'easy',
      question: 'Which status code tells a browser that a web page was found and loaded normally?',
      options: ['301 Moved', '404 Not Found', '503 Unavailable', '200 OK'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-tech-latency',
      label: 'Technology',
      difficulty: 'medium',
      question: 'In audio calls, what does “latency” measure?',
      options: [
        'The delay between speaking and being heard',
        'Maximum speaker loudness',
        'Total battery capacity left',
        'Microphone wire length',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-tech-bit',
      label: 'Technology',
      difficulty: 'easy',
      question: 'How many individual bits make up one standard byte of digital data?',
      options: ['4', '8', '16', '32'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-sports-marathon',
      label: 'Sports',
      difficulty: 'easy',
      question: 'Approximately how long is an official Olympic marathon?',
      options: ['26.2 km', '35.0 km', '42.2 km', '50.0 km'],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-sports-tennis',
      label: 'Sports',
      difficulty: 'easy',
      question: 'In tennis scoring, what word represents a score of zero?',
      options: ['Ace', 'Deuce', 'Let', 'Love'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-sports-relay',
      label: 'Sports',
      difficulty: 'medium',
      question: 'How many runners form a standard track relay team in the 4x100m race?',
      options: ['4', '3', '5', '6'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-animals-octopus',
      label: 'Animals',
      difficulty: 'easy',
      question: 'How many hearts does an octopus have?',
      options: ['One', 'Three', 'Two', 'Five'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-animals-owl',
      label: 'Animals',
      difficulty: 'medium',
      question: 'What is a group of flamingos famously called?',
      options: ['A pride', 'A parliament', 'A flamboyance', 'A pod'],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-animals-cheetah',
      label: 'Animals',
      difficulty: 'easy',
      question: 'Unlike lions or tigers, what vocal sound can cheetahs make like a house cat?',
      options: ['A trumpet call', 'A whale whistle', 'A wolf howl', 'A steady purr'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-history-printing',
      label: 'History',
      difficulty: 'easy',
      question:
        'Which 15th-century invention sparked a rapid spread of printed books across Europe?',
      options: [
        'Movable-type printing press',
        'Steam locomotive',
        'Magnetic compass',
        'Optical telegraph',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-history-compass',
      label: 'History',
      difficulty: 'medium',
      question: 'Which ancient civilization first built the magnetic compass for navigation?',
      options: ['Ancient Greece', 'Han Dynasty China', 'Ancient Rome', 'Viking-era Norway'],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-history-rosetta',
      label: 'History',
      difficulty: 'medium',
      question: 'Why was the Rosetta Stone such a breakthrough for historians?',
      options: [
        'It mapped ancient sea routes',
        'It listed all Greek kings',
        'It carried the same decree in three scripts',
        'It recorded early olympic scores',
      ],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-daily-knackered',
      label: 'Daily Life',
      difficulty: 'easy',
      question: 'If someone says “I’m knackered,” how are they feeling?',
      options: ['A little hungry', 'Excited to go out', 'Unsure what to do', 'Very tired'],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-daily-pop-out',
      label: 'Daily Life',
      difficulty: 'easy',
      question: 'If a friend says “I’m just popping out,” what are they doing?',
      options: ['Leaving briefly', 'Starting a party', 'Taking a long trip', 'Calling for help'],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-daily-sleep-on-it',
      label: 'Daily Life',
      difficulty: 'easy',
      question: 'What does “sleep on it” mean when someone is making a decision?',
      options: [
        'Avoid talking about it',
        'Wait until tomorrow before deciding',
        'Make the choice while tired',
        'Ask someone else to decide',
      ],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-work-circle-back',
      label: 'Work & Study',
      difficulty: 'easy',
      question: 'A coworker says “Let’s circle back tomorrow.” What do they mean?',
      options: [
        'Walk around the office',
        'Cancel the meeting',
        'Discuss it again tomorrow',
        'Send the work back today',
      ],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-work-pick-up',
      label: 'Work & Study',
      difficulty: 'easy',
      question: 'If a student “picks up” a new skill quickly, what happens?',
      options: [
        'They forget it quickly',
        'They teach it to someone else',
        'They choose not to use it',
        'They learn it quickly',
      ],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-work-on-same-page',
      label: 'Work & Study',
      difficulty: 'easy',
      question: 'What does it mean when a team is “on the same page”?',
      options: [
        'They understand the plan in the same way',
        'They are reading the same book',
        'They have finished the project',
        'They have nothing left to discuss',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-relationships-owe-one',
      label: 'People & Relationships',
      difficulty: 'easy',
      question: 'A friend says “I owe you one” after you help them. What do they mean?',
      options: [
        'They need to borrow money',
        'They hope to return the favor',
        'They forgot what you did',
        'They want you to stop helping',
      ],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-relationships-keep-in-touch',
      label: 'People & Relationships',
      difficulty: 'easy',
      question: 'If someone asks you to “keep in touch,” what are they asking?',
      options: [
        'Keep a secret',
        'Hold something for them',
        'Stay in contact',
        'Call them immediately',
      ],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-relationships-take-to',
      label: 'People & Relationships',
      difficulty: 'medium',
      question: 'If you “take to” someone, what does that usually mean?',
      options: [
        'You ask them for directions',
        'You copy their work',
        'You avoid speaking to them',
        'You start liking them',
      ],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-hobbies-take-up',
      label: 'Hobbies & Free Time',
      difficulty: 'easy',
      question: 'If someone takes up pottery, what have they done?',
      options: [
        'Started learning pottery',
        'Stopped making pottery',
        'Bought pottery for someone else',
        'Put pottery away',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-hobbies-get-the-hang',
      label: 'Hobbies & Free Time',
      difficulty: 'easy',
      question: 'When you “get the hang of” a new hobby, what happens?',
      options: [
        'You decide to give it away',
        'You begin to understand how to do it',
        'You make a plan to teach it',
        'You forget where you left your tools',
      ],
      answerIndex: 1,
    },
    {
      id: 'local-quiz-hobbies-lose-track',
      label: 'Hobbies & Free Time',
      difficulty: 'medium',
      question: 'If you lose track of time while painting, what happened?',
      options: [
        'You forgot how to paint',
        'You decided to stop painting',
        'You became so absorbed you stopped noticing the time',
        'You could not find a clock',
      ],
      answerIndex: 2,
    },
    {
      id: 'local-quiz-wellness-take-it-easy',
      label: 'Health & Wellbeing',
      difficulty: 'easy',
      question: 'If someone says “Take it easy today,” what are they suggesting?',
      options: [
        'Finish every task quickly',
        'Try a more difficult workout',
        'Change all your plans',
        'Rest and avoid doing too much',
      ],
      answerIndex: 3,
    },
    {
      id: 'local-quiz-wellness-recharge',
      label: 'Health & Wellbeing',
      difficulty: 'easy',
      question: 'When someone says they need to recharge, what do they need?',
      options: [
        'Time to recover their energy',
        'A new phone charger',
        'A harder challenge',
        'A change of address',
      ],
      answerIndex: 0,
    },
    {
      id: 'local-quiz-wellness-under-weather',
      label: 'Health & Wellbeing',
      difficulty: 'easy',
      question: 'If someone feels “under the weather,” how are they feeling?',
      options: [
        'Very confident',
        'A little unwell',
        'Ready to travel',
        'Annoyed by the forecast',
      ],
      answerIndex: 1,
    },
  ];

  const contextTokens = `${focusPhrase} ${lang}`
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length >= 3);
  const quizScore = (preset: SmartQuizPreset): number => {
    const text = `${preset.label} ${preset.question} ${preset.options.join(' ')}`.toLowerCase();
    let score = 0;
    for (const token of contextTokens) {
      if (text.includes(token)) score += 4;
    }
    if (theme === 'travel' && /geography|travel|transit|japan|istanbul/.test(text)) score += 3;
    if (theme === 'coffee_food' && /coffee|food|espresso|tea/.test(text)) score += 3;
    if (theme === 'culture_slang' && /phrasing|idiom|conversation|tone/.test(text)) score += 3;
    if ((theme === 'film_tv' || theme === 'music') && /film|music/.test(text)) score += 3;
    if (theme === 'career_study' && /technology|science/.test(text)) score += 2;
    return score;
  };
  const quizPresets: readonly SmartQuizPreset[] = [...rawQuizPresets].sort(
    (a, b) => quizScore(b) - quizScore(a),
  );

  const wordClueByTheme: Partial<Record<RoomTheme, readonly SmartWordCluePreset[]>> = {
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
    film_tv: [
      {
        id: 'word-film-cliffhanger',
        category: 'Story',
        clue: 'An ending that cuts off right at the moment of maximum suspense.',
        answerText: 'cliffhanger',
      },
      {
        id: 'word-film-cameo',
        category: 'Film',
        clue: 'A brief surprise appearance by a famous guest in a movie or show.',
        answerText: 'cameo',
      },
      {
        id: 'word-film-montage',
        category: 'Editing',
        clue: 'A series of short shots edited together to show time passing or work getting done.',
        answerText: 'montage',
      },
    ],
    music: [
      {
        id: 'word-music-encore',
        category: 'Live show',
        clue: 'An extra song the crowd cheers for after the main concert ends.',
        answerText: 'encore',
      },
      {
        id: 'word-music-harmony',
        category: 'Sound',
        clue: 'Two or more notes played together so they support the melody.',
        answerText: 'harmony',
      },
      {
        id: 'word-music-rhythm',
        category: 'Beat',
        clue: 'The pattern of beats that makes you tap your foot.',
        answerText: 'rhythm',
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
    books_language: [
      {
        id: 'word-book-subtext',
        category: 'Reading',
        clue: 'The idea or feeling suggested beneath the words someone says.',
        answerText: 'subtext',
      },
      {
        id: 'word-book-nuance',
        category: 'Meaning',
        clue: 'A small difference in meaning, tone, or feeling that is easy to miss.',
        answerText: 'nuance',
      },
      {
        id: 'word-book-turn-of-phrase',
        category: 'Expression',
        clue: 'A distinctive or memorable way of saying something.',
        answerText: 'turn of phrase',
      },
    ],
    technology: [
      {
        id: 'word-tech-glitch',
        category: 'Devices',
        clue: 'A small, unexpected problem in a computer or other piece of technology.',
        answerText: 'glitch',
      },
      {
        id: 'word-tech-workaround',
        category: 'Problem solving',
        clue: 'A practical way to get around a problem when the intended method fails.',
        answerText: 'workaround',
      },
      {
        id: 'word-tech-update',
        category: 'Software',
        clue: 'A newer version that fixes or changes the software you already use.',
        answerText: 'update',
      },
    ],
    science: [
      {
        id: 'word-science-gravity',
        category: 'Physics',
        clue: 'The force that pulls objects toward one another.',
        answerText: 'gravity',
      },
      {
        id: 'word-science-habitat',
        category: 'Nature',
        clue: 'The natural place where a plant or animal lives.',
        answerText: 'habitat',
      },
      {
        id: 'word-science-orbit',
        category: 'Space',
        clue: 'The path one object follows as it moves around another in space.',
        answerText: 'orbit',
      },
    ],
    history: [
      {
        id: 'word-history-artifact',
        category: 'The past',
        clue: 'An object made or used by people in an earlier time.',
        answerText: 'artifact',
      },
      {
        id: 'word-history-heirloom',
        category: 'Family history',
        clue: 'A valued object passed down through a family.',
        answerText: 'heirloom',
      },
      {
        id: 'word-history-archive',
        category: 'Records',
        clue: 'A collection of old documents or records kept for people to consult.',
        answerText: 'archive',
      },
    ],
    sports: [
      {
        id: 'word-sports-comeback',
        category: 'The game',
        clue: 'A return to winning after falling behind.',
        answerText: 'comeback',
      },
      {
        id: 'word-sports-relay',
        category: 'Teamwork',
        clue: 'A race where each team member takes one part and passes something to the next.',
        answerText: 'relay',
      },
      {
        id: 'word-sports-underdog',
        category: 'Competition',
        clue: 'The person or team expected to lose, but still in with a chance.',
        answerText: 'underdog',
      },
    ],
    animals: [
      {
        id: 'word-animals-camouflage',
        category: 'Wildlife',
        clue: 'Colors or patterns that help an animal blend into its surroundings.',
        answerText: 'camouflage',
      },
      {
        id: 'word-animals-nocturnal',
        category: 'Behavior',
        clue: 'Active mostly during the night rather than during the day.',
        answerText: 'nocturnal',
      },
      {
        id: 'word-animals-migration',
        category: 'Movement',
        clue: 'A seasonal journey animals make from one place to another.',
        answerText: 'migration',
      },
    ],
    relationships: [
      {
        id: 'word-relationships-compromise',
        category: 'Getting along',
        clue: 'An agreement where each person gives up part of what they wanted.',
        answerText: 'compromise',
      },
      {
        id: 'word-relationships-boundary',
        category: 'Communication',
        clue: 'A limit you explain so other people know what feels okay to you.',
        answerText: 'boundary',
      },
      {
        id: 'word-relationships-reassure',
        category: 'Support',
        clue: 'To help someone feel less worried by showing them they are not alone.',
        answerText: 'reassure',
      },
    ],
    hobbies: [
      {
        id: 'word-hobbies-tinker',
        category: 'Making things',
        clue: 'To keep making small changes to something until it works the way you want.',
        answerText: 'tinker',
      },
      {
        id: 'word-hobbies-collection',
        category: 'Free time',
        clue: 'A group of things someone has gathered because they enjoy them.',
        answerText: 'collection',
      },
      {
        id: 'word-hobbies-improvise',
        category: 'Creativity',
        clue: 'To make something up as you go instead of following a plan.',
        answerText: 'improvise',
      },
    ],
    wellness: [
      {
        id: 'word-wellness-unwind',
        category: 'Rest',
        clue: 'To relax after a busy or stressful part of the day.',
        answerText: 'unwind',
      },
      {
        id: 'word-wellness-recharge',
        category: 'Energy',
        clue: 'To get your energy back after being tired or worn out.',
        answerText: 'recharge',
      },
      {
        id: 'word-wellness-mindful',
        category: 'Attention',
        clue: 'Paying attention to what is happening right now without rushing past it.',
        answerText: 'mindful',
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

  const wordCluePresets = wordClueByTheme[theme] ?? wordClueByTheme.general!;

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
      question: lang ? `Watching a movie in ${lang}:` : 'Watching shows in your target language:',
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

  const rawTruthsTemplates: readonly SmartTruthsTemplate[] = [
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

  const twoTruthsTemplates: readonly SmartTruthsTemplate[] =
    theme === 'travel'
      ? [
          rawTruthsTemplates[4]!,
          ...rawTruthsTemplates.filter((tpl) => tpl.label !== 'Travel bluff'),
        ]
      : theme === 'coffee_food'
        ? [
            rawTruthsTemplates[3]!,
            ...rawTruthsTemplates.filter((tpl) => tpl.label !== 'Speaker confessions'),
          ]
        : rawTruthsTemplates;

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
    poll: pollPresets[0]!,
  };

  const hotSeatAutoPick: SmartAutoPickAction = {
    kind: 'HOT_SEAT',
    iconKind: 'HOT_SEAT',
    label: 'Start hot seat',
    reason: `${recommendedDurationMinutes}m spotlight · auto-rotates speakers`,
    prompt: hotSeatPrompts[0]!,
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
    stem: finishSentenceStems[0]!,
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

  const autoPick = autoPickDeck[0]!;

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
    energyState === 'crowded_audience' && recommendedTab === 'poll'
      ? (pollSparks[0] ?? hotSeatSparks[0]!)
      : recommendedMode === 'FINISH_SENTENCE'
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

  const byTheme: Partial<Record<RoomTheme, readonly string[]>> = {
    coffee_food: [
      'Everyone at the next table stopped talking and stared at the plate.',
      'The chef peeked out from the kitchen just to see if we liked it.',
      'Plot twist — the stranger beside us quietly paid the whole bill.',
      'Turns out that “mystery sauce” had three kinds of chili inside.',
    ],
    travel: [
      'Before I could react, a helpful local pointed us straight to the secret shortcut.',
      'Out of nowhere, the station announcer switched to cheering the late runners.',
      'Turns out we were standing right outside the oldest café in town.',
      'We burst out laughing when the dog hopped on the train right behind us.',
    ],
    culture_slang: [
      'Everyone froze for one second, then burst out laughing together.',
      'The cashier smiled and taught me how locals actually say it.',
      'Turns out that phrase only gets used in old classic movies!',
      'Before I could fix it, my friend backed me up like it was totally normal.',
    ],
    career_study: [
      'Before anyone panicked, someone muted the wrong mic and saved the mood.',
      'Out of nowhere, the toughest question turned into our best story.',
      'Turns out everybody in the call had the exact same tab open.',
      'Five seconds later, the whole room was taking notes.',
    ],
    film_tv: [
      'Out of nowhere, the entire row started humming the chorus in unison.',
      'The person next to me gasped so loudly we forgot the plot completely.',
      'Turns out the cameo actor was sitting two rows behind us.',
      'Before the credits rolled, nobody wanted to leave their seat.',
    ],
    music: [
      'Out of nowhere, the entire crowd started singing the chorus.',
      'The singer stopped mid-song, and the room carried the melody.',
      'Turns out the quiet person beside me knew every word.',
      'Before the lights came back on, someone started the song again.',
    ],
    daily_life: [
      'Out of nowhere, my neighbor leaned out the window holding a spare set.',
      'What felt like chaos turned into the best walk of the week.',
      'Turns out the shop owner already knew my usual order by heart.',
      'Before I could turn back, it started pouring rain at the exact worst second.',
    ],
    general: [
      'Everyone froze for a second, then burst out laughing together.',
      'Out of nowhere, a total stranger stepped in with the best advice.',
      'Before I could react, the whole room was clapping along.',
      'Turns out that tiny detour became everyone’s favorite memory.',
    ],
  };

  let pool = [...(byTheme[theme] ?? byTheme.general!)];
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
    if (msg.createdAtMs !== undefined && minTimestampMs > 0 && msg.createdAtMs < minTimestampMs - 1_500) {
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
