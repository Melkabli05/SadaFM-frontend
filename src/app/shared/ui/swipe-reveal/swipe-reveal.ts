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
export type SwipeRevealSide = 'start' | 'end';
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
  side: SwipeRevealSide | null;
  offset: number;
  origin: number;
  moving: boolean;
}

/** Touch-only reveal. The caller owns the action. */
@Directive({
  selector: '[appSwipeReveal]',
  host: {
    '[class.is-swipe-reveal-open]': 'side() !== null',
    '[class.is-swipe-reveal-start]': 'revealingStart()',
    '[class.is-swipe-reveal-dragging]': 'offset() !== null',
    '[class.is-swipe-reveal-ready]': 'revealReady()',
    '[style.--swipe-reveal-width]': 'swipeRevealWidth() + "px"',
    '[style.--swipe-reveal-start-width]': 'swipeRevealStartWidth() + "px"',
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
  readonly open = input<boolean | SwipeRevealSide | null>(false, {
    alias: 'appSwipeReveal',
  });
  readonly swipeRevealDisabled = input(false);
  readonly swipeRevealWidth = input(REVEAL);
  readonly swipeRevealStartWidth = input(0);
  readonly openChange = output<boolean>();
  readonly sideChange = output<SwipeRevealSide | null>();
  readonly offset = signal<number | null>(null);
  protected readonly side = computed(() => {
    const state = this.open();
    return state === true ? 'end' : state || null;
  });
  protected readonly revealingStart = computed(() => {
    const offset = this.offset();
    return offset === null ? this.side() === 'start' : offset < 0;
  });
  readonly progress = computed(() => {
    const offset = this.offset();
    if (offset === null) return null;
    const width = offset < 0 ? this.swipeRevealStartWidth() : this.swipeRevealWidth();
    return width > 0 ? Math.abs(offset) / width : 0;
  });

  protected readonly revealReady = computed(() => {
    const offset = this.offset();
    return offset !== null && this.releaseSide(offset, this.side()) !== null;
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

    const side = this.side();
    const openOffset =
      side === 'start'
        ? -this.swipeRevealStartWidth()
        : side === 'end'
          ? this.swipeRevealWidth()
          : 0;
    this.gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      direction: view.getComputedStyle(this.element).direction === 'rtl' ? 1 : -1,
      side,
      offset: openOffset,
      origin: openOffset,
      moving: false,
    };
    this.element.ownerDocument.addEventListener('pointerdown', this.watchTouches, true);
    this.element.addEventListener('touchmove', this.claimHorizontalPan, {
      passive: false,
    });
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
      if (!this.canMove(drag, dx)) {
        this.cancel(event);
        return;
      }
      drag.origin = this.visibleOffset(drag.origin);
      drag.moving = true;
      this.element.setPointerCapture?.(event.pointerId);
    }
    drag.offset = Math.max(
      -this.swipeRevealStartWidth(),
      Math.min(this.swipeRevealWidth(), drag.origin + dx),
    );
    this.offset.set(drag.offset);
  }

  finish(event: PointerEvent): void {
    const drag = this.gesture;
    if (!drag || drag.id !== event.pointerId) return;
    this.gesture = undefined;
    this.unwatchTouches();
    if (!drag.moving) return;
    this.ignoreClick = true;
    this.emitSide(this.releaseSide(drag.offset, drag.side));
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
    if (!this.side()) return;
    event.preventDefault();
    event.stopPropagation();
    this.emitSide(null);
  }

  private releaseSide(offset: number, previous: SwipeRevealSide | null): SwipeRevealSide | null {
    const startThreshold = previous === 'start' ? this.swipeRevealStartWidth() - COMMIT : COMMIT;
    const endThreshold = previous === 'end' ? this.swipeRevealWidth() - COMMIT : COMMIT;
    if (offset < 0 && -offset >= startThreshold) return 'start';
    if (offset > 0 && offset >= endThreshold) return 'end';
    return null;
  }

  private emitSide(side: SwipeRevealSide | null): void {
    this.openChange.emit(side !== null);
    this.sideChange.emit(side);
  }

  private canMove(drag: Drag, dx: number): boolean {
    return (
      drag.side !== null || (dx < 0 ? this.swipeRevealStartWidth() : this.swipeRevealWidth()) > 0
    );
  }

  private visibleOffset(fallback: number): number {
    // Sample once when a swipe begins, so catching a settling row doesn't snap it.
    const view = this.element.ownerDocument.defaultView;
    const row = this.element.querySelector('.swipe-reveal-content');
    if (!row || !view?.DOMMatrixReadOnly) return fallback;
    const matrix = view.getComputedStyle(row).transform;
    return matrix.startsWith('matrix')
      ? new view.DOMMatrixReadOnly(matrix).m41 *
          (view.getComputedStyle(this.element).direction === 'rtl' ? 1 : -1)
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
    if (drag.moving || (this.canMove(drag, dx) && Math.abs(dx) >= INTENT && Math.abs(dx) > dy))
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
      this.side() &&
      event.target instanceof Element &&
      event.target.closest('.swipe-reveal-content') &&
      !event.target.closest(OTHER_ACTIONS)
    ) {
      this.close(event);
      event.stopImmediatePropagation();
    }
  };
}
