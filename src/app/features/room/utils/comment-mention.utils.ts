import type { CommentMentionDto } from '../../../shared/models/voice-room.model';
import type {
  CommentMention,
  CommentTextSegment,
  RoomMentionCandidate,
} from '../models/live-room.model';

export interface ActiveMentionTrigger {
  readonly start: number;
  readonly end: number;
  readonly query: string;
}

const MAX_MENTION_QUERY_LEN = 30;
const MENTION_TRIGGER_PATTERN = /(^|[\s([{])@([^\s@]{0,30})$/;
const MENTION_TOKEN_CHAR_PATTERN = /^[\p{L}\p{N}._-]$/u;

export function formatMentionHandle(username: string | null | undefined, displayName: string): string {
  const cleanUsername = (username ?? '').trim().replace(/^@+/, '').replace(/\s+/g, '');
  if (cleanUsername) return cleanUsername;
  const cleanName = displayName.trim().replace(/^@+/, '').replace(/\s+/g, '_');
  return cleanName || 'user';
}

export function findMentionTrigger(text: string, caretIndex: number): ActiveMentionTrigger | null {
  if (caretIndex < 0 || caretIndex > text.length) return null;
  const beforeCaret = text.slice(0, caretIndex);
  const match = MENTION_TRIGGER_PATTERN.exec(beforeCaret);
  if (!match) return null;

  const query = match[2] ?? '';
  if (query.length > MAX_MENTION_QUERY_LEN) return null;

  const atIndex = beforeCaret.length - query.length - 1;
  if (atIndex < 0 || text[atIndex] !== '@') return null;

  return {
    start: atIndex,
    end: caretIndex,
    query,
  };
}

export function filterMentionCandidates(
  candidates: readonly RoomMentionCandidate[],
  query: string,
  limit = 6,
): readonly RoomMentionCandidate[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return candidates.slice(0, limit);

  const prefixMatches: RoomMentionCandidate[] = [];
  const substringMatches: RoomMentionCandidate[] = [];

  for (const candidate of candidates) {
    const handle = candidate.handle.toLowerCase();
    const username = candidate.username.toLowerCase();
    const displayName = candidate.displayName.toLowerCase();
    if (
      handle.startsWith(normalized) ||
      username.startsWith(normalized) ||
      displayName.startsWith(normalized)
    ) {
      prefixMatches.push(candidate);
    } else if (
      handle.includes(normalized) ||
      username.includes(normalized) ||
      displayName.includes(normalized)
    ) {
      substringMatches.push(candidate);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

export function applyMentionCandidate(
  text: string,
  trigger: ActiveMentionTrigger,
  candidate: RoomMentionCandidate,
  existingMentions: readonly CommentMention[],
): {
  readonly nextText: string;
  readonly nextCaret: number;
  readonly nextMentions: readonly CommentMention[];
} {
  const displayText = `@${candidate.handle}`;
  const afterChar = text[trigger.end] ?? '';
  const suffix = afterChar && /\s/.test(afterChar) ? '' : ' ';
  const inserted = `${displayText}${suffix}`;

  const nextText = `${text.slice(0, trigger.start)}${inserted}${text.slice(trigger.end)}`;
  const nextCaret = trigger.start + displayText.length + 1;
  const delta = inserted.length - (trigger.end - trigger.start);

  const preserved = existingMentions
    .filter((m) => m.offset + m.length <= trigger.start || m.offset >= trigger.end)
    .map((m) => (m.offset >= trigger.end ? { ...m, offset: m.offset + delta } : m));

  const created: CommentMention = {
    userId: candidate.userId,
    offset: trigger.start,
    length: displayText.length,
    displayText,
  };

  const nextMentions = [...preserved, created].sort((a, b) => a.offset - b.offset);
  return { nextText, nextCaret, nextMentions };
}

export function reconcileDraftMentions(
  nextText: string,
  mentions: readonly CommentMention[],
): readonly CommentMention[] {
  if (mentions.length === 0 || !nextText) return [];

  const sorted = [...mentions].sort((a, b) => a.offset - b.offset);
  const reconciled: CommentMention[] = [];
  let minSearchIndex = 0;

  for (const mention of sorted) {
    if (!mention.displayText) continue;
    const directSlice = nextText.slice(mention.offset, mention.offset + mention.length);
    if (mention.offset >= minSearchIndex && directSlice === mention.displayText) {
      reconciled.push(mention);
      minSearchIndex = mention.offset + mention.length;
      continue;
    }

    const foundAt = nextText.indexOf(mention.displayText, minSearchIndex);
    if (foundAt !== -1) {
      const charAfter = nextText[foundAt + mention.displayText.length] ?? '';
      if (!charAfter || !MENTION_TOKEN_CHAR_PATTERN.test(charAfter)) {
        reconciled.push({
          ...mention,
          offset: foundAt,
          length: mention.displayText.length,
        });
        minSearchIndex = foundAt + mention.displayText.length;
      }
    }
  }

  return reconciled;
}

export function prependMentionToDraft(
  currentDraft: string,
  existingMentions: readonly CommentMention[],
  candidate: Pick<RoomMentionCandidate, 'userId' | 'handle'>,
): {
  readonly nextText: string;
  readonly nextMentions: readonly CommentMention[];
} {
  const token = `@${candidate.handle}`;
  const trimmedLeading = currentDraft.trimStart();
  const leadingTrimmedCount = currentDraft.length - trimmedLeading.length;

  const charAfterToken = trimmedLeading[token.length] ?? '';
  if (
    trimmedLeading.toLowerCase().startsWith(token.toLowerCase()) &&
    (!charAfterToken || /\s/.test(charAfterToken))
  ) {
    const normalized = reconcileDraftMentions(trimmedLeading, existingMentions);
    const hasMention = normalized.some((m) => m.offset === 0 && m.userId === candidate.userId);
    if (hasMention) {
      return { nextText: trimmedLeading, nextMentions: normalized };
    }
    return {
      nextText: trimmedLeading,
      nextMentions: [
        { userId: candidate.userId, offset: 0, length: token.length, displayText: token },
        ...normalized.filter((m) => m.offset >= token.length),
      ],
    };
  }

  const prefix = `${token} `;
  const nextText = trimmedLeading ? `${prefix}${trimmedLeading}` : prefix;
  const shift = prefix.length - leadingTrimmedCount;
  const shifted = reconcileDraftMentions(
    nextText,
    existingMentions.map((m) => ({ ...m, offset: Math.max(0, m.offset + shift) })),
  ).filter((m) => m.offset >= prefix.length);

  return {
    nextText,
    nextMentions: [
      { userId: candidate.userId, offset: 0, length: token.length, displayText: token },
      ...shifted,
    ],
  };
}

export function finalizeCommentMentions(
  sanitizedText: string,
  trackedMentions: readonly CommentMention[],
  participants: readonly RoomMentionCandidate[],
): readonly CommentMentionDto[] {
  if (!sanitizedText) return [];

  const reconciled = reconcileDraftMentions(sanitizedText, trackedMentions);
  const participantById = new Map(participants.map((p) => [p.userId, p]));
  const occupied = new Set<number>();
  const finalized: CommentMentionDto[] = [];

  for (const mention of reconciled) {
    if (
      mention.offset < 0 ||
      mention.offset + mention.length > sanitizedText.length ||
      sanitizedText[mention.offset] !== '@'
    ) {
      continue;
    }
    let overlaps = false;
    for (let i = mention.offset; i < mention.offset + mention.length; i++) {
      if (occupied.has(i)) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    for (let i = mention.offset; i < mention.offset + mention.length; i++) {
      occupied.add(i);
    }
    const participant = participantById.get(mention.userId);
    finalized.push({
      userId: mention.userId,
      offset: mention.offset,
      length: mention.length,
      ...(participant?.username ? { username: participant.username } : {}),
      ...(participant?.displayName ? { displayName: participant.displayName } : {}),
    });
  }

  // Also resolve any manually typed `@handle` tokens that weren't clicked in autocomplete.
  const matched = scanParticipantMentions(sanitizedText, participants, occupied);
  for (const item of matched) {
    const participant = participantById.get(item.userId);
    finalized.push({
      userId: item.userId,
      offset: item.offset,
      length: item.length,
      ...(participant?.username ? { username: participant.username } : {}),
      ...(participant?.displayName ? { displayName: participant.displayName } : {}),
    });
  }

  return finalized.sort((a, b) => a.offset - b.offset);
}

export function buildCommentSegments(
  text: string,
  structuredMentions: readonly CommentMention[] | undefined,
  participants: readonly RoomMentionCandidate[],
): readonly CommentTextSegment[] {
  if (!text) return [];

  const validated: CommentMention[] = [];
  const occupied = new Set<number>();

  if (structuredMentions && structuredMentions.length > 0) {
    const sorted = [...structuredMentions].sort((a, b) => a.offset - b.offset);
    for (const mention of sorted) {
      if (
        mention.offset < 0 ||
        mention.length <= 1 ||
        mention.offset + mention.length > text.length ||
        text[mention.offset] !== '@'
      ) {
        continue;
      }
      let overlaps = false;
      for (let i = mention.offset; i < mention.offset + mention.length; i++) {
        if (occupied.has(i)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      for (let i = mention.offset; i < mention.offset + mention.length; i++) {
        occupied.add(i);
      }
      validated.push({
        ...mention,
        displayText: text.slice(mention.offset, mention.offset + mention.length),
      });
    }
  }

  // Fallback token resolution for comments posted without structured mention metadata.
  if (participants.length > 0 && text.includes('@')) {
    const scanned = scanParticipantMentions(text, participants, occupied);
    validated.push(...scanned);
    validated.sort((a, b) => a.offset - b.offset);
  }

  if (validated.length === 0) {
    return [{ kind: 'text', text }];
  }

  const segments: CommentTextSegment[] = [];
  let cursor = 0;

  for (const mention of validated) {
    if (mention.offset < cursor) continue;
    if (mention.offset > cursor) {
      segments.push({ kind: 'text', text: text.slice(cursor, mention.offset) });
    }
    const tokenText = text.slice(mention.offset, mention.offset + mention.length);
    segments.push({ kind: 'mention', text: tokenText, mention });
    cursor = mention.offset + mention.length;
  }

  if (cursor < text.length) {
    segments.push({ kind: 'text', text: text.slice(cursor) });
  }

  return segments;
}

export function commentMentionsUser(
  text: string,
  structuredMentions: readonly Pick<CommentMentionDto, 'userId'>[] | undefined,
  userId: string,
  userHandles: readonly string[],
): boolean {
  if (!userId) return false;
  if (structuredMentions?.some((m) => m.userId === userId)) {
    return true;
  }
  if (!text.includes('@') || userHandles.length === 0) return false;

  const lowerHandles = new Set(
    userHandles
      .map((h) => h.trim().replace(/^@+/, '').toLowerCase())
      .filter((h) => h.length > 0),
  );
  if (lowerHandles.size === 0) return false;

  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '@') continue;
    const prevChar = i > 0 ? (text[i - 1] ?? '') : '';
    if (prevChar && MENTION_TOKEN_CHAR_PATTERN.test(prevChar)) continue;
    const rest = text.slice(i + 1).toLowerCase();
    for (const handle of lowerHandles) {
      if (!rest.startsWith(handle)) continue;
      const charAfter = text[i + 1 + handle.length] ?? '';
      if (!charAfter || !MENTION_TOKEN_CHAR_PATTERN.test(charAfter)) {
        return true;
      }
    }
  }
  return false;
}

function scanParticipantMentions(
  text: string,
  participants: readonly RoomMentionCandidate[],
  occupied: Set<number>,
): CommentMention[] {
  if (!text.includes('@') || participants.length === 0) return [];

  const handleEntries: { handleLower: string; userId: string }[] = [];
  for (const p of participants) {
    const keys = new Set<string>([
      p.handle.toLowerCase(),
      ...(p.username ? [p.username.trim().replace(/^@+/, '').toLowerCase()] : []),
      formatMentionHandle(null, p.displayName).toLowerCase(),
    ]);
    for (const key of keys) {
      if (key) handleEntries.push({ handleLower: key, userId: p.userId });
    }
  }
  // Match longest handle first so "alice_b" beats "alice".
  handleEntries.sort((a, b) => b.handleLower.length - a.handleLower.length);

  const results: CommentMention[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '@' || occupied.has(i)) {
      i++;
      continue;
    }
    const prevChar = i > 0 ? (text[i - 1] ?? '') : '';
    if (prevChar && MENTION_TOKEN_CHAR_PATTERN.test(prevChar)) {
      i++;
      continue;
    }
    const restLower = text.slice(i + 1).toLowerCase();
    let matchedEntry: { handleLower: string; userId: string } | null = null;
    for (const entry of handleEntries) {
      if (!restLower.startsWith(entry.handleLower)) continue;
      const boundaryChar = text[i + 1 + entry.handleLower.length] ?? '';
      if (!boundaryChar || !MENTION_TOKEN_CHAR_PATTERN.test(boundaryChar)) {
        matchedEntry = entry;
        break;
      }
    }
    if (!matchedEntry) {
      i++;
      continue;
    }

    const length = matchedEntry.handleLower.length + 1;
    let overlaps = false;
    for (let k = i; k < i + length; k++) {
      if (occupied.has(k)) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      for (let k = i; k < i + length; k++) {
        occupied.add(k);
      }
      results.push({
        userId: matchedEntry.userId,
        offset: i,
        length,
        displayText: text.slice(i, i + length),
      });
    }
    i += length;
  }

  return results;
}
