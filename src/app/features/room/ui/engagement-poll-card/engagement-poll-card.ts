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
            @if (resultsHidden()) {
              · results hidden until it closes
            } @else {
              · {{ totalVotes() }} {{ totalVotes() === 1 ? 'vote' : 'votes' }}
            }
            @if (!anonymous()) {
              · names shown
            }
            @if (secondsLeft() !== null && activePoll.status === 'OPEN') {
              · closes in {{ closesInLabel() }}
            }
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
              matTooltip="Minimize poll card"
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

      @if (privacyLine()) {
        <p class="poll-privacy-line" role="note">{{ privacyLine() }}</p>
      }

      <div class="poll-choice-list segmented-list" role="group" aria-labelledby="activePollQuestion">
        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'A'"
          [class.is-leading]="leadingChoice() === 'A'"
          [attr.aria-disabled]="activePoll.status !== 'OPEN' || deadlinePassed() ? 'true' : null"
          [attr.aria-pressed]="myPollVote() === 'A'"
          aria-labelledby="poll-option-a"
          aria-describedby="poll-result-a"
          (click)="castVote('A')"
        >
          <span class="poll-choice-fill" [style.width.%]="percentA()" aria-hidden="true"></span>
          <span class="poll-choice-label">
            @if (myPollVote() === 'A') {
              <mat-icon aria-hidden="true">check_circle</mat-icon>
            }
            <span dir="auto" id="poll-option-a">{{ activePoll.optionA }}</span>
          </span>
          <span class="poll-choice-stat" id="poll-result-a">
            @if (resultsHidden()) {
              Results hidden
            } @else {
              {{ percentA() }}% · {{ activePoll.countA }}<span class="sr-only">
                {{ activePoll.countA === 1 ? 'vote' : 'votes' }}
              </span>
            }
          </span>
        </button>

        <button
          type="button"
          class="poll-choice-btn"
          [class.is-picked]="myPollVote() === 'B'"
          [class.is-leading]="leadingChoice() === 'B'"
          [attr.aria-disabled]="activePoll.status !== 'OPEN' || deadlinePassed() ? 'true' : null"
          [attr.aria-pressed]="myPollVote() === 'B'"
          aria-labelledby="poll-option-b"
          aria-describedby="poll-result-b"
          (click)="castVote('B')"
        >
          <span class="poll-choice-fill" [style.width.%]="percentB()" aria-hidden="true"></span>
          <span class="poll-choice-label">
            @if (myPollVote() === 'B') {
              <mat-icon aria-hidden="true">check_circle</mat-icon>
            }
            <span dir="auto" id="poll-option-b">{{ activePoll.optionB }}</span>
          </span>
          <span class="poll-choice-stat" id="poll-result-b">
            @if (resultsHidden()) {
              Results hidden
            } @else {
              {{ percentB() }}% · {{ activePoll.countB }}<span class="sr-only">
                {{ activePoll.countB === 1 ? 'vote' : 'votes' }}
              </span>
            }
          </span>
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

      <p class="poll-result-line">{{ resultLine() }}</p>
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
  readonly secondsLeft = computed<number | null>(() => {
    const endsAt = this.poll().endsAt;
    if (endsAt == null) return null;
    const now = this.serverNowMs() || Date.now();
    return Math.max(0, Math.ceil((endsAt - now) / 1000));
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
  readonly privacyLine = computed<string | null>(() => {
    if (!this.anonymous()) {
      return this.resultsHidden()
        ? 'Names are shown when this poll closes — everyone will see who picked what. Results are hidden until then.'
        : 'Names are shown — everyone in the room sees who picked what.';
    }
    return this.resultsHidden()
      ? 'Votes are anonymous, and results stay hidden until the poll closes.'
      : 'Votes are anonymous — nobody sees who picked what.';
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
  readonly resultLine = computed(() => {
    const poll = this.poll();
    const total = this.totalVotes();
    if (this.resultsHidden()) {
      return this.myPollVote()
        ? 'Vote saved. Results will show when the poll closes.'
        : 'Results will show when the poll closes.';
    }
    if (this.deadlinePassed()) {
      return 'Voting time is up. Final results will show when the poll closes.';
    }
    if (total === 0) return 'No votes yet.';
    if (poll.countA === poll.countB) {
      return `It's a tie — ${poll.countA} ${poll.countA === 1 ? 'vote' : 'votes'} each.`;
    }
    const leader = this.leadingChoice();
    const label = leader === 'A' ? poll.optionA : poll.optionB;
    const margin = Math.abs(poll.countA - poll.countB);
    const verb = poll.status === 'OPEN' ? 'Leading' : 'Winner';
    // Leader's share first, so the percentages match the named option.
    const leaderPercent = leader === 'A' ? this.percentA() : this.percentB();
    const otherPercent = leader === 'A' ? this.percentB() : this.percentA();
    return `${verb}: ${label} by ${margin} ${margin === 1 ? 'vote' : 'votes'} (${leaderPercent}%–${otherPercent}%).`;
  });
  readonly pollStatusCue = computed(() =>
    derivePollStatusCue({
      poll: this.poll(),
      myVote: this.myPollVote(),
      autopilotActive: this.autopilotActive(),
    }),
  );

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
