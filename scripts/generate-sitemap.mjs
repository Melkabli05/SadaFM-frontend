import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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

function resolveLastMod(repoRoot) {
  const trackedFiles = [
    'src/app/features/home/pages/home-page/home-page.html',
    'src/app/features/home/home.routes.ts',
    'src/app/features/public/public.routes.ts',
    'src/app/features/public/pages/about-page/about-page.html',
    'src/app/features/public/pages/privacy-page/privacy-page.html',
    'src/index.html',
  ];
  let latestMs = 0;
  for (const rel of trackedFiles) {
    try {
      const mtimeMs = statSync(resolve(repoRoot, rel)).mtimeMs;
      if (mtimeMs > latestMs) latestMs = mtimeMs;
    } catch {
      // Ignore missing paths.
    }
  }
  const date = latestMs > 0 ? new Date(latestMs) : new Date();
  return date.toISOString().slice(0, 10);
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const siteOrigin = resolveOrigin(process.env.SITE_URL);
const lastMod = resolveLastMod(repoRoot);

const PUBLIC_INDEXABLE_ROUTES = ['/', '/about', '/privacy'];

const urlEntries = PUBLIC_INDEXABLE_ROUTES.map((routePath) => {
  const loc = escapeXml(`${siteOrigin}${routePath}`);
  return [
    '  <url>',
    `    <loc>${loc}</loc>`,
    `    <lastmod>${lastMod}</lastmod>`,
    '  </url>',
  ].join('\n');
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
