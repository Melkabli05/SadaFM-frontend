import { Component, computed, inject, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type {
  EngagementLeaderboardEntry,
  EngagementSnapshot,
} from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';

export type RoomLeaderboardPresentation = 'QUIZ_RESULTS' | 'GAME_RESULTS';

export interface RoomLeaderboardDialogData {
  readonly snapshot: Signal<EngagementSnapshot | null>;
  readonly currentUserId: Signal<string>;
  readonly speakers: Signal<readonly RoomSpeaker[]>;
  readonly listeners: Signal<readonly RoomListener[]>;
  readonly presentation: RoomLeaderboardPresentation;
}

interface RoomLeaderboardRow extends EngagementLeaderboardEntry {
  readonly name: string;
  readonly initial: string;
  readonly isYou: boolean;
  readonly separatorBefore: boolean;
}

@Component({
  selector: 'app-room-leaderboard-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  styleUrl: './room-leaderboard-dialog.scss',
  template: `
    @let me = personalEntry();
    <header class="leaderboard-head">
      <div class="leaderboard-title-stack">
        <h2 mat-dialog-title id="roomLeaderboardHeading">{{ heading() }}</h2>
        <p class="leaderboard-status">
          Final standings · {{ standings().length }}
          {{ standings().length === 1 ? 'player' : 'players' }}
        </p>
      </div>
      <button
        matIconButton
        type="button"
        class="leaderboard-close"
        mat-dialog-close
        aria-label="Close results"
      >
        <mat-icon aria-hidden="true">close</mat-icon>
      </button>
    </header>

    <mat-dialog-content
      class="leaderboard-content is-results"
      aria-labelledby="roomLeaderboardHeading"
    >
      @if (me) {
        <div class="leaderboard-personal-summary" role="group" aria-label="Your final score">
          <span>Your final place</span>
          <strong>#{{ me.rank }} · {{ me.points }} pts</strong>
        </div>
      }

      @if (podiumRows().length > 0) {
        <section class="leaderboard-podium" aria-label="Top three players">
          @for (row of podiumRows(); track row.userId) {
            <article
              class="leaderboard-podium-player"
              [class.is-you]="row.isYou"
              [class.is-first]="row.rank === 1"
              [class.is-second]="row.rank === 2"
              [class.is-third]="row.rank === 3"
              [attr.aria-label]="
                'Rank ' + row.rank + ': ' + row.name + ', ' + row.points + ' points'
              "
            >
              <span class="leaderboard-podium-avatar" aria-hidden="true">{{ row.initial }}</span>
              <span class="leaderboard-podium-name">
                {{ row.name }}@if (row.isYou) { <span class="leaderboard-you-tag">You</span> }
              </span>
              <strong class="leaderboard-podium-points">{{ row.points }} pts</strong>
              <span class="leaderboard-podium-step" aria-hidden="true">
                @if (row.rank === 1) {
                  <mat-icon>emoji_events</mat-icon>
                } @else {
                  #{{ row.rank }}
                }
              </span>
            </article>
          }
        </section>
      }

      @if (otherRows().length > 0) {
        <h3 class="leaderboard-list-heading">More players</h3>
        <ol class="leaderboard-list" role="list" aria-label="Other final standings">
          @for (row of otherRows(); track row.userId) {
            @if (row.separatorBefore) {
              <li class="leaderboard-separator" role="presentation">Your place</li>
            }
            <li class="leaderboard-row" [class.is-you]="row.isYou">
              <span class="leaderboard-rank">#{{ row.rank }}</span>
              <span class="leaderboard-avatar" aria-hidden="true">{{ row.initial }}</span>
              <span class="leaderboard-name">
                {{ row.name }}
                @if (row.isYou) {
                  <span class="leaderboard-you-tag">You</span>
                }
              </span>
              <span class="leaderboard-points">{{ row.points }} pts</span>
            </li>
          }
        </ol>
      } @else {
        @if (podiumRows().length === 0) {
          <div class="leaderboard-empty" role="status">
            <mat-icon aria-hidden="true">emoji_events</mat-icon>
            <p>{{ emptyMessage() }}</p>
          </div>
        }
      }
    </mat-dialog-content>
  `,
})
export class RoomLeaderboardDialog {
  readonly data = inject<RoomLeaderboardDialogData>(MAT_DIALOG_DATA);

  readonly heading = computed(() =>
    this.data.presentation === 'QUIZ_RESULTS' ? 'Quiz results' : 'Game results',
  );
  readonly emptyMessage = computed(() =>
    this.data.presentation === 'QUIZ_RESULTS'
      ? 'No quiz points this time. Ready for the next round?'
      : 'No points earned this time. Play another game to get on the board.',
  );
  readonly standings = computed(() => {
    const gamification = this.data.snapshot()?.gamification;
    if (!gamification) return [];
    if (this.data.presentation !== 'QUIZ_RESULTS') return gamification.leaderboard ?? [];

    return [...gamification.players]
      .filter((player) => player.quizPoints > 0)
      .sort(
        (left, right) =>
          right.quizPoints - left.quizPoints ||
          right.quizCorrectCount - left.quizCorrectCount ||
          right.quizBestStreak - left.quizBestStreak ||
          left.userId.localeCompare(right.userId),
      )
      .map((player, index) => ({
        userId: player.userId,
        rank: index + 1,
        points: player.quizPoints,
      }));
  });
  readonly personalEntry = computed(() => {
    const userId = this.data.currentUserId();
    return this.standings().find((entry) => entry.userId === userId) ?? null;
  });
  readonly visibleRows = computed<readonly RoomLeaderboardRow[]>(() => {
    const entries = this.standings();
    if (entries.length === 0) return [];

    const topEntries = entries.slice(0, 10);
    const currentUserId = this.data.currentUserId();
    const personal = entries.find((entry) => entry.userId === currentUserId);
    const personalInTop = topEntries.some((entry) => entry.userId === currentUserId);
    const visibleEntries = personal && !personalInTop ? [...topEntries, personal] : topEntries;

    return visibleEntries.map((entry, index) => {
      const person = this.participant(entry.userId);
      const isYou = entry.userId === currentUserId;
      const name = person?.name?.trim() || (isYou ? 'You' : 'Player');
      return {
        ...entry,
        name,
        initial: person?.initial || name.charAt(0).toUpperCase(),
        isYou,
        separatorBefore: Boolean(personal && !personalInTop && index === topEntries.length),
      };
    });
  });
  readonly podiumRows = computed(() =>
    this.visibleRows().filter((row) => row.rank <= 3),
  );
  readonly otherRows = computed(() => this.visibleRows().filter((row) => row.rank > 3));

  private participant(userId: string): RoomSpeaker | RoomListener | null {
    return (
      this.data.speakers().find((speaker) => speaker.id === userId) ??
      this.data.listeners().find((listener) => listener.id === userId) ??
      null
    );
  }
}
