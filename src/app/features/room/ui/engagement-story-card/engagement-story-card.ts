import { Component, ElementRef, inject, input, model, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import type { StoryConsent, StoryStatus } from '../../../../shared/models/voice-room.model';
import { applyStoryTwist, STORY_TWIST_STARTERS } from '../../utils/room-engagement-suggestions';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import { EngagementIcon } from '../engagement-icon/engagement-icon';

export interface StoryLineView {
  readonly id: string;
  readonly authorId: string;
  readonly author: string;
  readonly text: string;
  readonly isYou: boolean;
  readonly points: number;
  readonly usedTwist: boolean;
}

export interface StoryContributorView {
  readonly key: string;
  readonly author: string;
  readonly lineCount: number;
  readonly twistCount: number;
  readonly points: number;
  readonly isYou: boolean;
}

export interface StorySummaryView {
  readonly lineCount: number;
  readonly targetBeats: number;
  readonly progressPercent: number;
  readonly goalReached: boolean;
  readonly contributorCount: number;
  readonly totalPoints: number;
  readonly contributors: readonly StoryContributorView[];
}

@Component({
  selector: 'app-engagement-story-card',
  imports: [EngagementIcon, MatIconModule, UserAvatar],
  template: `
    <div class="engage-story-stem-box">
      <span class="engage-story-label">The story so far</span>
      <p class="engage-story-stem" dir="auto">“{{ prompt() }}”</p>
      @if (entries().length > 0) {
        <ol class="engage-story-chain" aria-label="Story continuations">
          @for (entry of entries(); track entry.id) {
            <li class="engage-story-line">
              <span class="engage-story-line-copy">
                <strong
                  ><bdi>{{ entry.author }}</bdi></strong
                >
                <span dir="auto">{{ entry.text }}</span>
              </span>
              @if (showContributors()) {
                <span class="engage-story-line-pts" [class.is-twist]="entry.usedTwist">
                  {{ entry.usedTwist ? 'Twist +' : '+' }}{{ entry.points }} pts
                </span>
              }
            </li>
          }
        </ol>
      }
    </div>

    @let sum = summary();
    <div class="engage-story-progress-box" [class.is-goal]="sum.goalReached">
      <div class="engage-story-progress-meta">
        <span class="engage-story-beat-label" id="storyProgressLabel">
          @if (sum.goalReached) {
            Goal reached · {{ sum.lineCount }} {{ sum.lineCount === 1 ? 'line' : 'lines' }} ·
            {{ sum.contributorCount }}
            {{ sum.contributorCount === 1 ? 'contributor' : 'contributors' }}
          } @else if (sum.targetBeats > 0) {
            {{ sum.lineCount }} of {{ sum.targetBeats }} lines
            @if (sum.contributorCount > 0) {
              · {{ sum.contributorCount }}
              {{ sum.contributorCount === 1 ? 'contributor' : 'contributors' }}
            }
          } @else {
            {{ sum.lineCount }} {{ sum.lineCount === 1 ? 'line' : 'lines' }} so far
          }
        </span>
      </div>
      <div
        class="engage-story-meter"
        role="progressbar"
        aria-label="Story chain progress"
        [attr.aria-valuemin]="0"
        [attr.aria-valuemax]="sum.targetBeats"
        [attr.aria-valuenow]="sum.lineCount"
        [class.is-complete]="sum.goalReached"
      >
        <span [style.width.%]="sum.progressPercent"></span>
      </div>
    </div>

    @if (sum.contributors.length > 0) {
      <div class="engage-word-leaderboard">
        <button
          type="button"
          id="toggleStoryContributorsBtn"
          class="engage-word-lb-toggle"
          [attr.aria-expanded]="showContributors()"
          (click)="toggleContributors()"
        >
          <span class="engage-word-lb-summary">
            <mat-icon class="engage-inline-icon" aria-hidden="true">leaderboard</mat-icon>
            <span>Contributor details</span>
          </span>
          <mat-icon aria-hidden="true">{{
            showContributors() ? 'expand_less' : 'expand_more'
          }}</mat-icon>
        </button>
        @if (showContributors()) {
          @if (sum.totalPoints > 0) {
            <p class="engage-story-label" id="storyTotalPointsStat">{{ sum.totalPoints }} points</p>
          }
          <ol class="engage-word-lb-list" aria-label="Story contributors">
            @for (person of sum.contributors; track person.key) {
              <li class="engage-word-lb-row" [class.is-you]="person.isYou">
                <span class="engage-word-lb-rank">#{{ $index + 1 }}</span>
                <span class="engage-word-lb-name">{{ person.isYou ? 'You' : person.author }}</span>
                <span class="engage-word-lb-meta">
                  <span
                    >{{ person.lineCount }} {{ person.lineCount === 1 ? 'line' : 'lines' }}</span
                  >
                  <strong>{{ person.points }} points</strong>
                </span>
              </li>
            }
          </ol>
        }
      </div>
    }

    <div class="engage-chain-turn">
      @if (chainSpeaker(); as turnSpeaker) {
        <app-user-avatar
          class="engage-mini-avatar"
          [avatarUrl]="turnSpeaker.avatarUrl"
          [name]="turnSpeaker.name"
          [fallbackText]="turnSpeaker.initial"
          [chipClass]="turnSpeaker.chipClass"
          aria-hidden="true"
        />
        <span>
          {{ turnSpeaker.id === currentUserId() ? 'Your turn' : turnSpeaker.name + "'s turn" }}
          @if (nextChainSpeaker(); as nextChain) {
            @if (nextChain.id !== turnSpeaker.id) {
              · Next:
              {{ nextChain.id === currentUserId() ? 'you' : nextChain.name }}
            }
          }
        </span>
      } @else {
        <app-engagement-icon kind="MIC" size="xs" [bare]="true" />
        <span>{{
          canContribute() ? 'Your turn — add the next line below.' : 'Waiting for the next turn.'
        }}</span>
      }
    </div>

    @if (status() === 'COMPLETED') {
      <div class="engage-story-completed" role="status">
        <p><strong>Story finished.</strong></p>
        @if (isContributor()) {
          <p id="storyConsentLabel">
            Can we share your lines outside this room?
            @if (!myConsent()) {
              Until you choose, your lines stay out of any shared copy.
            }
          </p>
          <div class="engage-story-consent-row" role="group" aria-labelledby="storyConsentLabel">
            <button
              type="button"
              id="storyConsentIncludeBtn"
              class="engage-story-consent-btn"
              [class.is-selected]="myConsent() === 'INCLUDE_NAME'"
              [attr.aria-pressed]="myConsent() === 'INCLUDE_NAME'"
              (click)="consentChange.emit('INCLUDE_NAME')"
            >
              @if (myConsent() === 'INCLUDE_NAME') {
                <mat-icon aria-hidden="true">check</mat-icon>
              }
              Share with my name
            </button>
            <button
              type="button"
              id="storyConsentAnonymousBtn"
              class="engage-story-consent-btn"
              [class.is-selected]="myConsent() === 'ANONYMOUS'"
              [attr.aria-pressed]="myConsent() === 'ANONYMOUS'"
              (click)="consentChange.emit('ANONYMOUS')"
            >
              @if (myConsent() === 'ANONYMOUS') {
                <mat-icon aria-hidden="true">check</mat-icon>
              }
              Share anonymously
            </button>
            <button
              type="button"
              id="storyConsentExcludeBtn"
              class="engage-story-consent-btn"
              [class.is-selected]="myConsent() === 'EXCLUDE'"
              [attr.aria-pressed]="myConsent() === 'EXCLUDE'"
              (click)="consentChange.emit('EXCLUDE')"
            >
              @if (myConsent() === 'EXCLUDE') {
                <mat-icon aria-hidden="true">check</mat-icon>
              }
              Don't share my lines
            </button>
          </div>
        }
        <button
          type="button"
          id="copySharedStoryBtn"
          class="engage-story-consent-btn"
          [disabled]="!sharedStoryText()"
          (click)="copySharedStory()"
        >
          {{ copiedShared() ? 'Copied' : 'Copy shared story' }}
        </button>
        <p class="engage-participation-copy">
          @if (sharedStoryText()) {
            A shared copy includes only lines people agreed to share.
          } @else {
            Nothing to copy yet — no one has agreed to share their lines.
          }
        </p>
      </div>
    } @else if (canFinish()) {
      <button
        type="button"
        id="finishStoryBtn"
        class="engage-story-finish"
        (click)="finishStory.emit()"
      >
        Finish story
      </button>
    }

    @if (status() !== 'COMPLETED' && canContribute()) {
      @if (continuations().length > 0) {
        <div class="engage-story-quick-lines" role="group" aria-label="Suggested next lines">
          <span class="engage-story-quick-label">Tap to continue</span>
          <div class="engage-story-quick-list">
            @for (line of continuations(); track line) {
              <button type="button" class="engage-story-quick-btn" (click)="sendQuickLine(line)">
                {{ line }}
              </button>
            }
          </div>
        </div>
      }
      <div class="engage-twist-row" role="group" aria-label="Story twist starters">
        @for (twist of twistStarters(); track twist) {
          <button type="button" class="engage-twist-chip" (click)="useTwist(twist)">
            {{ twist }}
          </button>
        }
      </div>
      <form class="engage-story-form" (submit)="submitLine($event)">
        <label class="sr-only" for="storyChainInput">Add a sentence to the story</label>
        <input
          type="text"
          id="storyChainInput"
          class="engage-story-input"
          maxlength="140"
          enterkeyhint="send"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)"
          dir="auto"
          placeholder="What happens next?"
          aria-label="Add a sentence to the story"
          autocomplete="off"
        />
        <button
          type="submit"
          id="submitStoryLineBtn"
          class="engage-story-send"
          [disabled]="!draft().trim()"
        >
          Add to story
        </button>
      </form>
    } @else if (storyLineSubmitted()) {
      <p class="engage-participation-copy" role="status">
        Line added. Waiting for the next speaker.
      </p>
    }
  `,
})
export class EngagementStoryCard {
  private readonly hostElement = inject(ElementRef<HTMLElement>);

  readonly prompt = input<string | null>(null);
  readonly entries = input<readonly StoryLineView[]>([]);
  readonly summary = input.required<StorySummaryView>();
  readonly chainSpeaker = input<RoomSpeaker | RoomListener | null>(null);
  readonly nextChainSpeaker = input<RoomSpeaker | null>(null);
  readonly currentUserId = input('');
  readonly canContribute = input(false);
  readonly storyLineSubmitted = input(false);
  readonly status = input<StoryStatus>('ACTIVE');
  /** Host only, and only once at least one line exists. */
  readonly canFinish = input(false);
  readonly isContributor = input(false);
  readonly myConsent = input<StoryConsent | null>(null);
  /** userId -> consent, for building the shared/export copy. */
  readonly consents = input<Readonly<Record<string, StoryConsent>>>({});
  readonly authorId = input('');
  readonly continuations = input<readonly string[]>([]);
  readonly twistStarters = input<readonly string[]>(STORY_TWIST_STARTERS);

  readonly appendLine = output<string>();
  readonly finishStory = output<void>();
  readonly consentChange = output<StoryConsent>();
  readonly suggestTwist = output<string>();

  readonly copiedShared = signal(false);

  readonly draft = model('');
  readonly showContributors = signal(false);

  /** Shared/export copy: drops EXCLUDE and never-asked lines, hides ANONYMOUS names. */
  sharedStoryText(): string {
    const lines: string[] = [];
    const starterConsent = this.consents()[this.authorId()];
    if (this.prompt() && (starterConsent === 'INCLUDE_NAME' || starterConsent === 'ANONYMOUS')) {
      lines.push(this.prompt()!);
    }
    for (const entry of this.entries()) {
      const consent = this.consents()[entry.authorId];
      if (consent === 'INCLUDE_NAME') lines.push(`${entry.author}: ${entry.text}`);
      else if (consent === 'ANONYMOUS') lines.push(entry.text);
    }
    return lines.join('\n');
  }

  copySharedStory(): void {
    const text = this.sharedStoryText();
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      this.copiedShared.set(true);
      setTimeout(() => this.copiedShared.set(false), 2000);
    });
  }

  toggleContributors(): void {
    this.showContributors.update((v) => !v);
  }

  sendQuickLine(line: string): void {
    const clean = line.trim();
    if (!clean || !this.canContribute()) return;
    this.appendLine.emit(clean);
  }

  useTwist(twist: string): void {
    if (!this.canContribute()) return;
    this.draft.set(applyStoryTwist(this.draft(), twist));
    this.suggestTwist.emit(twist);
    const inputEl = this.hostElement.nativeElement.querySelector(
      '#storyChainInput',
    ) as HTMLInputElement | null;
    inputEl?.focus();
  }

  submitLine(event?: Event): void {
    event?.preventDefault();
    const cleaned = this.draft().trim();
    if (!cleaned || !this.canContribute()) return;
    this.appendLine.emit(cleaned);
  }
}
