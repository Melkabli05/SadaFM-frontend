import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LiveKitParticipantPresence } from '../models/livekit.model';
import {
  buildConnectedParticipantMaps,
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

describe('buildConnectedParticipantMaps', () => {
  it('skips empty identities, skips pre-connected localParticipant, deduplicates keys, and separates agents from egress/sip', () => {
    const preConnect = buildConnectedParticipantMaps(
      [
        participant({ identity: '', isLocal: true, displayName: 'LocalBeforeConnect' }),
        participant({ identity: '   ', isLocal: false, displayName: 'Blank' }),
        participant({ identity: 'u-1', isLocal: false, displayName: 'OldName', kind: 'standard' }),
        participant({ identity: 'u-1', isLocal: false, displayName: 'LatestName', kind: 'standard' }),
        participant({ identity: 'egress-1', isLocal: false, kind: 'egress' }),
        participant({ identity: 'sip-1', isLocal: false, kind: 'sip' }),
        participant({ identity: 'agent-1', isLocal: false, kind: 'agent', displayName: 'AI Tutor' }),
      ],
      false,
    );

    assert.deepEqual([...preConnect.humans.keys()], ['u-1']);
    assert.equal(preConnect.humans.get('u-1')?.displayName, 'LatestName');
    assert.deepEqual([...preConnect.agents.keys()], ['agent-1']);

    const whenConnected = buildConnectedParticipantMaps(
      [
        participant({
          identity: 'local-1',
          isLocal: true,
          kind: 'standard',
          connectionQuality: 'lost',
        }),
        participant({ identity: 'u-1', isLocal: false, kind: 'standard' }),
      ],
      true,
    );
    assert.deepEqual([...whenConnected.humans.keys()], ['local-1', 'u-1']);
    assert.deepEqual([...whenConnected.lostIds], ['local-1']);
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

  it('marks ConnectionQuality.Lost participants as reconnecting and excludes egress/agent/sip from human buckets', () => {
    const connected = new Map<string, LiveKitParticipantPresence>([
      [
        'u-host',
        participant({
          identity: 'u-host',
          authority: 'HOST',
          position: 'ON_STAGE',
          seatJoinedAt: 1000,
          kind: 'standard',
          connectionQuality: 'lost',
        }),
      ],
      [
        'u-listener',
        participant({
          identity: 'u-listener',
          position: 'AUDIENCE',
          kind: 'standard',
        }),
      ],
      [
        'egress-recorder',
        participant({
          identity: 'egress-recorder',
          kind: 'egress',
        }),
      ],
      [
        'ai-tutor',
        participant({
          identity: 'ai-tutor',
          kind: 'agent',
        }),
      ],
      [
        'sip-bridge',
        participant({
          identity: 'sip-bridge',
          kind: 'sip',
        }),
      ],
    ]);

    const result = partitionRoomParticipants({
      connectedParticipants: connected,
      fallbackStageSpeakers: [],
      fallbackAudienceIds: [],
      graceLeaseExpiresAt: new Map(),
      lostConnectionIds: new Set(['u-listener']),
      handRaiseQueue: [],
      hostId: 'u-host',
      nowMs: 10_000,
    });

    assert.deepEqual(result.stageIds, ['u-host']);
    assert.deepEqual(result.audienceIds, ['u-listener']);
    assert.deepEqual(result.agentIds, ['ai-tutor']);
    assert.equal(result.reconnectingIds.has('u-host'), true);
    assert.equal(result.reconnectingIds.has('u-listener'), true);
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
