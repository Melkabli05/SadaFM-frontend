import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { Observable, type Subscriber } from 'rxjs';
import type { ChatCommand } from './chats.api';

/** Test the store's actual socket commands independently of browser networking. */
export class ChatCommandTestTransport {
  readonly streamHealthy = signal(false);
  private readonly requests: { command: ChatCommand; subscriber: Subscriber<unknown> }[] = [];

  command<T>(command: ChatCommand): Observable<T> {
    return new Observable<T>((subscriber) => {
      const request = { command, subscriber: subscriber as Subscriber<unknown> };
      this.requests.push(request);
      return () => {
        const index = this.requests.indexOf(request);
        if (index >= 0) this.requests.splice(index, 1);
      };
    });
  }

  expectOne<O extends ChatCommand['operation']>(operation: O) {
    const matches = this.requests.filter((request) => request.command.operation === operation);
    if (matches.length !== 1)
      throw new Error(`Expected one ${operation} command, found ${matches.length}`);
    const request = matches[0]!;
    this.requests.splice(this.requests.indexOf(request), 1);
    return {
      command: request.command as Extract<ChatCommand, { operation: O }>,
      flush(body: unknown, options?: { status: number; statusText: string }) {
        if (options && options.status >= 400) {
          request.subscriber.error(new HttpErrorResponse({ ...options, error: body }));
        } else {
          request.subscriber.next(body);
          request.subscriber.complete();
        }
      },
    };
  }

  expectNone(...operations: ChatCommand['operation'][]): void {
    const pending = this.requests.filter((request) => operations.includes(request.command.operation));
    if (pending.length) throw new Error('Unexpected socket command: ' + pending[0]!.command.operation);
  }

  verify(): void {
    if (this.requests.length)
      throw new Error('Unmatched socket commands: ' + this.requests.map((r) => r.command.operation).join(', '));
  }
}
