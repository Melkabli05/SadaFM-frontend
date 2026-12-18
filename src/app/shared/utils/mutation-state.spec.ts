import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ApiError } from '../../core/http/api-error';
import { describe, expect, it, vi } from 'vitest';
import { createMutationState } from './mutation-state';

describe('imperative mutation state', () => {
  it('blocks a duplicate key without blocking unrelated commands or retrying', async () => {
    const state = createMutationState<string>();
    const scope = new AbortController();
    let finish!: (value: string) => void;
    const first = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const duplicate = vi.fn(async () => 'duplicate');
    const pending = state.run('edit:1', scope.signal, first, 'Edit failed.');
    expect(state.isPending()).toBe(true);
    expect(state.pendingFor('edit:1')).toBe(true);
    expect(await state.run('edit:1', scope.signal, duplicate, 'Edit failed.')).toMatchObject({
      ok: false,
      kind: 'busy',
    });
    expect(duplicate).not.toHaveBeenCalled();
    expect(await state.run('delete:2', scope.signal, async () => 'done', 'Delete failed.')).toEqual(
      {
        ok: true,
        value: 'done',
      },
    );
    finish('saved');
    expect(await pending).toEqual({ ok: true, value: 'saved' });
    expect(first).toHaveBeenCalledOnce();
    expect(state.isPending()).toBe(false);
    expect(state.error()).toBeNull();
  });

  it('supports global exhaust and keeps status pending until the active command settles', async () => {
    const state = createMutationState<string>('exhaust');
    const scope = new AbortController();
    let finish!: () => void;
    expect(state.status()).toBe('idle');
    const first = state.run(
      'one',
      scope.signal,
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      'Failed.',
    );
    expect([...state.pendingKeys()]).toEqual(['one']);
    expect(state.status()).toBe('pending');
    const skipped = vi.fn(async () => undefined);
    expect(await state.run('two', scope.signal, skipped, 'Failed.')).toMatchObject({
      kind: 'busy',
    });
    expect(skipped).not.toHaveBeenCalled();
    finish();
    await first;
    expect(state.pendingKeys().size).toBe(0);
    expect(state.status()).toBe('success');
  });

  it('projects RFC 9457 problems using the transport status without retaining private detail', async () => {
    const state = createMutationState<string>();
    const scope = new AbortController();
    await state.run(
      'send',
      scope.signal,
      async () => {
        throw new ApiError(
          new HttpErrorResponse({
            status: 429,
            headers: new HttpHeaders({ 'Content-Type': 'application/problem+json; charset=utf-8' }),
            error: {
              status: 403,
              type: 'https://example.test/problems/rate-limited',
              detail: 'private internal detail',
              instance: 'https://example.test/request?id=secret',
            },
          }),
          true,
        );
      },
      'Failed.',
    );
    expect(state.status()).toBe('error');
    expect(state.error()).toEqual({
      key: 'send',
      message: 'Too many requests. Try again shortly.',
      problem: { type: 'https://example.test/problems/rate-limited', status: 429 },
    });
    expect(JSON.stringify(state.error())).not.toContain('private internal detail');
    expect(JSON.stringify(state.error())).not.toContain('secret');
  });

  it('shows a safe error and clears it on an explicit retry of the same command', async () => {
    const state = createMutationState<string>();
    const scope = new AbortController();
    const failing = vi.fn(async () => {
      throw new Error('Raw server response');
    });
    expect(await state.run('send', scope.signal, failing, 'Couldn’t send.')).toEqual({
      ok: false,
      kind: 'failed',
      reason: 'Couldn’t send.',
    });
    expect(failing).toHaveBeenCalledOnce();
    expect(state.error()).toEqual({ key: 'send', message: 'Couldn’t send.' });
    expect(state.isPending()).toBe(false);
    const retry = state.run('send', scope.signal, async () => undefined, 'Couldn’t send.');
    expect(state.error()).toBeNull();
    expect((await retry).ok).toBe(true);
  });

  it('prevents an abandoned account from setting errors or unlocking a newer command', async () => {
    const state = createMutationState<string>();
    const old = new AbortController(),
      current = new AbortController();
    let rejectOld!: (reason: Error) => void;
    let finishCurrent!: () => void;
    const stale = state.run(
      'send',
      old.signal,
      () =>
        new Promise<void>((_, reject) => {
          rejectOld = reject;
        }),
      'Old account error',
    );
    old.abort();
    expect(state.pendingFor('send')).toBe(false);
    const replacement = state.run(
      'send',
      current.signal,
      () =>
        new Promise<void>((resolve) => {
          finishCurrent = resolve;
        }),
      'New account error',
    );
    rejectOld(new Error('late'));
    expect(await stale).toMatchObject({ ok: false, kind: 'cancelled' });
    expect(state.pendingFor('send')).toBe(true);
    expect(state.error()).toBeNull();
    finishCurrent();
    expect((await replacement).ok).toBe(true);
    expect(state.isPending()).toBe(false);
  });
});
