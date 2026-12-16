import { gifRenditionSize } from './gif-rendition-size';

describe('gifRenditionSize', () => {
  it('reserves the exact rendition in portrait or landscape', () => {
    expect(gifRenditionSize('wide', 'wide', 400, 100)).toEqual({ width: 400, height: 100 });
    expect(gifRenditionSize('tall', 'tall', 100, 300)).toEqual({ width: 100, height: 300 });
  });

  it('does not make up a ratio for unknown, invalid or different thumbnails', () => {
    for (const result of [
      gifRenditionSize('portrait', 'still', 100, 300),
      gifRenditionSize('a', 'a', 100, undefined),
      gifRenditionSize('a', 'a', 0, 100),
      gifRenditionSize('a', 'a', Infinity, 100),
    ]) {
      expect(result).toEqual({ width: null, height: null });
    }
  });
});
