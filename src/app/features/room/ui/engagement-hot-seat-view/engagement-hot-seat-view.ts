import { Component, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { BackendReaction } from '../../../../shared/models/voice-room.model';
import type { RoomSpeaker } from '../../models/live-room.model';
import {
  HOT_SEAT_QUICK_PROPS,
  type HotSeatPropOption,
} from '../../utils/engagement-gamification.utils';

@Component({
  selector: 'app-engagement-hot-seat-view',
  imports: [MatIconModule],
  template: `
    @if (prompt(); as promptText) {
      <h2 class="engage-prompt">{{ promptText }}</h2>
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
            {{ spotSpeaker.isYou ? 'You' : spotSpeaker.name }}
          </span>
        </span>
        @if (queuePosition(); as pos) {
          <span class="engage-turn-next" id="hotSeatQueueStat">
            · Speaker {{ pos.index }} of {{ pos.total }}
          </span>
        }
        @if (nextSpot && nextSpot.id !== spotSpeaker.id) {
          <span class="engage-turn-next">
            · Next: {{ nextSpot.isYou ? 'You' : nextSpot.name }}
          </span>
        }
        @if (propsCount() > 0) {
          <span class="engage-turn-next engage-hotseat-props-count" id="hotSeatPropsCount">
            · {{ propsCount() }} {{ propsCount() === 1 ? 'prop' : 'props' }}
          </span>
        }
      </div>
    }

    @if (!isMyTurn()) {
      <div class="engage-hotseat-props" role="group" aria-label="Send quick props">
        @for (prop of quickProps(); track prop.reaction) {
          <button
            type="button"
            class="engage-hotseat-prop-btn"
            [id]="'hotSeatProp-' + prop.reaction"
            [attr.aria-label]="'Send ' + prop.label + ' to speaker'"
            (click)="sendProp.emit(prop.reaction)"
          >
            <mat-icon class="engage-inline-icon" aria-hidden="true">{{ prop.icon }}</mat-icon>
            <span>{{ prop.label }}</span>
          </button>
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
  readonly isMyTurn = input(false);
  readonly propsCount = input(0);
  readonly quickProps = input<readonly HotSeatPropOption[]>(HOT_SEAT_QUICK_PROPS);

  readonly sendProp = output<BackendReaction>();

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
