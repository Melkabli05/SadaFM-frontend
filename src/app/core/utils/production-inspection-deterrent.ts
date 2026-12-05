import { isDevMode } from '@angular/core';

const developerToolKeys = new Set(['i', 'j', 'c', 'k', 'e']);
const macDeveloperToolKeys = new Set(['i', 'j', 'c']);

export function installProductionInspectionDeterrent(): void {
  if (isDevMode()) return;

  document.addEventListener('contextmenu', preventDefault);
  document.addEventListener('keydown', preventDeveloperToolShortcuts, { capture: true });
}

function preventDefault(event: Event): void {
  event.preventDefault();
}

function preventDeveloperToolShortcuts(event: KeyboardEvent): void {
  const key = event.key.toLowerCase();
  const windowsShortcut = event.ctrlKey && event.shiftKey && developerToolKeys.has(key);
  const macShortcut = event.metaKey && event.altKey && macDeveloperToolKeys.has(key);
  const viewSourceShortcut = (event.ctrlKey || event.metaKey) && key === 'u';

  if (key !== 'f12' && !windowsShortcut && !macShortcut && !viewSourceShortcut) return;

  event.preventDefault();
  event.stopImmediatePropagation();
}
