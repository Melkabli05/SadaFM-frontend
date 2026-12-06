import { DestroyRef, effect, inject, Injectable, untracked, type Signal } from '@angular/core';
import type { EngagementSnapshot, RoomPoll } from '../../../shared/models/voice-room.model';
import type { RoomSpeaker } from '../models/live-room.model';
import {
  CLOSED_POLL_AUTO_DISMISS_MS,
  computeChoiceRevealDelayMs,
  computeHotSeatRotationDelayMs,
  computePollCloseDelayMs,
  computeStoryAdvanceDelayMs,
  computeWordStepDelayMs,
  HOT_SEAT_SPEAKING_GRACE_MS,
} from '../utils/engagement-autopilot.utils';

export interface EngagementAutopilotContext {
  readonly snapshot: Signal<EngagementSnapshot | null>;
  readonly activity: Signal<EngagementSnapshot['activity'] | null>;
  readonly visiblePoll: Signal<RoomPoll | null>;
  readonly canModerate: Signal<boolean>;
  readonly isHost: Signal<boolean>;
  readonly autopilotActive: Signal<boolean>;
  readonly totalPeopleInRoom: Signal<number>;
  readonly activityTotalVotes: Signal<number>;
  readonly speakers: Signal<readonly RoomSpeaker[]>;
  readonly activeTurnSpeaker: Signal<RoomSpeaker | null>;
  readonly chainSpeaker: Signal<
    RoomSpeaker | { readonly id: string; readonly speaking?: boolean } | null
  >;
  readonly nextChainSpeaker: Signal<RoomSpeaker | null>;
  readonly storyEntriesCount: Signal<number>;
  readonly wordSolversCount: Signal<number>;
  readonly isQuizRevealed: Signal<boolean>;
  readonly isTruthsRevealed: Signal<boolean>;
  readonly isWordChallengeRevealed: Signal<boolean>;
  readonly quizChainRemaining: Signal<number>;
  readonly wordChainRemaining: Signal<number>;
  readonly serverOffset: Signal<number>;
  readonly activityServerOffset: Signal<number>;
  readonly pollAutoCloseMs: Signal<number>;
  readonly quizAutoRevealMs: Signal<number>;
  readonly truthsAutoRevealMs: Signal<number>;
  readonly wordHintDelayMs: Signal<number>;
  readonly wordAutoRevealAfterSolveMs: Signal<number>;
  readonly wordChainAdvanceDelayMs: Signal<number>;
  readonly storyTurnAutoAdvanceMs: Signal<number>;
  readonly closedPollAutoDismissMs: Signal<number>;
  readonly onClosePoll: (pollId: string) => void;
  readonly onDismissClosedPoll: (pollId: string) => void;
  readonly onNextTurn: (activityId: string, speakerUserId?: string) => void;
  readonly onRevealChoiceGame: (activityId: string) => void;
  readonly onRevealWordChallenge: (activityId: string) => void;
  readonly onAdvanceQuizChain: (activityId: string) => void;
  readonly onEndQuizGame: (activityId: string) => void;
  readonly onRevealNextWordLetter: () => void;
  readonly onAdvanceWordChain: () => void;
}

/**
 * Component-scoped pacing controller for active room games and polls.
 * Keeps timer orchestration reactive without bloating panel presentation logic.
 */
@Injectable()
export class EngagementAutopilot {
  private readonly destroyRef = inject(DestroyRef);
  private readonly autoActedKeys = new Set<string>();
  private readonly stateObservedAt = new Map<string, number>();

  hasActed(key: string): boolean {
    return this.autoActedKeys.has(key);
  }

  markActed(key: string): void {
    this.autoActedKeys.add(key);
  }

  observeStateTimestamp(key: string): number {
    const existing = this.stateObservedAt.get(key);
    if (existing !== undefined) return existing;
    const now = Date.now();
    if (this.stateObservedAt.size > 40) {
      const oldest = this.stateObservedAt.keys().next().value;
      if (oldest) this.stateObservedAt.delete(oldest);
    }
    this.stateObservedAt.set(key, now);
    return now;
  }

  bind(ctx: EngagementAutopilotContext): void {
    // 1. Poll auto-close when everyone votes or timer expires
    effect((onCleanup) => {
      const activePoll = ctx.visiblePoll();
      if (!activePoll || activePoll.status !== 'OPEN') return;
      if (!ctx.autopilotActive() || !ctx.canModerate()) return;

      const observedAt = this.observeStateTimestamp(`poll:${activePoll.id}:${activePoll.status}`);
      const actionKey = `closePoll:${activePoll.id}`;
      if (this.autoActedKeys.has(actionKey)) return;

      const delay = computePollCloseDelayMs({
        peopleCount: ctx.totalPeopleInRoom(),
        totalVotes: activePoll.countA + activePoll.countB,
        observedAtMs: observedAt,
        nowMs: Date.now(),
        pollAutoCloseMs: ctx.pollAutoCloseMs(),
        isHost: ctx.isHost(),
      });

      const timer = setTimeout(() => {
        if (this.autoActedKeys.has(actionKey)) return;
        this.autoActedKeys.add(actionKey);
        ctx.onClosePoll(activePoll.id);
      }, delay);
      onCleanup(() => clearTimeout(timer));
    });

    // 2. Closed poll gentle auto-dismiss (12s default)
    effect((onCleanup) => {
      const activePoll = ctx.visiblePoll();
      if (!activePoll || activePoll.status !== 'CLOSED') return;
      const dismissAfter = ctx.closedPollAutoDismissMs();
      if (dismissAfter <= 0) return;

      const observedAt = this.observeStateTimestamp(`pollClosed:${activePoll.id}`);
      const remaining = Math.max(0, dismissAfter - (Date.now() - observedAt));
      const timer = setTimeout(
        () => {
          ctx.onDismissClosedPoll(activePoll.id);
        },
        Math.min(remaining, Math.max(dismissAfter, CLOSED_POLL_AUTO_DISMISS_MS)),
      );
      onCleanup(() => clearTimeout(timer));
    });

    // 3. Hot Seat (voice-aware grace) & Story Chain turn rotation
    effect((onCleanup) => {
      const active = ctx.activity();
      if (!active || !ctx.canModerate() || !ctx.autopilotActive()) return;

      if (active.type === 'HOT_SEAT' && active.endsAt != null) {
        const currentSpot = ctx.activeTurnSpeaker();
        const currentSpotId = currentSpot?.id ?? null;
        const next = ctx.nextChainSpeaker();
        if (!next || next.id === currentSpotId) return;

        const actionKey = `hotseat:${active.id}:${currentSpotId ?? ''}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const isSpeaking = Boolean(currentSpot?.speaking);
        const offset = untracked(() => ctx.activityServerOffset());
        const baseDelay = computeHotSeatRotationDelayMs({
          endsAtMs: active.endsAt,
          serverOffsetMs: offset,
          nowMs: Date.now(),
          isSpeaking,
          isHost: ctx.isHost(),
        });
        const speakingHoldMs = isSpeaking
          ? active.endsAt - offset + 1_500 + HOT_SEAT_SPEAKING_GRACE_MS - Date.now()
          : 0;
        const delay = isSpeaking ? Math.max(baseDelay, speakingHoldMs) : baseDelay;

        const timer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          ctx.onNextTurn(active.id, next.id);
        }, delay);
        onCleanup(() => clearTimeout(timer));
        return;
      }

      if (active.type === 'FINISH_SENTENCE') {
        const currentId = active.speakerUserId ?? null;
        const next = ctx.nextChainSpeaker();
        if (ctx.speakers().length <= 1 || !next || next.id === currentId) return;

        const activeChain = ctx.chainSpeaker();
        if (activeChain && 'speaking' in activeChain && activeChain.speaking) return;

        const storyCount = ctx.storyEntriesCount();
        const actionKey = `story:${active.id}:${active.turn ?? 0}:${currentId ?? ''}:${storyCount}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const delay = computeStoryAdvanceDelayMs({
          endsAtMs: active.endsAt,
          serverOffsetMs: untracked(() => ctx.activityServerOffset()),
          nowMs: Date.now(),
          fallbackMs: ctx.storyTurnAutoAdvanceMs(),
          isHost: ctx.isHost(),
        });

        const timer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          ctx.onNextTurn(active.id);
        }, delay);
        onCleanup(() => clearTimeout(timer));
      }
    });

    // 4. Quiz, Two Truths, and Word Clue pacing
    effect((onCleanup) => {
      const active = ctx.activity();
      if (!active || (!ctx.autopilotActive() && active.type !== 'QUIZ_ROUND')) return;

      const isUnrevealedQuiz =
        active.type === 'QUIZ_ROUND' && Boolean(active.options?.length) && !ctx.isQuizRevealed();
      const isUnrevealedTruths =
        active.type === 'TWO_TRUTHS' &&
        Boolean(active.statements?.length) &&
        !ctx.isTruthsRevealed();

      if ((isUnrevealedQuiz && ctx.isHost()) || (isUnrevealedTruths && ctx.canModerate())) {
        const actionKey = `reveal:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const delay = computeChoiceRevealDelayMs({
          peopleCount: ctx.totalPeopleInRoom(),
          totalVotes: ctx.activityTotalVotes(),
          authorId: active.authorId,
          isQuiz: isUnrevealedQuiz,
          endsAtMs: active.endsAt,
          startedAtMs: active.startedAt,
          serverOffsetMs: untracked(() => ctx.activityServerOffset()),
          nowMs: Date.now(),
          fallbackMs: isUnrevealedQuiz ? ctx.quizAutoRevealMs() : ctx.truthsAutoRevealMs(),
          isHost: ctx.isHost(),
        });

        const timer = setTimeout(() => {
          if (this.autoActedKeys.has(actionKey)) return;
          this.autoActedKeys.add(actionKey);
          ctx.onRevealChoiceGame(active.id);
        }, delay);
        onCleanup(() => clearTimeout(timer));
        return;
      }

      if (
        active.type === 'QUIZ_ROUND' &&
        ctx.isHost() &&
        ctx.isQuizRevealed() &&
        ctx.quizChainRemaining() === 0 &&
        active.quizReviewEndsAt != null
      ) {
        const actionKey = `endQuiz:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const delay = Math.max(
          0,
          active.quizReviewEndsAt - (Date.now() + untracked(() => ctx.serverOffset())),
        );

        const timer = setTimeout(() => {
          if (
            this.autoActedKeys.has(actionKey) ||
            ctx.activity()?.id !== active.id ||
            !ctx.isQuizRevealed() ||
            ctx.quizChainRemaining() !== 0
          ) {
            return;
          }
          this.autoActedKeys.add(actionKey);
          ctx.onEndQuizGame(active.id);
        }, delay);
        onCleanup(() => clearTimeout(timer));
        return;
      }

      if (
        active.type === 'QUIZ_ROUND' &&
        ctx.isHost() &&
        ctx.isQuizRevealed() &&
        ctx.quizChainRemaining() > 0 &&
        active.quizReviewEndsAt != null
      ) {
        const actionKey = `advanceQuiz:${active.id}`;
        if (this.autoActedKeys.has(actionKey)) return;

        const delay = Math.max(
          0,
          active.quizReviewEndsAt - (Date.now() + untracked(() => ctx.serverOffset())),
        );

        const timer = setTimeout(() => {
          if (
            this.autoActedKeys.has(actionKey) ||
            ctx.activity()?.id !== active.id ||
            !ctx.isQuizRevealed() ||
            ctx.quizChainRemaining() <= 0
          ) {
            return;
          }
          ctx.onAdvanceQuizChain(active.id);
        }, delay);
        onCleanup(() => clearTimeout(timer));
        return;
      }

      if (active.type === 'WORD_CHALLENGE' && ctx.canModerate()) {
        if (!ctx.isWordChallengeRevealed()) {
          if (ctx.wordSolversCount() > 0) {
            const actionKey = `revealWord:${active.id}`;
            if (this.autoActedKeys.has(actionKey)) return;
            const observedAt = this.observeStateTimestamp(`wordSolved:${active.id}`);
            const delay = computeWordStepDelayMs({
              observedAtMs: observedAt,
              nowMs: Date.now(),
              baseDelayMs: ctx.wordAutoRevealAfterSolveMs(),
              isHost: ctx.isHost(),
            });
            const timer = setTimeout(() => {
              if (this.autoActedKeys.has(actionKey)) return;
              this.autoActedKeys.add(actionKey);
              ctx.onRevealWordChallenge(active.id);
            }, delay);
            onCleanup(() => clearTimeout(timer));
            return;
          }

          const currentHintCount = active.revealedLettersCount ?? 0;
          if (active.canRevealWordHint && ctx.wordHintDelayMs() > 0) {
            const actionKey = `wordHint:${active.id}:${currentHintCount}`;
            if (this.autoActedKeys.has(actionKey)) return;
            const observedAt = this.observeStateTimestamp(
              `wordHintWait:${active.id}:${currentHintCount}`,
            );
            const delay = computeWordStepDelayMs({
              observedAtMs: observedAt,
              nowMs: Date.now(),
              baseDelayMs: ctx.wordHintDelayMs(),
              isHost: ctx.isHost(),
            });
            const timer = setTimeout(() => {
              if (this.autoActedKeys.has(actionKey)) return;
              this.autoActedKeys.add(actionKey);
              ctx.onRevealNextWordLetter();
            }, delay);
            onCleanup(() => clearTimeout(timer));
            return;
          }
        } else if (ctx.wordChainRemaining() > 0) {
          const actionKey = `advanceWord:${active.id}`;
          if (this.autoActedKeys.has(actionKey)) return;
          const observedAt = this.observeStateTimestamp(`wordRevealed:${active.id}`);
          const delay = computeWordStepDelayMs({
            observedAtMs: observedAt,
            nowMs: Date.now(),
            baseDelayMs: ctx.wordChainAdvanceDelayMs(),
            isHost: ctx.isHost(),
          });
          const timer = setTimeout(() => {
            if (this.autoActedKeys.has(actionKey)) return;
            this.autoActedKeys.add(actionKey);
            ctx.onAdvanceWordChain();
          }, delay);
          onCleanup(() => clearTimeout(timer));
        }
      }
    });

    // 5. Hard Word Challenge deadline reveal driven by host
    effect((onCleanup) => {
      const active = ctx.activity();
      if (
        active?.type !== 'WORD_CHALLENGE' ||
        !ctx.isHost() ||
        !ctx.autopilotActive() ||
        ctx.isWordChallengeRevealed() ||
        active.endsAt == null
      ) {
        return;
      }

      const actionKey = `revealWord:${active.id}`;
      if (this.autoActedKeys.has(actionKey)) return;

      const offset = ctx.activityServerOffset();
      const delay = Math.max(0, active.endsAt - offset - Date.now());
      const timer = setTimeout(() => {
        if (
          this.autoActedKeys.has(actionKey) ||
          ctx.activity()?.id !== active.id ||
          ctx.isWordChallengeRevealed()
        ) {
          return;
        }
        this.autoActedKeys.add(actionKey);
        ctx.onRevealWordChallenge(active.id);
      }, delay);
      onCleanup(() => clearTimeout(timer));
    });

    this.destroyRef.onDestroy(() => {
      this.autoActedKeys.clear();
      this.stateObservedAt.clear();
    });
  }
}
