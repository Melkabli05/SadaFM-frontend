import { Component, computed, effect, inject, signal, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type {
  EngagementLeaderboardEntry,
  EngagementSnapshot,
} from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';

export interface RoomLeaderboardDialogData {
  readonly snapshot: Signal<EngagementSnapshot | null>;
  readonly currentUserId: Signal<string>;
  readonly speakers: Signal<readonly RoomSpeaker[]>;
  readonly listeners: Signal<readonly RoomListener[]>;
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
        <h2 mat-dialog-title id="roomLeaderboardHeading">Room leaderboard</h2>
        <p class="leaderboard-status">
          {{ standings().length }} {{ standings().length === 1 ? 'player' : 'players' }} · Live
        </p>
      </div>
      <button
        matIconButton
        type="button"
        class="leaderboard-close"
        mat-dialog-close
        aria-label="Close leaderboard"
      >
        <mat-icon aria-hidden="true">close</mat-icon>
      </button>
    </header>

    <mat-dialog-content class="leaderboard-content" aria-labelledby="roomLeaderboardHeading">
      <span class="sr-only" aria-live="polite" aria-atomic="true">{{ liveAnnouncement() }}</span>

      @if (me) {
        <div class="leaderboard-personal-summary" role="group" aria-label="Your room score">
          <span>Your place</span>
          <strong>#{{ me.rank }} · {{ me.points }} pts</strong>
        </div>
      }

      @if (visibleRows().length > 0) {
        <ol class="leaderboard-list" role="list" aria-label="Room leaderboard standings">
          @for (row of visibleRows(); track row.userId) {
            @if (row.separatorBefore) {
              <li class="leaderboard-separator" role="presentation">Your place</li>
            }
            <li
              class="leaderboard-row"
              [class.is-you]="row.isYou"
              [class.is-first]="row.rank === 1"
              [class.is-second]="row.rank === 2"
              [class.is-third]="row.rank === 3"
            >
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
        <div class="leaderboard-empty" role="status">
          <mat-icon aria-hidden="true">leaderboard</mat-icon>
          <p>Play a game or vote to earn points.</p>
        </div>
      }
    </mat-dialog-content>
  `,
})
export class RoomLeaderboardDialog {
  readonly data = inject<RoomLeaderboardDialogData>(MAT_DIALOG_DATA);
  readonly liveAnnouncement = signal('');

  readonly standings = computed(() => this.data.snapshot()?.gamification?.leaderboard ?? []);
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

  private previousPersonalEntry: EngagementLeaderboardEntry | null | undefined;

  constructor() {
    effect(() => {
      const current = this.personalEntry();
      const previous = this.previousPersonalEntry;
      this.previousPersonalEntry = current;
      if (previous === undefined || !current) return;

      if (!previous) {
        this.liveAnnouncement.set(
          `You joined the leaderboard at number ${current.rank} with ${current.points} points.`,
        );
        return;
      }

      if (current.points > previous.points) {
        const gained = current.points - previous.points;
        this.liveAnnouncement.set(
          `You earned ${gained} points. You now have ${current.points} points and rank ${current.rank}.`,
        );
      } else if (current.rank !== previous.rank) {
        this.liveAnnouncement.set(
          `Your rank changed to ${current.rank}. You have ${current.points} points.`,
        );
      }
    });
  }

  private participant(userId: string): RoomSpeaker | RoomListener | null {
    return (
      this.data.speakers().find((speaker) => speaker.id === userId) ??
      this.data.listeners().find((listener) => listener.id === userId) ??
      null
    );
  }
}
