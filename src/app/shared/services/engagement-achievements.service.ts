import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { SadaFM_USER_ID_CLAIM } from '../../core/auth/auth.constants';
import { IdentityStore } from '../../core/auth/identity';
import { BrowserStorage } from '../../core/services/browser-storage';
import {
  applyActivityParticipationProgress,
  applyHotSeatTurnProgress,
  applyPollVoteProgress,
  applyQuizOutcomeProgress,
  applyStoryLineProgress,
  applyTwoTruthsOutcomeProgress,
  applyWordRoundMissed,
  applyWordSolveProgress,
  createEmptyEngagementProgress,
  type EngagementBadgeDefinition,
  type EngagementProgressState,
  evaluateEngagementBadges,
  formatLocalDayKey,
  normalizeEngagementProgress,
  summarizeEngagementProgress,
} from '../utils/engagement-badges.utils';

export const ENGAGEMENT_ACHIEVEMENTS_STORAGE_PREFIX = 'sadafm:engagement_achievements:v1:';

function resolveUserStorageKey(identity: IdentityStore | null): string {
  const meId = identity?.me()?.id?.trim();
  if (meId) return meId;
  const authUser = identity?.authUser();
  if (authUser && typeof authUser === 'object') {
    const claimId = Reflect.get(authUser, SadaFM_USER_ID_CLAIM);
    if (typeof claimId === 'string' && claimId.trim()) return claimId.trim();
    const sub = Reflect.get(authUser, 'sub');
    if (typeof sub === 'string' && sub.trim()) return sub.trim();
  }
  return 'default';
}

@Injectable({ providedIn: 'root' })
export class EngagementAchievementsService {
  private readonly storage = inject(BrowserStorage, { optional: true });
  private readonly identity = inject(IdentityStore, { optional: true });

  readonly userScopeKey = computed(() => resolveUserStorageKey(this.identity));

  private readonly stateSignal = signal<EngagementProgressState>(
    this.loadForKey(this.userScopeKey()),
  );

  readonly progress = this.stateSignal.asReadonly();
  readonly badges = computed(() => evaluateEngagementBadges(this.stateSignal()));
  readonly summary = computed(() =>
    summarizeEngagementProgress(this.stateSignal(), this.badges()),
  );
  readonly unlockedCount = computed(() => this.summary().unlockedCount);
  readonly totalCount = computed(() => this.summary().totalCount);

  constructor() {
    let lastScope = this.userScopeKey();
    effect(() => {
      const nextScope = this.userScopeKey();
      if (nextScope === lastScope) return;
      lastScope = nextScope;
      untracked(() => this.stateSignal.set(this.loadForKey(nextScope)));
    });
  }

  recordWordSolve(
    params: {
      readonly activityId: string;
      readonly rank: number;
      readonly points: number;
      readonly elapsedSec: number;
    },
    userIdOverride?: string | null,
  ): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyWordSolveProgress(current, {
      ...params,
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  markWordRoundClosedUnsolved(activityId: string, userIdOverride?: string | null): void {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const next = applyWordRoundMissed(current, activityId);
    if (next !== current) {
      this.commitScopeState(scope, next);
    }
  }

  recordActivityParticipation(
    activityId: string,
    userIdOverride?: string | null,
  ): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyActivityParticipationProgress(current, {
      activityId,
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  recordPollVote(
    pollId: string,
    userIdOverride?: string | null,
  ): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyPollVoteProgress(current, {
      pollId,
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  recordStoryLine(userIdOverride?: string | null): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyStoryLineProgress(current, {
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  recordQuizOutcome(
    params: {
      readonly activityId: string;
      readonly isCorrect: boolean;
    },
    userIdOverride?: string | null,
  ): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyQuizOutcomeProgress(current, {
      ...params,
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  recordTwoTruthsOutcome(
    params: {
      readonly activityId: string;
      readonly isCorrect: boolean;
      readonly bluffWin?: boolean;
    },
    userIdOverride?: string | null,
  ): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyTwoTruthsOutcomeProgress(current, {
      ...params,
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  recordHotSeatTurn(
    activityId?: string,
    userIdOverride?: string | null,
  ): readonly EngagementBadgeDefinition[] {
    const scope = this.resolveScope(userIdOverride);
    const current = this.readScopeState(scope);
    const result = applyHotSeatTurnProgress(current, {
      activityId,
      timestampIso: new Date().toISOString(),
      dayKey: formatLocalDayKey(),
    });
    if (result.state !== current) {
      this.commitScopeState(scope, result.state);
    }
    return result.newlyUnlocked;
  }

  refreshFromStorage(userIdOverride?: string | null): void {
    const scope = this.resolveScope(userIdOverride);
    this.stateSignal.set(this.loadForKey(scope));
  }

  private resolveScope(userIdOverride?: string | null): string {
    const override = userIdOverride?.trim();
    if (override) return override;
    return this.userScopeKey();
  }

  private readScopeState(scope: string): EngagementProgressState {
    if (scope === this.userScopeKey()) {
      return this.stateSignal();
    }
    return this.loadForKey(scope);
  }

  private commitScopeState(scope: string, next: EngagementProgressState): void {
    this.saveForKey(scope, next);
    if (scope === this.userScopeKey()) {
      this.stateSignal.set(next);
    }
  }

  private storageKeyFor(scope: string): string {
    return `${ENGAGEMENT_ACHIEVEMENTS_STORAGE_PREFIX}${scope || 'default'}`;
  }

  private loadForKey(scope: string): EngagementProgressState {
    if (!this.storage) return createEmptyEngagementProgress();
    const raw = this.storage.getJson<unknown>(
      'local',
      this.storageKeyFor(scope),
      (value): value is unknown => value !== undefined && value !== null,
      null,
    );
    return normalizeEngagementProgress(raw);
  }

  private saveForKey(scope: string, state: EngagementProgressState): void {
    this.storage?.setJson('local', this.storageKeyFor(scope), state);
  }
}
