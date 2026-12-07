import { inject, Service } from '@angular/core';
import { BrowserStorage } from '../../../../core/services/browser-storage';
import type { DifficultyFilter } from '../../models/engagement-suggestion.model';
import type { QuizChainItem } from '../../utils/engagement-categories';
import type { PrebuiltQuizPack } from './quiz-pack.model';

interface QuizPackRotationState {
  readonly usedIds: readonly string[];
  readonly lastRunIds: readonly string[];
}

interface QuizPackSelection {
  readonly items: readonly QuizChainItem[];
  readonly nextState: QuizPackRotationState;
}

const STORAGE_KEY_PREFIX = 'sadafm:engagement_quiz_pack_rotation:v1:';

function isRotationState(value: unknown): value is QuizPackRotationState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  return (
    Array.isArray(state['usedIds']) &&
    state['usedIds'].length <= 100 &&
    state['usedIds'].every((id) => typeof id === 'string') &&
    Array.isArray(state['lastRunIds']) &&
    state['lastRunIds'].length <= 100 &&
    state['lastRunIds'].every((id) => typeof id === 'string')
  );
}

@Service()
export class QuizPackRotationStorage {
  private readonly storage = inject(BrowserStorage);

  pick(
    userId: string,
    pack: PrebuiltQuizPack,
    requestedCount: number,
    difficulty: DifficultyFilter = 'all',
  ): readonly QuizChainItem[] {
    const pool = this.pool(pack, difficulty);
    const count = this.countForPool(requestedCount, pool.length);
    if (count === 0) return [];
    const storageKey = this.storageKey(userId, pack.id);
    if (!storageKey) return this.shuffle(pool).slice(0, count);
    const selection = this.select(pool, count, this.readState(storageKey, pack));
    this.storage.setJson('local', storageKey, selection.nextState);
    return selection.items;
  }

  preview(
    userId: string,
    pack: PrebuiltQuizPack,
    requestedCount: number,
    difficulty: DifficultyFilter = 'all',
    excludedIds: readonly string[] = [],
  ): readonly QuizChainItem[] {
    const pool = this.pool(pack, difficulty);
    const count = this.countForPool(requestedCount, pool.length);
    if (count === 0) return [];

    const storageKey = this.storageKey(userId, pack.id);
    if (!storageKey) {
      const excluded = new Set(excludedIds);
      const alternatives = pool.filter(({ id }) => !excluded.has(id));
      return this.shuffle(alternatives.length >= count ? alternatives : pool).slice(0, count);
    }

    return this.select(
      pool,
      count,
      this.readState(storageKey, pack),
      new Set(excludedIds),
    ).items;
  }

  commitSelection(
    userId: string,
    pack: PrebuiltQuizPack,
    items: readonly QuizChainItem[],
    difficulty: DifficultyFilter = 'all',
  ): readonly QuizChainItem[] {
    const pool = this.pool(pack, difficulty);
    const poolById = new Map(pool.map((item) => [item.id, item]));
    const uniqueIds = new Set<string>();
    const selected = items.filter((item) => {
      if (!poolById.has(item.id) || uniqueIds.has(item.id)) return false;
      uniqueIds.add(item.id);
      return true;
    });
    if (selected.length !== items.length || selected.length === 0) return [];

    const storageKey = this.storageKey(userId, pack.id);
    if (!storageKey) return selected;

    const state = this.readState(storageKey, pack);
    const selectedIds = selected.map(({ id }) => id);
    const selectedWasUsed = selectedIds.some((id) => state.usedIds.includes(id));
    const poolIds = new Set(pool.map(({ id }) => id));
    const baseUsedIds = selectedWasUsed
      ? state.usedIds.filter((id) => !poolIds.has(id))
      : state.usedIds;
    const nextUsedIds = new Set([...baseUsedIds, ...selectedIds]);
    this.storage.setJson('local', storageKey, {
      usedIds: [...nextUsedIds],
      lastRunIds: selectedIds,
    });
    return selected;
  }

  private pool(pack: PrebuiltQuizPack, difficulty: DifficultyFilter): readonly QuizChainItem[] {
    return difficulty === 'all'
      ? pack.items
      : pack.items.filter((item) => item.difficulty === difficulty);
  }

  private countForPool(requestedCount: number, poolSize: number): number {
    if (poolSize === 0) return 0;
    const requested = Number.isFinite(requestedCount) ? Math.floor(requestedCount) : 1;
    return Math.max(1, Math.min(poolSize, requested));
  }

  private readState(storageKey: string, pack: PrebuiltQuizPack): QuizPackRotationState {
    const validIds = new Set(pack.items.map(({ id }) => id));
    const state = this.storage.getJson<QuizPackRotationState>(
      'local',
      storageKey,
      isRotationState,
      { usedIds: [], lastRunIds: [] },
    );
    return {
      usedIds: state.usedIds.filter((id) => validIds.has(id)),
      lastRunIds: state.lastRunIds.filter((id) => validIds.has(id)),
    };
  }

  private select(
    pool: readonly QuizChainItem[],
    count: number,
    state: QuizPackRotationState,
    excludedIds: ReadonlySet<string> = new Set(),
  ): QuizPackSelection {
    const usedIds = new Set(state.usedIds);
    const unseen = this.shuffle(
      pool.filter(({ id }) => !usedIds.has(id) && !excludedIds.has(id)),
    );

    if (unseen.length >= count) {
      const items = unseen.slice(0, count);
      return {
        items,
        nextState: {
          usedIds: [...new Set([...state.usedIds, ...items.map(({ id }) => id)])],
          lastRunIds: items.map(({ id }) => id),
        },
      };
    }

    const lastRunIds = new Set(state.lastRunIds);
    let nextCyclePool = pool.filter(
      ({ id }) => !lastRunIds.has(id) && !excludedIds.has(id),
    );
    if (nextCyclePool.length < count) {
      const nextCycleIds = new Set(nextCyclePool.map(({ id }) => id));
      const refill = pool.filter(
        ({ id }) => !nextCycleIds.has(id) && !excludedIds.has(id),
      );
      nextCyclePool = [...nextCyclePool, ...this.shuffle(refill)];
    }
    if (nextCyclePool.length < count) {
      const candidateIds = new Set(nextCyclePool.map(({ id }) => id));
      const finalRefill = pool.filter(({ id }) => !candidateIds.has(id));
      nextCyclePool = [...nextCyclePool, ...this.shuffle(finalRefill)];
    }

    const items = this.shuffle(nextCyclePool).slice(0, count);
    const poolIds = new Set(pool.map(({ id }) => id));
    const baseUsedIds = state.usedIds.filter((id) => !poolIds.has(id));
    return {
      items,
      nextState: {
        usedIds: [...new Set([...baseUsedIds, ...items.map(({ id }) => id)])],
        lastRunIds: items.map(({ id }) => id),
      },
    };
  }

  private storageKey(userId: string, packId: string): string | null {
    const cleanUserId = userId.trim();
    return cleanUserId
      ? `${STORAGE_KEY_PREFIX}${encodeURIComponent(cleanUserId)}:${encodeURIComponent(packId)}`
      : null;
  }

  private shuffle<T>(items: readonly T[]): T[] {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const current = shuffled[index];
      const swap = shuffled[swapIndex];
      if (current !== undefined && swap !== undefined) {
        shuffled[index] = swap;
        shuffled[swapIndex] = current;
      }
    }
    return shuffled;
  }
}
