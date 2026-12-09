import { Component, input, output, signal } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import type { RoomListener, RoomSpeaker } from '../../models/live-room.model';
import { STORY_TWIST_STARTERS } from '../../data-access/engagement-suggestion-packs/story-chain-prompts';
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

export interface StorySummaryView {
  readonly lineCount: number;
  readonly targetBeats: number;
  readonly progressPercent: number;
  readonly goalReached: boolean;
  readonly contributorCount: number;
  readonly totalPoints: number;
}

@Component({
  selector: 'app-engagement-story-card',
  imports: [EngagementIcon, MatProgressBarModule],
  styleUrl: './engagement-story-card.scss',
  template: `
    <div class="engage-story-stem-box">
      <span class="engage-story-label">Story starter</span>
      <p class="engage-story-stem" dir="auto">“{{ prompt() }}”</p>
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
          <span class="engage-hud-stat" id="storyTotalPointsStat"> {{ sum.totalPoints }} pts </span>
        }
      </div>
      <mat-progress-bar
        class="engage-story-meter"
        mode="determinate"
        [value]="sum.progressPercent"
        aria-label="Story chain progress"
        [class.is-complete]="sum.goalReached"
      />
    </div>

    @if (entries().length > 0) {
      <ol class="engage-story-chain segmented-list" aria-label="Story continuations">
        @for (entry of entries(); track entry.id) {
          <li class="engage-story-line">
            <span class="engage-story-line-copy" dir="auto">
              <strong>{{ entry.author }}: </strong><span>{{ entry.text }}</span>
            </span>
            <span class="engage-story-line-pts" [class.is-twist]="entry.usedTwist">
              @if (entry.usedTwist) {
                Twist ·
              }
              {{ entry.points }} pts
            </span>
          </li>
        }
      </ol>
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
        <span>Continue out loud or add a line in chat.</span>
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
                dir="auto"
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
          <button
            type="button"
            class="engage-twist-chip"
            dir="auto"
            (click)="suggestTwist.emit(twist)"
          >
            {{ twist }}
          </button>
        }
      </div>
    } @else if (storyLineSubmitted()) {
      <p class="engage-participation-copy" role="status">Line added. Waiting for the next turn.</p>
    }
  `,
})
export class EngagementStoryCard {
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
  readonly suggestTwist = output<string>();
  private readonly failedAvatarKeys = signal<ReadonlySet<string>>(new Set());

  sendQuickLine(line: string): void {
    const clean = line.trim();
    if (!clean || !this.canContribute()) return;
    this.appendLine.emit(clean);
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
