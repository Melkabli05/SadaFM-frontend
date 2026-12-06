import { Component, DestroyRef, computed, effect, inject, signal, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type { EngagementSnapshot, RoomActivity } from '../../../../shared/models/voice-room.model';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import {
  buildLeaderboardModeView,
  defaultLeaderboardModeForActivity,
  deriveRoomAwards,
  formatRankDisplay,
  LEADERBOARD_MODES,
  type LeaderboardAward,
  type LeaderboardModeId,
  type LeaderboardParticipantRef,
} from '../../utils/room-leaderboard.utils';
import { EngagementIcon, type EngagementIconKind } from '../engagement-icon/engagement-icon';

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
  imports: [EngagementIcon, MatButtonModule, MatDialogModule, MatIconModule],
  styleUrl: './room-leaderboard-dialog.scss',
  host: {
    '[attr.data-mode]': 'selectedMode()',
  },
  template: `
    @let currentView = view();
    @let activeModeMeta = currentModeMeta();
    @let podiumCount = currentView.podiumSlots.length;
    @let personal = personalBanner();

    <header class="leaderboard-head">
      <span class="leaderboard-sheet-handle" aria-hidden="true"></span>
      <div class="leaderboard-head-row">
        <div class="leaderboard-title-wrap">
          <app-engagement-icon [kind]="activeIconKind()" size="lg" />
          <div class="leaderboard-title-stack">
            <h2 class="leaderboard-title" id="roomLeaderboardHeading" tabindex="-1">
              {{ heading() }}
            </h2>
            <p class="leaderboard-status">
              {{ statusPrefix() }} · {{ currentView.totalPlayers }}
              {{ currentView.totalPlayers === 1 ? 'player' : 'players' }}
            </p>
          </div>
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
    </header>

    <div class="leaderboard-tabs-shell">
      <div class="leaderboard-tabs" role="tablist" aria-label="Leaderboard game modes">
        @for (tab of modes; track tab.id) {
          @let isSelected = selectedMode() === tab.id;
          <button
            type="button"
            role="tab"
            class="leaderboard-tab"
            [id]="'leaderboardTab-' + tab.id"
            [class.is-active]="isSelected"
            [attr.data-tab-mode]="tab.id"
            [attr.aria-selected]="isSelected"
            [attr.tabindex]="isSelected ? 0 : -1"
            aria-controls="leaderboardTabPanel"
            (keydown)="onTabKeydown($event)"
            (click)="selectMode(tab.id)"
          >
            <app-engagement-icon [kind]="modeIconKind(tab.id)" size="xs" [bare]="true" />
            <span>{{ tab.label }}</span>
          </button>
        }
      </div>
    </div>

    <mat-dialog-content
      id="leaderboardTabPanel"
      class="leaderboard-content"
      role="tabpanel"
      [attr.aria-labelledby]="'leaderboardTab-' + selectedMode()"
    >
      @if (personal) {
        <section class="leaderboard-your-banner" aria-label="Your standing">
          <div class="leaderboard-your-left">
            <span class="leaderboard-your-rank">
              {{ formatRank(personal.rank, personal.isTied) }}
            </span>
            <div class="leaderboard-your-copy">
              <span class="leaderboard-your-eyebrow">
                Your standing
                @if (personal.isTied) {
                  <span class="leaderboard-tie-tag">Tied</span>
                }
              </span>
              <span class="leaderboard-your-name" dir="auto">
                {{ personal.name }}
                @if (personal.subtitle) {
                  <span class="leaderboard-your-sub">· {{ personal.subtitle }}</span>
                }
              </span>
            </div>
          </div>
          <div class="leaderboard-your-right">
            <div class="leaderboard-your-score">
              <span class="leaderboard-score-num">{{ personal.points }}</span>
              <span class="leaderboard-score-unit">pts</span>
            </div>
            <button
              matButton="outlined"
              type="button"
              id="leaderboardFindMeBtn"
              class="leaderboard-find-me-btn"
              (click)="findMe()"
            >
              <mat-icon aria-hidden="true">my_location</mat-icon>
              <span>Find me</span>
            </button>
          </div>
        </section>
      }

      @if (data.presentation !== 'LIVE' && podiumCount > 0) {
        <section
          class="leaderboard-podium"
          [class.is-solo]="podiumCount === 1"
          [class.is-duet]="podiumCount === 2"
          [class.is-trio]="podiumCount >= 3"
          [attr.data-count]="podiumCount"
          aria-label="Top players"
        >
          @for (slot of currentView.podiumSlots; track slot.userId) {
            @if (podiumCount === 1) {
              <article
                class="leaderboard-podium-player is-solo is-slot-center is-first"
                [class.is-you]="slot.isYou"
                [class.is-located]="locatedUserId() === slot.userId"
                [attr.data-user-id]="slot.userId"
                [attr.aria-label]="
                  'Rank ' + slot.rank + ': ' + slot.name + ', ' + slot.points + ' points'
                "
                [attr.aria-description]="slot.isTied ? 'Tied for rank ' + slot.rank : null"
              >
                <div class="leaderboard-solo-main">
                  <div class="leaderboard-solo-avatar-wrap" aria-hidden="true">
                    <span class="leaderboard-podium-avatar">
                      @if (slot.avatarUrl && !failedAvatarUrls().has(slot.avatarUrl)) {
                        <img
                          [src]="slot.avatarUrl"
                          alt=""
                          referrerpolicy="no-referrer"
                          (error)="onAvatarImageError(slot.avatarUrl)"
                        />
                      } @else {
                        {{ slot.initial }}
                      }
                    </span>
                    <span class="leaderboard-avatar-crown">
                      <mat-icon>emoji_events</mat-icon>
                    </span>
                  </div>
                  <div class="leaderboard-solo-copy">
                    <span class="leaderboard-solo-eyebrow">{{ soloEyebrow() }}</span>
                    <span class="leaderboard-podium-name" dir="auto">
                      {{ slot.name }}
                      @if (slot.isYou) {
                        <span class="leaderboard-you-tag">You</span>
                      }
                    </span>
                    @if (slot.subtitle) {
                      <span class="leaderboard-podium-sub">{{ slot.subtitle }}</span>
                    }
                  </div>
                </div>
                <div class="leaderboard-solo-score">
                  <strong class="leaderboard-podium-points">
                    <span class="leaderboard-score-num">{{ slot.points }}</span>
                    <span class="leaderboard-score-unit">pts</span>
                  </strong>
                  <span class="leaderboard-solo-rank-label">
                    {{ formatRank(slot.rank, slot.isTied) }} in room
                  </span>
                </div>
              </article>
            } @else {
              <article
                class="leaderboard-podium-player"
                [class.is-slot-left]="slot.visualSlot === 'left'"
                [class.is-slot-center]="slot.visualSlot === 'center'"
                [class.is-slot-right]="slot.visualSlot === 'right'"
                [class.is-you]="slot.isYou"
                [class.is-located]="locatedUserId() === slot.userId"
                [class.is-first]="slot.rank === 1"
                [class.is-second]="slot.rank === 2"
                [class.is-third]="slot.rank === 3"
                [attr.data-user-id]="slot.userId"
                [attr.aria-label]="
                  'Rank ' + slot.rank + ': ' + slot.name + ', ' + slot.points + ' points'
                "
                [attr.aria-description]="slot.isTied ? 'Tied for rank ' + slot.rank : null"
              >
                <span class="leaderboard-podium-avatar" aria-hidden="true">
                  @if (slot.avatarUrl && !failedAvatarUrls().has(slot.avatarUrl)) {
                    <img
                      [src]="slot.avatarUrl"
                      alt=""
                      referrerpolicy="no-referrer"
                      (error)="onAvatarImageError(slot.avatarUrl)"
                    />
                  } @else {
                    {{ slot.initial }}
                  }
                  @if (slot.rank === 1) {
                    <span class="leaderboard-avatar-crown">
                      <mat-icon>emoji_events</mat-icon>
                    </span>
                  }
                </span>
                <span class="leaderboard-podium-name" dir="auto">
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
                  @if (slot.isTied) {
                    <span>{{ formatRank(slot.rank, true) }}</span>
                    <span class="leaderboard-tie-tag">Tied</span>
                  } @else if (slot.rank === 1) {
                    <mat-icon class="leaderboard-step-trophy">emoji_events</mat-icon>
                    <span>1st</span>
                  } @else if (slot.rank === 2) {
                    <span>2nd</span>
                  } @else if (slot.rank === 3) {
                    <span>3rd</span>
                  } @else {
                    <span>{{ formatRank(slot.rank, false) }}</span>
                  }
                </span>
              </article>
            }
          }
        </section>
      }

      @if (data.presentation !== 'LIVE' && selectedMode() === 'overall' && awards().length > 0) {
        <section class="leaderboard-awards" aria-label="Room highlights">
          <h3 class="leaderboard-section-heading">Room highlights</h3>
          <div class="leaderboard-awards-grid">
            @for (award of awards(); track award.id) {
              <div class="leaderboard-award-card" [class.is-you]="award.isYou">
                <app-engagement-icon [kind]="awardIconKind(award.id)" size="sm" />
                <div class="leaderboard-award-copy">
                  <span class="leaderboard-award-title">{{ award.title }}</span>
                  <span class="leaderboard-award-winner" dir="auto">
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
            <li
              class="leaderboard-row"
              [class.is-you]="row.isYou"
              [class.is-located]="locatedUserId() === row.userId"
              [attr.data-user-id]="row.userId"
              [attr.aria-description]="row.isTied ? 'Tied for rank ' + row.rank : null"
            >
              <span
                class="leaderboard-rank"
                [class.is-rank-1]="row.rank === 1"
                [class.is-rank-2]="row.rank === 2"
                [class.is-rank-3]="row.rank === 3"
                [class.is-tied]="row.isTied"
              >
                {{ formatRank(row.rank, row.isTied) }}
              </span>
              <span class="leaderboard-avatar" aria-hidden="true">
                @if (row.avatarUrl && !failedAvatarUrls().has(row.avatarUrl)) {
                  <img
                    [src]="row.avatarUrl"
                    alt=""
                    referrerpolicy="no-referrer"
                    (error)="onAvatarImageError(row.avatarUrl)"
                  />
                } @else {
                  {{ row.initial }}
                }
              </span>
              <span class="leaderboard-identity">
                <span class="leaderboard-name" dir="auto">
                  {{ row.name }}
                  @if (row.isYou) {
                    <span class="leaderboard-you-tag">You</span>
                  }
                  @if (row.isTied) {
                    <span class="leaderboard-tie-tag">Tied</span>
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
        @if (canToggleShowAll()) {
          <div class="leaderboard-show-all-wrap">
            <button
              matButton="text"
              type="button"
              id="leaderboardShowAllBtn"
              class="leaderboard-show-all-btn"
              (click)="toggleShowAll()"
            >
              {{
                showAllRows()
                  ? 'Show top 10'
                  : 'Show all ' + currentView.totalPlayers + ' players'
              }}
            </button>
          </div>
        }
      } @else if (podiumCount === 0) {
        <div class="leaderboard-empty" role="status">
          <app-engagement-icon [kind]="activeIconKind()" size="lg" />
          <p class="leaderboard-empty-title">No {{ activeModeMeta.label.toLowerCase() }} scores yet</p>
          <p class="leaderboard-empty-copy">{{ activeModeMeta.emptyMessage }}</p>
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
  private readonly destroyRef = inject(DestroyRef);
  readonly failedAvatarUrls = signal<ReadonlySet<string>>(new Set());
  readonly showAllRows = signal(false);
  readonly locatedUserId = signal<string | null>(null);
  private locateResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.locateResetTimer !== null) {
        clearTimeout(this.locateResetTimer);
        this.locateResetTimer = null;
      }
    });
  }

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
      case 'LIVE':
        return 'Room standings';
    }
  });

  readonly activeIconKind = computed(() => this.modeIconKind(this.selectedMode()));

  readonly soloEyebrow = computed(() => {
    switch (this.selectedMode()) {
      case 'quiz':
        return 'Quiz champion';
      case 'word':
        return 'Word champion';
      case 'truths':
        return 'Bluff champion';
      case 'story':
        return 'Story champion';
      case 'overall':
        return 'Room leader';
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

  private readonly participantCache = signal<ReadonlyMap<string, LeaderboardParticipantRef>>(
    new Map(),
  );
  private readonly syncParticipantCache = effect(() => {
    const currentParticipants: readonly LeaderboardParticipantRef[] = [
      ...this.data.speakers().map((speaker) => ({
        id: speaker.id,
        name: speaker.name,
        initial: speaker.initial,
        avatarUrl: speaker.avatarUrl,
      })),
      ...this.data.listeners().map((listener) => ({
        id: listener.id,
        name: listener.name,
        initial: listener.initial,
        avatarUrl: listener.avatarUrl,
      })),
    ];
    this.participantCache.update((cached) => {
      const next = new Map(cached);
      for (const participant of currentParticipants) {
        const previous = cached.get(participant.id);
        next.set(participant.id, {
          ...previous,
          ...participant,
          name: participant.name || previous?.name || 'Player',
          initial: participant.initial || previous?.initial,
          avatarUrl:
            participant.avatarUrl !== undefined
              ? participant.avatarUrl
              : (previous?.avatarUrl ?? null),
        });
      }
      return next;
    });
  });
  private readonly participants = computed<readonly LeaderboardParticipantRef[]>(() =>
    [...this.participantCache().values()],
  );

  readonly currentModeMeta = computed(
    () => this.modes.find((m) => m.id === this.selectedMode()) ?? this.modes[0]!,
  );

  readonly view = computed(() =>
    buildLeaderboardModeView({
      gamification: this.snapshotForView()?.gamification,
      mode: this.selectedMode(),
      participants: this.participants(),
      currentUserId: this.data.currentUserId(),
    }),
  );

  readonly personalBanner = computed(() => {
    const currentView = this.view();
    if (!currentView.personalRow || currentView.totalPlayers < 2) return null;
    return currentView.personalRow;
  });

  readonly standingsRows = computed(() => {
    const currentView = this.view();
    if (this.showAllRows()) {
      if (this.data.presentation === 'LIVE') {
        return currentView.allRankedRows;
      }
      const podiumIds = new Set(currentView.podiumSlots.map((slot) => slot.userId));
      return currentView.allRankedRows.filter((row) => !podiumIds.has(row.userId));
    }
    if (this.data.presentation !== 'LIVE') return currentView.listRows;
    const topRows = currentView.allRankedRows.slice(0, 10);
    const personalRow = currentView.personalRow;
    if (!personalRow || topRows.some((row) => row.userId === personalRow.userId)) return topRows;
    return [...topRows, { ...personalRow, separatorBefore: true }];
  });

  readonly canToggleShowAll = computed(() => {
    const currentView = this.view();
    if (currentView.allRankedRows.length <= 10) return false;
    if (this.showAllRows()) return true;
    const shownIds = new Set<string>(
      this.data.presentation !== 'LIVE'
        ? currentView.podiumSlots.map((slot) => slot.userId)
        : [],
    );
    for (const row of this.standingsRows()) {
      shownIds.add(row.userId);
    }
    return shownIds.size < currentView.allRankedRows.length;
  });

  readonly awards = computed(() =>
    deriveRoomAwards({
      gamification: this.snapshotForView()?.gamification,
      participants: this.participants(),
      currentUserId: this.data.currentUserId(),
    }),
  );

  formatRank(rank: number, isTied: boolean): string {
    return formatRankDisplay(rank, isTied);
  }

  toggleShowAll(): void {
    this.showAllRows.update((v) => !v);
  }

  findMe(): void {
    const personal = this.view().personalRow;
    if (!personal) return;
    if (this.standingsRows().some((row) => row.userId === personal.userId && row.separatorBefore)) {
      this.showAllRows.set(true);
    }
    this.locatedUserId.set(personal.userId);
    if (this.locateResetTimer !== null) {
      clearTimeout(this.locateResetTimer);
    }
    this.locateResetTimer = setTimeout(() => {
      this.locatedUserId.set(null);
      this.locateResetTimer = null;
    }, 2200);

    setTimeout(() => {
      if (typeof document === 'undefined') return;
      const target = document.querySelector<HTMLElement>(
        `app-room-leaderboard-dialog [data-user-id="${personal.userId}"]`,
      );
      target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }, 0);
  }

  modeIconKind(mode: LeaderboardModeId): EngagementIconKind {
    switch (mode) {
      case 'overall':
        return 'TROPHY';
      case 'quiz':
        return 'QUIZ_ROUND';
      case 'word':
        return 'WORD_CHALLENGE';
      case 'truths':
        return 'TWO_TRUTHS';
      case 'story':
        return 'FINISH_SENTENCE';
    }
  }

  awardIconKind(awardId: LeaderboardAward['id']): EngagementIconKind {
    switch (awardId) {
      case 'speed-solver':
        return 'WORD_CHALLENGE';
      case 'bluff-master':
        return 'TWO_TRUTHS';
      case 'hot-streak':
        return 'HOT_SEAT';
      case 'storyteller':
        return 'FINISH_SENTENCE';
    }
  }

  onAvatarImageError(avatarUrl: string | null | undefined): void {
    if (!avatarUrl) return;
    this.failedAvatarUrls.update((current) => new Set(current).add(avatarUrl));
  }

  selectMode(mode: LeaderboardModeId): void {
    this.selectedMode.set(mode);
    this.showAllRows.set(false);
    this.locatedUserId.set(null);
  }

  onTabKeydown(event: KeyboardEvent): void {
    const idx = this.modes.findIndex((m) => m.id === this.selectedMode());
    if (idx < 0) return;

    const targetEl = event.currentTarget as HTMLElement | null;
    const isRtl =
      targetEl !== null &&
      (targetEl.closest('[dir]')?.getAttribute('dir')?.toLowerCase() === 'rtl' ||
        (typeof getComputedStyle !== 'undefined' && getComputedStyle(targetEl).direction === 'rtl'));
    const forwardKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const backwardKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    let nextIdx: number | null = null;
    if (event.key === forwardKey) nextIdx = (idx + 1) % this.modes.length;
    else if (event.key === backwardKey) nextIdx = (idx - 1 + this.modes.length) % this.modes.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = this.modes.length - 1;
    if (nextIdx === null) return;

    event.preventDefault();
    const nextTab = this.modes[nextIdx];
    if (!nextTab) return;
    this.selectMode(nextTab.id);
    if (typeof document !== 'undefined') {
      document.getElementById(`leaderboardTab-${nextTab.id}`)?.focus();
    }
  }

  chooseNextGame(): void {
    this.dialogRef.close();
    this.data.onChooseNextGame?.();
  }
}
