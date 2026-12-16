import { HttpErrorResponse } from '@angular/common/http';
import type { ChatCommand, CommandResult } from './chat-socket.service';

/** Test the store's actual socket commands independently of browser networking. */
export class ChatCommandTestTransport {
  private readonly requests: {
    command: ChatCommand;
    resolve: (value: unknown) => void;
    reject: (reason: unknown) => void;
  }[] = [];

  command<T>(command: ChatCommand, complete: (result: CommandResult<T>) => void = () => undefined, signal?: AbortSignal): void {
    let settled = false;
    const finish = (result: CommandResult<T>) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', abort);
      const index = this.requests.indexOf(request);
      if (index >= 0) this.requests.splice(index, 1);
      complete(result);
    };
    const abort = () => request.reject(new HttpErrorResponse({ status: 0 }));
    const request = {
      command,
      resolve: (value: unknown) => finish({ ok: true, value: value as T }),
      reject: (error: unknown) => finish({ ok: false, error: error as HttpErrorResponse }),
    };
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    this.requests.push(request);
  }

  expectOne<O extends ChatCommand['operation']>(operation: O) {
    const matches = this.requests.filter((request) => request.command.operation === operation);
    const [request] = matches;
    if (matches.length !== 1 || !request)
      throw new Error(`Expected one ${operation} command, found ${matches.length}`);
    this.requests.splice(this.requests.indexOf(request), 1);
    return {
      command: request.command as Extract<ChatCommand, { operation: O }>,
      flush(body: unknown, options?: { status: number; statusText: string }) {
        if (options && options.status >= 400) {
          request.reject(new HttpErrorResponse({ ...options, error: body }));
        } else {
          request.resolve(body);
        }
      },
    };
  }

  expectNone(...operations: ChatCommand['operation'][]): void {
    const pending = this.requests.filter((request) => operations.includes(request.command.operation));
    const [unexpected] = pending;
    if (unexpected) throw new Error('Unexpected socket command: ' + unexpected.command.operation);
  }

  verify(): void {
    if (this.requests.length)
      throw new Error('Unmatched socket commands: ' + this.requests.map((r) => r.command.operation).join(', '));
  }
}
