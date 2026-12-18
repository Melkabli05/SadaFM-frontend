import { firstValueFrom, fromEvent, takeUntil, timeout, type Observable } from 'rxjs';
import { ALLOWED_KLIPY_HOSTS, DM_LIMITS } from '../constants/dm.constants';
import type { DmMessage, DmSend, DmStreamEvent } from '../models/dm.models';

// Single-result HTTP boundary. State and view projections remain signals.
export function dmRequest<T>(source: Observable<T>, scope: AbortSignal): Promise<T> {
  if (scope.aborted) return Promise.reject(scope.reason);
  return firstValueFrom(
    source.pipe(takeUntil(fromEvent(scope, 'abort')), timeout(DM_LIMITS.requestTimeoutMs)),
  );
}

export function isAllowedKlipyUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      ALLOWED_KLIPY_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))
    );
  } catch {
    return false;
  }
}

export function canEditMessage(message: DmMessage, userId: string): boolean {
  return (
    message.senderId === userId &&
    !message.deleted &&
    !message.id.startsWith('temp-') &&
    (message.kind === 'TEXT' || message.kind === 'CORRECTION') &&
    Date.now() - Date.parse(message.createdAt) < DM_LIMITS.editWindowMs
  );
}

export function formatVoiceDuration(ms: number | null | undefined): string {
  const seconds = Math.max(0, Math.round((ms ?? 0) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function buildOptimisticMessage(
  thread: string,
  user: string,
  payload: DmSend,
  parent: DmMessage | null,
): DmMessage {
  return {
    id: 'temp-' + payload.clientMsgId,
    conversationId: thread,
    senderId: user,
    clientMsgId: payload.clientMsgId,
    kind: payload.kind,
    body:
      'body' in payload && !(payload.kind === 'CORRECTION' && payload.replyToMessageId)
        ? payload.body
        : null,
    correctedBody: payload.kind === 'CORRECTION' ? payload.correctedBody : null,
    mediaUrl: payload.kind === 'GIF' ? payload.mediaUrl : null,
    hasVoiceNote: payload.kind === 'VOICE_NOTE',
    voiceDurationMs: payload.kind === 'VOICE_NOTE' ? payload.voiceDurationMs : null,
    voiceWaveform: payload.kind === 'VOICE_NOTE' ? payload.voiceWaveform : [],
    reply:
      parent && !parent.deleted && parent.id === payload.replyToMessageId
        ? {
            messageId: parent.id,
            senderId: parent.senderId,
            kind: parent.kind,
            snippet: parent.body?.slice(0, 120) ?? null,
            deleted: false,
          }
        : null,
    deleted: false,
    reactions: [],
    createdAt: new Date().toISOString(),
    deliveryStatus: 'SENDING',
    retryPayload: payload,
  };
}

export function compareDmTimestamp(a: string, b: string): number {
  // Preserve server microseconds rather than comparing Date's millisecond truncation.
  const key = (iso: string) => {
    const match = /^(.*?)(?:\.(\d+))?Z$/.exec(iso);
    return match ? `${match[1]}.${(match[2] ?? '').padEnd(9, '0')}Z` : iso;
  };
  const timeA = key(a),
    timeB = key(b);
  return timeA < timeB ? -1 : timeA > timeB ? 1 : 0;
}

export function compareMessages(a: DmMessage, b: DmMessage): number {
  return compareDmTimestamp(a.createdAt, b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function inboxPreview(message: DmMessage): string {
  const body = message.body ?? '';
  const preview =
    message.kind === 'CORRECTION'
      ? message.reply || !body
        ? 'Correction'
        : 'Correction: ' + body
      : message.kind === 'VOICE_NOTE'
        ? 'Voice note · ' + formatVoiceDuration(message.voiceDurationMs)
        : message.kind === 'GIF'
          ? 'GIF'
          : message.kind === 'ROOM_INVITE'
            ? body || 'Room invitation'
            : body;
  return preview.length > 160 ? preview.slice(0, 157) + '…' : preview;
}

export function mergeMessages(
  rows: readonly DmMessage[],
  updates: readonly DmMessage[],
): readonly DmMessage[] {
  const key = (m: DmMessage) => m.senderId + ':' + m.clientMsgId;
  const merged = new Map(rows.map((m) => [key(m), m]));
  for (const message of updates) merged.set(key(message), message);
  return [...merged.values()].sort(compareMessages);
}

export function maskMessage(
  rows: readonly DmMessage[],
  id: string,
  self: boolean,
): readonly DmMessage[] {
  return rows.flatMap((row) => {
    if (row.id === id)
      return self
        ? []
        : [
            {
              ...row,
              deleted: true,
              body: null,
              correctedBody: null,
              mediaUrl: null,
              hasVoiceNote: false,
              voiceDurationMs: null,
              voiceCodec: null,
              voiceWaveform: [],
              reply: null,
              invitation: null,
              reactions: [],
              retryPayload: undefined,
            },
          ];
    if (row.reply?.messageId !== id) return [row];
    return [{ ...row, reply: { messageId: id, senderId: row.reply.senderId, deleted: true } }];
  });
}

const dmKinds = new Set<DmStreamEvent['type']>([
  'DM_MESSAGE_CREATED',
  'DM_MESSAGE_UPDATED',
  'DM_MESSAGE_DELETED',
  'DM_MESSAGE_HIDDEN',
  'DM_REACTION_UPDATED',
  'DM_MESSAGE_REACTIONS_CHANGED',
  'DM_REQUEST_ACCEPTED',
  'DM_REQUEST_DECLINED',
  'DM_READ',
  'DM_TYPING',
]);

// The bridge only passes account-scoped frames; individual event payloads are checked in the store.
export function isDmStreamEvent(value: unknown): value is DmStreamEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as Record<string, unknown>;
  return (
    typeof event['type'] === 'string' &&
    dmKinds.has(event['type'] as DmStreamEvent['type']) &&
    typeof event['conversationId'] === 'string' &&
    typeof event['actorId'] === 'string'
  );
}
