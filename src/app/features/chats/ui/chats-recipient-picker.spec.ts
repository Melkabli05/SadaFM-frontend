import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { PEOPLE_SEARCH_DEBOUNCE_MS } from '../../people/constants/people.constants';
import { ChatsRecipientPicker } from './chats-recipient-picker';

describe('ChatsRecipientPicker', () => {
  const close = vi.fn();
  const userId = signal('me');

  beforeEach(() => {
    close.mockReset();
    userId.set('me');
    TestBed.configureTestingModule({
      imports: [ChatsRecipientPicker],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: MatDialogRef, useValue: { close } },
        { provide: IdentityStore, useValue: { isAuthenticated: () => true, userId } },
        {
          provide: SocialRelationshipStore,
          useValue: { isBlocked: (id: string) => id === 'blocked' },
        },
      ],
    });
  });

  it('closes on a direct account switch while authentication stays true', () => {
    const fixture = TestBed.createComponent(ChatsRecipientPicker);
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    userId.set('another-account');
    fixture.detectChanges();
    expect(close).toHaveBeenCalledWith();
  });

  async function settleSearch() {
    await vi.advanceTimersByTimeAsync(PEOPLE_SEARCH_DEBOUNCE_MS + 100);
    TestBed.tick();
  }

  it('uses the People search and cancels stale queries, returning only the selected summary', async () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(ChatsRecipientPicker);
      const http = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      const type = (value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        TestBed.tick();
      };

      type('ج');
      await settleSearch();
      http.expectNone(() => true);

      type('جمي');
      await settleSearch();
      const cancelled = http.expectOne((request) => request.params.get('q') === 'جمي');
      type('جميل');
      expect(cancelled.cancelled).toBe(true);
      await settleSearch();
      const current = http.expectOne((request) => request.params.get('q') === 'جميل');
      expect(current.request.url).toBe('/api/v1/users/search');
      expect(current.request.transferCache).toBe(false);
      current.flush([
        { id: 'me', displayName: 'Me' },
        { id: 'blocked', displayName: 'Blocked' },
        { id: 'other', displayName: 'جميل', username: 'jamil', avatarUrl: null },
      ]);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(1);
      fixture.detectChanges();
      const results = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.recipient-row',
      );
      expect(results.length).toBe(1);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      expect(document.activeElement).toBe(results[0]);
      results.item(0).click();
      expect(close).toHaveBeenCalledWith({ id: 'other', displayName: 'جميل', avatarUrl: null });
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });
});
