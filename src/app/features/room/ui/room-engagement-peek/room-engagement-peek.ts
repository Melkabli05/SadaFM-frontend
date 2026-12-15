import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import type {
  EngagementSnapshot,
  PollChoice,
  RoomPoll,
} from '../../../../shared/models/voice-room.model';
import { EngagementIcon } from '../engagement-icon/engagement-icon';
import {
  buildEngagementPeekModel,
  type EngagementPeekButton,
  type HotSeatPeekMeta,
  type QuizChainPeekMeta,
  type QuizPeekMeta,
  type StoryPeekMeta,
  type TruthsPeekMeta,
  type WordPeekMeta,
} from '../../utils/room-engagement-peek.utils';

@Component({
  selector: 'app-room-engagement-peek',
  imports: [EngagementIcon, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule],
  templateUrl: './room-engagement-peek.html',
  styleUrl: './room-engagement-peek.scss',
})
export class RoomEngagementPeek {
  readonly snapshot = input<EngagementSnapshot | null>(null);
  readonly visiblePoll = input<RoomPoll | null>(null);
  readonly focus = input<'activity' | 'poll'>('activity');
  readonly canExpand = input(true);
  readonly workspace = input(false);
  readonly forceMinimized = input(false);
  readonly minimized = signal(false);
  readonly isMinimized = computed(() => this.forceMinimized() || this.minimized());
  readonly chainMeta = input<QuizChainPeekMeta | null>(null);
  readonly wordMeta = input<WordPeekMeta | null>(null);
  readonly quizMeta = input<QuizPeekMeta | null>(null);
  readonly truthsMeta = input<TruthsPeekMeta | null>(null);
  readonly storyMeta = input<StoryPeekMeta | null>(null);
  readonly hotSeatMeta = input<HotSeatPeekMeta | null>(null);

  readonly guess = output<{ readonly activityId: string; readonly choice: number }>();
  readonly votePoll = output<{ readonly pollId: string; readonly choice: PollChoice }>();
  readonly focusChange = output<'activity' | 'poll'>();
  readonly expand = output<void>();

  private readonly now = signal(Date.now());
  private readonly serverOffset = signal(0);

  readonly peek = computed(() =>
    buildEngagementPeekModel({
      snapshot: this.snapshot(),
      visiblePoll: this.visiblePoll(),
      focus: this.focus(),
      nowMs: this.now(),
      serverOffsetMs: this.serverOffset(),
      chainMeta: this.chainMeta(),
      wordMeta: this.wordMeta(),
      quizMeta: this.quizMeta(),
      truthsMeta: this.truthsMeta(),
      storyMeta: this.storyMeta(),
      hotSeatMeta: this.hotSeatMeta(),
    }),
  );

  constructor() {
    effect(() => {
      const state = this.snapshot();
      if (state) this.serverOffset.set(state.serverNow - Date.now());
    });

    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  togglePreview(): void {
    this.minimized.update((minimized) => !minimized);
  }

  keepFocus(event: MouseEvent): void {
    event.preventDefault();
  }

  onTapButton(btn: EngagementPeekButton): void {
    const model = this.peek();
    if (!model) return;
    if (btn.kind === 'poll') {
      this.votePoll.emit({ pollId: model.id, choice: btn.choice });
      return;
    }
    this.guess.emit({ activityId: model.id, choice: btn.choice });
  }

  onSwitchCard(): void {
    const target = this.peek()?.switchTarget;
    if (target) {
      this.focusChange.emit(target);
    }
  }
}
