import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countGamePackItemsByDifficulty,
  groupGamePackItemsByDifficulty,
  HOT_SEAT_PACKS,
  POLL_PACKS,
  selectGamePacks,
  STORY_CHAIN_PACKS,
  suggestGamePackIdForRoom,
  TWO_TRUTHS_PACKS,
  WORD_CLUE_PACKS,
  wordChainItemsFromGamePack,
  type AnyGamePack,
  type GamePackItemBase,
} from './index';

const ALL_COLLECTIONS: readonly {
  readonly name: string;
  readonly packs: readonly AnyGamePack[];
  readonly minPerDifficulty: number;
}[] = [
  { name: 'HOT_SEAT_PACKS', packs: HOT_SEAT_PACKS, minPerDifficulty: 3 },
  { name: 'WORD_CLUE_PACKS', packs: WORD_CLUE_PACKS, minPerDifficulty: 5 },
  { name: 'STORY_CHAIN_PACKS', packs: STORY_CHAIN_PACKS, minPerDifficulty: 3 },
  { name: 'TWO_TRUTHS_PACKS', packs: TWO_TRUTHS_PACKS, minPerDifficulty: 2 },
  { name: 'POLL_PACKS', packs: POLL_PACKS, minPerDifficulty: 2 },
];

test('every game mode provides localized EN/FR/AR packs with balanced easy/medium/hard items', () => {
  for (const collection of ALL_COLLECTIONS) {
    for (const lang of ['en', 'fr', 'ar'] as const) {
      const localized = selectGamePacks(collection.packs, lang);
      assert.equal(localized.length, 4, `${collection.name} should have 4 ${lang} packs`);
      for (const pack of localized) {
        assert.ok(pack.title.trim().length > 0);
        assert.ok(pack.description.trim().length > 0);
        const items: readonly GamePackItemBase[] = pack.items;
        const counts = countGamePackItemsByDifficulty(items);
        assert.ok(
          counts.easy >= collection.minPerDifficulty,
          `${pack.id} easy count (${counts.easy}) < ${collection.minPerDifficulty}`,
        );
        assert.ok(
          counts.medium >= collection.minPerDifficulty,
          `${pack.id} medium count (${counts.medium}) < ${collection.minPerDifficulty}`,
        );
        assert.ok(
          counts.hard >= collection.minPerDifficulty,
          `${pack.id} hard count (${counts.hard}) < ${collection.minPerDifficulty}`,
        );

        const groups = groupGamePackItemsByDifficulty(items, 'all');
        assert.deepEqual(
          groups.map((bucket) => bucket.difficulty),
          ['easy', 'medium', 'hard'],
        );
      }
    }
  }
});

test('story chain packs reflect introspective philosophical openings in EN/FR/AR', () => {
  const enText = selectGamePacks(STORY_CHAIN_PACKS, 'en')
    .flatMap((pack) => pack.items.map((item) => item.stem))
    .join(' ');
  const frText = selectGamePacks(STORY_CHAIN_PACKS, 'fr')
    .flatMap((pack) => pack.items.map((item) => item.stem))
    .join(' ');
  const arText = selectGamePacks(STORY_CHAIN_PACKS, 'ar')
    .flatMap((pack) => pack.items.map((item) => item.stem))
    .join(' ');

  assert.match(enText, /conscience|mirror|forgiveness|stranger/i);
  assert.match(frText, /conscience|miroir|pardon|inconnu/i);
  assert.match(arText, /الضمير|المرآة|الغريب|الحرية/);
});

test('wordChainItemsFromGamePack filters by difficulty and preserves clue + answer fields', () => {
  const arPack = selectGamePacks(WORD_CLUE_PACKS, 'ar')[0]!;
  const hardItems = wordChainItemsFromGamePack(arPack, 'hard');
  assert.ok(hardItems.length >= 5);
  assert.ok(hardItems.every((item) => item.difficulty === 'hard'));
  assert.ok(hardItems.every((item) => item.prompt.length > 0 && item.answerText.length > 0));
});

test('suggestGamePackIdForRoom picks matching themed pack in requested language', () => {
  const frTravelId = suggestGamePackIdForRoom(
    HOT_SEAT_PACKS,
    'fr',
    'Souvenirs de voyage',
    'Aéroport et villes',
    'French',
  );
  assert.ok(frTravelId);
  assert.ok(frTravelId.endsWith('-fr'));
});
