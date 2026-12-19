import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, ElementRef, inject } from '@angular/core';

/** Dock a native sheet to the visible viewport when a mobile keyboard opens. */
export function keepSheetAboveKeyboard(panelClass: string): void {
  const document = inject(DOCUMENT);
  const viewport = document.defaultView?.visualViewport;
  if (!viewport) return;
  const destroy = inject(DestroyRef);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  afterNextRender(() => {
    const pane = host.closest<HTMLElement>(`.${panelClass}`);
    if (!pane) return;
    const resize = () => {
      if (viewport.scale !== 1) {
        pane.style.removeProperty('--sheet-visible-height');
        pane.style.removeProperty('--sheet-keyboard-inset');
        return;
      }
      const bottom = Math.max(
        0,
        Math.round(document.documentElement.clientHeight - viewport.height - viewport.offsetTop),
      );
      pane.style.setProperty('--sheet-visible-height', `${Math.round(viewport.height)}px`);
      pane.style.setProperty('--sheet-keyboard-inset', `${bottom}px`);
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
