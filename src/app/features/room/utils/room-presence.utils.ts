import type {
  AudioQualityLevel,
  LiveKitParticipantAuthority,
  LiveKitParticipantKind,
  LiveKitParticipantPosition,
  LiveKitParticipantPresence,
} from '../models/livekit.model';
import { orderListenersByRaisedHand } from './room-moderation.utils';

export interface RawLiveKitParticipantInput {
  readonly identity: string;
  readonly name?: string | null;
  readonly attributes?: Readonly<Record<string, string>> | null;
  readonly metadata?: string | null;
  readonly isLocal: boolean;
  readonly kind?: LiveKitParticipantKind;
  readonly connectionQuality?: AudioQualityLevel;
}

export interface PartitionParticipantsInput {
  readonly connectedParticipants: ReadonlyMap<string, LiveKitParticipantPresence>;
  readonly fallbackStageSpeakers: readonly string[];
  readonly fallbackAudienceIds: readonly string[];
  readonly graceLeaseExpiresAt: ReadonlyMap<string, number>;
  readonly lostConnectionIds?: ReadonlySet<string>;
  readonly handRaiseQueue: readonly string[];
  readonly hostId: string | null | undefined;
  readonly nowMs: number;
}

export interface PartitionParticipantsResult {
  readonly usingLiveKitPresence: boolean;
  readonly stageIds: readonly string[];
  readonly reconnectingIds: ReadonlySet<string>;
  readonly audienceIds: readonly string[];
  readonly agentIds: readonly string[];
  readonly effectiveHostId: string | null;
  readonly attributeModeratorIds: ReadonlySet<string>;
  readonly effectiveHandRaiseQueue: readonly string[];
}

export interface PartitionedParticipantMaps {
  readonly humans: ReadonlyMap<string, LiveKitParticipantPresence>;
  readonly agents: ReadonlyMap<string, LiveKitParticipantPresence>;
  readonly lostIds: ReadonlySet<string>;
}

export const GRACE_LEASE_BUFFER_MS = 2000;
export const DEFAULT_SPEAKER_LEASE_MS = 30_000;
export const DEFAULT_HOST_LEASE_MS = 120_000;

export function isHumanParticipantKind(kind: LiveKitParticipantKind | undefined): boolean {
  return kind === undefined || kind === 'standard';
}

function parseAuthority(value: unknown): LiveKitParticipantAuthority | undefined {
  return value === 'HOST' || value === 'MODERATOR' || value === 'MEMBER' ? value : undefined;
}

function parsePosition(value: unknown): LiveKitParticipantPosition | undefined {
  return value === 'ON_STAGE' || value === 'AUDIENCE' || value === 'QUEUED' ? value : undefined;
}

function parseNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseSeatJoinedAt(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function parseMetadataRecord(metadata: string | null | undefined): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== 'string') return null;
  const trimmed = metadata.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function parseLiveKitParticipantAttributes(
  input: RawLiveKitParticipantInput,
): LiveKitParticipantPresence {
  const attrs: Readonly<Record<string, string>> = input.attributes ?? {};
  const meta = parseMetadataRecord(input.metadata);
  const name = parseNonEmptyString(input.name) ?? '';
  const authority = parseAuthority(attrs['authority'] ?? meta?.['authority']);
  const position = parsePosition(attrs['position'] ?? meta?.['position']);
  const displayName =
    parseNonEmptyString(attrs['displayName']) ??
    parseNonEmptyString(meta?.['displayName']) ??
    (name || null);
  const avatarUrl =
    parseNonEmptyString(attrs['avatarUrl']) ?? parseNonEmptyString(meta?.['avatarUrl']);
  const seatJoinedAt =
    parseSeatJoinedAt(attrs['seatJoinedAt']) ?? parseSeatJoinedAt(meta?.['seatJoinedAt']);
  const seatMode = attrs['seatMode'] === 'MICRO_MIC' || meta?.['seatMode'] === 'MICRO_MIC' ? 'MICRO_MIC' : undefined;
  const softExpiresAt = parseSeatJoinedAt(attrs['softExpiresAt']) ?? parseSeatJoinedAt(meta?.['softExpiresAt']);

  return {
    identity: input.identity.trim(),
    name,
    attributes: attrs,
    isLocal: input.isLocal,
    ...(input.kind ? { kind: input.kind } : {}),
    ...(input.connectionQuality ? { connectionQuality: input.connectionQuality } : {}),
    ...(authority ? { authority } : {}),
    ...(position ? { position } : {}),
    displayName,
    avatarUrl,
    seatJoinedAt,
    ...(seatMode ? { seatMode } : {}),
    ...(softExpiresAt ? { softExpiresAt } : {}),
  };
}

export function buildConnectedParticipantMaps(
  participants: readonly LiveKitParticipantPresence[],
  includeLocalParticipant = true,
): PartitionedParticipantMaps {
  const humans = new Map<string, LiveKitParticipantPresence>();
  const agents = new Map<string, LiveKitParticipantPresence>();
  const lostIds = new Set<string>();

  for (const participant of participants) {
    const identity = participant.identity.trim();
    if (!identity) continue;
    if (participant.isLocal && !includeLocalParticipant) continue;

    const normalized: LiveKitParticipantPresence =
      identity === participant.identity ? participant : { ...participant, identity };

    if (normalized.kind === 'agent') {
      agents.set(identity, normalized);
      continue;
    }
    if (!isHumanParticipantKind(normalized.kind)) {
      continue;
    }

    humans.set(identity, normalized);
    if (normalized.connectionQuality === 'lost') {
      lostIds.add(identity);
    } else {
      lostIds.delete(identity);
    }
  }

  return { humans, agents, lostIds };
}

export function computeGraceLeaseExpiryMs(
  expiresAtIso: string | null | undefined,
  nowMs: number,
  fallbackDurationMs: number,
): number {
  if (expiresAtIso) {
    const parsed = Date.parse(expiresAtIso);
    if (Number.isFinite(parsed)) {
      return parsed + GRACE_LEASE_BUFFER_MS;
    }
  }
  return nowMs + fallbackDurationMs + GRACE_LEASE_BUFFER_MS;
}

export function pruneExpiredGraceLeases(
  leases: ReadonlyMap<string, number>,
  nowMs: number,
): ReadonlyMap<string, number> {
  if (leases.size === 0) return leases;
  let changed = false;
  const next = new Map<string, number>();
  for (const [userId, expiresAtMs] of leases) {
    if (expiresAtMs > nowMs) {
      next.set(userId, expiresAtMs);
    } else {
      changed = true;
    }
  }
  return changed ? next : leases;
}

export function partitionRoomParticipants(
  input: PartitionParticipantsInput,
): PartitionParticipantsResult {
  const {
    connectedParticipants,
    fallbackStageSpeakers,
    fallbackAudienceIds,
    graceLeaseExpiresAt,
    lostConnectionIds,
    handRaiseQueue,
    hostId,
    nowMs,
  } = input;

  const activeLeases = new Set<string>();
  for (const [rawUserId, expiresAtMs] of graceLeaseExpiresAt) {
    const userId = rawUserId.trim();
    if (userId && expiresAtMs > nowMs) {
      activeLeases.add(userId);
    }
  }

  const dedupedHumans = new Map<string, LiveKitParticipantPresence>();
  const agentIdSet = new Set<string>();
  for (const participant of connectedParticipants.values()) {
    const identity = participant.identity.trim();
    if (!identity) continue;
    if (participant.kind === 'agent') {
      agentIdSet.add(identity);
      continue;
    }
    if (!isHumanParticipantKind(participant.kind)) {
      continue;
    }
    dedupedHumans.set(
      identity,
      identity === participant.identity ? participant : { ...participant, identity },
    );
  }

  if (dedupedHumans.size === 0) {
    const stageSet = new Set<string>();
    const stageIds: string[] = [];
    for (const rawId of fallbackStageSpeakers) {
      const uid = rawId.trim();
      if (uid && !stageSet.has(uid)) {
        stageSet.add(uid);
        stageIds.push(uid);
      }
    }
    for (const userId of activeLeases) {
      if (!stageSet.has(userId)) {
        stageSet.add(userId);
        stageIds.push(userId);
      }
    }
    const reconnectingIds = new Set<string>(activeLeases);
    const cleanedAudience: string[] = [];
    const seenAudience = new Set<string>();
    for (const rawId of fallbackAudienceIds) {
      const uid = rawId.trim();
      if (uid && !stageSet.has(uid) && !seenAudience.has(uid)) {
        seenAudience.add(uid);
        cleanedAudience.push(uid);
      }
    }
    const audienceIds = orderListenersByRaisedHand(cleanedAudience, handRaiseQueue, stageSet);
    return {
      usingLiveKitPresence: false,
      stageIds,
      reconnectingIds,
      audienceIds,
      agentIds: [...agentIdSet],
      effectiveHostId: hostId ?? null,
      attributeModeratorIds: new Set(),
      effectiveHandRaiseQueue: handRaiseQueue.filter((uid) => Boolean(uid.trim()) && !stageSet.has(uid)),
    };
  }

  let hostFromAttributes: string | null = null;
  const attributeModeratorIds = new Set<string>();
  const queuedFromAttributes = new Set<string>();
  const connectedStage: LiveKitParticipantPresence[] = [];
  const rawAudienceIds: string[] = [];
  const reconnectingIds = new Set<string>();

  for (const participant of dedupedHumans.values()) {
    if (
      participant.connectionQuality === 'lost' ||
      lostConnectionIds?.has(participant.identity)
    ) {
      reconnectingIds.add(participant.identity);
    }

    if (participant.authority === 'HOST') {
      hostFromAttributes = participant.identity;
    } else if (participant.authority === 'MODERATOR') {
      attributeModeratorIds.add(participant.identity);
    }

    if (participant.authority === 'HOST' || participant.position === 'ON_STAGE') {
      connectedStage.push(participant);
    } else {
      rawAudienceIds.push(participant.identity);
      if (participant.position === 'QUEUED') {
        queuedFromAttributes.add(participant.identity);
      }
    }
  }

  const effectiveHostId = hostFromAttributes ?? hostId ?? null;
  const fallbackOrder = new Map<string, number>();
  fallbackStageSpeakers.forEach((uid, index) => fallbackOrder.set(uid, index));

  connectedStage.sort((a, b) => {
    const aJoined = a.seatJoinedAt ?? Number.MAX_SAFE_INTEGER;
    const bJoined = b.seatJoinedAt ?? Number.MAX_SAFE_INTEGER;
    if (aJoined !== bJoined) return aJoined - bJoined;

    const aIsHost = a.identity === effectiveHostId ? 0 : 1;
    const bIsHost = b.identity === effectiveHostId ? 0 : 1;
    if (aIsHost !== bIsHost) return aIsHost - bIsHost;

    const aFallback = fallbackOrder.get(a.identity) ?? Number.MAX_SAFE_INTEGER;
    const bFallback = fallbackOrder.get(b.identity) ?? Number.MAX_SAFE_INTEGER;
    if (aFallback !== bFallback) return aFallback - bFallback;

    return a.identity.localeCompare(b.identity);
  });

  const stageIds = connectedStage.map((p) => p.identity);
  const stageSet = new Set(stageIds);

  for (const userId of activeLeases) {
    reconnectingIds.add(userId);
    if (!stageSet.has(userId)) {
      stageSet.add(userId);
      stageIds.push(userId);
    }
  }

  const nonStageAudienceIds = rawAudienceIds.filter((uid) => !stageSet.has(uid));
  const nonStageAudienceSet = new Set(nonStageAudienceIds);
  const effectiveHandRaiseQueue: string[] = [];
  const seenQueued = new Set<string>();

  for (const rawUid of handRaiseQueue) {
    const uid = rawUid.trim();
    if (uid && !stageSet.has(uid) && nonStageAudienceSet.has(uid) && !seenQueued.has(uid)) {
      seenQueued.add(uid);
      effectiveHandRaiseQueue.push(uid);
    }
  }
  for (const uid of queuedFromAttributes) {
    if (!stageSet.has(uid) && nonStageAudienceSet.has(uid) && !seenQueued.has(uid)) {
      seenQueued.add(uid);
      effectiveHandRaiseQueue.push(uid);
    }
  }

  const audienceIds = orderListenersByRaisedHand(
    nonStageAudienceIds,
    effectiveHandRaiseQueue,
    stageSet,
  );

  return {
    usingLiveKitPresence: true,
    stageIds,
    reconnectingIds,
    audienceIds,
    agentIds: [...agentIdSet],
    effectiveHostId,
    attributeModeratorIds,
    effectiveHandRaiseQueue,
  };
}
