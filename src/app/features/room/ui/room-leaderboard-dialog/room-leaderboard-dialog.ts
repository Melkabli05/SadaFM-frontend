import { Component, computed, inject, signal, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type { EngagementSnapshot, RoomActivity } from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import {
  buildLeaderboardModeView,
  defaultLeaderboardModeForActivity,
  deriveRoomAwards,
  LEADERBOARD_MODES,
  type LeaderboardModeId,
  type LeaderboardParticipantRef,
} from '../../utils/room-leaderboard.utils';

export type RoomLeaderboardPresentation = 'QUIZ_RESULTS' | 'GAME_RESULTS' | 'LIVE';

export interface RoomLeaderboardDialogData {
  readonly snapshot: Signal<EngagementSnapshot | null>;
  readonly currentUserId: Signal<string>;
  readonly speakers: Signal<readonly RoomSpeaker[]>;
  readonly listeners: Signal<readonly RoomListener[]>;
  readonly presentation: RoomLeaderboardPresentation;
  readonly completedActivity?: RoomActivity;
  readonly canChooseNextGame?: Signal<boolean>;
  readonly onChooseNextGame?: () => void;
}

@Component({
  selector: 'app-room-leaderboard-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  styleUrl: './room-leaderboard-dialog.scss',
  template: `
    @let currentView = view();
    @let activeModeMeta = currentModeMeta();

    <header class="leaderboard-head">
      <div class="leaderboard-title-stack">
        <h2 mat-dialog-title id="roomLeaderboardHeading">{{ heading() }}</h2>
        <p class="leaderboard-status">
          {{ statusPrefix() }} · {{ currentView.totalPlayers }}
          {{ currentView.totalPlayers === 1 ? 'player' : 'players' }}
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

    <div class="leaderboard-tabs" role="tablist" aria-label="Leaderboard game modes">
      @for (tab of modes; track tab.id) {
        @let isSelected = selectedMode() === tab.id;
        <button
          type="button"
          role="tab"
          class="leaderboard-tab"
          [id]="'leaderboardTab-' + tab.id"
          [class.is-active]="isSelected"
          [attr.aria-selected]="isSelected"
          [attr.tabindex]="isSelected ? 0 : -1"
          aria-controls="leaderboardTabPanel"
          (keydown)="onTabKeydown($event)"
          (click)="selectMode(tab.id)"
        >
          <mat-icon class="leaderboard-tab-icon" aria-hidden="true">{{ tab.icon }}</mat-icon>
          <span>{{ tab.label }}</span>
        </button>
      }
    </div>

    <mat-dialog-content
      id="leaderboardTabPanel"
      class="leaderboard-content"
      role="tabpanel"
      [attr.aria-labelledby]="'leaderboardTab-' + selectedMode()"
    >
      @if (data.presentation !== 'LIVE' && currentView.podiumSlots.length > 0) {
        <section class="leaderboard-podium" aria-label="Top players">
          @for (slot of currentView.podiumSlots; track slot.userId) {
            <article
              class="leaderboard-podium-player"
              [class.is-slot-left]="slot.visualSlot === 'left'"
              [class.is-slot-center]="slot.visualSlot === 'center'"
              [class.is-slot-right]="slot.visualSlot === 'right'"
              [class.is-you]="slot.isYou"
              [class.is-first]="slot.rank === 1"
              [class.is-second]="slot.rank === 2"
              [class.is-third]="slot.rank === 3"
              [attr.aria-label]="
                'Rank ' + slot.rank + ': ' + slot.name + ', ' + slot.points + ' points'
              "
            >
              <span class="leaderboard-podium-avatar" aria-hidden="true">{{ slot.initial }}</span>
              <span class="leaderboard-podium-name">
                {{ slot.name }}
                @if (slot.isYou) {
                  <span class="leaderboard-you-tag">You</span>
                }
              </span>
              <strong class="leaderboard-podium-points">{{ slot.points }} pts</strong>
              @if (slot.subtitle) {
                <span class="leaderboard-podium-sub">{{ slot.subtitle }}</span>
              }
              <span class="leaderboard-podium-step" aria-hidden="true">
                @if (slot.rank === 1) {
                  <mat-icon>emoji_events</mat-icon>
                } @else {
                  #{{ slot.rank }}
                }
              </span>
            </article>
          }
        </section>
      }

      @if (data.presentation !== 'LIVE' && selectedMode() === 'overall' && awards().length > 0) {
        <section class="leaderboard-awards" aria-label="Room highlights">
          <h3 class="leaderboard-section-heading">Room highlights</h3>
          <div class="leaderboard-awards-grid">
            @for (award of awards(); track award.id) {
              <div class="leaderboard-award-card" [class.is-you]="award.isYou">
                <mat-icon class="leaderboard-award-icon" aria-hidden="true">{{
                  award.icon
                }}</mat-icon>
                <div class="leaderboard-award-copy">
                  <span class="leaderboard-award-title">{{ award.title }}</span>
                  <span class="leaderboard-award-winner">
                    {{ award.isYou ? 'You' : award.winnerName }} · {{ award.detail }}
                  </span>
                </div>
              </div>
            }
          </div>
        </section>
      }

      @if (standingsRows().length > 0) {
        <h3 class="leaderboard-section-heading">Standings</h3>
        <ol class="leaderboard-list" role="list" aria-label="Player standings">
          @for (row of standingsRows(); track row.userId) {
            @if (row.separatorBefore) {
              <li class="leaderboard-separator" role="presentation">Your place</li>
            }
            <li class="leaderboard-row" [class.is-you]="row.isYou">
              <span class="leaderboard-rank">#{{ row.rank }}</span>
              <span class="leaderboard-avatar" aria-hidden="true">{{ row.initial }}</span>
              <span class="leaderboard-identity">
                <span class="leaderboard-name">
                  {{ row.name }}
                  @if (row.isYou) {
                    <span class="leaderboard-you-tag">You</span>
                  }
                </span>
                @if (row.subtitle) {
                  <span class="leaderboard-row-sub">{{ row.subtitle }}</span>
                }
              </span>
              <span class="leaderboard-points">{{ row.points }} pts</span>
            </li>
          }
        </ol>
      } @else if (currentView.podiumSlots.length === 0) {
        <div class="leaderboard-empty" role="status">
          <mat-icon aria-hidden="true">{{ activeModeMeta.icon }}</mat-icon>
          <p>{{ activeModeMeta.emptyMessage }}</p>
        </div>
      }
    </mat-dialog-content>

    <footer class="leaderboard-footer">
      @if (canShowChooseNextGame()) {
        <button
          matButton="filled"
          type="button"
          id="leaderboardChooseNextGameBtn"
          class="leaderboard-footer-btn"
          (click)="chooseNextGame()"
        >
          <mat-icon aria-hidden="true">sports_esports</mat-icon>
          <span>Choose next game</span>
        </button>
      }
      <button
        matButton="tonal"
        type="button"
        id="leaderboardCloseBtn"
        class="leaderboard-footer-btn"
        mat-dialog-close
      >
        Close
      </button>
    </footer>
  `,
})
export class RoomLeaderboardDialog {
  readonly data = inject<RoomLeaderboardDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<RoomLeaderboardDialog, void>);

  readonly modes = LEADERBOARD_MODES;
  readonly selectedMode = signal<LeaderboardModeId>(
    defaultLeaderboardModeForActivity(
      this.data.completedActivity?.type ?? this.data.snapshot()?.activity?.type ?? null,
      this.data.presentation,
    ),
  );

  readonly heading = computed(() => {
    switch (this.data.presentation) {
      case 'QUIZ_RESULTS':
        return 'Quiz standings';
      case 'GAME_RESULTS':
        return 'Room standings';
      case 'LIVE':
        return 'Room standings';
    }
  });

  private readonly snapshotForView: Signal<EngagementSnapshot | null> =
    this.data.presentation === 'LIVE' ? this.data.snapshot : signal(this.data.snapshot());

  readonly statusPrefix = computed(() =>
    this.data.presentation === 'LIVE' ? 'Live room totals' : 'Final room totals',
  );

  readonly canShowChooseNextGame = computed(() =>
    Boolean(this.data.canChooseNextGame?.() && this.data.onChooseNextGame),
  );

  private readonly participants = computed<readonly LeaderboardParticipantRef[]>(() => [
    ...this.data.speakers().map((s) => ({ id: s.id, name: s.name, initial: s.initial })),
    ...this.data.listeners().map((l) => ({ id: l.id, name: l.name, initial: l.initial })),
  ]);
  private readonly participantsForView: Signal<readonly LeaderboardParticipantRef[]> =
    this.data.presentation === 'LIVE' ? this.participants : signal(this.participants());

  readonly currentModeMeta = computed(
    () => this.modes.find((m) => m.id === this.selectedMode()) ?? this.modes[0]!,
  );

  readonly view = computed(() =>
    buildLeaderboardModeView({
      gamification: this.snapshotForView()?.gamification,
      mode: this.selectedMode(),
      participants: this.participantsForView(),
      currentUserId: this.data.currentUserId(),
    }),
  );

  readonly standingsRows = computed(() => {
    const currentView = this.view();
    if (this.data.presentation !== 'LIVE') return currentView.listRows;
    const topRows = currentView.allRankedRows.slice(0, 10);
    const personalRow = currentView.personalRow;
    if (!personalRow || topRows.some((row) => row.userId === personalRow.userId)) return topRows;
    return [...topRows, { ...personalRow, separatorBefore: true }];
  });

  readonly awards = computed(() =>
    deriveRoomAwards({
      gamification: this.snapshotForView()?.gamification,
      participants: this.participantsForView(),
      currentUserId: this.data.currentUserId(),
    }),
  );

  selectMode(mode: LeaderboardModeId): void {
    this.selectedMode.set(mode);
  }

  onTabKeydown(event: KeyboardEvent): void {
    const idx = this.modes.findIndex((m) => m.id === this.selectedMode());
    if (idx < 0) return;

    let nextIdx: number | null = null;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % this.modes.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + this.modes.length) % this.modes.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = this.modes.length - 1;
    if (nextIdx === null) return;

    event.preventDefault();
    const nextTab = this.modes[nextIdx];
    if (!nextTab) return;
    this.selectedMode.set(nextTab.id);
    if (typeof document !== 'undefined') {
      document.getElementById(`leaderboardTab-${nextTab.id}`)?.focus();
    }
  }

  chooseNextGame(): void {
    this.dialogRef.close();
    this.data.onChooseNextGame?.();
  }
}
