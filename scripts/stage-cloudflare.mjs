import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fromRoot = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const browser = (file) => fromRoot(`dist/app/browser/${file}`);
const privateShell = 'index.csr.html';

for (const file of ['index.html', privateShell, 'about/index.html', 'privacy/index.html', '404.html', 'ngsw.json']) {
  if (!existsSync(browser(file))) throw new Error(`Cloudflare: missing build output ${file}`);
}

const serverRoutes = readFileSync(fromRoot('src/app/app.routes.server.ts'), 'utf8');
const clientPaths = [...serverRoutes.matchAll(/path: '([^']+)',\s*renderMode: RenderMode\.Client/g)]
  .map((match) => '/' + match[1].replace('/**', '/*'));
if (!clientPaths.length) throw new Error('Cloudflare: no client routes found in Angular server routes');

// Match Cloudflare's clean HTML URL. Rewriting to the literal .html file
// yields a 307 to /index.csr under drop-trailing-slash and loses the deep link.
const shellUrl = '/' + privateShell.replace(/\.html$/, '');
const redirects = clientPaths.map((path) => `${path} ${shellUrl} 200`).join('\n');
writeFileSync(browser('_redirects'), redirects + '\n');

const headers = readFileSync(fromRoot('cloudflare/_headers'), 'utf8');
const privateHeaders = clientPaths.map((path) =>
  `${path}\n  Cache-Control: private, no-store\n  X-Robots-Tag: noindex, nofollow`,
).join('\n');
writeFileSync(browser('_headers'), headers + '\n' + privateHeaders + '\n');

if (process.env.SADAFM_CLOUDFLARE_PREVIEW === '1') {
  copyFileSync(fromRoot('cloudflare/preview-robots.txt'), browser('robots.txt'));
}
