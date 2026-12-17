import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import type { RoomInvitationStatus } from '../../rooms/data-access/room-availability-feed';
import { ChatsPage } from './chats.page';

function setup(status: RoomInvitationStatus, activeRoomId: string | null = null) {
  const navigate = vi.fn<() => Promise<boolean>>();
  const invitationCheck = signal<{ roomId: string; attempt: number } | null>(null);
  const invitationNavigation = signal<{ roomId: string; pending: boolean } | null>(null);
  const page: ChatsPage = Object.assign(Object.create(ChatsPage.prototype), {
    storeThreadScope: () => ({ conversation: 'conversation-1' }),
    invitationNavigation,
    invitationCheck,
    invitationRoomIds: () => ['room-1'],
    invitationStatuses: () => new Map([['room-1', status]]),
    app: { activeRoomId: () => activeRoomId },
    offline: () => status === 'offline',
    destroyRef: { destroyed: false },
    router: { navigate },
  });
  return { page, navigate, invitationCheck, invitationNavigation };
}

describe('ChatsPage room invitation navigation', () => {
  it('checks unknown availability without joining', async () => {
    const { page, navigate, invitationCheck } = setup('unknown');
    await page.actOnInvitedRoom('room-1');
    expect(invitationCheck()).toEqual({ roomId: 'room-1', attempt: 1 });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('locks repeated taps until the confirmed route attempt settles', async () => {
    const { page, navigate, invitationNavigation } = setup('available');
    let resolveNavigation!: (value: boolean) => void;
    const navigation = new Promise<boolean>((resolve) => { resolveNavigation = resolve; });
    navigate.mockReturnValueOnce(navigation).mockResolvedValueOnce(true);
    const first = page.actOnInvitedRoom('room-1');
    await page.actOnInvitedRoom('room-1');
    expect(invitationNavigation()).toEqual({ roomId: 'room-1', pending: true });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/room', 'room-1'], {
      state: { roomInviteConversationId: 'conversation-1' },
    });
    resolveNavigation(false);
    await first;
    expect(invitationNavigation()).toEqual({ roomId: 'room-1', pending: false });
    await page.actOnInvitedRoom('room-1');
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(invitationNavigation()).toBeNull();
  });

  it('returns to the same active room when availability is reconnecting', async () => {
    const { page, navigate, invitationCheck } = setup('checking', 'room-1');
    navigate.mockResolvedValueOnce(true);
    await page.actOnInvitedRoom('room-1');
    expect(navigate).toHaveBeenCalledOnce();
    expect(invitationCheck()).toBeNull();
  });

  it.each(['checking', 'unavailable', 'offline'] as const)('does not join a new room while %s', async (status) => {
    const { page, navigate } = setup(status);
    await page.actOnInvitedRoom('room-1');
    expect(navigate).not.toHaveBeenCalled();
  });
});
