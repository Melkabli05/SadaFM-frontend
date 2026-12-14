import { Component, computed, input, output, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { PollChoice, RoomPoll } from '../../../../shared/models/voice-room.model';
import { EngagementIcon } from '../engagement-icon/engagement-icon';

@Component({
  selector: 'app-engagement-poll-card',
  imports: [EngagementIcon, MatButtonModule, MatIconModule, MatMenuModule, MatProgressBarModule, MatTooltipModule],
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
      @if (activePoll.status === 'OPEN' && pollDeadline() !== null) {
        <mat-progress-bar
          class="engage-card-progress"
          mode="determinate"
          [value]="pollProgressPercent()"
          aria-label="Poll time remaining"
          [attr.aria-valuetext]="closesInLabel()"
          [class.is-ending]="secondsLeft() !== null && secondsLeft()! <= 10"
        />
      }
      <header class="engage-card-head">
        <div class="engage-card-title-group">
          <app-engagement-icon kind="POLL" size="sm" />
          <span class="engage-card-title" id="pollEngagementTitle">Room poll</span>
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
              matTooltip="Minimize poll card"
              (click)="toggleCollapse.emit()"
            >
              <mat-icon aria-hidden="true">expand_less</mat-icon>
            </button>
          }
        </div>
      </header>

      @if (statusText(); as status) {
        <div class="engage-status-bar" id="pollStatusBar">
          <span class="engage-status-primary">{{ status }}</span>
        </div>
      }

      <h2 class="engage-prompt" id="activePollQuestion" dir="auto">
        {{ activePoll.question }}
      </h2>

      @if (!anonymous()) {
        <p class="poll-privacy-line" role="note" id="pollPrivacyNote">{{ privacyLine() }}</p>
      }

      <div
        class="poll-choice-list segmented-list"
        role="group"
        aria-labelledby="activePollQuestion"
        [attr.aria-describedby]="anonymous() ? null : 'pollPrivacyNote'"
      >
        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'A'"
          [class.is-leading]="leadingChoice() === 'A'"
          [attr.aria-disabled]="activePoll.status !== 'OPEN' || deadlinePassed() ? 'true' : null"
          [attr.aria-pressed]="myPollVote() === 'A'"
          aria-labelledby="poll-option-a"
          [attr.aria-describedby]="resultsHidden() ? null : 'poll-result-a'"
          (click)="castVote('A')"
        >
          <span class="poll-choice-fill" [style.width.%]="percentA()" aria-hidden="true"></span>
          <span class="poll-choice-label">
            @if (myPollVote() === 'A') {
              <mat-icon aria-hidden="true">check_circle</mat-icon>
            }
            <span dir="auto" id="poll-option-a">{{ activePoll.optionA }}</span>
          </span>
          @if (!resultsHidden()) {
            <span class="poll-choice-stat" id="poll-result-a">
              {{ percentA() }}% · {{ activePoll.countA }}<span class="sr-only">
                {{ activePoll.countA === 1 ? 'vote' : 'votes' }}
              </span>
            </span>
          }
        </button>

        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'B'"
          [class.is-leading]="leadingChoice() === 'B'"
          [attr.aria-disabled]="activePoll.status !== 'OPEN' || deadlinePassed() ? 'true' : null"
          [attr.aria-pressed]="myPollVote() === 'B'"
          aria-labelledby="poll-option-b"
          [attr.aria-describedby]="resultsHidden() ? null : 'poll-result-b'"
          (click)="castVote('B')"
        >
          <span class="poll-choice-fill" [style.width.%]="percentB()" aria-hidden="true"></span>
          <span class="poll-choice-label">
            @if (myPollVote() === 'B') {
              <mat-icon aria-hidden="true">check_circle</mat-icon>
            }
            <span dir="auto" id="poll-option-b">{{ activePoll.optionB }}</span>
          </span>
          @if (!resultsHidden()) {
            <span class="poll-choice-stat" id="poll-result-b">
              {{ percentB() }}% · {{ activePoll.countB }}<span class="sr-only">
                {{ activePoll.countB === 1 ? 'vote' : 'votes' }}
              </span>
            </span>
          }
        </button>
      </div>

      @if (!anonymous() && !resultsHidden()) {
        <div class="poll-voters">
          <p>
            <span dir="auto">{{ activePoll.optionA }}</span>:
            {{ voterNamesFor('A') || 'No votes yet' }}
          </p>
          <p>
            <span dir="auto">{{ activePoll.optionB }}</span>:
            {{ voterNamesFor('B') || 'No votes yet' }}
          </p>
        </div>
      }

      <span class="sr-only" role="status">
        @if (deadlinePassed()) {
          Voting time is up.
        }
      </span>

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
  /** Display names by user id, for named polls. */
  readonly voterNames = input<ReadonlyMap<string, string>>(new Map());
  /** Ticking server clock (epoch millis) for the deadline countdown. */
  readonly serverNowMs = input(0);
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

  readonly anonymous = computed(() => this.poll().anonymous !== false);
  readonly resultsHidden = computed(
    () => this.poll().resultsHidden === true && this.poll().status === 'OPEN',
  );
  readonly pollDeadline = computed(() => this.poll().endsAt ?? null);
  readonly secondsLeft = computed<number | null>(() => {
    const remaining = this.pollRemainingMs();
    return remaining === null ? null : Math.ceil(remaining / 1000);
  });
  private readonly pollRemainingMs = computed(() => {
    const deadline = this.pollDeadline();
    return deadline === null ? null : Math.max(0, deadline - (this.serverNowMs() || Date.now()));
  });
  // The poll contract exposes only the deadline, so track time from first display.
  private readonly observedPollDuration = computed(() => {
    const deadline = this.pollDeadline();
    return deadline === null ? 0 : Math.max(1000, untracked(this.pollRemainingMs) ?? 0);
  });
  readonly pollProgressPercent = computed(() => {
    const duration = this.observedPollDuration();
    return duration === 0 ? 0 : Math.min(100, Math.round(((this.pollRemainingMs() ?? 0) / duration) * 100));
  });
  readonly deadlinePassed = computed(
    () => this.poll().status === 'OPEN' && this.secondsLeft() === 0,
  );
  readonly closesInLabel = computed(() => {
    const seconds = this.secondsLeft() ?? 0;
    if (seconds < 60) return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return rest === 0
      ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
      : `${minutes}m ${rest}s`;
  });
  readonly privacyLine = computed(() =>
    this.resultsHidden()
      ? 'Voter names will be visible when the poll closes.'
      : 'Voter names are visible to everyone in the room.',
  );
  readonly statusText = computed(() => {
    if (this.poll().status === 'CLOSED') return null;
    if (this.deadlinePassed()) return 'Voting has ended.';
    return this.resultsHidden() ? 'Results hidden until closing.' : null;
  });
  readonly totalVotes = computed(() => this.poll().countA + this.poll().countB);
  readonly percentA = computed(() => {
    if (this.resultsHidden()) return 0;
    const total = this.totalVotes();
    return total === 0 ? 0 : Math.round((this.poll().countA / total) * 100);
  });
  // Independent rounding: percentA + percentB may be 99 or 101, which is
  // honest for small counts (e.g. 1 of 3 = 33% vs 2 of 3 = 67%).
  readonly percentB = computed(() => {
    if (this.resultsHidden()) return 0;
    const total = this.totalVotes();
    return total === 0 ? 0 : Math.round((this.poll().countB / total) * 100);
  });
  readonly leadingChoice = computed<PollChoice | null>(() => {
    if (this.resultsHidden()) return null;
    const { countA, countB } = this.poll();
    if (countA === countB) return null;
    return countA > countB ? 'A' : 'B';
  });
  voterNamesFor(choice: PollChoice): string {
    const ids = (choice === 'A' ? this.poll().votersA : this.poll().votersB) ?? [];
    const names = this.voterNames();
    return ids.map((id) => names.get(id) ?? 'someone who left').join(', ');
  }

  castVote(choice: PollChoice): void {
    if (this.poll().status === 'OPEN' && !this.deadlinePassed()) {
      this.vote.emit(choice);
    }
  }
}
