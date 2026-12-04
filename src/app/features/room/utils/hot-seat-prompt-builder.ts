import type { RoomEngagementContext, RoomTheme } from './room-engagement-suggestions';
import { detectRoomTheme } from './room-engagement-suggestions';

const HOT_SEAT_SITUATIONS: Readonly<Record<RoomTheme, readonly string[]>> = {
  coffee_food: [
    "Your waiter brings the wrong dish right as you're starving. Do you send it back?",
    'Pineapple on pizza: delicious or a crime?',
    'What food in your city is wildly overrated?',
    'Your friend orders for the whole table without asking. Helpful or chaos?',
  ],
  travel: [
    'Your friend is 40 minutes late to the train. Are you waiting or leaving?',
    'Someone claps when the plane lands. Sweet or embarrassing?',
    'You booked the window seat, then your seatmate asks to swap. What do you say?',
    'One free afternoon in a new city: tourist spot or ask a local?',
  ],
  culture_slang: [
    'A friend uses slang wrong with full confidence. Correct them or let it ride?',
    'Which is harder: starting small talk or ending it politely?',
    'What phrase from your language gets weird when translated literally?',
    'Someone uses slang with your parents. Charming or rude?',
  ],
  career_study: [
    'A meeting could have been an email. Do you say it out loud?',
    'A coworker takes your lunch by mistake. How do you bring it up?',
    'Four-day workweek or finish every day at noon? Pick one.',
    'You forget a name two seconds after meeting someone. How do you recover?',
  ],
  entertainment: [
    'A friend spoils a show by accident. Forgive them or ban spoilers forever?',
    'Rewatch a favorite or try something nobody knows for movie night?',
    'Your favorite show gets a terrible final season. Do you pretend it ended earlier?',
    'Which song gets skipped every time it comes on?',
  ],
  daily_life: [
    'You accidentally tell the cashier “love you.” What do you do next?',
    'A “k” reply or four voice notes in a row: which is worse?',
    'One loud alarm or twelve alarms five minutes apart? Defend your choice.',
    'Someone cuts in line, then smiles at you. Do you say anything?',
  ],
  general: [
    'Pineapple on pizza: delicious or a crime?',
    'A “k” reply or four voice notes in a row: which is worse?',
    'You accidentally tell the cashier “love you.” What do you do next?',
    'People who clap when a plane lands: sweet or embarrassing?',
    'Someone says “we should hang out” for the fourth time. Are you making plans?',
    'What harmless opinion will you defend every single time?',
    'Tell us the most awkward 20 seconds of your week.',
  ],
};

const ROOM_TOPIC_PROMPTS = [
  'What is your honest take on “{topic}”?',
  'What do people get wrong about “{topic}”?',
  'A friend asks about “{topic}”. What would you tell them first?',
  'Would you recommend “{topic}” to a friend? Give us your real answer.',
] as const;

const HOT_SEAT_TWISTS = [
  'No overthinking—first answer that comes to mind.',
  'Give us your honest version, not the polite one.',
  'Make your case in 20 seconds.',
  'Answer like you are sending a voice note to a friend.',
] as const;

const MAX_RECENT_PROMPTS = 12;
const MAX_PROMPT_LENGTH = 200;
const GENERIC_TOPIC_WORDS = new Set([
  'a',
  'about',
  'and',
  'are',
  'casual',
  'chat',
  'chatting',
  'club',
  'conversation',
  'conversations',
  'daily',
  'do',
  'evening',
  'favorite',
  'favourite',
  'for',
  'group',
  'habits',
  'how',
  'in',
  'is',
  "it's",
  'just',
  'language',
  'languages',
  'learn',
  'learning',
  'me',
  'morning',
  'night',
  'open',
  'practice',
  'practise',
  'practicing',
  'practising',
  'quick',
  'room',
  'session',
  'speak',
  'speaking',
  'talk',
  'talking',
  'tell',
  'the',
  'think',
  'tips',
  'what',
  'whats',
  'with',
  "what's",
  'which',
  'would',
  'you',
  'your',
]);

export function buildHotSeatPrompt(
  context: RoomEngagementContext,
  recentPrompts: readonly string[] = [],
  random: () => number = Math.random,
): string {
  const language = normalizeTopic(context.practiseLang);
  const topic =
    normalizeTopic(context.roomTopic, language) || normalizeTopic(context.roomTitle, language);
  const theme = detectRoomTheme(context.roomTitle, context.roomTopic);
  const twists = language
    ? [...HOT_SEAT_TWISTS, `Use one phrase you'd actually say in ${language}.`]
    : HOT_SEAT_TWISTS;
  const basePrompts = [
    ...(topic ? ROOM_TOPIC_PROMPTS.map((prompt) => prompt.replace('{topic}', topic)) : []),
    ...HOT_SEAT_SITUATIONS[theme],
  ];
  const recent = new Set(recentPrompts.slice(-MAX_RECENT_PROMPTS));
  const availablePrompts = basePrompts.flatMap((base) =>
    twists.map((twist) => `${base} ${twist}`.slice(0, MAX_PROMPT_LENGTH)),
  );
  const freshPrompts = availablePrompts.filter((prompt) => !recent.has(prompt));
  const candidates = freshPrompts.length > 0 ? freshPrompts : availablePrompts;
  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));

  return candidates[index] ?? HOT_SEAT_SITUATIONS.general[0]!;
}

function normalizeTopic(value: string | undefined, excludedWord = ''): string {
  const words = value?.match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? [];
  const excluded = excludedWord.toLowerCase();
  const topic = words
    .filter((word) => {
      const normalized = word.toLowerCase();
      return normalized !== excluded && !GENERIC_TOPIC_WORDS.has(normalized);
    })
    .join(' ')
    .trim();
  return topic.length >= 3 ? topic.slice(0, 64) : '';
}
