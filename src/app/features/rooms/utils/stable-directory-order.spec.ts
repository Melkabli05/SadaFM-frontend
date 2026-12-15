import { stableDirectoryOrder } from './stable-directory-order';

describe('stableDirectoryOrder', () => {
  it('keeps existing rooms in place while replacing their visible data with the latest feed', () => {
    const one = { id: 'one', people: 2 };
    const two = { id: 'two', people: 4 };
    const updatedOne = { ...one, people: 3 };
    const three = { id: 'three', people: 1 };
    expect(stableDirectoryOrder([one, two], [three, two, updatedOne])).toEqual([
      updatedOne,
      two,
      three,
    ]);
  });

  it('drops closed/hidden rooms, appends new ones once, and honours a fresh ranking on reset', () => {
    const a = { id: 'a' },
      b = { id: 'b' },
      c = { id: 'c' };
    expect(stableDirectoryOrder([a, b], [c, b, c])).toEqual([b, c]);
    expect(stableDirectoryOrder([], [c, b])).toEqual([c, b]);
  });
});
