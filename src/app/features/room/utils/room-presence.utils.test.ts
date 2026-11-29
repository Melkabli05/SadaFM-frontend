import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LiveKitParticipantPresence } from '../models/livekit.model';
import {
  computeGraceLeaseExpiryMs,
  parseLiveKitParticipantAttributes,
  partitionRoomParticipants,
  pruneExpiredGraceLeases,
} from './room-presence.utils';

function participant(
  overrides: Partial<LiveKitParticipantPresence> & { readonly identity: string },
): LiveKitParticipantPresence {
  return {
    name: '',
    attributes: {},
    isLocal: false,
    displayName: null,
    avatarUrl: null,
    seatJoinedAt: null,
    ...overrides,
  };
}

describe('parseLiveKitParticipantAttributes', () => {
  it('extracts authority, position, displayName, avatarUrl, and seatJoinedAt from attributes', () => {
    const parsed = parseLiveKitParticipantAttributes({
      identity: 'u-1',
      name: 'FallbackName',
      attributes: {
        authority: 'MODERATOR',
        position: 'ON_STAGE',
        displayName: 'Amina',
        avatarUrl: 'https://cdn.example.com/a.png',
        seatJoinedAt: '1732800000123',
      },
      isLocal: false,
    });

    assert.equal(parsed.authority, 'MODERATOR');
    assert.equal(parsed.position, 'ON_STAGE');
    assert.equal(parsed.displayName, 'Amina');
    assert.equal(parsed.avatarUrl, 'https://cdn.example.com/a.png');
    assert.equal(parsed.seatJoinedAt, 1732800000123);
  });

  it('falls back gracefully when displayName, avatarUrl, and seatJoinedAt are empty or metadata JSON is used', () => {
    const parsed = parseLiveKitParticipantAttributes({
      identity: 'u-2',
      name: 'Kenji',
      attributes: {
        position: 'AUDIENCE',
        displayName: '',
        avatarUrl: '',
        seatJoinedAt: '',
      },
      metadata: JSON.stringify({ authority: 'MEMBER', avatarUrl: 'https://cdn.example.com/k.png' }),
      isLocal: true,
    });

    assert.equal(parsed.authority, 'MEMBER');
    assert.equal(parsed.position, 'AUDIENCE');
    assert.equal(parsed.displayName, 'Kenji');
    assert.equal(parsed.avatarUrl, 'https://cdn.example.com/k.png');
    assert.equal(parsed.seatJoinedAt, null);
  });
});

describe('partitionRoomParticipants', () => {
  it('partitions connected LiveKit participants into disjoint exhaustive stage and audience buckets with zero silent drops', () => {
    const connected = new Map<string, LiveKitParticipantPresence>([
      [
        'u-mod',
        participant({
          identity: 'u-mod',
          authority: 'MODERATOR',
          position: 'ON_STAGE',
          displayName: 'Sara',
          seatJoinedAt: 2000,
        }),
      ],
      [
        'u-host',
        participant({
          identity: 'u-host',
          authority: 'HOST',
          position: 'ON_STAGE',
          displayName: 'Host',
          seatJoinedAt: 1000,
        }),
      ],
      [
        'u-no-profile',
        participant({
          identity: 'u-no-profile',
          position: 'AUDIENCE',
          displayName: null,
          avatarUrl: null,
        }),
      ],
      [
        'u-queued',
        participant({
          identity: 'u-queued',
          position: 'QUEUED',
          displayName: 'Kenji',
        }),
      ],
    ]);

    const result = partitionRoomParticipants({
      connectedParticipants: connected,
      fallbackStageSpeakers: [],
      fallbackAudienceIds: [],
      graceLeaseExpiresAt: new Map(),
      handRaiseQueue: [],
      hostId: 'u-host',
      nowMs: 10_000,
    });

    assert.equal(result.usingLiveKitPresence, true);
    assert.deepEqual(result.stageIds, ['u-host', 'u-mod']);
    assert.deepEqual(result.audienceIds, ['u-queued', 'u-no-profile']);
    assert.deepEqual(result.effectiveHandRaiseQueue, ['u-queued']);
    assert.equal(result.effectiveHostId, 'u-host');
    assert.deepEqual([...result.attributeModeratorIds], ['u-mod']);

    const total = new Set([...result.stageIds, ...result.audienceIds]);
    assert.equal(total.size, connected.size);
  });

  it('keeps reconnecting grace-lease speakers on stage until expiresAt + 2s and drops them after expiry', () => {
    const connected = new Map<string, LiveKitParticipantPresence>([
      [
        'u-host',
        participant({
          identity: 'u-host',
          authority: 'HOST',
          position: 'ON_STAGE',
          seatJoinedAt: 1000,
        }),
      ],
      [
        'u-listener',
        participant({
          identity: 'u-listener',
          position: 'AUDIENCE',
        }),
      ],
    ]);

    const expiresAtMs = computeGraceLeaseExpiryMs('2026-01-01T00:00:30.000Z', 0, 30_000);
    assert.equal(expiresAtMs, Date.parse('2026-01-01T00:00:32.000Z'));

    const leases = new Map<string, number>([['u-ghost', expiresAtMs]]);

    // 1ms before expiry + 2s -> still on stage as reconnecting
    const beforeExpiry = partitionRoomParticipants({
      connectedParticipants: connected,
      fallbackStageSpeakers: [],
      fallbackAudienceIds: [],
      graceLeaseExpiresAt: leases,
      handRaiseQueue: [],
      hostId: 'u-host',
      nowMs: expiresAtMs - 1,
    });
    assert.deepEqual(beforeExpiry.stageIds, ['u-host', 'u-ghost']);
    assert.equal(beforeExpiry.reconnectingIds.has('u-ghost'), true);

    // At expiry + 2s -> stale ghost auto-evicted
    const atExpiry = partitionRoomParticipants({
      connectedParticipants: connected,
      fallbackStageSpeakers: [],
      fallbackAudienceIds: [],
      graceLeaseExpiresAt: leases,
      handRaiseQueue: [],
      hostId: 'u-host',
      nowMs: expiresAtMs,
    });
    assert.deepEqual(atExpiry.stageIds, ['u-host']);
    assert.equal(atExpiry.reconnectingIds.has('u-ghost'), false);

    const pruned = pruneExpiredGraceLeases(leases, expiresAtMs);
    assert.equal(pruned.size, 0);
  });

  it('falls back to snapshot speakers and audience when LiveKit is not connected yet', () => {
    const result = partitionRoomParticipants({
      connectedParticipants: new Map(),
      fallbackStageSpeakers: ['host-1'],
      fallbackAudienceIds: ['l-1', 'l-2'],
      graceLeaseExpiresAt: new Map(),
      handRaiseQueue: ['l-2'],
      hostId: 'host-1',
      nowMs: 1000,
    });

    assert.equal(result.usingLiveKitPresence, false);
    assert.deepEqual(result.stageIds, ['host-1']);
    assert.deepEqual(result.audienceIds, ['l-2', 'l-1']);
  });
});
