import type { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  MAT_BOTTOM_SHEET_DATA,
  type MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { PEOPLE_SEARCH_DEBOUNCE_MS } from '../../people/constants/people.constants';
import { ChatsRecipientPicker } from '../ui/chats-recipient-picker';
import { ChatsRecipientOverlay, openChatsRecipientPicker } from './chats-recipient-overlay';

describe('ChatsRecipientOverlay', () => {
  const close = vi.fn();
  const userId = signal('me');

  beforeEach(() => {
    close.mockReset();
    userId.set('me');
    TestBed.configureTestingModule({
      imports: [ChatsRecipientOverlay],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MatBottomSheetRef, useValue: null },
        { provide: MAT_BOTTOM_SHEET_DATA, useValue: null },
        {
          provide: MAT_DIALOG_DATA,
          useValue: [
            { id: 'recent', displayName: 'Recent', username: 'recent-contact' },
            { id: 'me', displayName: 'Me' },
            { id: 'blocked', displayName: 'Blocked' },
            { id: 'recent', displayName: 'Duplicate recent' },
          ],
        },
        {
          provide: IdentityStore,
          useValue: { isAuthenticated: () => true, userId },
        },
        {
          provide: SocialRelationshipStore,
          useValue: { isBlocked: (id: string) => id === 'blocked' },
        },
      ],
    });
  });

  it('does not open the keyboard automatically on the mobile sheet', () => {
    const open = vi.fn(() => ({ afterClosed: vi.fn() }));
    const openSheet = vi.fn(() => ({ afterDismissed: vi.fn() }));
    const dialog = { open } as unknown as MatDialog;
    const sheet = { open: openSheet } as unknown as MatBottomSheet;
    const compact = { isMatched: () => true } as unknown as BreakpointObserver;
    const desktop = { isMatched: () => false } as unknown as BreakpointObserver;

    openChatsRecipientPicker(dialog, sheet, compact);
    expect(openSheet).toHaveBeenLastCalledWith(
      ChatsRecipientOverlay,
      expect.objectContaining({
        autoFocus: 'dialog',
        ariaLabel: 'New message',
        panelClass: 'sada-people-picker-sheet',
      }),
    );
    expect(open).not.toHaveBeenCalled();
    openChatsRecipientPicker(dialog, sheet, desktop);
    expect(open).toHaveBeenLastCalledWith(
      ChatsRecipientOverlay,
      expect.objectContaining({
        autoFocus: 'input[type="search"]',
        width: 'min(460px, 92vw)',
      }),
    );
  });

  it('keeps the mobile sheet above a keyboard that only changes the visual viewport', () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    const height = vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    const pane = document.createElement('div');
    pane.className = 'sada-people-picker-sheet';
    document.body.append(pane);
    try {
      const fixture = TestBed.createComponent(ChatsRecipientOverlay);
      pane.append(fixture.nativeElement);
      fixture.detectChanges();
      TestBed.tick();
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('0px');

      viewport.height = 300;
      viewport.offsetTop = 40;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--people-picker-visible-height')).toBe('300px');
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('460px');

      viewport.scale = 2;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('');

      fixture.destroy();
      viewport.scale = 1;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('');
    } finally {
      pane.remove();
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('returns a selected recipient through the bottom sheet', () => {
    const dismiss = vi.fn();
    TestBed.overrideProvider(MatBottomSheetRef, { useValue: { dismiss } });
    TestBed.overrideProvider(MAT_BOTTOM_SHEET_DATA, {
      useValue: [{ id: 'mobile', displayName: 'Mobile contact' }],
    });
    const fixture = TestBed.createComponent(ChatsRecipientOverlay);
    fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.recipient-row',
    )!;
    expect(row.textContent).toContain('Mobile contact');
    row.click();
    expect(dismiss).toHaveBeenCalledWith({
      id: 'mobile',
      displayName: 'Mobile contact',
      avatarUrl: undefined,
    });
    expect(close).not.toHaveBeenCalled();
  });

  it('closes on a direct account switch while authentication stays true', () => {
    const fixture = TestBed.createComponent(ChatsRecipientOverlay);
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    userId.set('another-account');
    fixture.detectChanges();
    expect(close).toHaveBeenCalledWith();
  });

  it('cancels a pending suggestions read when the account changes', async () => {
    const fixture = TestBed.createComponent(ChatsRecipientOverlay);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    const previous = http.expectOne('/api/v1/users/me/following?page=0&size=12');
    userId.set('new-account');
    TestBed.tick();
    expect(previous.cancelled).toBe(true);
    expect(close).toHaveBeenCalledExactlyOnceWith();

    const next = TestBed.createComponent(ChatsRecipientOverlay);
    next.detectChanges();
    TestBed.tick();
    http
      .expectOne('/api/v1/users/new-account/following?page=0&size=12')
      .flush({ content: [{ id: 'fresh', displayName: 'New account contact' }] });
    await next.whenStable();
    expect(next.nativeElement.textContent).toContain('New account contact');
    http.verify();
  });

  it('suggests recent chats and real follows without typing, with no duplicates', async () => {
    const fixture = TestBed.createComponent(ChatsRecipientOverlay);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    const follows = http.expectOne((request) => request.url === '/api/v1/users/me/following');
    expect(follows.request.params.get('page')).toBe('0');
    expect(follows.request.transferCache).toBe(false);
    follows.flush({
      content: [
        { id: 'recent', displayName: 'Duplicate recent' },
        { id: 'other', displayName: 'Other', username: 'other' },
        { id: 'other', displayName: 'Duplicate other' },
        { id: 'blocked', displayName: 'Blocked' },
      ],
    });
    await vi.waitFor(() => {
      TestBed.tick();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('People you follow');
    });

    const host = fixture.nativeElement as HTMLElement;
    const groups = [...host.querySelectorAll('.picker-results ul')];
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
      'Recent chats',
      'People you follow',
    ]);
    expect(groups.every((group) => group.matches('.recipient-list'))).toBe(true);
    expect([...host.querySelectorAll('h3')].map((heading) => heading.textContent?.trim())).toEqual([
      'Recent chats',
      'People you follow',
    ]);
    const rows = [...host.querySelectorAll<HTMLButtonElement>('.recipient-row')];
    expect(rows.map((row) => row.querySelector('strong')?.textContent?.trim())).toEqual([
      'Recent',
      'Other',
    ]);
    host
      .querySelector('input')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(rows[0]);
    rows[1]?.click();
    expect(close).toHaveBeenCalledWith({
      id: 'other',
      displayName: 'Other',
      avatarUrl: undefined,
    });
    http.verify();
  });

  it('shows handles only when they help distinguish suggested people', async () => {
    const fixture = TestBed.createComponent(ChatsRecipientOverlay);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http
      .expectOne((request) => request.url === '/api/v1/users/me/following')
      .flush({
        content: [
          { id: 'other-recent', displayName: 'RECENT', username: 'other-contact' },
          { id: 'unique', displayName: 'Unique', username: 'unique-contact' },
        ],
      });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('recent-contact');
    expect(fixture.nativeElement.textContent).toContain('other-contact');
    expect(fixture.nativeElement.textContent).not.toContain('unique-contact');
    http.verify();
  });

  it('reuses one in-flight suggestions request and refreshes a stale list without hiding it', async () => {
    const time = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    try {
      const http = TestBed.inject(HttpTestingController);
      const open = () => {
        const fixture = TestBed.createComponent(ChatsRecipientOverlay);
        fixture.detectChanges();
        TestBed.tick();
        return fixture;
      };
      const following = '/api/v1/users/me/following';
      const first = open();
      const pending = http.expectOne((request) => request.url === following);
      first.destroy();
      const reopened = open();
      expect(pending.cancelled).toBe(false);
      http.expectNone((request) => request.url === following);
      pending.flush({ content: [{ id: 'alice', displayName: 'Alice' }] });
      await reopened.whenStable();
      reopened.destroy();

      const warm = open();
      expect(warm.nativeElement.textContent).toContain('Alice');
      http.expectNone((request) => request.url === following);
      warm.destroy();

      time.mockReturnValue(31_000);
      const stale = open();
      expect(stale.nativeElement.textContent).toContain('Alice');
      expect(stale.nativeElement.textContent).not.toContain('Loading suggestions');
      http
        .expectOne((request) => request.url === following)
        .flush({ content: [{ id: 'bob', displayName: 'Bob' }] });
      await stale.whenStable();
      expect(stale.nativeElement.textContent).toContain('Bob');
      expect(stale.nativeElement.textContent).not.toContain('Alice');
      stale.destroy();

      userId.set('new-account');
      TestBed.tick();
      const switched = open();
      expect(switched.nativeElement.textContent).not.toContain('Bob');
      http
        .expectOne((request) => request.url === '/api/v1/users/new-account/following')
        .flush({ content: [] });
      http.verify();
    } finally {
      time.mockRestore();
    }
  });

  async function settleSearch() {
    await vi.advanceTimersByTimeAsync(PEOPLE_SEARCH_DEBOUNCE_MS + 100);
    TestBed.tick();
  }

  it('uses the People search and cancels stale queries, returning only the selected summary', async () => {
    vi.useFakeTimers();
    try {
      const fixture = TestBed.createComponent(ChatsRecipientOverlay);
      const http = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      const type = (value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        TestBed.tick();
      };

      TestBed.tick();
      http
        .expectOne((request) => request.url === '/api/v1/users/me/following')
        .flush({ content: [] });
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
        {
          id: 'other',
          displayName: 'جميل',
          username: 'jamil',
          avatarUrl: null,
        },
      ]);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(1);
      fixture.detectChanges();
      const results = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.recipient-row',
      );
      expect(results.length).toBe(1);
      expect(results[0]?.textContent).toContain('jamil');
      expect(fixture.nativeElement.querySelector('[aria-label="Recent chats"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[aria-label="People you follow"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[aria-label="People found"]')).toBeTruthy();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      expect(document.activeElement).toBe(results[0]);
      results.item(0).click();
      expect(close).toHaveBeenCalledWith({
        id: 'other',
        displayName: 'جميل',
        avatarUrl: null,
      });
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ChatsRecipientPicker presentation', () => {
  it('renders input and emits selection without requiring an auth or HTTP provider', () => {
    TestBed.configureTestingModule({ imports: [ChatsRecipientPicker] });
    const fixture = TestBed.createComponent(ChatsRecipientPicker);
    const recipient = { id: 'contact', displayName: 'Contact' };
    const selected = vi.fn();
    fixture.componentInstance.recipientSelected.subscribe(selected);
    for (const [key, value] of Object.entries({
      query: '',
      term: '',
      canSearch: false,
      recent: [recipient],
      followed: [],
      loadingSuggestions: false,
      suggestionsFailed: false,
      loading: false,
      failed: false,
      recipients: [],
    })) {
      fixture.componentRef.setInput(key, value);
    }

    fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.recipient-row',
    )!;
    expect(row.textContent).toContain('Contact');
    row.click();
    expect(selected).toHaveBeenCalledExactlyOnceWith(recipient);
  });
});
