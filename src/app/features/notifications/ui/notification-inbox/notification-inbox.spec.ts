import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import type { NotificationDto, NotificationFilter } from '../../models/notification.model';
import { NotificationsStore } from '../../store/notifications.store';
import { resolveNotificationAction } from '../../utils/notification-action';
import { matchesNotificationFilter } from '../../utils/notification.utils';
import { NotificationInbox } from './notification-inbox';
import { ChatsAvailability } from '../../../../core/services/chats-availability';

const SAMPLE_ITEMS: readonly NotificationDto[] = [
  {
    id: 'n1',
    actorId: 'u1',
    actorName: 'Amina',
    actorAvatar: null,
    type: 'HOST_WENT_LIVE',
    referenceId: 'r1',
    title: 'Amina went live',
    body: 'Arabic Conversation',
    read: false,
    createdAt: new Date().toISOString(),
  },
];

describe('NotificationInbox', () => {
  const filter = signal<NotificationFilter>('all');
  const items = signal<readonly NotificationDto[]>(SAMPLE_ITEMS);
  const unreadCount = signal(1);
  const refreshing = signal(false);
  const showInboxPushBanner = signal(false);
  const showPushSoftAsk = signal(false);
  const openNotification = vi.fn();
  const openActorProfile = vi.fn();
  const markRead = vi.fn();
  const deleteNotification = vi.fn();
  const setNotificationsPageActive = vi.fn();
  const markAllRead = vi.fn();
  const clearNotifications = vi.fn();
  const dialogOpen = vi.fn(() => ({ afterClosed: () => of(true) }));
  const routerNavigate = vi.fn().mockResolvedValue(true);

  beforeEach(async () => {
    filter.set('all');
    items.set(SAMPLE_ITEMS);
    unreadCount.set(1);
    refreshing.set(false);
    showInboxPushBanner.set(false);
    showPushSoftAsk.set(false);
    openNotification.mockReset().mockReturnValue(true);
    openActorProfile.mockClear();
    markRead.mockReset();
    deleteNotification.mockReset();
    setNotificationsPageActive.mockClear();
    markAllRead.mockClear();
    clearNotifications.mockClear();
    dialogOpen.mockClear().mockImplementation(() => ({ afterClosed: () => of(true) }));
    routerNavigate.mockClear().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [NotificationInbox],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialog, useValue: { open: dialogOpen } },
        { provide: Router, useValue: { navigate: routerNavigate } },
        {
          provide: ChatsAvailability,
          useValue: { available: signal(true), accountId: signal('me') },
        },
        {
          provide: NotificationsStore,
          useValue: {
            items: items.asReadonly(),
            unreadCount: unreadCount.asReadonly(),
            filter: filter.asReadonly(),
            filteredItems: computed(() =>
              items().filter((item) => matchesNotificationFilter(item, filter())),
            ),
            filterCounts: computed(() => ({
              all: items().length,
              unread: items().filter((i) => !i.read).length,
              live: items().length,
              social: 0,
            })),
            loading: signal(false).asReadonly(),
            clearing: signal(false).asReadonly(),
            refreshing: refreshing.asReadonly(),
            loadingMore: signal(false).asReadonly(),
            hasMore: signal(false).asReadonly(),
            error: signal<string | null>(null).asReadonly(),
            pushCapability: signal('promptable').asReadonly(),
            pushSubscribing: signal(false).asReadonly(),
            showInboxPushBanner: showInboxPushBanner.asReadonly(),
            showPushSoftAsk: showPushSoftAsk.asReadonly(),
            setFilter: (f: NotificationFilter) => filter.set(f),
            roomStatusFor: () => 'live' as const,
            canOpenActor: () => true,
            actionContextFor: () => ({ room: 'live' as const, following: false, followsMe: true }),
            actionFor: (item: NotificationDto) => resolveNotificationAction(item, { room: 'live' }),
            canFollowActorBack: () => true,
            isFollowingActor: () => false,
            isFollowingActorBusy: () => false,
            verifyLiveMute: vi.fn(),
            liveMutedFor: () => false,
            isLiveMuteBusy: () => false,
            refresh: vi.fn(),
            syncOnFocus: vi.fn(),
            setNotificationsPageActive,
            loadMore: vi.fn(),
            markRead,
            markAllRead,
            deleteNotification,
            clearNotifications,
            openNotification,
            openActorProfile,
            enablePushWithFeedback: vi.fn(),
            dismissPushSoftAsk: vi.fn(),
          },
        },
      ],
    })
      .overrideProvider(MatDialog, { useValue: { open: dialogOpen } })
      .compileComponents();
  });

  it('reveals delete on a touch swipe but removes the alert only on explicit activation', () => {
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const row = host.querySelector<HTMLElement>('[data-swipe-alert-id="n1"]')!;
    const content = row.querySelector('.notif-row-trigger')!;
    const remove = row.querySelector<HTMLButtonElement>('.swipe-reveal-delete')!;
    row.setPointerCapture = vi.fn();

    function touch(type: string, x: number, y: number): void {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
      Object.defineProperties(event, {
        pointerType: { value: 'touch' },
        pointerId: { value: 1 },
        isPrimary: { value: true },
      });
      content.dispatchEvent(event);
    }

    expect(remove.disabled).toBe(true);
    touch('pointerdown', 210, 80);
    touch('pointermove', 200, 125);
    touch('pointerup', 200, 125);
    fixture.detectChanges();
    expect(remove.disabled).toBe(true);

    touch('pointerdown', 210, 80);
    touch('pointermove', 186, 80);
    fixture.detectChanges();
    expect(row.style.getPropertyValue('--swipe-reveal-progress')).toBe('0.375');
    expect(remove.disabled).toBe(true);
    touch('pointercancel', 186, 80);
    fixture.detectChanges();
    expect(remove.disabled).toBe(true);
    expect(row.style.getPropertyValue('--swipe-reveal-progress')).toBe('');

    touch('pointerdown', 210, 80);
    touch('pointermove', 180, 82);
    touch('lostpointercapture', 180, 82);
    touch('pointermove', 140, 82);
    touch('pointerup', 140, 82);
    fixture.detectChanges();
    expect(remove.disabled).toBe(false);
    expect(deleteNotification).not.toHaveBeenCalled();
    expect(openNotification).not.toHaveBeenCalled();

    remove.click();
    expect(deleteNotification).toHaveBeenCalledExactlyOnceWith('n1');
  });

  it('recovers focus only when a user action removes the focused alert', async () => {
    const first = SAMPLE_ITEMS[0]!;
    const next = { ...first, id: 'n2', actorId: 'u2', actorName: 'Sara' };
    items.set([first, next]);
    filter.set('unread');
    markRead.mockImplementation((id: string) => {
      items.update((value) =>
        value.map((item) => (item.id === id ? { ...item, read: true } : item)),
      );
    });
    deleteNotification.mockImplementation((id: string) => {
      items.update((value) => value.filter((item) => item.id !== id));
    });

    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('[data-alert-menu-id="n1"]')?.focus();
    fixture.componentInstance.updateAlert('n1', 'read');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.getAttribute('data-alert-menu-id')).toBe('n2');

    fixture.componentInstance.updateAlert('n2', 'remove');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('notifications-h');
  });

  it('keeps repeat groups expanded when a new alert arrives without marking them read', () => {
    const first = { ...SAMPLE_ITEMS[0]!, id: 'first', body: 'First conversation' };
    const second = {
      ...first,
      id: 'second',
      referenceId: 'r2',
      body: 'Second conversation',
      read: true,
    };
    items.set([first, second]);
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const summary = root.querySelector<HTMLButtonElement>('.notifications-group-head')!;
    expect(summary.querySelector('.notifications-group-badge')?.getAttribute('data-type')).toBe(
      'HOST_WENT_LIVE',
    );
    expect(summary.getAttribute('aria-expanded')).toBe('false');
    summary.click();
    fixture.detectChanges();
    expect(summary.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelectorAll('.notifications-group-item').length).toBe(2);
    expect(root.querySelectorAll('.notifications-group-item.unread').length).toBe(1);
    expect(markRead).not.toHaveBeenCalled();

    items.set([{ ...first, id: 'new', referenceId: 'r3', body: 'New room' }, first, second]);
    fixture.detectChanges();
    expect(root.querySelector('.notifications-group-head')).toBe(summary);
    expect(root.querySelectorAll('.notifications-group-item').length).toBe(3);
    expect(markRead).not.toHaveBeenCalled();
  });

  it('exposes individual follower actions without treating group expansion as read', () => {
    const first = { ...SAMPLE_ITEMS[0]!, type: 'NEW_FOLLOWER' as const, title: null, body: null };
    const second = { ...first, id: 'n2', actorId: 'u2', actorName: 'Sara' };
    items.set([first, second]);
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('.notifications-group-head')?.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.notifications-group-nested app-notification-row').length).toBe(
      2,
    );
    expect(markRead).not.toHaveBeenCalled();
    expect(routerNavigate).not.toHaveBeenCalled();
  });

  it('uses the authoritative unread count even if the page has fewer loaded alerts', () => {
    unreadCount.set(7);
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.segmented-count')?.textContent).toContain('7');
  });

  it('renders a unified drawer header and actionable live rows', () => {
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.componentRef.setInput('variant', 'drawer');
    fixture.componentRef.setInput('headingId', 'notifications-drawer-h');
    const closeSpy = vi.fn();
    const activatedSpy = vi.fn();
    fixture.componentInstance.closeRequested.subscribe(closeSpy);
    fixture.componentInstance.itemActivated.subscribe(activatedSpy);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.notifications-drawer-panel')).toBeTruthy();
    const heading: HTMLElement | null =
      fixture.nativeElement.querySelector('#notifications-drawer-h');
    expect(heading?.textContent).toContain('Alerts');
    expect(heading?.getAttribute('tabindex')).toBe('-1');
    expect(fixture.nativeElement.querySelector('.notifications-refresh-btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.notif-row.is-compact')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.notif-quick-action-btn')?.textContent).toContain(
      'Join',
    );

    const closeBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.notifications-drawer-close-btn',
    );
    expect(closeBtn).toBeTruthy();
    closeBtn?.click();
    expect(closeSpy).toHaveBeenCalledTimes(1);

    const trigger: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notif-row-trigger');
    trigger?.click();
    expect(openNotification).toHaveBeenCalledWith(SAMPLE_ITEMS[0]);
    expect(activatedSpy).toHaveBeenCalledTimes(1);

    const avatar: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.notif-avatar-btn:not(.is-static)',
    );
    avatar?.click();
    expect(markRead).toHaveBeenCalledWith(SAMPLE_ITEMS[0]?.id);
    expect(openActorProfile).toHaveBeenCalledWith(SAMPLE_ITEMS[0]);
    expect(activatedSpy).toHaveBeenCalledTimes(2);
  });

  it('confirms clearing history and routes to notification settings', () => {
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();

    fixture.componentInstance.confirmClearHistory();
    expect(dialogOpen).toHaveBeenCalled();
    expect(clearNotifications).toHaveBeenCalledWith('all');

    fixture.componentInstance.openNotificationSettings();
    expect(routerNavigate).toHaveBeenCalledWith(['/profile/account/notifications']);
  });

  it('exposes mark-all-read from the notification actions menu', async () => {
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();

    const menuButton: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('.notifications-menu-btn');
    menuButton?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const markAllItem = Array.from(
      document.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'),
    ).find((button) => button.textContent?.includes('Mark all as read'));
    expect(markAllItem).toBeTruthy();
    markAllItem?.click();
    expect(markAllRead).toHaveBeenCalledOnce();
  });

  it('shows desktop push opt-in banner via showInboxPushBanner, top sync bar, and shared segmented filters in drawer mode', () => {
    showInboxPushBanner.set(false);
    showPushSoftAsk.set(false);
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.componentRef.setInput('variant', 'drawer');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.notifications-push-banner')).toBeNull();

    showInboxPushBanner.set(true);
    refreshing.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.notifications-sync-bar')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.notifications-push-banner')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.notifications-push-sub')).toBeNull();

    const group = fixture.nativeElement.querySelector('app-segmented-control') as HTMLElement;
    const segments = group.querySelectorAll('mat-button-toggle');
    const buttons = group.querySelectorAll('mat-button-toggle button');
    expect(segments.length).toBe(4);
    expect(segments[1]?.querySelector('.segmented-count')?.textContent).toContain('1');
    expect(segments[0]?.classList.contains('mat-button-toggle-checked')).toBe(true);

    (buttons[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(filter()).toBe('unread');
    expect(segments[1]?.classList.contains('mat-button-toggle-checked')).toBe(true);

    (buttons[3] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(filter()).toBe('social');

    unreadCount.set(0);
    items.update((current) => current.map((item) => ({ ...item, read: true })));
    fixture.detectChanges();
    expect(segments[1]?.querySelector('.segmented-count')).toBeNull();
  });
  it('opens the actor conversation directly from an actionable alert', async () => {
    const fixture = TestBed.createComponent(NotificationInbox);
    const item = { ...SAMPLE_ITEMS[0]!, type: 'ROOM_DIRECT_INVITE' as const };
    await fixture.componentInstance.onMessageActor(item);
    expect(routerNavigate).toHaveBeenCalledWith(['/chats'], {
      queryParams: { recipientId: item.actorId },
      info: {
        chatRecipient: {
          id: item.actorId,
          displayName: item.actorName,
          avatarUrl: item.actorAvatar,
        },
      },
    });
    expect(markRead).toHaveBeenCalledWith(item.id);
  });
});
