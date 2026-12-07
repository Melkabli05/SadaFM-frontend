import type { RoomTheme } from '../../models/room-engagement-suggestions.model';

interface HotSeatPromptContext {
  readonly lang: string;
  readonly langSuffix: string;
  readonly focusPhrase: string;
}

type HotSeatPrompt = string | ((context: HotSeatPromptContext) => string);

const hotSeatByTheme: Partial<Record<RoomTheme, readonly HotSeatPrompt[]>> = {
  coffee_food: [
    (context) => `What is your non-negotiable breakfast back home${context.langSuffix}?`,
    'What weird food combo do you swear actually works?',
    (context) => `Order your favorite street snack${context.langSuffix} like you are starving`,
    'Does a meal taste better because of the food or the people at the table?',
    'Which food opinion would you defend even if the whole room disagreed?',
    'What dish would you save if one recipe from home had to survive forever?',
  ],
  travel: [
    (context) => `Tell us about a travel moment that went completely sideways${context.langSuffix}`,
    'Two hours free in a new city before dark — where are you heading first?',
    'What local habit surprised you most the first time you visited somewhere new?',
    'Would you rather know one place deeply or see ten places briefly?',
    'When has getting lost turned into the best part of a trip?',
    'What makes a place feel welcoming when you arrive alone?',
  ],
  culture_slang: [
    (context) =>
      context.lang
        ? `Share one ${context.lang} phrase people actually text friends — not from textbooks`
        : 'Share one phrase people actually say in real life that textbooks skip',
    'What word from your home language is impossible to translate cleanly?',
    'Tell us about a funny word mix-up you heard or said yourself',
    'Can you feel at home in a place before you understand every word?',
    'Which phrase do you use differently from how a textbook would teach it?',
    'When should people follow language rules, and when should they bend them?',
  ],
  career_study: [
    (context) => `Describe what you do or study${context.langSuffix} in plain words — no jargon`,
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
    (context) => `Walk us through your morning${context.langSuffix} — honest version`,
    'What tiny everyday inconvenience annoys you way more than it should?',
    'Surprise free afternoon with zero plans — what are you doing?',
    'What small ritual makes a regular day feel like your own?',
    'Which convenience would be hardest for you to give up for a month?',
    'What ordinary thing do you wish people appreciated more?',
  ],
  general: [
    (context) =>
      context.focusPhrase
        ? `Quick 20-second take on “${context.focusPhrase}”${context.langSuffix}`
        : `How is your week going so far${context.langSuffix}? Give us the 20-second version`,
    'What harmless food opinion will you defend every single time?',
    'Tell us about a small misunderstanding that turned into a good laugh',
    'What belief have you changed your mind about, even a little?',
    'Would you rather be remembered for being right or for being kind?',
    'What question do you wish people asked you more often?',
  ],
};

export function getHotSeatPrompts(
  theme: RoomTheme,
  lang: string,
  focusPhrase: string,
): readonly string[] {
  const langSuffix = lang ? ` in ${lang}` : '';
  const context = { lang, langSuffix, focusPhrase };

  const baseHotSeat = (hotSeatByTheme[theme] ?? hotSeatByTheme.general ?? []).map((prompt) =>
    typeof prompt === 'string' ? prompt : prompt(context),
  );

  const hotSeatPrompts = Array.from(
    new Set([
      ...baseHotSeat,
      `One new phrase you heard or used this week${langSuffix}`,
      `Sell us on something totally ordinary from your day${langSuffix}`,
    ]),
  ).slice(0, 8);

  return hotSeatPrompts;
}
