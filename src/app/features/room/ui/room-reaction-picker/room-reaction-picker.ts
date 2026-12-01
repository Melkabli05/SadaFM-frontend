import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  type BackendReaction,
  REACTION_CATALOG,
  type ReactionPresentation,
} from '../../../../shared/models/voice-room.model';
import { AnimatedEmoji } from '../../../../shared/ui/animated-emoji/animated-emoji';
import {
  preloadNotoReactionAnimations,
  ROOM_REACTION_LAUNCH_MS,
} from '../../../../shared/utils/noto-emoji.utils';
import type { ReactionBurst } from '../../models/live-room.model';
import { handleReactionRowKeydown } from '../../utils/comment-reaction.utils';

@Component({
  selector: 'app-room-reaction-picker',
  imports: [AnimatedEmoji, MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  styles: `
    :host {
      display: contents;
    }

    .ctrl-react-shell {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .ctrl-react-burst {
      position: absolute;
      left: 50%;
      bottom: calc(100% + var(--sp-xs));
      z-index: 12;
      pointer-events: none;
      will-change: transform, opacity;
      animation: teams-react-launch 1.3s cubic-bezier(0.2, 0, 0, 1) forwards;
    }

    .msg-react-trigger-shell {
      position: relative;
      display: inline-flex;
      align-items: center;
    }

    .msg-react-floater {
      position: absolute;
      left: 50%;
      bottom: calc(100% + var(--sp-xxs));
      z-index: 6;
      pointer-events: none;
      will-change: transform, opacity;
      animation: comment-react-float 1.2s cubic-bezier(0.2, 0, 0, 1) forwards;
    }

    @keyframes teams-react-launch {
      0% {
        opacity: 0;
        transform: translate3d(-50%, 6px, 0) scale(0.65);
      }
      18% {
        opacity: 1;
        transform: translate3d(-50%, -8px, 0) scale(1.08);
      }
      58% {
        opacity: 1;
        transform: translate3d(-50%, -34px, 0) scale(1);
      }
      100% {
        opacity: 0;
        transform: translate3d(-50%, -56px, 0) scale(0.88);
      }
    }

    @keyframes comment-react-float {
      0% {
        opacity: 0;
        transform: translate3d(-50%, 4px, 0) scale(0.65);
      }
      20% {
        opacity: 1;
        transform: translate3d(-50%, -6px, 0) scale(1.08);
      }
      58% {
        opacity: 1;
        transform: translate3d(-50%, -24px, 0) scale(1);
      }
      100% {
        opacity: 0;
        transform: translate3d(-50%, -42px, 0) scale(0.88);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .ctrl-react-burst {
        animation: none;
        transform: translate3d(-50%, -8px, 0);
      }

      .msg-react-floater {
        animation: none;
        transform: translate3d(-50%, -6px, 0);
      }
    }
  `,
  template: `
    <span [class]="variant() === 'control' ? 'ctrl-react-shell' : 'msg-react-trigger-shell'">
      @if (variant() === 'control') {
        <button
          matIconButton
          class="ctrl-action-btn"
          type="button"
          id="reactBtn"
          aria-label="Open reaction picker"
          matTooltip="React"
          [matMenuTriggerFor]="reactionMenu"
          (menuOpened)="onMenuOpened()"
        >
          <mat-icon>mood</mat-icon>
        </button>
      } @else {
        <button
          type="button"
          class="msg-inline-action"
          aria-label="Add a reaction"
          [matMenuTriggerFor]="reactionMenu"
          (menuOpened)="onMenuOpened()"
        >
          <mat-icon aria-hidden="true">add_reaction</mat-icon>
        </button>
      }

      @if (burst(); as currentBurst) {
        @for (item of [currentBurst]; track item.id) {
          <span
            [class]="variant() === 'control' ? 'ctrl-react-burst' : 'msg-react-floater'"
            aria-hidden="true"
          >
            <app-animated-emoji
              [code]="item.code"
              [emoji]="item.emoji"
              [active]="true"
              [size]="variant() === 'control' ? 30 : 26"
            />
          </span>
        }
      }
    </span>

    <mat-menu
      #reactionMenu="matMenu"
      class="SadaFM-emoji-menu"
      yPosition="above"
      (closed)="clearActiveReaction()"
    >
      <ng-template matMenuContent>
        <div class="emoji-menu-row" tabindex="-1" (keydown)="onEmojiRowKeydown($event)">
          @for (item of reactionEmojis; track item.code) {
            <button
              mat-menu-item
              disableRipple
              class="emoji-menu-btn"
              type="button"
              [class.is-active]="isEmojiActive(item.emoji)"
              [class.is-hovered]="activeReaction() === item.code"
              [attr.aria-pressed]="variant() === 'comment' ? isEmojiActive(item.emoji) : null"
              [attr.aria-label]="'React with ' + item.label.toLowerCase()"
              (pointerenter)="setActiveReaction(item.code)"
              (pointerleave)="clearActiveReaction(item.code)"
              (pointerdown)="setActiveReaction(item.code)"
              (focus)="setActiveReaction(item.code)"
              (blur)="clearActiveReaction(item.code)"
              (click)="pickReaction(item)"
            >
              <span class="emoji-menu-label" aria-hidden="true">{{ item.label }}</span>
              <app-animated-emoji
                class="emoji-menu-glyph"
                [code]="item.code"
                [emoji]="item.emoji"
                [active]="activeReaction() === item.code"
                [size]="24"
              />
            </button>
          }
        </div>
      </ng-template>
    </mat-menu>
  `,
})
export class RoomReactionPicker {
  private readonly destroyRef = inject(DestroyRef);
  private burstTimer: ReturnType<typeof setTimeout> | null = null;
  private burstSeq = 0;

  readonly variant = input<'control' | 'comment'>('control');
  readonly activeEmojis = input<ReadonlySet<string>>(new Set());

  readonly reactionPicked = output<ReactionPresentation>();

  readonly reactionEmojis = REACTION_CATALOG;
  readonly activeReaction = signal<BackendReaction | null>(null);
  readonly burst = signal<ReactionBurst | null>(null);
  readonly onEmojiRowKeydown = handleReactionRowKeydown;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.burstTimer !== null) {
        clearTimeout(this.burstTimer);
        this.burstTimer = null;
      }
    });
  }

  onMenuOpened(): void {
    preloadNotoReactionAnimations();
  }

  isEmojiActive(emoji: string): boolean {
    return this.activeEmojis().has(emoji);
  }

  setActiveReaction(code: BackendReaction): void {
    this.activeReaction.set(code);
  }

  clearActiveReaction(code?: BackendReaction): void {
    if (code === undefined || this.activeReaction() === code) {
      this.activeReaction.set(null);
    }
  }

  pickReaction(item: ReactionPresentation): void {
    this.activeReaction.set(null);
    this.triggerBurst(item);
    this.reactionPicked.emit(item);
  }

  private triggerBurst(item: ReactionPresentation): void {
    if (this.burstTimer !== null) {
      clearTimeout(this.burstTimer);
    }
    const id = ++this.burstSeq;
    this.burst.set({ id, code: item.code, emoji: item.emoji });
    this.burstTimer = setTimeout(() => {
      this.burstTimer = null;
      if (this.burst()?.id === id) {
        this.burst.set(null);
      }
    }, ROOM_REACTION_LAUNCH_MS);
  }
}
