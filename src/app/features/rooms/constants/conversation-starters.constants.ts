export interface ConversationStarter {
  readonly language: string;
  readonly topic: string;
}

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
  ],
};

export function conversationStarterFor(language: string, date = new Date(), offset = 0): ConversationStarter {
  const code = STARTERS[language] ? language : 'en';
  const topics = STARTERS[code] ?? STARTERS['en'] ?? [];
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return { language: code, topic: topics[(((day + offset) % topics.length) + topics.length) % topics.length] ?? topics[0] ?? '' };
}
