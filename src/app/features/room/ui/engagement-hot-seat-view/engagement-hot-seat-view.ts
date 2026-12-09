import { Component, input, signal } from '@angular/core';
import type { RoomSpeaker } from '../../models/live-room.model';

@Component({
  selector: 'app-engagement-hot-seat-view',
  imports: [],
  styleUrl: './engagement-hot-seat-view.scss',
  template: `
    @if (prompt(); as promptText) {
      <h2 class="engage-prompt" dir="auto">{{ promptText }}</h2>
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
