import type { RoomTheme } from '../../models/room-engagement-suggestions.model';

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

export const STORY_TWIST_STARTERS: readonly string[] = [
  'Plot twist:',
  'Out of nowhere,',
  'Before I could react,',
  'Turns out,',
];

export function getFinishSentenceStems(theme: RoomTheme): readonly string[] {
  const finishSentenceStems = finishByTheme[theme] ?? finishByTheme.general!;

  return finishSentenceStems;
}

export const STORY_CONTINUATIONS_BY_THEME: Partial<Record<RoomTheme, readonly string[]>> = {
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
