import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, ElementRef, inject } from '@angular/core';
import type { MatBottomSheetConfig } from '@angular/material/bottom-sheet';

export const PEOPLE_PICKER_SHEET = {
  panelClass: 'sada-people-picker-sheet',
  autoFocus: 'dialog',
} as const satisfies MatBottomSheetConfig;

/** Keep the native sheet above keyboards that shrink only the visual viewport. */
export function keepPeoplePickerAboveKeyboard(): void {
  const document = inject(DOCUMENT);
  const viewport = document.defaultView?.visualViewport;
  if (!viewport) return;
  const destroy = inject(DestroyRef);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  afterNextRender(() => {
    const pane = host.closest<HTMLElement>('.sada-people-picker-sheet');
    if (!pane) return;
    const resize = () => {
      if (viewport.scale !== 1) {
        pane.style.removeProperty('--people-picker-visible-height');
        pane.style.removeProperty('--people-picker-keyboard-inset');
        return;
      }
      const bottom = Math.max(
        0,
        Math.round(document.documentElement.clientHeight - viewport.height - viewport.offsetTop),
      );
      pane.style.setProperty('--people-picker-visible-height', `${Math.round(viewport.height)}px`);
      pane.style.setProperty('--people-picker-keyboard-inset', `${bottom}px`);
    };
    resize();
    viewport.addEventListener('resize', resize, { passive: true });
    viewport.addEventListener('scroll', resize, { passive: true });
    destroy.onDestroy(() => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
    });
  });
}
