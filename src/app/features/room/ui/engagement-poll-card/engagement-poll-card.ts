import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import type { PollChoice, RoomPoll } from '../../../../shared/models/voice-room.model';
import { derivePollStatusCue } from '../../utils/engagement-status.utils';
import { EngagementIcon } from '../engagement-icon/engagement-icon';

@Component({
  selector: 'app-engagement-poll-card',
  imports: [
    EngagementIcon,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    NativeActionMenuTrigger,
  ],
  template: `
    @let activePoll = poll();
    <article
      class="engage-card"
      id="pollEngagementCard"
      data-mode="POLL"
      [class.is-mobile-hidden]="mobileHidden()"
    >
      <header class="engage-card-head">
        <div class="engage-card-title-group">
          <app-engagement-icon kind="POLL" size="sm" />
          <span class="engage-card-title">Room poll</span>
          <span class="engage-card-meta">
            · {{ activePoll.status === 'CLOSED' ? 'Final' : 'Open' }} · {{ totalVotes() }}
            {{ totalVotes() === 1 ? 'vote' : 'votes' }}
          </span>
        </div>

        <div class="engage-card-head-right">
          @if (canModerate() && activePoll.status === 'OPEN') {
            <div class="engage-head-inline-actions" role="group" aria-label="Poll actions">
              <button
                type="button"
                class="engage-head-inline-btn is-danger"
                id="pollInlineCloseBtn"
                (click)="closePoll.emit(activePoll.id)"
              >
                <mat-icon aria-hidden="true">stop_circle</mat-icon>
                <span>Close poll</span>
              </button>
            </div>

            <button
              type="button"
              class="engage-collapse-btn engage-head-overflow-btn"
              id="pollMoreMenuBtn"
              aria-label="Poll options"
              matTooltip="Poll options"
              [matMenuTriggerFor]="pollMoreMenu"
              [appNativeActionMenu]="nativeMenuGroups()"
              nativeActionMenuLabel="Poll options"
              (nativeActionMenuSelect)="onNativeMenuSelect($event)"
            >
              <mat-icon aria-hidden="true">more_vert</mat-icon>
            </button>
            <mat-menu #pollMoreMenu="matMenu">
              <button
                mat-menu-item
                type="button"
                id="togglePollAutopilotBtn"
                (click)="toggleAutopilot.emit()"
              >
                <mat-icon aria-hidden="true">{{
                  autopilotActive() ? 'pause_circle' : 'play_circle'
                }}</mat-icon>
                <span>{{ autopilotActive() ? 'Pause auto-pacing' : 'Resume auto-pacing' }}</span>
              </button>
              <button mat-menu-item type="button" (click)="closePoll.emit(activePoll.id)">
                <mat-icon aria-hidden="true">stop_circle</mat-icon>
                <span>Close poll</span>
              </button>
            </mat-menu>
          }

          @if (activePoll.status === 'CLOSED') {
            <button
              type="button"
              id="dismissClosedPollBtn"
              class="engage-collapse-btn"
              aria-label="Dismiss poll"
              matTooltip="Dismiss poll"
              (click)="dismissPoll.emit(activePoll.id)"
            >
              <mat-icon aria-hidden="true">close</mat-icon>
            </button>
          } @else if (!hasActivity()) {
            <button
              type="button"
              class="engage-collapse-btn"
              aria-label="Minimize poll card"
              matTooltip="Minimize"
              (click)="toggleCollapse.emit()"
            >
              <mat-icon aria-hidden="true">expand_less</mat-icon>
            </button>
          }
        </div>
      </header>

      <div
        class="engage-status-bar"
        id="pollStatusBar"
        [attr.data-phase]="pollStatusCue().phase"
        aria-live="polite"
      >
        <span class="engage-status-primary">{{ pollStatusCue().statusText }}</span>
        <span class="engage-status-sep" aria-hidden="true">·</span>
        <span class="engage-status-next">{{ pollStatusCue().nextActionText }}</span>
      </div>

      <h2 class="engage-prompt" id="activePollQuestion" dir="auto">
        {{ activePoll.question }}
      </h2>

      <div class="poll-choice-list" role="group" aria-labelledby="activePollQuestion">
        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'A'"
          [disabled]="activePoll.status !== 'OPEN'"
          [attr.aria-pressed]="myPollVote() === 'A'"
          (click)="castVote('A')"
        >
          <span class="poll-choice-fill" [style.width.%]="percentA()" aria-hidden="true"></span>
          <span class="poll-choice-label">
            @if (myPollVote() === 'A') {
              <mat-icon aria-hidden="true">check_circle</mat-icon>
            }
            <span dir="auto">{{ activePoll.optionA }}</span>
          </span>
          <span class="poll-choice-stat">{{ percentA() }}% · {{ activePoll.countA }}</span>
        </button>

        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'B'"
          [disabled]="activePoll.status !== 'OPEN'"
          [attr.aria-pressed]="myPollVote() === 'B'"
          (click)="castVote('B')"
        >
          <span class="poll-choice-fill" [style.width.%]="percentB()" aria-hidden="true"></span>
          <span class="poll-choice-label">
            @if (myPollVote() === 'B') {
              <mat-icon aria-hidden="true">check_circle</mat-icon>
            }
            <span dir="auto">{{ activePoll.optionB }}</span>
          </span>
          <span class="poll-choice-stat">{{ percentB() }}% · {{ activePoll.countB }}</span>
        </button>
      </div>

      @if (canModerate() && activePoll.status !== 'OPEN') {
        <footer class="engage-card-actions">
          <button
            matButton="tonal"
            type="button"
            class="btn-banner-pill engage-primary-cta"
            (click)="openNewPoll.emit()"
          >
            New poll
          </button>
        </footer>
      }
    </article>
  `,
})
export class EngagementPollCard {
  readonly poll = input.required<RoomPoll>();
  readonly myPollVote = input<PollChoice | null | undefined>(null);
  readonly canModerate = input(false);
  readonly autopilotActive = input(false);
  readonly hasActivity = input(false);
  readonly mobileHidden = input(false);

  readonly vote = output<PollChoice>();
  readonly closePoll = output<string>();
  readonly dismissPoll = output<string>();
  readonly toggleAutopilot = output<void>();
  readonly toggleCollapse = output<void>();
  readonly openNewPoll = output<void>();

  readonly nativeMenuGroups = computed<readonly NativeActionMenuGroup[]>(() => [
    {
      items: [
        {
          id: 'toggle-autopilot',
          label: this.autopilotActive() ? 'Pause auto-pacing' : 'Resume auto-pacing',
          icon: this.autopilotActive() ? 'pause_circle' : 'play_circle',
        },
        { id: 'close-poll', label: 'Close poll', icon: 'stop_circle' },
      ],
    },
  ]);

  onNativeMenuSelect(id: string): void {
    if (id === 'toggle-autopilot') this.toggleAutopilot.emit();
    if (id === 'close-poll') this.closePoll.emit(this.poll().id);
  }

  readonly totalVotes = computed(() => this.poll().countA + this.poll().countB);
  readonly percentA = computed(() => {
    const total = this.totalVotes();
    return total === 0 ? 0 : Math.round((this.poll().countA / total) * 100);
  });
  readonly percentB = computed(() => {
    const total = this.totalVotes();
    return total === 0 ? 0 : Math.max(0, 100 - this.percentA());
  });
  readonly pollStatusCue = computed(() =>
    derivePollStatusCue({
      poll: this.poll(),
      myVote: this.myPollVote(),
      autopilotActive: this.autopilotActive(),
    }),
  );

  castVote(choice: PollChoice): void {
    if (this.poll().status === 'OPEN') {
      this.vote.emit(choice);
    }
  }
}
