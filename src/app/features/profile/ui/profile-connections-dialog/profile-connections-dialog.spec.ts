import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import type { SocialStatsResponse, UserSummaryResponse } from '../../../../core/auth/auth.models';
import type { ProfileConnectionList } from '../../models/profile.model';
import type { ProfileStore } from '../../store/profile.store';
import {
  ProfileConnectionsDialog,
  type ProfileConnectionsDialogData,
} from './profile-connections-dialog';

describe('ProfileConnectionsDialog', () => {
  function createMockStore(initialList: ProfileConnectionList) {
    const listSig = signal<ProfileConnectionList | null>(initialList);
    const followMap = signal<Record<string, boolean>>({});
    return {
      me: signal({ id: 'me-1' }),
      socialStats: signal<SocialStatsResponse | undefined>({
        followerCount: 12,
        followingCount: 4,
        followedByMe: false,
        followsMe: false,
      }),
      connectionList: listSig.asReadonly(),
      connectionsStatus: signal<'idle' | 'loading' | 'reloading' | 'error' | 'resolved' | 'local'>(
        'resolved',
      ),
      connections: signal<UserSummaryResponse[]>([
        {
          id: 'u-1',
          displayName: 'Amira',
          username: 'amira',
          avatarUrl: null,
          nativeLanguage: 'ar',
        },
        {
          id: 'u-2',
          displayName: 'Kenji',
          username: 'kenji_jp',
          avatarUrl: null,
          nativeLanguage: 'ja',
        },
      ]),
      connectionsBusy: signal(false),
      connectionsError: signal<string | null>(null),
      moreConnections: signal(true),
      unblockingIds: signal(new Set<string>()),
      followBusyIds: signal(new Set<string>()),
      isFollowingConnection: vi.fn((account: UserSummaryResponse, list: ProfileConnectionList) => {
        const override = followMap()[account.id];
        if (override !== undefined) return override;
        return list === 'following';
      }),
      toggleConnectionFollow: vi.fn((account: UserSummaryResponse, nextFollow: boolean) => {
        followMap.update((prev) => ({ ...prev, [account.id]: nextFollow }));
      }),
      openConnectionProfile: vi.fn(),
      loadConnections: vi.fn((next: ProfileConnectionList) => listSig.set(next)),
      retryConnections: vi.fn(),
      unblock: vi.fn(),
    };
  }

  it('shows tab counts, switches tabs, filters locally, previews profiles, and toggles follow', async () => {
    const store = createMockStore('followers');
    const data: ProfileConnectionsDialogData = {
      store: store as unknown as ProfileStore,
      mode: 'social',
    };

    await TestBed.configureTestingModule({
      imports: [ProfileConnectionsDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProfileConnectionsDialog);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#connectionsDialogTitle')?.textContent).toContain('Connections');
    expect(host.querySelector('#connectionsFollowersTab')?.textContent).toContain('Followers (12)');
    expect(host.querySelector('#connectionsFollowingTab')?.textContent).toContain('Following (4)');
    expect(host.textContent).toContain('Amira');
    expect(host.textContent).toContain('@amira');
    expect(host.textContent).toContain('Arabic');

    // Tapping a person row opens profile preview
    const personButtons = host.querySelectorAll('.cdlg-person');
    expect(personButtons.length).toBe(2);
    (personButtons[0] as HTMLButtonElement).click();
    expect(store.openConnectionProfile).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u-1', displayName: 'Amira' }),
    );

    // Inline Follow action updates state
    const followButtons = host.querySelectorAll('.cdlg-action-btn');
    expect(followButtons[0]?.textContent).toContain('Follow');
    (followButtons[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.toggleConnectionFollow).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u-1' }),
      true,
    );
    expect(host.querySelectorAll('.cdlg-action-btn')[0]?.textContent).toContain('Following');
    expect(host.querySelectorAll('.cdlg-action-btn')[0]?.querySelector('mat-icon')).toBeNull();

    // Local search filter works across name/handle/language and clears cleanly
    const searchInput = host.querySelector('#connectionsSearchInput') as HTMLInputElement;
    searchInput.value = 'Japanese';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelectorAll('.cdlg-row').length).toBe(1);
    expect(host.textContent).toContain('Kenji');
    expect(host.textContent).not.toContain('Amira');

    searchInput.value = 'nobody-matches';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.textContent).toContain('No matching accounts');
    (host.querySelector('.cdlg-clear-filter-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.cdlg-row').length).toBe(2);

    // Switching tabs clears search and loads next list
    searchInput.value = 'amira';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (host.querySelector('#connectionsFollowingTab button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.loadConnections).toHaveBeenCalledWith('following');
    expect((host.querySelector('#connectionsSearchInput') as HTMLInputElement).value).toBe('');

    (host.querySelector('.cdlg-more-btn') as HTMLButtonElement).click();
    expect(store.loadConnections).toHaveBeenCalledWith('following', true);
  });

  it('renders skeleton rows while initial connections are loading', async () => {
    const store = createMockStore('followers');
    store.connections.set([]);
    store.connectionsStatus.set('loading');
    const data: ProfileConnectionsDialogData = {
      store: store as unknown as ProfileStore,
      mode: 'social',
    };

    await TestBed.configureTestingModule({
      imports: [ProfileConnectionsDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProfileConnectionsDialog);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.cdlg-skeleton-list')).toBeTruthy();
    expect(host.querySelectorAll('.cdlg-skeleton-row').length).toBe(4);
  });

  it('renders Blocked accounts without social tabs and calls unblock in blocks mode', async () => {
    const store = createMockStore('blocks');
    store.connections.set([
      {
        id: 'u-1',
        displayName: 'Amira',
        username: 'amira',
        avatarUrl: null,
        nativeLanguage: 'ar',
      },
    ]);
    store.moreConnections.set(false);
    const data: ProfileConnectionsDialogData = {
      store: store as unknown as ProfileStore,
      mode: 'blocks',
    };

    await TestBed.configureTestingModule({
      imports: [ProfileConnectionsDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProfileConnectionsDialog);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#connectionsDialogTitle')?.textContent).toContain(
      'Blocked accounts',
    );
    expect(host.querySelector('#connectionsFollowersTab')).toBeNull();
    expect(host.querySelector('.cdlg-action-btn')).toBeNull();

    const unblockBtn = host.querySelector('.cdlg-unblock-btn') as HTMLButtonElement;
    expect(unblockBtn).toBeTruthy();
    unblockBtn.click();
    expect(store.unblock).toHaveBeenCalledWith('u-1');
  });
});
