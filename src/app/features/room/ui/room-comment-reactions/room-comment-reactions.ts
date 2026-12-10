import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { MatRippleModule } from '@angular/material/core';
import type {
  BackendReaction,
  ReactionPresentation,
} from '../../../../shared/models/voice-room.model';
import { AnimatedEmoji } from '../../../../shared/ui/animated-emoji/animated-emoji';
import { REACTION_BURST_DURATION_MS } from '../../../../shared/utils/noto-emoji.utils';
import type { MessageReaction } from '../../models/live-room.model';
import { RoomReactionPicker } from '../room-reaction-picker/room-reaction-picker';

@Component({
  selector: 'app-room-comment-reactions',
  imports: [AnimatedEmoji, MatRippleModule, RoomReactionPicker],
  styleUrl: './room-comment-reactions.scss',
  template: `
    <div class="msg-reactions" role="group" aria-label="Message reactions">
      @for (rx of reactions(); track rx.code) {
        @let chipBursting = isChipBursting(rx.code);
        <span class="reaction-chip-wrap">
          <button
            type="button"
            matRipple
            class="reaction-chip"
            [class.is-active]="rx.active"
            [class.is-hovered]="hoveredChipCode() === rx.code"
            [class.is-bursting]="chipBursting"
            [disabled]="!canSend()"
            [attr.aria-label]="rx.label + ', ' + rx.count + ' reactions'"
            [attr.aria-pressed]="rx.active"
            (pointerenter)="setHoveredChip(rx.code)"
            (pointerleave)="clearHoveredChip(rx.code)"
            (focus)="setHoveredChip(rx.code)"
            (blur)="clearHoveredChip(rx.code)"
            (click)="onToggleChip(rx.code)"
          >
            <app-animated-emoji
              class="reaction-chip-emoji"
              [code]="rx.code"
              [emoji]="rx.emoji"
              [active]="isChipAnimated(rx.code)"
              [size]="18"
            />
            <span class="reaction-chip-count">{{ rx.count }}</span>
          </button>
          @if (chipBursting) {
            <span class="reaction-chip-floater" aria-hidden="true">
              <app-animated-emoji [code]="rx.code" [emoji]="rx.emoji" [active]="true" [size]="24" />
            </span>
          }
        </span>
      }
    </div>

    @if (canSend()) {
      <app-room-reaction-picker
        variant="comment"
        [activeEmojis]="activeEmojis()"
        (reactionPicked)="onPickReaction($event)"
      />
    }
  `,
})
export class RoomCommentReactions {
  private readonly destroyRef = inject(DestroyRef);
  private readonly chipBurstTimers = new Map<BackendReaction, ReturnType<typeof setTimeout>>();

  readonly reactions = input.required<readonly MessageReaction[]>();
  readonly canSend = input(true);

  readonly toggleReaction = output<BackendReaction>();

  readonly hoveredChipCode = signal<BackendReaction | null>(null);
  readonly burstingChipCodes = signal<ReadonlySet<BackendReaction>>(new Set());

  readonly activeEmojis = computed<ReadonlySet<string>>(
    () =>
      new Set(
        this.reactions()
          .filter((r) => r.active)
          .map((r) => r.emoji),
      ),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.chipBurstTimers.values()) {
        clearTimeout(timer);
      }
      this.chipBurstTimers.clear();
    });
  }

  setHoveredChip(code: BackendReaction): void {
    this.hoveredChipCode.set(code);
  }

  clearHoveredChip(code: BackendReaction): void {
    if (this.hoveredChipCode() === code) {
      this.hoveredChipCode.set(null);
    }
  }

  isChipBursting(code: BackendReaction): boolean {
    return this.burstingChipCodes().has(code);
  }

  isChipAnimated(code: BackendReaction): boolean {
    return this.hoveredChipCode() === code || this.burstingChipCodes().has(code);
  }

  onToggleChip(code: BackendReaction): void {
    if (!this.canSend()) return;
    this.triggerChipBurst(code);
    this.toggleReaction.emit(code);
  }

  onPickReaction(opt: ReactionPresentation): void {
    this.triggerChipBurst(opt.code);
    this.toggleReaction.emit(opt.code);
  }

  private triggerChipBurst(code: BackendReaction): void {
    const existing = this.chipBurstTimers.get(code);
    if (existing !== undefined) {
      clearTimeout(existing);
    }
    this.burstingChipCodes.update((prev): ReadonlySet<BackendReaction> => new Set(prev).add(code));
    const timer = setTimeout(() => {
      this.chipBurstTimers.delete(code);
      this.burstingChipCodes.update((prev): ReadonlySet<BackendReaction> => {
        if (!prev.has(code)) return prev;
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
    }, REACTION_BURST_DURATION_MS);
    this.chipBurstTimers.set(code, timer);
  }
}
