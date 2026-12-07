import type {
  RoomTheme,
  SmartWordCluePreset,
} from '../../models/room-engagement-suggestions.model';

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

export function getWordCluePresets(theme: RoomTheme): readonly SmartWordCluePreset[] {
  const wordCluePresets = wordClueByTheme[theme] ?? wordClueByTheme.general!;

  return wordCluePresets;
}
