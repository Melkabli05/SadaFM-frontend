import { isDevMode } from '@angular/core';
import { takeover } from './console-bait';

const developerToolKeys = new Set(['i', 'j', 'c', 'k', 'e']);
const macDeveloperToolKeys = new Set(['i', 'j', 'c']);

interface ProductionInspectionDeterrentOptions {
  readonly preserveBootLogs?: boolean;
}

export function installProductionInspectionDeterrent(
  opts: ProductionInspectionDeterrentOptions = {},
): void {
  if (typeof window === 'undefined' || isDevMode()) return;

  document.addEventListener('contextmenu', preventDefault);
  document.addEventListener('keydown', preventDeveloperToolShortcuts, { capture: true });

  const THRESHOLD = 160;
  let armed = false;

  const isOpen = (): boolean =>
    window.outerWidth - window.innerWidth > THRESHOLD ||
    window.outerHeight - window.innerHeight > THRESHOLD;

  const sync = (): void => {
    const open = isOpen();
    if (open && !armed) takeover(opts.preserveBootLogs ?? false);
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
