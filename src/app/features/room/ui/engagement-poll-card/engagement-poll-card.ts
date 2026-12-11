import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { PollChoice, RoomPoll } from '../../../../shared/models/voice-room.model';
import { derivePollStatusCue } from '../../utils/engagement-status.utils';
import { EngagementIcon } from '../engagement-icon/engagement-icon';

@Component({
  selector: 'app-engagement-poll-card',
  imports: [EngagementIcon, MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  styleUrl: './engagement-poll-card.scss',
  template: `
    @let activePoll = poll();
    <article
      class="engage-card"
      id="pollEngagementCard"
      aria-labelledby="pollEngagementTitle"
      data-mode="POLL"
      [class.is-mobile-hidden]="mobileHidden()"
    >
      <header class="engage-card-head">
        <div class="engage-card-title-group">
          <app-engagement-icon kind="POLL" size="sm" />
          <span class="engage-card-title" id="pollEngagementTitle">Room poll</span>
          <span class="engage-card-meta">
            · {{ totalVotes() }} {{ totalVotes() === 1 ? 'vote' : 'votes' }}
          </span>
        </div>

        <div class="engage-card-head-right">
          @if (canModerate() && activePoll.status === 'OPEN') {
            <div class="engage-head-inline-actions" role="group" aria-label="Poll actions">
              <button
                matButton="text"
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
              matIconButton
              type="button"
              class="engage-collapse-btn engage-head-overflow-btn"
              id="pollMoreMenuBtn"
              aria-label="Poll options"
              matTooltip="Poll options"
              [matMenuTriggerFor]="pollMoreMenu"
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
                <span>{{
                  autopilotActive() ? 'Pause auto-pacing' : 'Resume auto-pacing'
                }}</span>
              </button>
              <button mat-menu-item type="button" (click)="closePoll.emit(activePoll.id)">
                <mat-icon aria-hidden="true">stop_circle</mat-icon>
                <span>Close poll</span>
              </button>
            </mat-menu>
          }

          @if (activePoll.status === 'CLOSED') {
            <button
              matIconButton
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
              matIconButton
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

      <div class="poll-choice-list segmented-list" role="group" aria-labelledby="activePollQuestion">
        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'A'"
          [class.is-leading]="leadingChoice() === 'A'"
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
          [class.is-leading]="leadingChoice() === 'B'"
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

      <p class="poll-result-line" role="status">{{ resultLine() }}</p>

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

  readonly totalVotes = computed(() => this.poll().countA + this.poll().countB);
  readonly percentA = computed(() => {
    const total = this.totalVotes();
    return total === 0 ? 0 : Math.round((this.poll().countA / total) * 100);
  });
  // Independent rounding: percentA + percentB may be 99 or 101, which is
  // honest for small counts (e.g. 1 of 3 = 33% vs 2 of 3 = 67%).
  readonly percentB = computed(() => {
    const total = this.totalVotes();
    return total === 0 ? 0 : Math.round((this.poll().countB / total) * 100);
  });
  readonly leadingChoice = computed<PollChoice | null>(() => {
    const { countA, countB } = this.poll();
    if (countA === countB) return null;
    return countA > countB ? 'A' : 'B';
  });
  readonly resultLine = computed(() => {
    const poll = this.poll();
    const total = this.totalVotes();
    const anonymous = 'Votes are anonymous — nobody sees who picked what.';
    if (total === 0) return `No votes yet. ${anonymous}`;
    if (poll.countA === poll.countB) {
      return `It's a tie — ${poll.countA} ${poll.countA === 1 ? 'vote' : 'votes'} each. ${anonymous}`;
    }
    const leader = this.leadingChoice();
    const label = leader === 'A' ? poll.optionA : poll.optionB;
    const margin = Math.abs(poll.countA - poll.countB);
    const verb = poll.status === 'OPEN' ? 'Leading' : 'Winner';
    return `${verb}: ${label} by ${margin} ${margin === 1 ? 'vote' : 'votes'} (${this.percentA()}%–${this.percentB()}%). ${anonymous}`;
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
