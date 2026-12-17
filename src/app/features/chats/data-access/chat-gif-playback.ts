import { Service, signal } from '@angular/core';

/** Scoped to a Chats page. Starting a GIF replaces the previous active rendition. */
@Service({ autoProvided: false })
export class ChatGifPlayback {
  private readonly activeState = signal<{ owner: symbol; url: string } | null>(null);
  readonly active = this.activeState.asReadonly();

  play(owner: symbol, url: string): void {
    this.activeState.set({ owner, url });
  }

  stop(owner: symbol): void {
    if (this.activeState()?.owner === owner) this.activeState.set(null);
  }
}
