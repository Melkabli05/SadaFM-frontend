import { isDevMode } from '@angular/core';

export function showConsoleBait(): void {
  if (isDevMode()) return;

  console.info(
    '%c👀 You found the SadaFM backstage!',
    'color: #0756d8; font-size: 16px; font-weight: 700;',
  );
  console.info(
    'Curiosity is welcome. Please keep it kind: inspect only your own data and never access someone else’s account.',
  );
}
