import type {
  RoomTheme,
  SmartTruthsTemplate,
} from '../../models/room-engagement-suggestions.model';

export function getTwoTruthsTemplates(
  theme: RoomTheme,
  lang: string,
): readonly SmartTruthsTemplate[] {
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

  return twoTruthsTemplates;
}
