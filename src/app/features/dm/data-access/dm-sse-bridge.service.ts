import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';
import { NotificationStreamService } from '../../notifications/data-access/notification-stream.service';
import { DM_LIMITS } from '../constants/dm.constants';
import { DmStore } from '../store/dm.store';
import { isDmStreamEvent } from '../utils/dm.utils';

@Service()
export class DmSseBridgeService {
  private readonly store = inject(DmStore);
  private readonly document = inject(DOCUMENT);

  constructor() {
    const lifecycle = new AbortController();
    const stop = inject(NotificationStreamService).subscribeDm({
      event: (accountId, payload) => {
        if (accountId === this.store.currentUserId()) this.dispatchRawEvent(payload);
      },
      refresh: (accountId, change) => {
        if (accountId !== this.store.currentUserId()) return;
        if (change) this.store.handleSiblingChange(change);
        else this.notifyStreamReconnected();
      },
    });
    let hiddenAt: number | undefined;
    if (this.document.defaultView) {
      this.document.addEventListener(
        'visibilitychange',
        () => {
          if (this.document.hidden) {
            hiddenAt = performance.now();
            return;
          }
          if (
            hiddenAt !== undefined &&
            performance.now() - hiddenAt >= DM_LIMITS.visibilityCatchupThresholdMs
          ) {
            this.notifyStreamReconnected();
          }
          hiddenAt = undefined;
        },
        { signal: lifecycle.signal },
      );
    }
    inject(DestroyRef).onDestroy(() => {
      lifecycle.abort();
      stop();
    });
  }

  dispatchRawEvent(payload: unknown): boolean {
    if (!isDmStreamEvent(payload) || !this.store.currentUserId()) return false;
    this.store.handleSseEvent(payload);
    return true;
  }

  notifyStreamReconnected(): void {
    this.store.scheduleRefresh();
  }
}
