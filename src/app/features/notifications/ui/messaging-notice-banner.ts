import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MessagingAttentionService } from '../data-access/messaging-attention.service';

@Component({
  selector: 'app-messaging-notice-banner',
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" aria-atomic="true" class="sr-only">{{ presentation()?.title }}</div>
    @if (presentation(); as notice) {
      <div
        class="notice"
        [class.is-invite]="notice.invite"
        #card
        (pointerenter)="attention.setInteracting(true)"
        (pointerleave)="attention.setInteracting(card.matches(':focus-within'))"
        (focusin)="attention.setInteracting(true)"
        (focusout)="onFocusOut($event, card)"
      >
        <button
          type="button"
          class="open"
          [attr.aria-label]="notice.title + '. ' + notice.action"
          [attr.aria-disabled]="attention.opening()"
          [attr.aria-busy]="attention.opening()"
          (click)="attention.activate()"
        >
          <span class="cue"
            ><mat-icon aria-hidden="true">{{ notice.icon }}</mat-icon></span
          >
          <span class="copy">
            <strong>{{ notice.title }}</strong>
            <span>{{ attention.opening() ? 'Opening…' : notice.action }}</span>
          </span>
          <mat-icon class="direction" aria-hidden="true">arrow_forward</mat-icon>
        </button>
        <button
          matIconButton
          type="button"
          aria-label="Dismiss chat notice"
          (click)="attention.dismiss()"
        >
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      position: fixed;
      z-index: 41;
      inset-inline-start: var(--inroom-player-inline-start);
      inset-inline-end: var(--inroom-player-inline-end);
      inset-block-end: var(--messaging-notice-offset, var(--inroom-player-block-end));
      max-inline-size: 30rem;
      pointer-events: none;
    }
    :host-context(.room-active),
    :host-context(.chat-focused) {
      inset-block: calc(var(--touch-min) + var(--sp-m) + env(safe-area-inset-top, 0px)) auto;
    }
    .notice {
      --notice-accent: var(--mat-sys-primary-container);
      --notice-ink: var(--mat-sys-on-primary-container);
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--sp-xxs);
      padding: var(--sp-xxs);
      border-radius: var(--shape-xl);
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);
      box-shadow: var(--mat-sys-level2);
      pointer-events: auto;
      animation: notice-enter var(--motion-fast) var(--motion-standard-easing);
    }
    .notice.is-invite {
      --notice-accent: var(--mat-sys-secondary-container);
      --notice-ink: var(--mat-sys-on-secondary-container);
    }
    .notice button {
      min-block-size: var(--touch-min);
      min-inline-size: var(--touch-min);
    }
    .open {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--sp-xs);
      padding: var(--sp-xxs) var(--sp-xs);
      border: 0;
      border-radius: var(--r-l);
      color: inherit;
      background: transparent;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .open:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    @media (hover: hover) and (pointer: fine) {
      .open:hover {
        background: var(--state-hover);
      }
    }
    .open:active {
      background: var(--state-pressed);
    }
    .cue {
      display: grid;
      place-items: center;
      inline-size: 2.25rem;
      block-size: 2.25rem;
      border-radius: var(--r-m);
      background: var(--notice-accent);
      color: var(--notice-ink);
    }
    .cue mat-icon,
    .direction {
      font-size: var(--icon-m);
      inline-size: var(--icon-m);
      block-size: var(--icon-m);
    }
    .direction,
    .copy span {
      color: var(--mat-sys-on-surface-variant);
    }
    :host-context([dir='rtl']) .direction {
      transform: scaleX(-1);
    }
    .copy {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .copy strong,
    .copy span {
      display: block;
    }
    .copy strong {
      font: var(--mat-sys-title-small);
    }
    .copy span {
      font: var(--mat-sys-body-small);
    }
    @keyframes notice-enter {
      from {
        opacity: 0;
        transform: translateY(var(--sp-xxs));
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .notice {
        animation: none;
      }
    }
  `,
})
export class MessagingNoticeBanner {
  protected readonly attention = inject(MessagingAttentionService);
  protected readonly presentation = computed(() => {
    const item = this.attention.banner();
    if (!item) return null;
    if (item.grouped) {
      return { title: 'New chat activity', action: 'View chats', invite: false, icon: 'forum' };
    }
    const invite = item.notice.kind === 'ROOM_INVITE';
    return {
      title: invite
        ? 'Room invitation'
        : item.count > 1
          ? `${item.count} new messages`
          : 'New message',
      action: invite ? 'View in chat' : 'Open chat',
      icon: invite ? 'headphones' : 'chat_bubble_outline',
      invite,
    };
  });

  protected onFocusOut(event: FocusEvent, card: HTMLElement): void {
    this.attention.setInteracting(
      card.contains(event.relatedTarget as Node | null) || card.matches(':hover'),
    );
  }
}
