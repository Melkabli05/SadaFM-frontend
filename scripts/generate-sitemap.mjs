import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_SITE_ORIGIN = 'https://sadafm.com';

function resolveOrigin(raw) {
  if (!raw || typeof raw !== 'string') return DEFAULT_SITE_ORIGIN;
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_SITE_ORIGIN;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to default origin.
  }
  return DEFAULT_SITE_ORIGIN;
}

function escapeXml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const siteOrigin = resolveOrigin(process.env.SITE_URL);

const PUBLIC_INDEXABLE_ROUTES = ['/', '/about', '/privacy'];

const urlEntries = PUBLIC_INDEXABLE_ROUTES.map((routePath) => {
  const loc = escapeXml(`${siteOrigin}${routePath}`);
  // No <lastmod>: file mtimes are checkout/build time, not content-change
  // time, and inaccurate lastmod is worse than none.
  return ['  <url>', `    <loc>${loc}</loc>`, '  </url>'].join('\n');
}).join('\n');

const sitemapXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  urlEntries,
  '</urlset>',
  '',
].join('\n');

const sitemapTarget = resolve(repoRoot, 'public/sitemap.xml');
mkdirSync(dirname(sitemapTarget), { recursive: true });
writeFileSync(sitemapTarget, sitemapXml, 'utf8');

const robotsTarget = resolve(repoRoot, 'public/robots.txt');
const expectedSitemapLine = `Sitemap: ${siteOrigin}/sitemap.xml`;
let robotsContent = '';
try {
  robotsContent = readFileSync(robotsTarget, 'utf8');
} catch {
  robotsContent = 'User-agent: *\nAllow: /\nDisallow: /api/\n';
}

const updatedRobots = robotsContent.match(/^Sitemap:.*$/m)
  ? robotsContent.replace(/^Sitemap:.*$/m, expectedSitemapLine)
  : `${robotsContent.trimEnd()}\n\n${expectedSitemapLine}\n`;
writeFileSync(robotsTarget, updatedRobots, 'utf8');

console.log(`Generated sitemap.xml (${PUBLIC_INDEXABLE_ROUTES.length} URL) for ${siteOrigin}`);
