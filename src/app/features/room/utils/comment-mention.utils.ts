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

export interface WireEncodableMention {
  readonly userId: string;
  readonly offset: number;
  readonly length: number;
  readonly displayName?: string | null;
  readonly displayText?: string;
}

export interface DecodedWireComment {
  readonly text: string;
  readonly mentions: readonly CommentMention[];
  readonly hasWireMentions: boolean;
}

const MAX_MENTION_QUERY_LEN = 50;
const MAX_WIRE_COMMENT_LEN = 500;
const MAX_WIRE_FALLBACK_LEN = 40;
const WIRE_USER_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;
const WIRE_MENTION_PATTERN = /<@([A-Za-z0-9_.:-]{1,64})(?:\|([^<>|\r\n]{1,60}))?>/g;
const MENTION_TRIGGER_BOUNDARY = /^[\s([{]$/;
const MENTION_TOKEN_CHAR_PATTERN = /^[\p{L}\p{N}._-]$/u;

export function formatMentionHandle(username: string | null | undefined, displayName: string): string {
  const cleanUsername = (username ?? '').trim().replace(/^@+/, '').replace(/\s+/g, '');
  if (cleanUsername) return cleanUsername;
  const cleanName = displayName.trim().replace(/^@+/, '').replace(/\s+/g, '_');
  return cleanName || 'user';
}

export function mentionOptionId(userId: string): string {
  return `mention-opt-${userId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

export function formatMentionDisplayLabel(
  candidate: Pick<RoomMentionCandidate, 'displayName' | 'handle'> & {
    readonly username?: string | null;
  },
): string {
  const cleanDisplay = candidate.displayName.trim().replace(/^@+/, '').replace(/\s+/g, ' ');
  if (cleanDisplay) return cleanDisplay;
  const cleanHandle = candidate.handle.trim().replace(/^@+/, '');
  if (cleanHandle) return cleanHandle;
  const cleanUsername = (candidate.username ?? '').trim().replace(/^@+/, '');
  return cleanUsername || 'user';
}

function sanitizeWireFallbackName(raw: string): string {
  return raw
    .replace(/^@+/, '')
    .replace(/[<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_WIRE_FALLBACK_LEN);
}

export function hasWireCommentMentions(rawContent: string): boolean {
  if (!rawContent || !rawContent.includes('<@')) return false;
  WIRE_MENTION_PATTERN.lastIndex = 0;
  return WIRE_MENTION_PATTERN.test(rawContent);
}

export function extractWireMentionUserIds(rawContent: string): readonly string[] {
  if (!rawContent || !rawContent.includes('<@')) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  WIRE_MENTION_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = WIRE_MENTION_PATTERN.exec(rawContent);
  while (match !== null) {
    const userId = match[1] ?? '';
    if (userId && !seen.has(userId)) {
      seen.add(userId);
      ids.push(userId);
    }
    match = WIRE_MENTION_PATTERN.exec(rawContent);
  }
  return ids;
}

/**
 * Encodes ID-backed mention spans into `<@userId|Fallback Name>` wire tokens so
 * mentions survive plain-text backend storage without losing `userId` identity.
 * Falls back to compact `<@userId>` (or leaves overflow mentions as plain text)
 * to stay strictly within the backend comment length limit.
 */
export function encodeWireCommentMentions(
  text: string,
  mentions: readonly WireEncodableMention[],
  maxLength = MAX_WIRE_COMMENT_LEN,
): string {
  if (!text || mentions.length === 0) return text;

  const sorted = [...mentions].sort((a, b) => a.offset - b.offset);
  const valid: {
    readonly userId: string;
    readonly offset: number;
    readonly length: number;
    readonly fullToken: string;
    readonly compactToken: string;
  }[] = [];

  let lastEnd = 0;
  for (const mention of sorted) {
    if (
      !WIRE_USER_ID_PATTERN.test(mention.userId) ||
      mention.offset < lastEnd ||
      mention.length <= 1 ||
      mention.offset + mention.length > text.length ||
      text[mention.offset] !== '@'
    ) {
      continue;
    }
    const rawSpanName = text.slice(mention.offset + 1, mention.offset + mention.length);
    const fallback = sanitizeWireFallbackName(mention.displayName ?? mention.displayText ?? rawSpanName);
    const compactToken = `<@${mention.userId}>`;
    const fullToken = fallback ? `<@${mention.userId}|${fallback}>` : compactToken;
    valid.push({
      userId: mention.userId,
      offset: mention.offset,
      length: mention.length,
      fullToken,
      compactToken,
    });
    lastEnd = mention.offset + mention.length;
  }

  if (valid.length === 0) return text;

  const buildWith = (tokens: readonly string[]): string => {
    let out = '';
    let cursor = 0;
    for (let i = 0; i < valid.length; i++) {
      const item = valid[i];
      const token = tokens[i];
      if (!item || token === undefined) return text;
      out += text.slice(cursor, item.offset);
      out += token;
      cursor = item.offset + item.length;
    }
    out += text.slice(cursor);
    return out;
  };

  const fullResult = buildWith(valid.map((v) => v.fullToken));
  if (fullResult.length <= maxLength) {
    return fullResult;
  }

  const compactResult = buildWith(valid.map((v) => v.compactToken));
  if (compactResult.length <= maxLength) {
    return compactResult;
  }

  // Fit as many compact ID tokens as possible within maxLength, keeping overflow spans as plain text.
  const chosenTokens = valid.map((v) => text.slice(v.offset, v.offset + v.length));
  let currentLength = text.length;
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i];
    if (!item) continue;
    const delta = item.compactToken.length - item.length;
    if (currentLength + delta <= maxLength) {
      chosenTokens[i] = item.compactToken;
      currentLength += delta;
    }
  }
  return buildWith(chosenTokens);
}

/**
 * Decodes `<@userId|Fallback Name>` / `<@userId>` wire tokens into clean
 * human-readable `@Display Name` text and exact `CommentMention` spans.
 * Prefers the latest display name from `resolveDisplayName(userId)`, falling
 * back to the stored snapshot or `Former user`.
 */
export function decodeWireCommentMentions(
  rawContent: string,
  resolveDisplayName: (userId: string) => string | null | undefined,
): DecodedWireComment {
  if (!rawContent || !rawContent.includes('<@')) {
    return { text: rawContent, mentions: [], hasWireMentions: false };
  }

  const mentions: CommentMention[] = [];
  let output = '';
  let lastIndex = 0;
  WIRE_MENTION_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = WIRE_MENTION_PATTERN.exec(rawContent);

  while (match !== null) {
    const matchIndex = match.index;
    const userId = match[1] ?? '';
    const storedFallback = (match[2] ?? '').trim();

    output += rawContent.slice(lastIndex, matchIndex);

    const liveName = resolveDisplayName(userId)?.trim() ?? '';
    const label = liveName || storedFallback || 'Former user';
    const displayText = `@${label}`;

    mentions.push({
      userId,
      offset: output.length,
      length: displayText.length,
      displayText,
    });
    output += displayText;
    lastIndex = matchIndex + match[0].length;
    match = WIRE_MENTION_PATTERN.exec(rawContent);
  }

  if (mentions.length === 0) {
    return { text: rawContent, mentions: [], hasWireMentions: false };
  }

  output += rawContent.slice(lastIndex);
  return { text: output, mentions, hasWireMentions: true };
}

/**
 * Resolves native server-persisted `CommentMentionDto` spans against the live
 * user directory so renamed users immediately reflect their current display name
 * while departed users gracefully retain their stored snapshot (or `Former user`),
 * keeping all mention offsets strictly aligned with the returned `text`.
 */
export function applyResolvedMentionNames(
  text: string,
  rawMentions: readonly CommentMentionDto[] | undefined,
  resolveDisplayName: (userId: string) => string | null | undefined,
): { readonly text: string; readonly mentions: readonly CommentMention[] } {
  if (!text || !rawMentions?.length) {
    return { text, mentions: [] };
  }

  const sorted = [...rawMentions].sort((a, b) => a.offset - b.offset);
  const mentions: CommentMention[] = [];
  let output = '';
  let cursor = 0;

  for (const mention of sorted) {
    if (
      !mention.userId ||
      mention.offset < cursor ||
      mention.length <= 1 ||
      mention.offset + mention.length > text.length ||
      text[mention.offset] !== '@'
    ) {
      continue;
    }

    output += text.slice(cursor, mention.offset);
    const liveName = resolveDisplayName(mention.userId)?.trim() ?? '';
    const existingSlice = text.slice(mention.offset, mention.offset + mention.length);
    const snapshotName = mention.displayName?.trim() ?? '';
    const renderedText = liveName
      ? `@${liveName}`
      : existingSlice.length > 1
        ? existingSlice
        : `@${snapshotName || 'Former user'}`;

    mentions.push({
      userId: mention.userId,
      offset: output.length,
      length: renderedText.length,
      displayText: renderedText,
    });
    output += renderedText;
    cursor = mention.offset + mention.length;
  }

  if (mentions.length === 0) {
    return { text, mentions: [] };
  }

  output += text.slice(cursor);
  return { text: output, mentions };
}

/**
 * Finds the active `@` mention trigger before the caret. Supports spaces in
 * multi-word display names (e.g., `@Mohammed El-Kabli`) while ignoring `@`
 * triggers belonging to already-settled mentions, immediate `@ ` whitespace,
 * double spaces, newlines, and mid-word `@` (like emails).
 */
export function findMentionTrigger(
  text: string,
  caretIndex: number,
  settledMentions: readonly CommentMention[] = [],
): ActiveMentionTrigger | null {
  if (caretIndex < 0 || caretIndex > text.length) return null;

  let atIndex = -1;
  for (let i = caretIndex - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === '\n' || ch === '\r') return null;
    if (ch === '@') {
      atIndex = i;
      break;
    }
    if (caretIndex - i > MAX_MENTION_QUERY_LEN + 1) {
      return null;
    }
  }

  if (atIndex === -1) return null;

  const prevChar = atIndex > 0 ? (text[atIndex - 1] ?? '') : '';
  if (prevChar && !MENTION_TRIGGER_BOUNDARY.test(prevChar)) {
    return null;
  }

  // Do not re-open autocomplete for an already-selected mention.
  if (settledMentions.some((m) => m.offset === atIndex)) {
    return null;
  }

  const query = text.slice(atIndex + 1, caretIndex);
  if (query.length > MAX_MENTION_QUERY_LEN) return null;
  if (query.length > 0 && /^\s/.test(query)) return null;
  if (/\s{2,}/.test(query)) return null;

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
  if (!query.trim()) return candidates.slice(0, limit);
  // Preserve single trailing spaces (e.g. "Mohammed ") so multi-word names narrow cleanly
  // and single-word names close the menu when the user moves on to type regular text.
  const normalized = query.toLowerCase();

  const prefixMatches: RoomMentionCandidate[] = [];
  const substringMatches: RoomMentionCandidate[] = [];

  for (const candidate of candidates) {
    const displayName = candidate.displayName.toLowerCase();
    const username = candidate.username.toLowerCase();
    const handle = candidate.handle.toLowerCase();
    if (
      displayName.startsWith(normalized) ||
      username.startsWith(normalized) ||
      handle.startsWith(normalized)
    ) {
      prefixMatches.push(candidate);
    } else if (
      displayName.includes(normalized) ||
      username.includes(normalized) ||
      handle.includes(normalized)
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
  const displayText = `@${formatMentionDisplayLabel(candidate)}`;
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

    let searchFrom = minSearchIndex;
    while (searchFrom <= nextText.length - mention.displayText.length) {
      const foundAt = nextText.indexOf(mention.displayText, searchFrom);
      if (foundAt === -1) break;
      const charBefore = foundAt > 0 ? (nextText[foundAt - 1] ?? '') : '';
      const charAfter = nextText[foundAt + mention.displayText.length] ?? '';
      if (
        (!charBefore || !MENTION_TOKEN_CHAR_PATTERN.test(charBefore)) &&
        (!charAfter || !MENTION_TOKEN_CHAR_PATTERN.test(charAfter))
      ) {
        reconciled.push({
          ...mention,
          offset: foundAt,
          length: mention.displayText.length,
        });
        minSearchIndex = foundAt + mention.displayText.length;
        break;
      }
      searchFrom = foundAt + 1;
    }
  }

  return reconciled;
}

export function prependMentionToDraft(
  currentDraft: string,
  existingMentions: readonly CommentMention[],
  candidate: Pick<RoomMentionCandidate, 'userId' | 'handle'> & {
    readonly displayName?: string | null;
    readonly username?: string | null;
  },
): {
  readonly nextText: string;
  readonly nextMentions: readonly CommentMention[];
} {
  const label = candidate.displayName?.trim()
    ? formatMentionDisplayLabel({
        displayName: candidate.displayName,
        handle: candidate.handle,
        username: candidate.username,
      })
    : candidate.handle.trim().replace(/^@+/, '') || 'user';
  const token = `@${label}`;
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
    const displayName =
      participant?.displayName?.trim() || mention.displayText.replace(/^@+/, '').trim();
    finalized.push({
      userId: mention.userId,
      offset: mention.offset,
      length: mention.length,
      ...(participant?.username ? { username: participant.username } : {}),
      ...(displayName ? { displayName } : {}),
    });
  }

  // Also resolve unambiguous manually typed `@username` tokens that weren't clicked in autocomplete.
  const matched = scanUnambiguousUsernameMentions(sanitizedText, participants, occupied);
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

  const participantById = new Map(participants.map((p) => [p.userId, p]));
  const validated: { readonly mention: CommentMention; readonly renderedText: string }[] = [];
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

      const sliceText = text.slice(mention.offset, mention.offset + mention.length);
      const liveParticipant = participantById.get(mention.userId);
      const liveDisplay =
        liveParticipant &&
        !(liveParticipant.roleLabel === 'Participant' && liveParticipant.displayName === 'Participant')
          ? liveParticipant.displayName.trim()
          : '';
      const renderedText = liveDisplay ? `@${liveDisplay}` : sliceText;

      validated.push({
        mention: {
          ...mention,
          displayText: renderedText,
        },
        renderedText,
      });
    }
  }

  // Fallback for legacy plain-text comments posted without structured mention metadata:
  // only match unambiguous `@username` tokens so duplicate display names never mis-bind.
  if (participants.length > 0 && text.includes('@')) {
    const scanned = scanUnambiguousUsernameMentions(text, participants, occupied);
    for (const item of scanned) {
      const liveParticipant = participantById.get(item.userId);
      const liveDisplay = liveParticipant?.displayName.trim() ?? '';
      const renderedText = liveDisplay ? `@${liveDisplay}` : item.displayText;
      validated.push({
        mention: {
          ...item,
          displayText: renderedText,
        },
        renderedText,
      });
    }
    validated.sort((a, b) => a.mention.offset - b.mention.offset);
  }

  if (validated.length === 0) {
    return [{ kind: 'text', text }];
  }

  const segments: CommentTextSegment[] = [];
  let cursor = 0;

  for (const { mention, renderedText } of validated) {
    if (mention.offset < cursor) continue;
    if (mention.offset > cursor) {
      segments.push({ kind: 'text', text: text.slice(cursor, mention.offset) });
    }
    segments.push({ kind: 'mention', text: renderedText, mention });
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

  // ID-backed structured mentions are authoritative — never guess by name when present.
  if (structuredMentions && structuredMentions.length > 0) {
    return structuredMentions.some((m) => m.userId === userId);
  }

  // ID-backed wire tokens (`<@userId|Fallback>`) are equally authoritative.
  const wireIds = extractWireMentionUserIds(text);
  if (wireIds.length > 0) {
    return wireIds.includes(userId);
  }

  // Legacy plain-text fallback for comments without ID-backed mention tokens.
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

/**
 * Resolves manually typed `@username` tokens ONLY when the username maps
 * uniquely to a single participant (never guessing between duplicate display names).
 */
function scanUnambiguousUsernameMentions(
  text: string,
  participants: readonly RoomMentionCandidate[],
  occupied: Set<number>,
): CommentMention[] {
  if (!text.includes('@') || participants.length === 0) return [];

  const usersByKey = new Map<string, Set<string>>();
  for (const p of participants) {
    const cleanUsername = p.username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleanUsername) continue;
    let set = usersByKey.get(cleanUsername);
    if (!set) {
      set = new Set<string>();
      usersByKey.set(cleanUsername, set);
    }
    set.add(p.userId);
  }

  const handleEntries: { handleLower: string; userId: string }[] = [];
  for (const [key, userIds] of usersByKey) {
    if (userIds.size !== 1) continue;
    const onlyUserId = userIds.values().next().value;
    if (onlyUserId) {
      handleEntries.push({ handleLower: key, userId: onlyUserId });
    }
  }
  if (handleEntries.length === 0) return [];

  // Match longest username first so "alice_b" beats "alice".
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
