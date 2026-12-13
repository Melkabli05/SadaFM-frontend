import { Component, computed, input } from '@angular/core';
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
      <details class="engage-hot-seat-guidance">
        <summary>More help</summary>
        @if (followUps(); as questions) {
          @if (questions.length) {
            <ul>
              @for (question of questions; track question) {
                <li dir="auto">{{ question }}</li>
              }
            </ul>
          }
        }
        @if (vocabHint(); as hint) {
          <p class="engage-hot-seat-vocab" dir="auto">
            <strong>Words:</strong> {{ hint }}
          </p>
        }
      </details>
    }

    @if (queuePosition(); as pos) {
      <div class="engage-turn-strip">
        <span class="engage-turn-next" id="hotSeatQueueStat">
          Turn {{ pos.index }} of {{ pos.total }}
        </span>
        @if (nextChainSpeaker(); as nextSpot) {
          @if (activeTurnSpeaker()?.id !== nextSpot.id) {
            <span class="engage-turn-next">
              Next: <bdi>{{ nextSpot.isYou ? 'You' : nextSpot.name }}</bdi>
            </span>
          }
        }
      </div>
    } @else if (nextChainSpeaker(); as nextSpot) {
      @if (activeTurnSpeaker()?.id !== nextSpot.id) {
        <div class="engage-turn-strip">
          <span class="engage-turn-next">
            Next: <bdi>{{ nextSpot.isYou ? 'You' : nextSpot.name }}</bdi>
          </span>
        </div>
      }
    }
  `,
})
export class EngagementHotSeatView {
  readonly prompt = input<string | null>(null);
  readonly difficulty = input<'easy' | 'medium' | 'hard' | null>(null);
  readonly categoryLabel = input<string | null>(null);
  readonly followUps = input<readonly string[] | null>(null);
  readonly vocabHint = input<string | null>(null);
  readonly chips = computed<readonly string[]>(() => {
    const difficulty = this.difficulty();
    return [
      ...(this.categoryLabel() ? [this.categoryLabel() as string] : []),
      ...(difficulty ? [difficulty.charAt(0).toUpperCase() + difficulty.slice(1)] : []),
    ];
  });
  readonly activeTurnSpeaker = input<RoomSpeaker | null>(null);
  readonly nextChainSpeaker = input<RoomSpeaker | null>(null);
  readonly queuePosition = input<{ readonly index: number; readonly total: number } | null>(null);
}
