import { DestroyRef, Directive, ElementRef, inject, input, output } from '@angular/core';

type Point = Pick<PointerEvent, 'clientX' | 'clientY'>;

const slop = 10;
const commitDistance = 56;
const edgeInset = 20;
const interactive = 'a, button, input, textarea, video, audio, [contenteditable], [role="button"]';

interface Swipe {
  readonly start: Point;
  readonly pointerId: number;
  readonly direction: 1 | -1;
  readonly listeners: AbortController;
}

/** Reply is a deliberate inline swipe, not a competing vertical scroll or browser Back gesture. */
@Directive({
  selector: '[appSwipeToReply]',
  host: {
    '[class.swipe-reply]': 'enabled()',
    '(pointerdown)': 'begin($event)',
  },
})
export class SwipeToReply {
  readonly enabled = input(false, { alias: 'appSwipeToReply' });
  readonly swipedReply = output<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private swipe?: Swipe;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  protected begin(event: PointerEvent): void {
    if (this.swipe) {
      if (event.pointerId !== this.swipe.pointerId) this.cancel();
      return;
    }
    const doc = this.host.ownerDocument;
    const win = doc.defaultView;
    const target = event.target;
    if (
      !this.enabled() ||
      !win ||
      event.pointerType !== 'touch' ||
      !event.isPrimary ||
      event.button !== 0 ||
      !(target instanceof Element) ||
      !target.closest('[data-swipe-reply-surface]') ||
      target.closest(interactive) ||
      doc.getSelection()?.isCollapsed === false
    )
      return;
    const width = doc.documentElement.clientWidth || win.innerWidth;
    if (event.clientX <= edgeInset || event.clientX >= width - edgeInset) return;

    const listeners = new AbortController();
    const swipe: Swipe = {
      start: { clientX: event.clientX, clientY: event.clientY },
      pointerId: event.pointerId,
      direction: win.getComputedStyle(this.host).direction === 'rtl' ? -1 : 1,
      listeners,
    };
    this.swipe = swipe;
    const options = { passive: true, signal: listeners.signal };
    win.addEventListener('pointermove', (point) => this.move(point, swipe), options);
    win.addEventListener('pointerup', (point) => this.finish(point, swipe), options);
    win.addEventListener(
      'pointercancel',
      (point) => {
        if (point.pointerId === swipe.pointerId) this.cancel();
      },
      options,
    );
    win.addEventListener(
      'pointerdown',
      (point) => {
        if (point.pointerId !== swipe.pointerId) this.cancel();
      },
      options,
    );
    this.host.addEventListener(
      'touchmove',
      (touch) => {
        if (touch.touches.length !== 1) {
          this.cancel();
          return;
        }
        const point = touch.touches[0];
        // Only claim the recognized horizontal move. Vertical scrolling and pinch remain native.
        if (this.swipe === swipe && point && touch.cancelable && this.distance(swipe, point) > slop)
          touch.preventDefault();
      },
      { passive: false, signal: listeners.signal },
    );
  }

  private distance(swipe: Swipe, point: Point): number {
    const x = (point.clientX - swipe.start.clientX) * swipe.direction;
    return x > Math.abs(point.clientY - swipe.start.clientY) * 1.5 ? x : 0;
  }

  private move(event: PointerEvent, swipe: Swipe): void {
    if (event.pointerId !== swipe.pointerId || this.swipe !== swipe) return;
    if (
      Math.hypot(event.clientX - swipe.start.clientX, event.clientY - swipe.start.clientY) <= slop
    ) {
      this.resetCue();
      return;
    }
    const distance = this.distance(swipe, event);
    if (
      distance <= slop ||
      !this.enabled() ||
      this.host.ownerDocument.getSelection()?.isCollapsed === false
    ) {
      this.cancel();
      return;
    }
    this.host.style.setProperty(
      '--reply-swipe-shift',
      `${Math.min(distance * 0.42, 26) * swipe.direction}px`,
    );
    this.host.style.setProperty(
      '--reply-swipe-progress',
      String(Math.min(distance / commitDistance, 1)),
    );
    this.host.classList.add('reply-swipe-tracking');
    this.host.classList.toggle('reply-swipe-ready', distance >= commitDistance);
  }

  private finish(event: PointerEvent, swipe: Swipe): void {
    if (event.pointerId !== swipe.pointerId || this.swipe !== swipe) return;
    const reply =
      this.enabled() &&
      this.distance(swipe, event) >= commitDistance &&
      this.host.ownerDocument.getSelection()?.isCollapsed !== false;
    this.cancel();
    if (reply) this.swipedReply.emit();
  }

  private cancel(): void {
    this.swipe?.listeners.abort();
    this.swipe = undefined;
    this.resetCue();
  }

  private resetCue(): void {
    this.host.style.removeProperty('--reply-swipe-shift');
    this.host.style.removeProperty('--reply-swipe-progress');
    this.host.classList.remove('reply-swipe-tracking', 'reply-swipe-ready');
  }
}
