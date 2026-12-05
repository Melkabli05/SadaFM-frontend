import { isDevMode } from '@angular/core';

const BRAND = '#0756d8';
const ALARM = '#e11d48';

declare global {
  interface Window {
    sada?: { help: () => void; credits: () => void };
  }
}

export function showConsoleBait(preserveBootLogs = false): void {
  if (typeof window === 'undefined' || isDevMode()) return;
  if (!preserveBootLogs) console.clear();

  console.log(
    `%c
 ███████╗ █████╗ ██████╗  █████╗ ███████╗███╗   ███╗
 ██╔════╝██╔══██╗██╔══██╗██╔══██╗██╔════╝████╗ ████║
 ███████╗███████║██║  ██║███████║█████╗  ██╔████╔██║
 ╚════██║██╔══██║██║  ██║██╔══██║██╔══╝  ██║╚██╔╝██║
 ███████║██║  ██║██████╔╝██║  ██║██║     ██║ ╚═╝ ██║
 ╚══════╝╚═╝  ╚═╝╚═════╝ ╚═╝  ╚═╝╚═╝     ╚═╝     ╚═╝`,
    `color:${BRAND}; font-family:monospace; font-size:10px; line-height:1.1;`,
  );

  console.log('%cSTOP', `font-size:64px; font-weight:900; color:${ALARM}; line-height:1;`);
  console.log(
    '%cYou found the source. This is the client—all of it was sent to your browser anyway.',
    'font-size:14px; font-weight:600; color:#111;',
  );
  console.log(
    `%c
 ✅ read the DOM            ✅ inspect your own requests
 ✅ break your own session  ✅ judge our bundle size
 ──────────────────────────────────────────────────
 ❌ another user's data     ❌ treating a pasted JWT as authorization
`,
    'font-family:monospace; font-size:12px; color:#111;',
  );
  console.log(
    '%cBreak something? It was probably already like that. Type %csada.help()%c for the rest.',
    'color:#111;',
    `color:${BRAND}; font-family:monospace; font-weight:700;`,
    'color:#111;',
  );

  window.sada = {
    help: () =>
      console.log(
        '%csada.credits() %c— who to blame',
        `color:${BRAND}; font-family:monospace;`,
        'color:#555;',
      ),
    credits: () =>
      console.log('Built by people who open DevTools on every site they visit too.'),
  };
}
