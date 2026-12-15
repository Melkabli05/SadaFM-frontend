import { Component, input } from '@angular/core';
import type { RoomSpeaker } from '../../models/live-room.model';

@Component({
  selector: 'app-engagement-hot-seat-view',
  imports: [],
  styleUrl: './engagement-hot-seat-view.scss',
  template: `
    @if (prompt(); as promptText) {
      <h2 class="engage-prompt" dir="auto">{{ promptText }}</h2>
    }

    @if (queuePosition(); as pos) {
      <div class="engage-turn-strip">
        <span class="engage-turn-next" id="hotSeatQueueStat">
          {{ pos.index }} of {{ pos.total }}
        </span>
        @if (nextChainSpeaker(); as nextSpot) {
          @if (activeTurnSpeaker()?.id !== nextSpot.id) {
            <span class="engage-turn-next">
              Up next: <bdi>{{ nextSpot.isYou ? 'You' : nextSpot.name }}</bdi>
            </span>
          }
        }
      </div>
    } @else if (nextChainSpeaker(); as nextSpot) {
      @if (activeTurnSpeaker()?.id !== nextSpot.id) {
        <div class="engage-turn-strip">
          <span class="engage-turn-next">
            Up next: <bdi>{{ nextSpot.isYou ? 'You' : nextSpot.name }}</bdi>
          </span>
        </div>
      }
    }
  `,
})
export class EngagementHotSeatView {
  readonly prompt = input<string | null>(null);
  readonly activeTurnSpeaker = input<RoomSpeaker | null>(null);
  readonly nextChainSpeaker = input<RoomSpeaker | null>(null);
  readonly queuePosition = input<{ readonly index: number; readonly total: number } | null>(null);
}
