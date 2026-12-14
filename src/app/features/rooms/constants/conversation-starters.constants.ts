import { localDayIndex } from '../utils/discovery-banner-policy';

export type StarterCategory =
  | 'everyday' | 'travel' | 'culture' | 'food' | 'technology'
  | 'entertainment' | 'music' | 'education' | 'hobbies' | 'career' | 'friendship';

export interface ConversationStarter {
  readonly language: string;
  readonly topic: string;
  readonly category: StarterCategory;
  readonly categoryLabel: string;
  readonly icon: string;
}

export interface StarterPreferences {
  readonly interests?: readonly string[];
  readonly objectives?: readonly string[];
  readonly proficiency?: string | null;
}

const CATEGORIES: readonly StarterCategory[] = [
  'everyday','travel','everyday','education','food','music','everyday',
  'entertainment','hobbies','everyday','travel','culture','friendship','everyday',
  'technology','technology','career','career','travel','friendship',
];
export const CATEGORY_META: Readonly<Record<StarterCategory,{label:string;icon:string}>> = {
  everyday:{label:'Everyday conversation',icon:'coffee'}, travel:{label:'Travel',icon:'flight'},
  culture:{label:'Culture',icon:'public'}, food:{label:'Food',icon:'restaurant'},
  technology:{label:'Technology',icon:'laptop'}, entertainment:{label:'Entertainment',icon:'movie'},
  music:{label:'Music',icon:'music_note'}, education:{label:'Education',icon:'school'},
  hobbies:{label:'Hobbies',icon:'interests'}, career:{label:'Work',icon:'work'},
  friendship:{label:'Friendship',icon:'group'},
};
const INTEREST_CATEGORY: Readonly<Record<string,StarterCategory>> = {
  TRAVEL:'travel', COOKING:'food', MUSIC:'music', FILM_TV:'entertainment', BOOKS:'entertainment',
  TECHNOLOGY:'technology', SCIENCE:'technology', EDUCATION:'education', HISTORY:'culture',
  RELIGION_CULTURE:'culture', ART:'culture', PHOTOGRAPHY:'hobbies', GAMING:'hobbies',
  SPORT:'hobbies', FOOTBALL:'hobbies', RUNNING:'hobbies', NATURE:'travel',
  CAREER:'career', BUSINESS:'career', FAMILY:'friendship', HEALTH_FITNESS:'hobbies',
  FASHION:'hobbies', COMEDY:'entertainment', NEWS_POLITICS:'culture',
};
const OBJECTIVE_CATEGORY: Readonly<Record<string,StarterCategory>> = {
  TRAVEL:'travel', MOVING_ABROAD:'travel', STUDY_EXAMS:'education', CULTURE_MEDIA:'culture',
  WORK:'career', FAMILY_FRIENDS:'friendship', CONFIDENCE_SPEAKING:'everyday',
  JUST_FOR_FUN:'entertainment',
};
// Abstract prompts held back for beginners.
const ADVANCED_INDEXES = new Set([3,10,11,15,17]);


/** Curated prompts, rotated deterministically by calendar day. */
const STARTERS: Readonly<Record<string, readonly string[]>> = {
  en: [
    'What makes a perfect weekend?',
    "What's a place everyone should visit at least once?",
    'What small thing made you smile this week?',
    'If you could learn any skill overnight, what would it be?',
    "What's the best meal you've ever had?",
    'What song can you listen to on repeat?',
    'What would your ideal day look like?',
    'Which film or book would you recommend to everyone?',
    "What's something new you tried recently?",
    'What is your favourite way to relax?',
    'If you could live anywhere for a year, where would you go?',
    "What's a childhood memory you still think about?",
    'What makes a good friend?',
    'What are you looking forward to this month?',
    'What app do you use every day?',
    'How might AI change the way we work?',
    'What do you enjoy about your work or studies?',
    'Is remote work a good fit for everyone?',
    'How do you get around when you travel?',
    'What do you like doing with your friends?',
  ],
  fr: [
    'À quoi ressemble un week-end parfait ?',
    'Quel lieu faut-il visiter au moins une fois ?',
    "Quelle petite chose t'a fait sourire cette semaine ?",
    'Si tu pouvais apprendre une compétence en une nuit, laquelle ?',
    'Quel est le meilleur repas que tu aies mangé ?',
    'Quelle chanson peux-tu écouter en boucle ?',
    'À quoi ressemblerait ta journée idéale ?',
    'Quel film ou livre recommanderais-tu à tout le monde ?',
    "Qu'as-tu essayé de nouveau récemment ?",
    'Quelle est ta façon préférée de te détendre ?',
    'Si tu pouvais vivre ailleurs un an, où irais-tu ?',
    "Quel souvenir d'enfance te revient souvent ?",
    "Qu'est-ce qui fait un bon ami ?",
    "Qu'attends-tu avec impatience ce mois-ci ?",
    'Quelle appli utilises-tu tous les jours ?',
    'Comment l’IA pourrait-elle changer notre façon de travailler ?',
    'Qu’est-ce qui te plaît dans ton travail ou tes études ?',
    'Le télétravail convient-il à tout le monde ?',
    'Comment te déplaces-tu quand tu voyages ?',
    'Qu’aimes-tu faire avec tes amis ?',
  ],
  es: [
    '¿Cómo es un fin de semana perfecto?',
    '¿Qué lugar debería visitar todo el mundo una vez?',
    '¿Qué pequeña cosa te hizo sonreír esta semana?',
    'Si pudieras aprender una habilidad en una noche, ¿cuál sería?',
    '¿Cuál es la mejor comida que has probado?',
    '¿Qué canción puedes escuchar en bucle?',
    '¿Cómo sería tu día ideal?',
    '¿Qué película o libro recomendarías a todo el mundo?',
    '¿Qué cosa nueva probaste hace poco?',
    '¿Cuál es tu forma favorita de relajarte?',
    'Si pudieras vivir en otro lugar un año, ¿dónde irías?',
    '¿Qué recuerdo de infancia sigues recordando?',
    '¿Qué hace a un buen amigo?',
    '¿Qué esperas con ilusión este mes?',
    '¿Qué aplicación usas todos los días?',
    '¿Cómo podría cambiar la IA nuestra forma de trabajar?',
    '¿Qué te gusta de tu trabajo o de tus estudios?',
    '¿Es el teletrabajo para todo el mundo?',
    '¿Cómo te desplazas cuando viajas?',
    '¿Qué te gusta hacer con tus amigos?',
  ],
  ar: [
    'ما الذي يجعل عطلة نهاية الأسبوع مثالية؟',
    'ما المكان الذي يجب على الجميع زيارته مرة واحدة على الأقل؟',
    'ما الشيء الصغير الذي جعلك تبتسم هذا الأسبوع؟',
    'إذا استطعت تعلم مهارة في ليلة واحدة، فماذا ستختار؟',
    'ما أفضل وجبة تناولتها في حياتك؟',
    'ما الأغنية التي يمكنك سماعها مرارًا؟',
    'كيف يبدو يومك المثالي؟',
    'ما الفيلم أو الكتاب الذي تنصح به الجميع؟',
    'ما الشيء الجديد الذي جرّبته مؤخرًا؟',
    'ما طريقتك المفضلة للاسترخاء؟',
    'إذا استطعت العيش في مكان آخر لمدة عام، أين ستذهب؟',
    'ما ذكرى الطفولة التي ما زلت تتذكرها؟',
    'ما الذي يجعل الصديق صديقًا جيدًا؟',
    'ما الذي تتطلع إليه هذا الشهر؟',
    'ما التطبيق الذي تستخدمه كل يوم؟',
    'كيف يمكن للذكاء الاصطناعي أن يغيّر طريقة عملنا؟',
    'ما الذي يعجبك في عملك أو دراستك؟',
    'هل العمل عن بُعد مناسب للجميع؟',
    'كيف تتنقل عندما تسافر؟',
    'ماذا تحب أن تفعل مع أصدقائك؟',
  ],
};

export function supportsDailyContent(language: string): boolean {
  return Object.hasOwn(STARTERS, language);
}

export function conversationStarterFor(
  language: string, date = new Date(), offset = 0, prefs: StarterPreferences = {},
): ConversationStarter {
  const code = supportsDailyContent(language) ? language : 'en';
  const topics = STARTERS[code] ?? STARTERS['en'] ?? [];
  const preferred = new Set<StarterCategory>([
    ...(prefs.interests ?? []).map((i) => INTEREST_CATEGORY[i]).filter(Boolean),
    ...(prefs.objectives ?? []).map((o) => OBJECTIVE_CATEGORY[o]).filter(Boolean),
  ] as StarterCategory[]);
  const eligible = topics.map((_, i) => i).filter((i) =>
    prefs.proficiency !== 'BEGINNER' || !ADVANCED_INDEXES.has(i));
  const matching = eligible.filter((i) => preferred.has(CATEGORIES[i]!));
  const pool = matching.length ? matching : eligible;
  const day = localDayIndex(date);
  const index = pool[(((day + offset) % pool.length) + pool.length) % pool.length] ?? 0;
  const category = CATEGORIES[index] ?? 'everyday';
  return { language: code, topic: topics[index] ?? '', category,
    categoryLabel: CATEGORY_META[category].label, icon: CATEGORY_META[category].icon };
}

export interface DailyExpression { readonly language: string; readonly phrase: string; readonly meaning: string; }

/** Short, common, verified expressions; meaning in English (current UI default). */
const EXPRESSIONS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  en: [['Long time no see','Used when meeting someone after a long time'],['Sounds good','That works for me'],['Take your time','No need to hurry'],['By the way','Used to add something new'],['No worries',"It's fine"],['Keep it up','Continue doing well'],['See you soon','Goodbye for now']],
  fr: [['Quoi de neuf ?',"What's new?"],['Bon courage','Good luck / stay strong'],["À tout à l'heure",'See you later today'],['Ça marche','That works'],['Petit à petit','Little by little'],['Enchanté','Nice to meet you'],['Bonne continuation','All the best']],
  es: [['¿Qué tal?','How are things?'],['Mucho gusto','Nice to meet you'],['Poco a poco','Little by little'],['¡Ánimo!','Cheer up / you can do it'],['Hasta luego','See you later'],['Claro que sí','Of course'],['Buen provecho','Enjoy your meal']],
  ar: [['مرحبًا','Hello'],['كيف حالك؟','How are you?'],['شكرًا جزيلًا','Thank you very much'],['إلى اللقاء','See you later'],['بالتوفيق','Good luck'],['خطوة بخطوة','Step by step'],['تشرفت بلقائك','Nice to meet you']],
};

export function dailyExpressionFor(language: string, date = new Date()): DailyExpression {
  const code = supportsDailyContent(language) ? language : 'en';
  const items = EXPRESSIONS[code] ?? EXPRESSIONS['en'] ?? [];
  const day = localDayIndex(date);
  const [phrase, meaning] = items[((day % items.length) + items.length) % items.length] ?? ['', ''];
  return { language: code, phrase, meaning };
}

export interface ActivitySuggestion { readonly name: string; readonly headline: string; readonly meta: string; readonly icon: string; }

/** Existing in-room activities only; CTA starts a room, activity is chosen inside. */
export const ACTIVITY_SUGGESTIONS: readonly ActivitySuggestion[] = [
  { name:'Hot Seat', headline:'Put someone in the Hot Seat.', meta:'Take turns answering conversation questions.', icon:'local_fire_department' },
  { name:'Quiz', headline:'Try a quick Quiz.', meta:'Answer together, one question at a time.', icon:'quiz' },
  { name:'Word Clue', headline:'Guess the Word Clue.', meta:'Describe it without saying the word.', icon:'lightbulb' },
  { name:'Two Truths', headline:'Play Two Truths.', meta:'Two true, one false — can they tell?', icon:'fact_check' },
  { name:'Story Chain', headline:'Start a Story Chain.', meta:'Each person adds the next line.', icon:'auto_stories' },
  { name:'Polls', headline:'Run a quick Poll.', meta:'Ask the room and see where people land.', icon:'poll' },
];

export function activitySuggestionFor(date = new Date()): ActivitySuggestion {
  const day = localDayIndex(date);
  return ACTIVITY_SUGGESTIONS[((day % ACTIVITY_SUGGESTIONS.length) + ACTIVITY_SUGGESTIONS.length) % ACTIVITY_SUGGESTIONS.length]!;
}
