import { Component, computed, effect, inject, isSignal, signal, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type {
  EngagementLeaderboardEntry,
  EngagementSnapshot,
} from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';

type ReactiveValue<T> = T | Signal<T>;

export interface RoomLeaderboardDialogData {
  readonly snapshot: ReactiveValue<EngagementSnapshot | null>;
  readonly currentUserId: ReactiveValue<string>;
  readonly speakers: ReactiveValue<readonly RoomSpeaker[]>;
  readonly listeners: ReactiveValue<readonly RoomListener[]>;
}

interface RoomLeaderboardRow extends EngagementLeaderboardEntry {
  readonly name: string;
  readonly initial: string;
  readonly isYou: boolean;
  readonly separatorBefore: boolean;
}

function readValue<T>(value: ReactiveValue<T>): T {
  return isSignal(value) ? value() : value;
}

@Component({
  selector: 'app-room-leaderboard-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      max-height: min(86dvh, 720px);
      min-height: 0;
    }

    .leaderboard-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 20px 20px 8px;
    }

    .leaderboard-title-stack {
      min-width: 0;
    }

    .leaderboard-title-stack h2 {
      margin: 0;
    }

    .leaderboard-status {
      margin: 4px 0 0;
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.8125rem;
    }

    .leaderboard-close {
      flex: 0 0 auto;
      min-width: 44px;
      min-height: 44px;
    }

    .leaderboard-content {
      min-height: 0;
      padding: 8px 20px 20px;
    }

    .leaderboard-personal-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
      padding: 12px 14px;
      border: 1px solid color-mix(in srgb, var(--mat-sys-primary) 24%, transparent);
      border-radius: var(--r-l);
      background: color-mix(in srgb, var(--mat-sys-primary) 8%, var(--mat-sys-surface));
      color: var(--mat-sys-on-surface);
    }

    .leaderboard-personal-summary span {
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.8125rem;
    }

    .leaderboard-personal-summary strong {
      font-size: 0.9375rem;
      font-weight: 650;
      font-variant-numeric: tabular-nums;
    }

    .leaderboard-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .leaderboard-row {
      display: grid;
      grid-template-columns: 2rem 2.5rem minmax(0, 1fr) max-content;
      align-items: center;
      gap: 10px;
      min-height: 56px;
      padding: 6px 10px;
      border: 1px solid transparent;
      border-radius: var(--r-l);
      color: var(--mat-sys-on-surface);
    }

    .leaderboard-row.is-you {
      border-color: color-mix(in srgb, var(--mat-sys-primary) 32%, transparent);
      background: color-mix(in srgb, var(--mat-sys-primary) 7%, var(--mat-sys-surface));
    }

    .leaderboard-rank {
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.875rem;
      font-weight: 650;
      font-variant-numeric: tabular-nums;
      text-align: center;
    }

    .leaderboard-avatar {
      display: grid;
      width: 36px;
      height: 36px;
      place-items: center;
      border-radius: 50%;
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      font-size: 0.8125rem;
      font-weight: 650;
    }

    .leaderboard-name {
      min-width: 0;
      overflow: hidden;
      font-size: 0.90625rem;
      font-weight: 550;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .leaderboard-you-tag {
      margin-inline-start: 6px;
      color: var(--mat-sys-primary);
      font-size: 0.75rem;
      font-weight: 650;
    }

    .leaderboard-points {
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.8125rem;
      font-weight: 620;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .leaderboard-separator {
      padding: 8px 10px 2px;
      border-top: 1px solid var(--mat-sys-outline-variant);
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .leaderboard-empty {
      display: grid;
      min-height: 180px;
      align-content: center;
      justify-items: center;
      gap: 8px;
      padding: 24px;
      border: 1px dashed var(--mat-sys-outline-variant);
      border-radius: var(--r-l);
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface-variant);
      text-align: center;
    }

    .leaderboard-empty mat-icon {
      width: 28px;
      height: 28px;
      color: var(--mat-sys-primary);
      font-size: 28px;
    }

    .leaderboard-empty p {
      margin: 0;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (max-width: 24rem) {
      .leaderboard-head {
        padding-inline: 16px;
      }

      .leaderboard-content {
        padding-inline: 16px;
      }

      .leaderboard-row {
        grid-template-columns: 1.75rem 2.25rem minmax(0, 1fr) max-content;
        gap: 7px;
        padding-inline: 6px;
      }
    }
  `,
  template: `
    @let me = personalEntry();
    <div class="leaderboard-head">
      <div class="leaderboard-title-stack">
        <h2 mat-dialog-title id="roomLeaderboardHeading">Room leaderboard</h2>
        <p class="leaderboard-status">Live · {{ standings().length }} on the board</p>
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
    </div>

    <mat-dialog-content class="leaderboard-content" aria-labelledby="roomLeaderboardHeading">
      <span class="sr-only" aria-live="polite" aria-atomic="true">{{ liveAnnouncement() }}</span>

      @if (me) {
        <div class="leaderboard-personal-summary" aria-label="Your room score">
          <span>Your place</span>
          <strong>#{{ me.rank }} · {{ me.points }} pts</strong>
        </div>
      }

      @if (visibleRows().length > 0) {
        <ol class="leaderboard-list" aria-label="Room leaderboard standings">
          @for (row of visibleRows(); track row.userId) {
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

  readonly standings = computed(
    () => readValue(this.data.snapshot)?.gamification?.leaderboard ?? [],
  );
  readonly personalEntry = computed(() => {
    const userId = readValue(this.data.currentUserId);
    return this.standings().find((entry) => entry.userId === userId) ?? null;
  });
  readonly visibleRows = computed<readonly RoomLeaderboardRow[]>(() => {
    const entries = this.standings();
    if (entries.length === 0) return [];

    const topEntries = entries.slice(0, 10);
    const currentUserId = readValue(this.data.currentUserId);
    const personal = entries.find((entry) => entry.userId === currentUserId);
    const personalInTop = topEntries.some((entry) => entry.userId === currentUserId);
    const visibleEntries = personal && !personalInTop ? [...topEntries, personal] : topEntries;

    return visibleEntries.map((entry, index) => {
      const person = this.participant(entry.userId);
      const isYou = entry.userId === currentUserId;
      const name = person?.name ?? (isYou ? 'You' : 'Player');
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
          `You earned ${gained} points. You are now number ${current.rank}.`,
        );
      } else if (current.rank !== previous.rank) {
        this.liveAnnouncement.set(`Your rank changed to number ${current.rank}.`);
      }
    });
  }

  private participant(userId: string): RoomSpeaker | RoomListener | null {
    return (
      readValue(this.data.speakers).find((speaker) => speaker.id === userId) ??
      readValue(this.data.listeners).find((listener) => listener.id === userId) ??
      null
    );
  }
}
