import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
  type Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  MESSAGE_ACTIONS,
  type MessageActionChoice,
  type MessageActionModel,
} from '../message-actions/message-actions';

export interface AnchoredMessageActionsData {
  readonly anchor: HTMLElement;
  readonly history: HTMLElement;
  readonly mine: boolean;
  readonly model: Signal<MessageActionModel | null>;
  readonly copy: () => void;
}

interface Position {
  readonly x: number;
  readonly y: number;
}

interface Layout {
  readonly reactions: Position;
  readonly actions: Position & { readonly maxHeight: number };
  readonly clip: string;
}

const edge = 8;
const gap = 8;
const clamp = (x: number, min: number, max: number): number =>
  Math.min(Math.max(x, min), Math.max(min, max));

function bubbleCutout(
  viewport: DOMRect,
  box: { left: number; top: number; right: number; bottom: number },
  style: CSSStyleDeclaration,
): string {
  const { left: l, top: t, right: r, bottom: b } = box;
  const max = Math.max(0, Math.min(r - l, b - t) / 2);
  const radius = (value: string) => clamp(Number.parseFloat(value) || 0, 0, max);
  const tl = radius(style.borderTopLeftRadius),
    tr = radius(style.borderTopRightRadius);
  const br = radius(style.borderBottomRightRadius),
    bl = radius(style.borderBottomLeftRadius);
  return `path(evenodd, "M0 0H${viewport.width}V${viewport.height}H0Z M${l + tl} ${t}H${r - tr}Q${r} ${t} ${r} ${t + tr}V${b - br}Q${r} ${b} ${r - br} ${b}H${l + bl}Q${l} ${b} ${l} ${b - bl}V${t + tl}Q${l} ${t} ${l + tl} ${t}Z")`;
}

/** The scrim reveals the real message; the portal never contains a copy of private text. */
@Component({
  selector: 'app-anchored-message-actions',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './anchored-message-actions.html',
  styleUrl: './anchored-message-actions.scss',
})
export class AnchoredMessageActions {
  private readonly ref = inject<DialogRef<MessageActionChoice>>(DialogRef);
  private readonly data = inject<AnchoredMessageActionsData>(DIALOG_DATA);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly reactions = viewChild<ElementRef<HTMLElement>>('reactions');
  private readonly actions = viewChild.required<ElementRef<HTMLElement>>('actions');
  private readonly destroy = inject(DestroyRef);
  private readonly originalScroll = this.data.history.scrollTop;
  protected readonly model = this.data.model;
  protected readonly layout = signal<Layout | null>(null);
  protected readonly labels = MESSAGE_ACTIONS;

  constructor() {
    const { history, anchor } = this.data;
    const win = history.ownerDocument.defaultView;
    if (!win) return;
    let frame = 0;
    let layoutDirty = true;
    const schedule = (reposition = false) => {
      layoutDirty ||= reposition;
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        const recenter = layoutDirty;
        layoutDirty = false;
        this.measure(recenter);
      });
    };
    const resize =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => schedule(true));
    resize?.observe(anchor);
    resize?.observe(history);
    const onScroll = () => schedule();
    const onResize = () => schedule(true);
    history.addEventListener('scroll', onScroll, { passive: true });
    win.addEventListener('resize', onResize);
    win.visualViewport?.addEventListener('resize', onResize);
    win.visualViewport?.addEventListener('scroll', onResize);
    afterRenderEffect(() => {
      if (!this.model() || !anchor.isConnected) this.ref.close();
      else schedule(true);
    });
    this.destroy.onDestroy(() => {
      win.cancelAnimationFrame(frame);
      resize?.disconnect();
      history.removeEventListener('scroll', onScroll);
      win.removeEventListener('resize', onResize);
      win.visualViewport?.removeEventListener('resize', onResize);
      win.visualViewport?.removeEventListener('scroll', onResize);
      history.style.removeProperty('--dm-actions-clearance');
      if (history.isConnected) history.scrollTop = this.originalScroll;
    });
  }

  protected choose(choice: MessageActionChoice): void {
    if (choice.kind === 'copy') this.data.copy(); // Clipboard requires the pointer/keyboard activation.
    this.ref.close(choice);
  }

  protected close(): void {
    this.ref.close();
  }

  private measure(recenter: boolean): void {
    const { anchor, history } = this.data;
    const win = history.ownerDocument.defaultView;
    const actions = this.actions().nativeElement;
    if (!win || !anchor.isConnected || !this.model()) {
      this.ref.close();
      return;
    }

    const visual = win.visualViewport;
    const viewport = this.host.getBoundingClientRect();
    const left = (visual?.offsetLeft ?? 0) - viewport.left + edge;
    const right = left + (visual?.width ?? win.innerWidth) - 2 * edge;
    const top = (visual?.offsetTop ?? 0) - viewport.top + edge;
    const bottom = top + (visual?.height ?? win.innerHeight) - 2 * edge;
    this.host.style.setProperty('--dm-action-width', `${Math.max(0, right - left)}px`);
    const reactions = this.reactions()?.nativeElement;
    const reactionHeight = reactions?.offsetHeight ?? 0;
    const listHeight = Math.min(actions.scrollHeight, Math.max(48, (bottom - top) * 0.39));

    let bubble = anchor.getBoundingClientRect();
    if (recenter) {
      const clip = history.getBoundingClientRect();
      const first = Math.max(
        clip.top + 2 - viewport.top,
        top + reactionHeight + (reactionHeight ? gap : 0),
      );
      const last = Math.min(
        clip.bottom - viewport.top - Math.min(bubble.height, 48),
        bottom -
          listHeight -
          gap -
          Math.min(bubble.height, Math.max(42, bottom - first - listHeight - gap)),
      );
      const before = bubble.top - viewport.top;
      const target = clamp(before, first, last);
      if (Math.abs(target - before) > 1) {
        history.style.setProperty(
          '--dm-actions-clearance',
          `${Math.round(Math.min(500, bottom - top))}px`,
        );
        bubble = anchor.getBoundingClientRect();
        history.scrollTop += bubble.top - viewport.top - target;
        bubble = anchor.getBoundingClientRect();
      }
    }

    const historyBounds = history.getBoundingClientRect();
    const bubbleStyle = win.getComputedStyle(anchor);
    const alignRight = this.data.mine !== (bubbleStyle.direction === 'rtl');
    const bubbleX = (width: number) =>
      clamp((alignRight ? bubble.right - width : bubble.left) - viewport.left, left, right - width);
    const reactionY = clamp(
      bubble.top - viewport.top - gap - reactionHeight,
      top,
      bottom - reactionHeight,
    );
    const actionY = clamp(
      bubble.bottom - viewport.top + gap,
      top + reactionHeight + gap,
      bottom - listHeight,
    );
    const holeLeft = Math.max(0, bubble.left - viewport.left);
    const holeRight = Math.min(viewport.width, bubble.right - viewport.left);
    const holeTop = Math.max(
      reactions ? reactionY + reactionHeight : top,
      bubble.top - viewport.top,
      historyBounds.top - viewport.top,
    );
    const holeBottom = Math.max(
      holeTop,
      Math.min(actionY - 1, bubble.bottom - viewport.top, historyBounds.bottom - viewport.top),
    );

    this.layout.set({
      reactions: { x: bubbleX(reactions?.offsetWidth ?? 0), y: reactionY },
      actions: {
        x: bubbleX(actions.offsetWidth),
        y: actionY,
        maxHeight: Math.max(48, bottom - actionY),
      },
      clip: bubbleCutout(
        viewport,
        {
          left: holeLeft,
          top: holeTop,
          right: holeRight,
          bottom: holeBottom,
        },
        bubbleStyle,
      ),
    });
  }
}
