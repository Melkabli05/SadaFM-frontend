import { Component, effect, ElementRef, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import {
  applyStoryTwist,
  STORY_TWIST_STARTERS,
} from '../../utils/room-engagement-suggestions';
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
  imports: [EngagementIcon, MatIconModule],
  template: `
    <div class="engage-story-stem-box">
      <span class="engage-story-label">Story starter</span>
      <p class="engage-story-stem">“{{ prompt() }}”</p>
    </div>

    @let sum = summary();
    <div class="engage-story-progress-box" [class.is-goal]="sum.goalReached">
      <div class="engage-story-progress-meta">
        <span class="engage-story-beat-label" id="storyProgressLabel">
          @if (sum.goalReached) {
            Goal reached · {{ sum.lineCount }} lines · {{ sum.contributorCount }}
            {{ sum.contributorCount === 1 ? 'speaker' : 'speakers' }}
          } @else {
            Beat {{ sum.lineCount }} of {{ sum.targetBeats }}
            @if (sum.contributorCount > 0) {
              · {{ sum.contributorCount }}
              {{ sum.contributorCount === 1 ? 'speaker' : 'speakers' }}
            }
          }
        </span>
        @if (sum.totalPoints > 0) {
          <span class="engage-hud-stat" id="storyTotalPointsStat">
            {{ sum.totalPoints }} pts
          </span>
        }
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

    @if (entries().length > 0) {
      <ol class="engage-story-chain" aria-label="Story continuations">
        @for (entry of entries(); track entry.id) {
          <li class="engage-story-line">
            <span class="engage-story-line-copy">
              <strong>{{ entry.author }}: </strong><span>{{ entry.text }}</span>
            </span>
            <span class="engage-story-line-pts" [class.is-twist]="entry.usedTwist">
              {{ entry.usedTwist ? 'Twist +' : '+' }}{{ entry.points }}
            </span>
          </li>
        }
      </ol>
    }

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
            <span>
              Contributors · {{ sum.contributors[0]!.isYou ? 'You' : sum.contributors[0]!.author }} ({{
                sum.contributors[0]!.points
              }}
              pts)
            </span>
          </span>
          <mat-icon aria-hidden="true">{{
            showContributors() ? 'expand_less' : 'expand_more'
          }}</mat-icon>
        </button>
        @if (showContributors()) {
          <ol class="engage-word-lb-list" aria-label="Story contributors">
            @for (person of sum.contributors; track person.key) {
              <li class="engage-word-lb-row" [class.is-you]="person.isYou">
                <span class="engage-word-lb-rank">#{{ $index + 1 }}</span>
                <span class="engage-word-lb-name">{{
                  person.isYou ? 'You' : person.author
                }}</span>
                <span class="engage-word-lb-meta">
                  <span>{{ person.lineCount }} {{ person.lineCount === 1 ? 'line' : 'lines' }}</span>
                  <strong>{{ person.points }} pts</strong>
                </span>
              </li>
            }
          </ol>
        }
      </div>
    }

    <div class="engage-chain-turn">
      @if (chainSpeaker(); as turnSpeaker) {
        <span class="engage-mini-avatar" [class]="turnSpeaker.chipClass" aria-hidden="true">
          @if (avatarSrc(turnSpeaker); as url) {
            <img
              [src]="url"
              alt=""
              referrerpolicy="no-referrer"
              (error)="markAvatarFailed(turnSpeaker.id, url)"
            />
          } @else {
            {{ turnSpeaker.initial }}
          }
        </span>
        <span>
          {{
            turnSpeaker.id === currentUserId()
              ? 'Your turn — keep it rolling!'
              : turnSpeaker.name + "'s turn"
          }}
          @if (nextChainSpeaker(); as nextChain) {
            @if (nextChain.id !== turnSpeaker.id) {
              · Next: {{ nextChain.name }}
            }
          }
        </span>
      } @else {
        <app-engagement-icon kind="MIC" size="xs" [bare]="true" />
        <span>Continue out loud or drop a line below.</span>
      }
    </div>

    @if (canContribute()) {
      @if (continuations().length > 0) {
        <div class="engage-story-quick-lines" role="group" aria-label="1-tap story lines">
          <span class="engage-story-quick-label">Tap to continue</span>
          <div class="engage-story-quick-list">
            @for (line of continuations(); track line) {
              <button
                type="button"
                class="engage-story-quick-btn"
                (click)="sendQuickLine(line)"
              >
                {{ line }}
              </button>
            }
          </div>
        </div>
      }
      <div class="engage-twist-row" role="group" aria-label="Quick story starters">
        @for (twist of twistStarters(); track twist) {
          <button type="button" class="engage-twist-chip" (click)="useTwist(twist)">
            {{ twist }}
          </button>
        }
      </div>
      <form class="engage-story-form" (submit)="submitLine($event)">
        <input
          type="text"
          id="storyChainInput"
          class="engage-story-input"
          maxlength="140"
          enterkeyhint="send"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)"
          placeholder="What happens next…"
          aria-label="Add a sentence to the story"
          autocomplete="off"
        />
        <button
          type="submit"
          id="submitStoryLineBtn"
          class="engage-story-send"
          [disabled]="!draft().trim()"
        >
          Add
        </button>
      </form>
    } @else if (storyLineSubmitted()) {
      <p class="engage-participation-copy" role="status">Line added. Waiting for the next turn.</p>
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
  readonly continuations = input<readonly string[]>([]);
  readonly twistStarters = input<readonly string[]>(STORY_TWIST_STARTERS);

  readonly appendLine = output<string>();

  readonly draft = signal('');
  readonly showContributors = signal(false);
  private readonly failedAvatarKeys = signal<ReadonlySet<string>>(new Set());

  constructor() {
    effect(() => {
      if (!this.canContribute()) this.draft.set('');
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

  avatarSrc(person: { readonly id: string; readonly avatarUrl?: string | null }): string | null {
    const url = person.avatarUrl?.trim();
    if (!url) return null;
    return this.failedAvatarKeys().has(`${person.id}:${url}`) ? null : url;
  }

  markAvatarFailed(personId: string, url: string): void {
    const key = `${personId}:${url}`;
    if (this.failedAvatarKeys().has(key)) return;
    this.failedAvatarKeys.update((prev) => new Set(prev).add(key));
  }
}
