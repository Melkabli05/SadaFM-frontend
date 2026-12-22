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
  styleUrl: './room-reaction-picker.scss',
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
          matIconButton
          type="button"
          class="msg-react-trigger"
          aria-label="Add a reaction"
          [matMenuTriggerFor]="reactionMenu"
          (menuOpened)="onMenuOpened()"
        >
          <mat-icon class="icon-18" aria-hidden="true">add_reaction</mat-icon>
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
              [attr.role]="variant() === 'comment' ? 'menuitemcheckbox' : null"
              [attr.aria-checked]="variant() === 'comment' ? isEmojiActive(item.emoji) : null"
              [attr.aria-label]="'React with ' + item.label.toLowerCase()"
              [matTooltip]="item.label"
              [matTooltipShowDelay]="400"
              (pointerenter)="setActiveReaction(item.code)"
              (pointerleave)="clearActiveReaction(item.code)"
              (pointerdown)="setActiveReaction(item.code)"
              (focus)="setActiveReaction(item.code)"
              (blur)="clearActiveReaction(item.code)"
              (click)="pickReaction(item)"
            >
              <span class="emoji-menu-content">
                <app-animated-emoji
                  class="emoji-menu-glyph"
                  [code]="item.code"
                  [emoji]="item.emoji"
                  [active]="activeReaction() === item.code"
                  [size]="24"
                />
              </span>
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
