import { isDevMode } from '@angular/core';
import { showConsoleBait } from './console-bait';

const developerToolKeys = new Set(['i', 'j', 'c', 'k', 'e']);
const macDeveloperToolKeys = new Set(['i', 'j', 'c']);

interface InspectionDeterrentOptions {
  readonly preserveBootLogs?: boolean;
}

export function installProductionInspectionDeterrent(
  options: InspectionDeterrentOptions = {},
): void {
  if (typeof window === 'undefined' || isDevMode()) return;

  document.addEventListener('contextmenu', preventDefault);
  document.addEventListener('keydown', preventDeveloperToolShortcuts, { capture: true });

  const threshold = 160;
  let armed = false;

  const isDeveloperToolsOpen = (): boolean =>
    window.outerWidth - window.innerWidth > threshold ||
    window.outerHeight - window.innerHeight > threshold;

  const sync = (): void => {
    const open = isDeveloperToolsOpen();
    if (open && !armed) showConsoleBait(options.preserveBootLogs ?? false);
    armed = open;
  };

  sync();
  window.setInterval(sync, 700);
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
