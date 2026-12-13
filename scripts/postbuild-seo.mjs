import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const browserOutDir = resolve(repoRoot, 'dist/app/browser');
const indexHtmlPath = resolve(browserOutDir, 'index.html');
const csrHtmlPath = resolve(browserOutDir, 'index.csr.html');
const notFoundPath = resolve(browserOutDir, '404.html');

if (!existsSync(indexHtmlPath) || !existsSync(csrHtmlPath)) {
  console.error('Expected dist/app/browser/index.html and index.csr.html after ng build.');
  process.exit(1);
}

const prerenderedIndex = readFileSync(indexHtmlPath, 'utf8');
const csrHtml = readFileSync(csrHtmlPath, 'utf8');

// Extract compiled stylesheet link tags so static Vercel 404.html matches the site's light/dark theme tokens.
const stylesheetLinks = (csrHtml.match(/<link\b[^>]*rel="stylesheet"[^>]*>/gi) ?? []).join('\n    ');

const static404Html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Page not found · SadaFM</title>
    <base href="/" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="description" content="The requested page could not be found on SadaFM." />
    <link rel="icon" type="image/svg+xml" href="/brand/SadaFM-mark.svg" />
    <link rel="icon" type="image/x-icon" href="/favicon.ico" />
    ${stylesheetLinks}
  </head>
  <body>
    <div class="home-shell">
      <header class="home-header">
        <a class="home-brand" href="/" aria-label="SadaFM home">
          <img class="brand-mark" src="/brand/SadaFM-mark.svg" alt="" width="24" height="20" aria-hidden="true" />
          <span class="home-brand-name">SadaFM</span>
        </a>
      </header>
      <main id="main-content" class="home-main">
        <section class="home-hero" aria-labelledby="notFoundHeading">
          <p class="home-status">
            <span>404</span>
            <span class="home-dot" aria-hidden="true">·</span>
            <span class="home-status-count">Page not found</span>
          </p>
          <h1 id="notFoundHeading" class="home-headline">
            <span class="home-title-light">We couldn't find</span>
            <span class="home-title-heavy">that page.</span>
          </h1>
          <p class="home-lead">The link may be mistyped or the page no longer exists on SadaFM.</p>
          <div class="home-actions">
            <a href="/" class="btn-lg-pill home-primary-btn" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;background:var(--primary-btn);color:var(--on-primary-btn);min-height:48px;padding:0 24px;border-radius:9999px;">
              <span>Back to SadaFM home</span>
            </a>
          </div>
        </section>
      </main>
      <footer class="home-footer">
        <div class="home-footer-inner">
          <div class="home-footer-left">
            <span class="home-footer-note">SadaFM · Language speaking practice rooms</span>
          </div>
        </div>
      </footer>
    </div>
  </body>
</html>
`;

writeFileSync(notFoundPath, static404Html, 'utf8');

// index.csr.html is only served for private, auth-guarded routes (see
// vercel.json rewrites). The shell inherits index.html's indexable meta, so
// rewrite it to noindex and drop the home canonical/og:url/JSON-LD — crawlers
// that do not run JS must not see /rooms as an indexable copy of the home page.
const privateCsrHtml = csrHtml
  .replace(
    /<meta name="robots" content="[^"]*"\s*\/>/,
    '<meta name="robots" content="noindex, nofollow" />',
  )
  .replace(/\s*<link rel="canonical"[^>]*\/>/, '')
  .replace(/\s*<meta property="og:url"[^>]*\/>/, '')
  .replace(/\s*<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/, '');
if (!privateCsrHtml.includes('<meta name="robots" content="noindex, nofollow"')) {
  console.error('Failed to mark dist/app/browser/index.csr.html as noindex.');
  process.exit(1);
}
writeFileSync(csrHtmlPath, privateCsrHtml, 'utf8');

if (!prerenderedIndex.includes('<link rel="canonical"')) {
  console.warn('Warning: prerendered dist/app/browser/index.html is missing a canonical link.');
}
console.log('Generated dist/app/browser/404.html for static 404 responses.');
