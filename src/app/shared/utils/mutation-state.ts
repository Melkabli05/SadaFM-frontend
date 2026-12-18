import { computed, signal } from '@angular/core';
import { describeHttpFailure, type HttpProblem } from '../../core/http/api-error';

export type MutationStatus = 'idle' | 'pending' | 'success' | 'error';

export type MutationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: 'busy' | 'cancelled' | 'failed'; readonly reason: string };

/** State for explicit commands, not a reactive trigger. One command in flight per key. */
export function createMutationState<K>(concurrency: 'exhaust' | 'keyed-exhaust' = 'keyed-exhaust') {
  const active = signal<ReadonlyMap<K, symbol>>(new Map());
  const settled = signal<'idle' | 'success'>('idle');
  const error = signal<{
    readonly key: K;
    readonly message: string;
    readonly problem?: HttpProblem;
  } | null>(null);
  const isPending = computed(() => active().size > 0);

  async function run<T>(
    key: K,
    scope: AbortSignal,
    execute: (scope: AbortSignal) => Promise<T>,
    failureMessage: string,
  ): Promise<MutationResult<T>> {
    const cancelled = { ok: false, kind: 'cancelled', reason: 'Action cancelled.' } as const;
    if (scope.aborted) return cancelled;
    if (active().has(key) || (concurrency === 'exhaust' && isPending()))
      return { ok: false, kind: 'busy', reason: 'Action already in progress.' };

    const token = Symbol();
    active.update((current) => new Map(current).set(key, token));
    if (error()?.key === key) error.set(null);

    const ownsKey = () => active().get(key) === token;
    const release = () => {
      if (!ownsKey()) return;
      active.update((current) => {
        const next = new Map(current);
        next.delete(key);
        return next;
      });
    };
    scope.addEventListener('abort', release, { once: true });
    try {
      const value = await execute(scope);
      if (scope.aborted || !ownsKey()) return cancelled;
      settled.set('success');
      return { ok: true, value };
    } catch (cause: unknown) {
      if (scope.aborted || !ownsKey()) return cancelled;
      const failure = describeHttpFailure(cause, failureMessage);
      error.set({ key, ...failure });
      return { ok: false, kind: 'failed', reason: failure.message };
    } finally {
      scope.removeEventListener('abort', release);
      release();
    }
  }

  return {
    run,
    isPending,
    status: computed<MutationStatus>(() =>
      isPending() ? 'pending' : error() ? 'error' : settled(),
    ),
    pendingKeys: computed<ReadonlySet<K>>(() => new Set(active().keys())),
    pendingFor: (key: K) => active().has(key),
    error: error.asReadonly(),
    clearError: () => {
      error.set(null);
      settled.set('idle');
    },
  };
}
