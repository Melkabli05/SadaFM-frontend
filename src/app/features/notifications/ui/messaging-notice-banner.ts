import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { MessagingAttentionService } from '../data-access/messaging-attention.service';

@Component({
  selector: 'app-messaging-notice-banner',
  imports: [MatButtonModule, MatIconModule, UserAvatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" aria-atomic="true" class="sr-only">{{ attention.announcement() }}</div>
    @if (banner(); as item) {
      <div
        class="notice"
        #card
        (pointerenter)="attention.setInteracting(true)"
        (pointerleave)="attention.setInteracting(card.matches(':focus-within'))"
        (focusin)="attention.setInteracting(true)"
        (focusout)="onFocusOut($event, card)"
      >
        @if (item.preview; as preview) {
          <app-user-avatar
            [avatarUrl]="preview.senderAvatarUrl"
            [name]="preview.senderName"
            aria-hidden="true"
          />
        } @else {
          <mat-icon aria-hidden="true">{{
            item.notice.kind === 'REQUEST' ? 'mail_outline' : 'chat_bubble_outline'
          }}</mat-icon>
        }
        <div class="notice-copy">
          <strong dir="auto">{{ title() }}</strong>
          @if (subtitle(); as text) {
            <span dir="auto">{{ text }}</span>
          }
        </div>
        <button
          matButton
          type="button"
          class="open"
          [attr.aria-disabled]="attention.opening()"
          [attr.aria-busy]="attention.opening()"
          (click)="attention.activate()"
        >
          {{ action() }}
        </button>
        <button
          matIconButton
          type="button"
          aria-label="Dismiss chat notification"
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
      container-type: inline-size;
      pointer-events: none;
    }
    :host-context(.room-active) {
      inset-block: calc(var(--touch-min) + var(--sp-m) + env(safe-area-inset-top, 0px)) auto;
    }
    :host-context(.chat-focused) {
      inset-block: calc(var(--touch-min) + var(--sp-m) + env(safe-area-inset-top, 0px)) auto;
    }
    .notice {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      align-items: center;
      gap: var(--sp-xs);
      padding: var(--sp-xs) var(--sp-s);
      border-radius: var(--shape-xl);
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      box-shadow: var(--mat-sys-level2);
      pointer-events: auto;
      animation: notice-enter var(--motion-fast) var(--motion-standard-easing);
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
    .notice-copy {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .notice-copy strong,
    .notice-copy span {
      display: block;
    }
    .notice-copy span {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }
    .notice button {
      min-block-size: var(--touch-min);
      min-inline-size: var(--touch-min);
      align-content: center;
    }
    .notice .open {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    @container (inline-size <= 24rem) {
      .notice {
        grid-template-columns: auto minmax(0, 1fr) auto;
      }
      .notice-copy {
        grid-column: 2 / -1;
      }
      .notice .open {
        grid-column: 2;
        justify-self: start;
      }
    }
  `,
})
export class MessagingNoticeBanner {
  protected readonly attention = inject(MessagingAttentionService);
  protected readonly banner = this.attention.banner;
  protected readonly title = computed(() => {
    const item = this.banner();
    if (!item) return '';
    if (item.grouped) return 'New chat activity';
    return (
      item.preview?.senderName ||
      (item.notice.kind === 'REQUEST'
        ? 'New message request'
        : item.count > 1
          ? 'New messages'
          : 'New private message')
    );
  });
  protected readonly subtitle = computed(() => {
    const item = this.banner();
    if (!item) return '';
    if (item.count > 1) return `${item.count} new updates`;
    if (!item.preview) return '';
    if (item.notice.kind === 'REQUEST') return 'Message request';
    if (item.notice.mediaType === 'GIF') return 'Sent a GIF';
    if (item.notice.mediaType === 'VOICE') {
      const ms = item.preview.durationMs;
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return 'Sent a voice note';
      const seconds = Math.floor(ms / 1000);
      const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      return `Voice note · ${duration}`;
    }
    return item.preview.text ?? '';
  });
  protected readonly action = computed(() => {
    const item = this.banner();
    return item?.grouped
      ? 'View chats'
      : item?.notice.kind === 'REQUEST'
        ? 'View requests'
        : 'Open chat';
  });

  protected onFocusOut(event: FocusEvent, card: HTMLElement): void {
    this.attention.setInteracting(
      card.contains(event.relatedTarget as Node | null) || card.matches(':hover'),
    );
  }
}
