import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import type { ProfileConnectionList } from '../../models/profile.model';
import type { ProfileStore } from '../../store/profile.store';
import {
  ProfileConnectionsDialog,
  type ProfileConnectionsDialogData,
} from './profile-connections-dialog';

describe('ProfileConnectionsDialog', () => {
  function createMockStore(initialList: ProfileConnectionList) {
    const listSig = signal<ProfileConnectionList | null>(initialList);
    return {
      connectionList: listSig.asReadonly(),
      connectionsStatus: signal<'idle' | 'loading' | 'reloading' | 'error' | 'resolved' | 'local'>(
        'resolved',
      ),
      connections: signal([
        {
          id: 'u-1',
          displayName: 'Amira',
          username: 'amira',
          avatarUrl: null,
          nativeLanguage: 'ar',
        },
      ]),
      connectionsBusy: signal(false),
      connectionsError: signal<string | null>(null),
      moreConnections: signal(true),
      unblockingIds: signal(new Set<string>()),
      loadConnections: vi.fn((next: ProfileConnectionList) => listSig.set(next)),
      retryConnections: vi.fn(),
      unblock: vi.fn(),
    };
  }

  it('switches between Followers and Following and handles Load more in social mode', async () => {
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
    expect(host.querySelector('#connectionsFollowersTab')).toBeTruthy();
    expect(host.querySelector('#connectionsFollowingTab')).toBeTruthy();
    expect(host.textContent).toContain('Amira');
    expect(host.textContent).toContain('@amira');
    expect(host.textContent).toContain('Arabic');

    (host.querySelector('#connectionsFollowingTab button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.loadConnections).toHaveBeenCalledWith('following');

    (host.querySelector('.cdlg-more-btn') as HTMLButtonElement).click();
    expect(store.loadConnections).toHaveBeenCalledWith('following', true);
  });

  it('renders Blocked accounts without social tabs and calls unblock in blocks mode', async () => {
    const store = createMockStore('blocks');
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

    const unblockBtn = host.querySelector('.cdlg-unblock-btn') as HTMLButtonElement;
    expect(unblockBtn).toBeTruthy();
    unblockBtn.click();
    expect(store.unblock).toHaveBeenCalledWith('u-1');
  });
});
