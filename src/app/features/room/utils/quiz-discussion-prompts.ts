import { classifyCategoryFromLabel, type EngagementCategoryId } from './engagement-categories';

const DISCUSSION_PROMPTS: Readonly<Partial<Record<EngagementCategoryId, readonly string[]>>> = {
  science: [
    'What everyday question would you like science to answer next?',
    'What discovery would change an ordinary day for you?',
  ],
  geography: [
    'Which place would you most like to understand from someone who lives there?',
    'What makes a place feel like home after a short visit?',
  ],
  history: [
    'What would you ask someone who lived through that time?',
    'Which part of this story do you think people remember differently?',
  ],
  tech: [
    'Which technology has made your day easier, and which has made it noisier?',
    'What tool would you miss most if it disappeared tomorrow?',
  ],
  film_tv: [
    'What story changed how you see an ordinary part of life?',
    'Should a good ending comfort you or leave you thinking?',
  ],
  music: [
    'Which song would you use to show someone where you are from?',
    'What song takes you straight back to a particular day?',
  ],
  books_language: [
    'Where have you heard an expression like this in real life?',
    'What word or phrase is hard to translate into your home language?',
  ],
  sports: [
    'What makes a match worth watching when your side is losing?',
    'Is being a fan more about the game or the people you watch it with?',
  ],
  animals: [
    'What animal behavior do you wish people would copy?',
    'Which animal would make the best neighbor?',
  ],
  food: [
    'What meal means more to you than the recipe itself?',
    'Which food from home do visitors usually misunderstand?',
  ],
  daily_life: [
    'What tiny routine makes your day feel more like your own?',
    'Which everyday convenience would be hardest for you to give up?',
  ],
  work_study: [
    'What did you learn outside a classroom that you use every week?',
    'Would you choose work you love or work that leaves you more time?',
  ],
  relationships: [
    'What small act of kindness do you still remember?',
    'When does a friend need advice, and when do they need a listener?',
  ],
  hobbies: [
    'What do you enjoy doing even though you are still a beginner?',
    'Would you rather get good at a hobby or keep being surprised by it?',
  ],
  wellness: [
    'What small routine helps you feel like yourself again?',
    'Is rest something you earn, or something you need either way?',
  ],
};

const GENERAL_DISCUSSION_PROMPTS = [
  'What was your first guess, and what nudged you toward it?',
  'Would this matter in everyday life where you live?',
  'What do you know from experience that a quiz question could never capture?',
  'Did the answer change your mind about anything?',
] as const;

export function getQuizDiscussionPrompt(activityId: string, categoryLabel = ''): string {
  const categoryId = classifyCategoryFromLabel(categoryLabel);
  const prompts = DISCUSSION_PROMPTS[categoryId] ?? GENERAL_DISCUSSION_PROMPTS;
  const hash = Array.from(activityId).reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  return prompts[hash % prompts.length] ?? GENERAL_DISCUSSION_PROMPTS[0];
}
