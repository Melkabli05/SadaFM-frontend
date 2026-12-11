import { Component, computed, input, signal } from '@angular/core';
import type { RoomSpeaker } from '../../models/live-room.model';

@Component({
  selector: 'app-engagement-hot-seat-view',
  imports: [],
  styleUrl: './engagement-hot-seat-view.scss',
  template: `
    @if (prompt(); as promptText) {
      <h2 class="engage-prompt" dir="auto">{{ promptText }}</h2>
    }

    @if (chips().length) {
      <ul class="engage-hot-seat-chips" aria-label="Prompt details">
        @for (chip of chips(); track chip) {
          <li dir="auto">{{ chip }}</li>
        }
      </ul>
    }

    @if (followUps()?.length || vocabHint()) {
      <div class="engage-hot-seat-guidance">
        @if (followUps(); as questions) {
          @if (questions.length) {
            <p class="engage-hot-seat-guidance-title">Keep going</p>
            <ul>
              @for (question of questions; track question) {
                <li dir="auto">{{ question }}</li>
              }
            </ul>
          }
        }
        @if (vocabHint(); as hint) {
          <p class="engage-hot-seat-vocab" dir="auto">
            <strong>Useful words:</strong> {{ hint }}
          </p>
        }
      </div>
    }

    @if (activeTurnSpeaker(); as spotSpeaker) {
      @let nextSpot = nextChainSpeaker();
      <div class="engage-turn-strip">
        <span class="engage-turn-person">
          <span class="engage-mini-avatar" [class]="spotSpeaker.chipClass" aria-hidden="true">
            @if (avatarSrc(spotSpeaker); as url) {
              <img
                [src]="url"
                alt=""
                referrerpolicy="no-referrer"
                (error)="markAvatarFailed(spotSpeaker.id, url)"
              />
            } @else {
              {{ spotSpeaker.initial }}
            }
          </span>
          <span>
            <strong>On mic:</strong>
            <bdi>{{ spotSpeaker.isYou ? 'You' : spotSpeaker.name }}</bdi>
          </span>
        </span>
        @if (queuePosition(); as pos) {
          <span class="engage-turn-next" id="hotSeatQueueStat">
            Speaker {{ pos.index }} of {{ pos.total }}
          </span>
        }
        @if (nextSpot && nextSpot.id !== spotSpeaker.id) {
          <span class="engage-turn-next">
            Next: <bdi>{{ nextSpot.isYou ? 'You' : nextSpot.name }}</bdi>
          </span>
        }
      </div>
    }
  `,
})
export class EngagementHotSeatView {
  readonly prompt = input<string | null>(null);
  readonly difficulty = input<'easy' | 'medium' | 'hard' | null>(null);
  readonly categoryLabel = input<string | null>(null);
  readonly packLabel = input<string | null>(null);
  readonly followUps = input<readonly string[] | null>(null);
  readonly vocabHint = input<string | null>(null);
  readonly chips = computed<readonly string[]>(() => {
    const difficulty = this.difficulty();
    return [
      ...(this.packLabel() ? [this.packLabel() as string] : []),
      ...(this.categoryLabel() ? [this.categoryLabel() as string] : []),
      ...(difficulty ? [difficulty.charAt(0).toUpperCase() + difficulty.slice(1)] : []),
    ];
  });
  readonly activeTurnSpeaker = input<RoomSpeaker | null>(null);
  readonly nextChainSpeaker = input<RoomSpeaker | null>(null);
  readonly queuePosition = input<{ readonly index: number; readonly total: number } | null>(null);
  private readonly failedAvatarKeys = signal<ReadonlySet<string>>(new Set());

  avatarSrc(person: { readonly id: string; readonly avatarUrl?: string | null }): string | null {
    const url = person.avatarUrl?.trim();
    if (!url) return null;
    return this.failedAvatarKeys().has(`${person.id}:${url}`) ? null : url;
  }

  markAvatarFailed(personId: string, url: string): void {
    const key = `${personId}:${url}`;
    if (this.failedAvatarKeys().has(key)) return;
    this.failedAvatarKeys.update((prev) => new Set(prev).add(key));
  }
}
