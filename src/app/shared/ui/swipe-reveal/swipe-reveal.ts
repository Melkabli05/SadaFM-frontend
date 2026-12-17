import {
  DestroyRef,
  Directive,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

const REVEAL = 64;
const COMMIT = 36;
const INTENT = 10;
const EDGE = 24;
const OTHER_ACTIONS =
  'a:not([data-swipe-reveal-trigger]), input, textarea, select, [contenteditable], button:not(.notif-row-trigger)';

interface Drag {
  id: number;
  x: number;
  y: number;
  direction: number;
  wasOpen: boolean;
  offset: number;
  origin: number;
  moving: boolean;
}

/** Touch-only reveal. The caller owns the action. */
@Directive({
  selector: '[appSwipeReveal]',
  host: {
    '[class.is-swipe-reveal-open]': 'open()',
    '[class.is-swipe-reveal-dragging]': 'offset() !== null',
    '[style.--swipe-reveal-width]': 'revealWidth + "px"',
    '[style.--swipe-reveal-offset]': 'offset() === null ? null : offset() + "px"',
    '[style.--swipe-reveal-progress]': 'progress()',
    '(pointerdown)': 'start($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'finish($event)',
    '(pointercancel)': 'cancel($event)',
    '(lostpointercapture)': 'lostCapture($event)',
    '(pointerleave)': 'leave($event)',
    '(keydown.escape)': 'close($event)',
  },
})
export class SwipeReveal {
  readonly open = input(false, { alias: 'appSwipeReveal' });
  readonly swipeRevealDisabled = input(false);
  readonly openChange = output<boolean>();
  readonly offset = signal<number | null>(null);
  readonly revealWidth = REVEAL;
  readonly progress = computed(() => {
    const offset = this.offset();
    return offset === null ? null : offset / REVEAL;
  });

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private gesture?: Drag;
  private ignoreClick = false;

  constructor() {
    // Capture before the row's click can open a profile or room after a drag.
    this.element.addEventListener('click', this.onClick, true);
    inject(DestroyRef).onDestroy(() => {
      this.element.removeEventListener('click', this.onClick, true);
      this.unwatchTouches();
    });
  }

  start(event: PointerEvent): void {
    this.ignoreClick = false;
    if (!event.isPrimary) {
      this.cancel();
      return;
    }
    const view = this.element.ownerDocument.defaultView;
    if (
      this.swipeRevealDisabled() ||
      event.pointerType !== 'touch' ||
      !view ||
      event.clientX <= EDGE ||
      event.clientX >= view.innerWidth - EDGE ||
      !(event.target instanceof Element) ||
      event.target.closest(OTHER_ACTIONS)
    )
      return;

    const wasOpen = this.open();
    this.gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      direction: view.getComputedStyle(this.element).direction === 'rtl' ? 1 : -1,
      wasOpen,
      offset: wasOpen ? REVEAL : 0,
      origin: wasOpen ? REVEAL : 0,
      moving: false,
    };
    this.element.ownerDocument.addEventListener('pointerdown', this.watchTouches, true);
    this.element.addEventListener('touchmove', this.claimHorizontalPan, { passive: false });
  }

  move(event: PointerEvent): void {
    const drag = this.gesture;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = (event.clientX - drag.x) * drag.direction;
    const dy = Math.abs(event.clientY - drag.y);
    if (!drag.moving) {
      if (dy >= INTENT && dy >= Math.abs(dx)) {
        this.cancel(event);
        return;
      }
      if (Math.abs(dx) < INTENT || Math.abs(dx) <= dy) return;
      if (dx < 0 && !drag.wasOpen) {
        this.cancel(event);
        return;
      }
      drag.origin = this.visibleOffset(drag.origin);
      drag.moving = true;
      this.element.setPointerCapture?.(event.pointerId);
    }
    drag.offset = Math.max(0, Math.min(REVEAL, drag.origin + dx));
    this.offset.set(drag.offset);
  }

  finish(event: PointerEvent): void {
    const drag = this.gesture;
    if (!drag || drag.id !== event.pointerId) return;
    this.gesture = undefined;
    this.unwatchTouches();
    if (!drag.moving) return;
    this.ignoreClick = true;
    const open = drag.wasOpen ? drag.offset > REVEAL - COMMIT : drag.offset >= COMMIT;
    this.openChange.emit(open);
    this.offset.set(null);
  }

  cancel(event?: PointerEvent): void {
    const drag = this.gesture;
    if (!drag || (event && drag.id !== event.pointerId)) return;
    this.gesture = undefined;
    this.unwatchTouches();
    this.ignoreClick = drag.moving;
    this.offset.set(null);
  }

  lostCapture(event: PointerEvent): void {
    // Implicit capture moves from the original child to the row when a drag starts.
    if (event.target === this.element) this.cancel(event);
  }

  leave(event: PointerEvent): void {
    if (!this.gesture?.moving) this.cancel(event);
  }

  close(event: Event): void {
    if (!this.open()) return;
    event.preventDefault();
    event.stopPropagation();
    this.openChange.emit(false);
  }

  private visibleOffset(fallback: number): number {
    // Sample once when a swipe begins, so catching a settling row doesn't snap it.
    const view = this.element.ownerDocument.defaultView;
    const row = this.element.querySelector('.swipe-reveal-content');
    if (!row || !view?.DOMMatrixReadOnly) return fallback;
    const matrix = view.getComputedStyle(row).transform;
    return matrix.startsWith('matrix')
      ? Math.abs(new view.DOMMatrixReadOnly(matrix).m41)
      : fallback;
  }

  private readonly watchTouches = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' && !event.isPrimary) this.cancel();
  };

  private readonly claimHorizontalPan = (event: TouchEvent): void => {
    const drag = this.gesture;
    const touch = event.touches[0];
    if (!drag || !touch || event.touches.length !== 1 || !event.cancelable) return;
    const dx = (touch.clientX - drag.x) * drag.direction;
    const dy = Math.abs(touch.clientY - drag.y);
    // Claim only deliberate horizontal movement so native pan does not swallow the next tap.
    if (drag.moving || ((drag.wasOpen || dx > 0) && Math.abs(dx) >= INTENT && Math.abs(dx) > dy))
      event.preventDefault();
  };

  private unwatchTouches(): void {
    this.element.removeEventListener('touchmove', this.claimHorizontalPan);
    this.element.ownerDocument.removeEventListener('pointerdown', this.watchTouches, true);
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (event.detail === 0) return; // Keyboard and assistive-technology activation.
    if (this.ignoreClick) {
      this.ignoreClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (
      this.open() &&
      event.target instanceof Element &&
      event.target.closest('.swipe-reveal-content') &&
      !event.target.closest(OTHER_ACTIONS)
    ) {
      this.close(event);
      event.stopImmediatePropagation();
    }
  };
}
