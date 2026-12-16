import { computed, type DestroyRef, Service, type Signal, signal } from '@angular/core';

/** Read-only shell cue for the currently mounted private chat, never sent to the server. */
@Service()
export class PrivateChatAttention {
  private readonly source = signal<Signal<boolean> | null>(null);
  readonly busy = computed(() => this.source()?.() ?? false);

  bind(owner: DestroyRef, source: Signal<boolean>): void {
    this.source.set(source);
    owner.onDestroy(() => {
      if (this.source() === source) this.source.set(null);
    });
  }
}
