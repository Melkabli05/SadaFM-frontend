import {
  normalizeShuffleKey,
  pickRandomUnseen,
  type ShuffleHistory,
} from './engagement-shuffle.utils';

const EMPTY_HISTORY: ShuffleHistory = { itemKeys: [], groupKeys: [] };

describe('engagement-shuffle.utils', () => {
  it('normalizes equivalent text for shuffle history', () => {
    expect(normalizeShuffleKey('  “Coffee”   & tea  ')).toBe('"coffee" & tea');
  });

  it('returns an empty result when the available items have no usable keys', () => {
    const result = pickRandomUnseen({
      items: [{ label: ' ' }],
      keyOf: ({ label }) => label,
      currentKey: null,
      history: EMPTY_HISTORY,
    });

    expect(result).toEqual({ item: null, history: { itemKeys: [], groupKeys: [] } });
  });

  it('rotates unseen groups and items before starting another cycle', () => {
    const items = [
      { key: 'one', group: 'coffee' },
      { key: 'two', group: 'coffee' },
      { key: 'three', group: 'tea' },
    ];
    const pick = (history: ShuffleHistory, currentKey: string | null) =>
      pickRandomUnseen({
        items,
        keyOf: ({ key }) => key,
        groupOf: ({ group }) => group,
        currentKey,
        history,
        random: () => 0,
      });

    const first = pick(EMPTY_HISTORY, null);
    const second = pick(first.history, first.item?.key ?? null);
    const third = pick(second.history, second.item?.key ?? null);

    expect([first.item?.key, second.item?.key, third.item?.key]).toEqual(['one', 'three', 'two']);
    expect(new Set(third.history.itemKeys).size).toBe(3);
  });

  it('uses a stable first choice when the injected random source is not finite', () => {
    const result = pickRandomUnseen({
      items: ['first', 'second'],
      keyOf: (item) => item,
      currentKey: null,
      history: EMPTY_HISTORY,
      random: () => Number.NaN,
    });

    expect(result.item).toBe('first');
  });
});
