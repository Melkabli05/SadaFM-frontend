import type { RoomRealtimeEvent } from '../../../shared/models/voice-room.model';
import { isRoomRealtimeEvent, ROOM_EVENT_TYPES } from './livekit-connector';

describe('livekit-connector room event validation', () => {
  it('accepts all stage invite realtime events so listeners receive invites without raising hand', () => {
    const inviteEvents: readonly RoomRealtimeEvent['type'][] = [
      'STAGE_INVITED',
      'STAGE_INVITE_DECLINED',
      'STAGE_INVITE_CANCELLED',
      'STAGE_INVITE_EXPIRED',
    ];

    for (const type of inviteEvents) {
      expect(ROOM_EVENT_TYPES.has(type)).toBe(true);
      expect(
        isRoomRealtimeEvent({
          type,
          roomId: 'room-1',
          targetUserId: 'listener-1',
          timestamp: '2026-01-01T00:00:00Z',
        }),
      ).toBe(true);
    }
  });

  it('rejects malformed or unknown realtime event payloads', () => {
    expect(isRoomRealtimeEvent(null)).toBe(false);
    expect(isRoomRealtimeEvent('STAGE_INVITED')).toBe(false);
    expect(isRoomRealtimeEvent({})).toBe(false);
    expect(isRoomRealtimeEvent({ type: 'UNKNOWN_EVENT' })).toBe(false);
  });
});
