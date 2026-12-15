import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { klipyLocaleForLanguage, parseKlipyGifResponse, toGifItem } from './klipy-gifs.utils';

test('parses real KLIPY search response with numeric IDs', () => {
  const fixturePath = join(
    process.cwd(),
    'src/app/features/room/data-access/klipy-search-response.fixture.json',
  );
  const payload = JSON.parse(readFileSync(fixturePath, 'utf8')) as unknown;

  const gifs = parseKlipyGifResponse(payload);
  assert.equal(gifs.length, 16);
  assert.deepEqual(gifs[0], {
    id: '1403458351351131',
    providerId: 'thursday-friday-1',
    stillUrl:
      'https://static.klipy.com/ii/d7aec6f6f171607374b2065c836f92f4/b9/df/evc0TaRhYONk4czJ7wXg.jpg',
    previewUrl: 'https://static.klipy.com/ii/d7aec6f6f171607374b2065c836f92f4/b9/df/sP1JAfZR.webp',
    url: 'https://static.klipy.com/ii/d7aec6f6f171607374b2065c836f92f4/b9/df/pc3onXHz.gif',
    title: 'Thursday is Friday Eve Scenic View',
    width: 640,
    height: 480,
  });
});

test('supports string IDs, slug fallback, rendition fallbacks, and deduplication', () => {
  const payload = {
    result: true,
    data: {
      data: [
        {
          id: 'abc-1',
          title: 'Fallback to xs gif + hd gif',
          type: 'gif',
          file: {
            xs: {
              gif: {
                url: 'https://static.klipy.com/xs.gif',
                width: 90,
                height: 90,
              },
            },
            hd: {
              gif: {
                url: 'https://static.klipy.com/hd.gif',
                width: 480,
                height: 480,
              },
            },
          },
        },
        {
          id: 'abc-1',
          title: 'Duplicate ignored',
          file: {
            sm: {
              webp: {
                url: 'https://static.klipy.com/dup.webp',
                width: 220,
                height: 220,
              },
            },
            md: {
              gif: {
                url: 'https://static.klipy.com/dup.gif',
                width: 480,
                height: 480,
              },
            },
          },
        },
        {
          slug: 'only-slug-id',
          title: 'Slug fallback',
          file: {
            sm: {
              gif: {
                url: 'https://static.klipy.com/sm.gif',
                width: 220,
                height: 180,
              },
            },
            md: {
              gif: {
                url: 'https://static.klipy.com/md.gif',
                width: 440,
                height: 360,
              },
            },
          },
        },
        {
          id: 999,
          type: 'ad',
          title: 'Ad item ignored',
          file: {
            sm: {
              webp: {
                url: 'https://static.klipy.com/ad.webp',
                width: 220,
                height: 220,
              },
            },
            md: {
              gif: {
                url: 'https://static.klipy.com/ad.gif',
                width: 480,
                height: 480,
              },
            },
          },
        },
      ],
    },
  };

  const gifs = parseKlipyGifResponse(payload);
  assert.equal(gifs.length, 2);
  assert.equal(gifs[0]?.id, 'abc-1');
  assert.equal(gifs[0]?.previewUrl, 'https://static.klipy.com/xs.gif');
  assert.equal(gifs[0]?.url, 'https://static.klipy.com/hd.gif');
  assert.equal(gifs[1]?.id, 'only-slug-id');
  assert.equal(gifs[1]?.previewUrl, 'https://static.klipy.com/sm.gif');
});

test('rejects invalid items and resolves KLIPY locales cleanly', () => {
  assert.equal(toGifItem(null), null);
  assert.equal(toGifItem({ id: 12, file: {} }), null);
  assert.equal(
    toGifItem({
      id: 12,
      file: { sm: { webp: { url: 'javascript:alert(1)' } } },
    }),
    null,
  );

  assert.equal(klipyLocaleForLanguage('ja'), 'jp');
  assert.equal(klipyLocaleForLanguage('FR'), 'fr');
  assert.equal(klipyLocaleForLanguage('ar'), null);
  assert.equal(klipyLocaleForLanguage(null), null);
});
