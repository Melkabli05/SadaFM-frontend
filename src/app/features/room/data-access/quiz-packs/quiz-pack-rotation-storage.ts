import { inject, Service } from '@angular/core';
import { BrowserStorage } from '../../../../core/services/browser-storage';
import type { DifficultyFilter } from '../../models/engagement-suggestion.model';
import type { QuizChainItem } from '../../utils/engagement-categories';
import type { PrebuiltQuizPack } from './quiz-pack.model';

interface QuizPackRotationState {
  readonly usedIds: readonly string[];
  readonly lastRunIds: readonly string[];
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
    const pool =
      difficulty === 'all'
        ? pack.items
        : pack.items.filter((item) => item.difficulty === difficulty);
    if (pool.length === 0) return [];

    const requested = Number.isFinite(requestedCount) ? Math.floor(requestedCount) : 1;
    const count = Math.max(1, Math.min(pool.length, requested));
    const storageKey = this.storageKey(userId, pack.id);
    if (!storageKey) return this.shuffle(pool).slice(0, count);

    const validIds = new Set(pack.items.map(({ id }) => id));
    const state = this.storage.getJson<QuizPackRotationState>(
      'local',
      storageKey,
      isRotationState,
      { usedIds: [], lastRunIds: [] },
    );
    const usedIds = new Set(state.usedIds.filter((id) => validIds.has(id)));
    const unseen = this.shuffle(pool.filter(({ id }) => !usedIds.has(id)));
    let selected: readonly QuizChainItem[];
    let cycleUsedIds = usedIds;

    if (unseen.length >= count) {
      selected = unseen.slice(0, count);
    } else {
      const lastRunIds = new Set(state.lastRunIds);
      const unseenIds = new Set(unseen.map(({ id }) => id));
      let refill = this.shuffle(
        pool.filter(({ id }) => !unseenIds.has(id) && !lastRunIds.has(id)),
      );

      if (refill.length < count - unseen.length) {
        refill = this.shuffle(pool.filter(({ id }) => !unseenIds.has(id)));
      }

      selected = this.shuffle([...unseen, ...refill.slice(0, count - unseen.length)]);
      cycleUsedIds = new Set([...usedIds].filter((id) => !pool.some((item) => item.id === id)));
    }

    const nextUsedIds = new Set([...cycleUsedIds, ...selected.map(({ id }) => id)]);
    this.storage.setJson('local', storageKey, {
      usedIds: [...nextUsedIds],
      lastRunIds: selected.map(({ id }) => id),
    });
    return selected;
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
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
    }
    return shuffled;
  }
}
