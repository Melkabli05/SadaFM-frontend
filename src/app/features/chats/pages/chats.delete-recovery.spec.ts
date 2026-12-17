import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { EnvironmentInjector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatItem } from '../data-access/chats.store';
import type { CommandResult } from '../data-access/chat-socket.service';
import { ChatsPage } from './chats.page';

interface DeletionTarget {
  account: string;
  conversation: string;
  message: string;
}
type DeleteScope = 'for-me' | 'for-everyone';

describe('ChatsPage message delete recovery', () => {
  const target = { account: 'account', conversation: 'thread', message: 'message' };
  const row = { id: target.message } as ChatItem;
  let complete: (result: CommandResult<void>) => void;
  let page: ChatsPage;
  let deleteMessage: ReturnType<typeof vi.fn>;
  let acceptMessageDeletion: ReturnType<typeof vi.fn>;
  let onSync: ReturnType<typeof vi.fn>;
  let account: ReturnType<typeof signal<string>>;
  let thread: ReturnType<typeof signal<string>>;
  let socketReady: ReturnType<typeof signal<boolean>>;
  let announce: ReturnType<typeof vi.fn>;

  function start(scope: DeleteScope): void {
    page.deletingMessage.set(true);
    // Exercise the actual command-completion path without rendering unrelated
    // inbox, auth or media providers or clicking a real destructive action.
    const commandPage = page as unknown as {
      deleteConfirmedMessage(target: DeletionTarget, scope: DeleteScope): void;
    };
    commandPage.deleteConfirmedMessage(target, scope);
  }

  function fail(status: number): void {
    complete({ ok: false, error: new HttpErrorResponse({ status }) });
  }

  beforeEach(() => {
    account = signal(target.account);
    thread = signal(target.conversation);
    socketReady = signal(true);
    onSync = vi.fn();
    announce = vi.fn();
    acceptMessageDeletion = vi.fn();
    deleteMessage = vi.fn(
      (_thread: string, _message: string, _scope: DeleteScope, callback: typeof complete) => {
        complete = callback;
      },
    );
    const deletingMessage = signal(false);
    page = Object.assign(Object.create(ChatsPage.prototype), {
      id: thread,
      deletingMessage,
      messageDeleteFailure: signal(null),
      canRetryMessageDeletion: () => socketReady() && !deletingMessage(),
      api: { deleteMessage },
      destroyRef: { destroyed: false },
      availability: { accountId: account },
      store: { accountId: account, activeId: thread, acceptMessageDeletion, onSync },
      stream: { streamHealthy: socketReady, mutationUpdates: () => true },
      offline: signal(false),
      liveAnnouncer: { announce },
      doc: document,
      renderInjector: TestBed.inject(EnvironmentInjector),
      editMessage: signal(null),
    });
  });

  it('keeps the bubble after a transient failure and retries just its confirmed scope', () => {
    start('for-me');
    fail(HttpStatusCode.ServiceUnavailable);

    const failed = page.deleteFailureFor(row);
    expect(failed?.retryable).toBe(true);
    expect(acceptMessageDeletion).not.toHaveBeenCalled();
    expect(onSync).not.toHaveBeenCalled();
    expect(page.deleteFailureFor({ id: 'another' } as ChatItem)).toBeNull();
    expect(announce).toHaveBeenCalledTimes(1);

    socketReady.set(false);
    page.retryMessageDeletion(failed!);
    expect(deleteMessage).toHaveBeenCalledTimes(1);
    socketReady.set(true);
    page.retryMessageDeletion(failed!);
    expect(deleteMessage).toHaveBeenLastCalledWith('thread', 'message', 'for-me', expect.any(Function));

    expect(acceptMessageDeletion).not.toHaveBeenCalled();
    complete({ ok: true, value: undefined });
    expect(acceptMessageDeletion).toHaveBeenCalledWith('account', 'thread', 'message', 'for-me', true);
    expect(page.deleteFailureFor(row)).toBeNull();
  });

  it('reconciles a terminal rejection without offering to retry', () => {
    start('for-everyone');
    fail(HttpStatusCode.Forbidden);

    const failed = page.deleteFailureFor(row);
    expect(failed?.retryable).toBe(false);
    expect(onSync).toHaveBeenCalledWith({ revalidateHistory: true });
    page.retryMessageDeletion(failed!);
    expect(deleteMessage).toHaveBeenCalledTimes(1);
    expect(acceptMessageDeletion).not.toHaveBeenCalled();
  });

  it('does not send a command if the socket drops before confirmation completes', () => {
    socketReady.set(false);
    start('for-everyone');
    expect(deleteMessage).not.toHaveBeenCalled();
    expect(page.deleteFailureFor(row)?.retryable).toBe(true);
  });

  it('ignores acknowledgments from a previous account or chat', () => {
    start('for-me');
    account.set('new-account');
    fail(HttpStatusCode.ServiceUnavailable);
    expect(announce).not.toHaveBeenCalled();
    expect(page.deleteFailureFor(row)).toBeNull();

    account.set(target.account);
    start('for-everyone');
    thread.set('another-thread');
    complete({ ok: true, value: undefined });
    expect(acceptMessageDeletion).not.toHaveBeenCalled();
  });
});
