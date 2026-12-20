import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

const ROOT = resolve(import.meta.dirname, '..');
const BROWSER_DIST = resolve(ROOT, 'dist/app/browser');
const SERVER_ENTRY = resolve(ROOT, 'dist/app/server/server.mjs');
const PORT = 3098;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const EXPECTED_ORIGIN = 'https://sadafm.com';

let serverProc = null;

async function waitForServerReady(url, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${url}/robots.txt`);
      if (res.ok) return;
    } catch {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`SSR server did not become ready within ${timeoutMs}ms`);
}

describe('SadaFM built SEO & SSR contract', () => {
  before(async () => {
    assert.ok(existsSync(SERVER_ENTRY), 'Expected dist/app/server/server.mjs to exist');
    serverProc = spawn('node', [SERVER_ENTRY], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(PORT) },
      stdio: 'pipe',
    });
    await waitForServerReady(BASE_URL);
  });

  after(() => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
  });

  it('serves prerendered HTML for / with complete SEO metadata, canonical, OG tags, and JSON-LD', async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.equal(res.status, 200);
    const html = await res.text();

    assert.match(html, /<html[^>]*\blang="en"/);
    assert.match(html, /<title>SadaFM — Practise a language by talking<\/title>/);
    assert.match(html, /<meta name="robots" content="index, follow"\s*\/?>/);
    assert.match(html, /<meta name="description" content="[^"]{80,160}"\s*\/?>/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${EXPECTED_ORIGIN}/"\\s*/?>`));
    assert.match(html, new RegExp(`<meta property="og:url" content="${EXPECTED_ORIGIN}/"\\s*/?>`));
    assert.match(
      html,
      new RegExp(`<meta property="og:image" content="${EXPECTED_ORIGIN}/og-image-v3\\.png"\\s*/?>`),
    );
    assert.match(html, /<meta name="twitter:card" content="summary_large_image"\s*\/?>/);

    const h1Matches = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) ?? [];
    assert.equal(h1Matches.length, 1);
    assert.match(h1Matches[0], /Learn a language[\s\S]*by talking\./);

    const ldMatch = html.match(
      /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
    );
    assert.ok(ldMatch && ldMatch[1], 'Expected JSON-LD script on /');
    const parsedLd = JSON.parse(ldMatch[1]);
    assert.equal(parsedLd['@context'], 'https://schema.org');
    assert.ok(Array.isArray(parsedLd['@graph']));
    const types = parsedLd['@graph'].map((node) => node['@type']);
    assert.deepEqual(types, ['Organization', 'WebSite', 'WebApplication']);
  });

  it('serves prerendered /about with canonical and FAQPage JSON-LD matching the visible FAQ', async () => {
    const res = await fetch(`${BASE_URL}/about`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, new RegExp(`<link rel="canonical" href="${EXPECTED_ORIGIN}/about"\\s*/?>`));
    const ldMatch = html.match(
      /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
    );
    assert.ok(ldMatch && ldMatch[1], 'Expected JSON-LD script on /about');
    const parsedLd = JSON.parse(ldMatch[1]);
    const faq = parsedLd['@graph'].find((node) => node['@type'] === 'FAQPage');
    assert.ok(faq, 'Expected FAQPage node on /about');
    assert.deepEqual(
      faq.mainEntity.map((q) => q.name),
      ['Is SadaFM free?', 'Do I need a camera?', 'What level do I need?', 'Do I need an account?'],
    );
  });

  it('keeps canonical clean on query-string variants of /', async () => {
    const res = await fetch(`${BASE_URL}/?next=/rooms&utm_source=check`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, new RegExp(`<link rel="canonical" href="${EXPECTED_ORIGIN}/"\\s*/?>`));
  });

  it('serves private routes as Client shell with noindex header + meta and zero user data', async () => {
    for (const path of [
      '/rooms',
      '/room',
      '/room/123',
      '/people',
      '/profile',
      '/profile/edit',
      '/profile/account',
    ]) {
      const res = await fetch(`${BASE_URL}${path}`, { redirect: 'manual' });
      assert.equal(res.status, 200, `Expected 200 CSR shell on ${path}`);
      assert.match(res.headers.get('x-robots-tag') ?? '', /noindex,\s*nofollow/);
      assert.match(res.headers.get('cache-control') ?? '', /no-store/);
      const html = await res.text();
      assert.match(html, /<meta name="robots" content="noindex, nofollow"\s*\/?>/);
      assert.doesNotMatch(html, /<link rel="canonical"/);
      assert.doesNotMatch(html, /application\/ld\+json/);
    }
  });

  it('returns real HTTP 404 with noindex and a link back home for unknown URLs', async () => {
    const res = await fetch(`${BASE_URL}/unknown-seo-probe-path`, { redirect: 'manual' });
    assert.equal(res.status, 404);
    assert.match(res.headers.get('x-robots-tag') ?? '', /noindex,\s*nofollow/);
    const html = await res.text();
    assert.match(html, /<title>Page not found · SadaFM<\/title>/);
    assert.match(html, /<meta name="robots" content="noindex, nofollow"\s*\/?>/);
    assert.match(html, /We couldn't find/);
    assert.match(html, /href="\/"/);
    assert.doesNotMatch(html, /<link rel="canonical"/);
    assert.doesNotMatch(html, /application\/ld\+json/);
  });

  it('serves valid robots.txt, sitemap.xml, og-image-v3.png, and static 404.html', async () => {
    const robotsRes = await fetch(`${BASE_URL}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.match(robotsTxt, /Allow: \//);
    assert.match(robotsTxt, /Disallow: \/api\//);
    assert.doesNotMatch(robotsTxt, /Disallow: \/rooms/);
    assert.match(robotsTxt, new RegExp(`Sitemap: ${EXPECTED_ORIGIN}/sitemap\\.xml`));

    const sitemapRes = await fetch(`${BASE_URL}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.match(sitemapXml, new RegExp(`<loc>${EXPECTED_ORIGIN}/</loc>`));
    assert.doesNotMatch(sitemapXml, /\/rooms|\/people|\/profile|ais-dev/);

    const ogRes = await fetch(`${BASE_URL}/og-image-v3.png`);
    assert.equal(ogRes.status, 200);
    assert.match(ogRes.headers.get('content-type') ?? '', /image\/png/);

    const static404 = readFileSync(resolve(BROWSER_DIST, '404.html'), 'utf8');
    assert.match(static404, /<meta name="robots" content="noindex, nofollow"/);
    assert.match(static404, /Page not found/);
    assert.doesNotMatch(static404, /<link rel="canonical"/);
  });
});
