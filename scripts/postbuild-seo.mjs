import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const browserOutDir = resolve(repoRoot, 'dist/app/browser');
const indexHtmlPath = resolve(browserOutDir, 'index.html');
const notFoundPath = resolve(browserOutDir, '404.html');

// Angular emits the CSR shell as index.csr.html, but the exact name is a
// builder detail that can change between versions/configurations. Discover
// it instead of hard-coding, and never fail the deploy if there is no CSR
// shell (e.g. a fully prerendered build): vercel.json already sends
// X-Robots-Tag: noindex for the private routes this shell serves.
function findCsrHtmlPath() {
  const preferred = resolve(browserOutDir, 'index.csr.html');
  if (existsSync(preferred)) return preferred;
  if (!existsSync(browserOutDir)) return null;
  const candidates = readdirSync(browserOutDir)
    .filter((name) => /\.csr\.html$/i.test(name))
    .sort();
  return candidates.length > 0 ? resolve(browserOutDir, candidates[0]) : null;
}

const csrHtmlPath = findCsrHtmlPath();

if (!existsSync(indexHtmlPath)) {
  console.warn('Warning: dist/app/browser/index.html not found after ng build; skipping postbuild SEO.');
  process.exit(0);
}

const prerenderedIndex = readFileSync(indexHtmlPath, 'utf8');
const csrHtml = csrHtmlPath ? readFileSync(csrHtmlPath, 'utf8') : prerenderedIndex;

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

// The CSR shell is only served for private, auth-guarded routes (see
// vercel.json rewrites). It inherits index.html's indexable meta, so rewrite
// it to noindex and drop the home canonical/og:url/JSON-LD — crawlers that
// do not run JS must not see /rooms as an indexable copy of the home page.
//
// Match tags tolerantly: the Angular builder may minify the shell (dropping
// the self-closing slash), reorder attributes, or change quoting between
// versions. The previous exact-match regex
// (/<meta name="robots" content="[^"]*"\s*\/>/) failed the whole Vercel
// build when the emitted tag did not match that one shape.
const NOINDEX_META = '<meta name="robots" content="noindex, nofollow" />';

function markNoindex(html) {
  // Existing robots meta, any attribute order/quoting, with or without '/>'.
  const robotsTag = /<meta\b[^>]*\bname\s*=\s*(?:"robots"|'robots'|robots\b)[^>]*>/i;
  if (robotsTag.test(html)) return html.replace(robotsTag, NOINDEX_META);
  // No robots meta at all: insert one right after <head ...>.
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (head) => `${head}\n    ${NOINDEX_META}`);
  }
  return `${NOINDEX_META}\n${html}`;
}

function stripPrivateShellSeo(html) {
  return markNoindex(html)
    .replace(/\s*<link\b[^>]*\brel\s*=\s*(?:"canonical"|'canonical'|canonical\b)[^>]*>/gi, '')
    .replace(/\s*<meta\b[^>]*\bproperty\s*=\s*(?:"og:url"|'og:url'|og:url\b)[^>]*>/gi, '')
    .replace(
      /\s*<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>[\s\S]*?<\/script>/gi,
      '',
    );
}

if (csrHtmlPath) {
  const privateCsrHtml = stripPrivateShellSeo(csrHtml);
  if (!privateCsrHtml.includes(NOINDEX_META)) {
    // Should be unreachable given markNoindex inserts the tag, but a shell we
    // could not mark must not fail the deploy: vercel.json's X-Robots-Tag
    // header still keeps these routes out of the index.
    console.warn(`Warning: could not mark ${csrHtmlPath} as noindex; relying on X-Robots-Tag header.`);
  } else {
    writeFileSync(csrHtmlPath, privateCsrHtml, 'utf8');
    // Angular generated its manifest before this rewrite. Keep installed PWAs
    // from rejecting the updated shell because its SHA-1 no longer matches.
    const manifestPath = resolve(browserOutDir, 'ngsw.json');
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      const key = '/' + csrHtmlPath.slice(browserOutDir.length + 1);
      if (manifest.hashTable?.[key]) {
        manifest.hashTable[key] = createHash('sha1').update(privateCsrHtml).digest('hex');
        writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      }
    }

    console.log(`Marked ${csrHtmlPath} as noindex.`);
  }
} else {
  console.warn('Warning: no CSR shell (*.csr.html) in dist/app/browser; skipping noindex rewrite.');
}

if (!prerenderedIndex.includes('<link rel="canonical"')) {
  console.warn('Warning: prerendered dist/app/browser/index.html is missing a canonical link.');
}
console.log('Generated dist/app/browser/404.html for static 404 responses.');
