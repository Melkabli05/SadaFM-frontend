import { computed, Service, signal, type Signal } from '@angular/core';
import type { UserProfileResponse, UserSummaryResponse } from '../../../core/auth/auth.models';
import type { CommentMentionDto } from '../../../shared/models/voice-room.model';
import { avatarChipClassFor } from '../../../shared/utils/avatar-chip.utils';
import type {
  CommentMention,
  CommentTextSegment,
  RoomListener,
  RoomMentionCandidate,
  RoomSpeaker,
} from '../models/live-room.model';
import {
  applyMentionCandidate,
  buildCommentSegments,
  filterMentionCandidates,
  finalizeCommentMentions,
  findMentionTrigger,
  formatMentionHandle,
  prependMentionToDraft,
  reconcileDraftMentions,
  type ActiveMentionTrigger,
} from '../utils/comment-mention.utils';

export interface MentionSelectionResult {
  readonly nextText: string;
  readonly nextCaret: number;
  readonly nextMentions: readonly CommentMention[];
}

export interface ReplyMentionResult {
  readonly nextText: string;
  readonly nextMentions: readonly CommentMention[];
}

export interface RoomParticipantSnapshotInput {
  readonly speakers: readonly RoomSpeaker[];
  readonly listeners: readonly RoomListener[];
  readonly userDirectory?: ReadonlyMap<string, UserSummaryResponse>;
  readonly myProfile?: UserProfileResponse | null;
  readonly currentUserId?: string;
  readonly recentAuthorIds?: readonly string[];
}

interface BoundParticipantSources {
  readonly participants: () => readonly RoomMentionCandidate[];
  readonly candidates?: () => readonly RoomMentionCandidate[] | undefined;
  readonly currentUserId: () => string;
}

const DEFAULT_MAX_SUGGESTIONS = 6;

/**
 * Tracks active (and recent) room participants and manages `@` mention
 * autocomplete state, candidate selection, and structured mention token
 * generation for the room comment composer.
 */
@Service()
export class RoomMentionHelper {
  private readonly externalParticipantsState = signal<readonly RoomMentionCandidate[] | null>(null);
  private readonly externalCurrentUserIdState = signal<string | null>(null);
  private readonly roomSnapshotState = signal<RoomParticipantSnapshotInput | null>(null);
  private readonly roomSnapshotSourceState = signal<(() => RoomParticipantSnapshotInput) | null>(
    null,
  );
  private readonly upsertedParticipantsState = signal<ReadonlyMap<string, RoomMentionCandidate>>(
    new Map(),
  );
  private readonly recentAuthorIdsState = signal<readonly string[]>([]);
  private readonly boundSourcesState = signal<BoundParticipantSources | null>(null);

  private readonly draftTextState = signal('');
  private readonly mentionsState = signal<readonly CommentMention[]>([]);
  private readonly caretIndexState = signal(0);
  private readonly highlightedIndexState = signal(0);
  private readonly dismissedTriggerStartState = signal<number | null>(null);
  private readonly autocompleteEnabledState = signal(true);
  private readonly maxSuggestionsState = signal(DEFAULT_MAX_SUGGESTIONS);

  readonly draftText = this.draftTextState.asReadonly();
  readonly mentions = this.mentionsState.asReadonly();
  readonly caretIndex = this.caretIndexState.asReadonly();
  readonly highlightedIndex = this.highlightedIndexState.asReadonly();
  readonly autocompleteEnabled = this.autocompleteEnabledState.asReadonly();

  readonly currentUserId: Signal<string> = computed(() => {
    const bound = this.boundSourcesState();
    if (bound) return bound.currentUserId();
    const explicit = this.externalCurrentUserIdState();
    if (explicit !== null) return explicit;
    const reactiveSnapshot = this.roomSnapshotSourceState()?.() ?? this.roomSnapshotState();
    return reactiveSnapshot?.currentUserId ?? '';
  });

  readonly participants: Signal<readonly RoomMentionCandidate[]> = computed(() => {
    const bound = this.boundSourcesState();
    if (bound) {
      return this.mergeUpserted(bound.participants());
    }

    const explicit = this.externalParticipantsState();
    if (explicit !== null) {
      return this.mergeUpserted(explicit);
    }

    const snapshot = this.roomSnapshotSourceState()?.() ?? this.roomSnapshotState();
    if (snapshot) {
      return this.mergeUpserted(this.buildRosterFromSnapshot(snapshot, true));
    }

    return [...this.upsertedParticipantsState().values()];
  });

  readonly mentionCandidates: Signal<readonly RoomMentionCandidate[]> = computed(() => {
    const bound = this.boundSourcesState();
    if (bound?.candidates) {
      const boundCandidates = bound.candidates();
      if (boundCandidates !== undefined) {
        return boundCandidates;
      }
    }

    const myId = this.currentUserId();
    const snapshot = this.roomSnapshotSourceState()?.() ?? this.roomSnapshotState();
    if (!bound && this.externalParticipantsState() === null && snapshot) {
      return this.mergeUpserted(this.buildRosterFromSnapshot(snapshot, false)).filter(
        (p) => p.userId !== myId,
      );
    }

    return this.participants().filter((p) => p.userId !== myId);
  });

  readonly activeTrigger: Signal<ActiveMentionTrigger | null> = computed(() =>
    findMentionTrigger(this.draftTextState(), this.caretIndexState(), this.mentionsState()),
  );

  readonly filteredCandidates: Signal<readonly RoomMentionCandidate[]> = computed(() => {
    const trigger = this.activeTrigger();
    if (!trigger) return [];
    return filterMentionCandidates(
      this.mentionCandidates(),
      trigger.query,
      this.maxSuggestionsState(),
    );
  });

  readonly isMenuOpen: Signal<boolean> = computed(() => {
    const trigger = this.activeTrigger();
    if (!trigger || !this.autocompleteEnabledState()) return false;
    if (this.dismissedTriggerStartState() === trigger.start) return false;
    return this.filteredCandidates().length > 0;
  });

  readonly highlightedCandidate: Signal<RoomMentionCandidate | null> = computed(() => {
    const list = this.filteredCandidates();
    if (list.length === 0) return null;
    const idx = this.highlightedIndexState();
    return list[idx] ?? list[0] ?? null;
  });

  /**
   * Binds external signal sources (such as component inputs) for participants,
   * taggable candidates, and the current user ID.
   */
  bindParticipantSources(sources: BoundParticipantSources): void {
    this.boundSourcesState.set(sources);
  }

  /**
   * Binds a reactive room state snapshot reader (speakers, listeners, directory,
   * recent comment authors) for live room tracking.
   */
  bindRoomSnapshot(reader: () => RoomParticipantSnapshotInput): void {
    this.roomSnapshotSourceState.set(reader);
  }

  /**
   * Updates the tracked participant roster from a discrete room snapshot.
   */
  syncFromRoomState(snapshot: RoomParticipantSnapshotInput): void {
    this.roomSnapshotState.set(snapshot);
  }

  /**
   * Overrides the tracked participant list with an explicit snapshot.
   */
  setParticipants(participants: readonly RoomMentionCandidate[], currentUserId?: string): void {
    this.externalParticipantsState.set([...participants]);
    if (currentUserId !== undefined) {
      this.externalCurrentUserIdState.set(currentUserId);
    }
  }

  /**
   * Clears any explicit participant snapshot and returns to room-snapshot tracking.
   */
  clearExternalParticipants(): void {
    this.externalParticipantsState.set(null);
    this.externalCurrentUserIdState.set(null);
    this.upsertedParticipantsState.set(new Map());
  }

  /**
   * Adds or updates an active participant in the tracked room roster.
   */
  upsertParticipant(participant: RoomMentionCandidate): void {
    if (!participant.userId) return;
    this.upsertedParticipantsState.update((prev): ReadonlyMap<string, RoomMentionCandidate> => {
      const next = new Map(prev);
      next.set(participant.userId, participant);
      return next;
    });
  }

  /**
   * Removes a participant from the tracked roster.
   */
  removeParticipant(userId: string): void {
    if (!userId) return;
    this.upsertedParticipantsState.update((prev): ReadonlyMap<string, RoomMentionCandidate> => {
      if (!prev.has(userId)) return prev;
      const next = new Map(prev);
      next.delete(userId);
      return next;
    });
    this.externalParticipantsState.update((prev) =>
      prev ? prev.filter((p) => p.userId !== userId) : null,
    );
  }

  /**
   * Tracks recent comment author IDs so historical comment mentions remain
   * resolvable even after a participant leaves the room.
   */
  setRecentAuthors(authorIds: readonly string[]): void {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const id of authorIds) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      unique.push(id);
    }
    this.recentAuthorIdsState.set(unique);
  }

  addRecentAuthor(authorId: string): void {
    if (!authorId) return;
    this.recentAuthorIdsState.update((prev): readonly string[] =>
      prev.includes(authorId) ? prev : [...prev, authorId],
    );
  }

  findParticipant(userId: string): RoomMentionCandidate | undefined {
    return this.participants().find((p) => p.userId === userId);
  }

  setEnabled(enabled: boolean): void {
    this.autocompleteEnabledState.set(enabled);
  }

  setMaxSuggestions(limit: number): void {
    this.maxSuggestionsState.set(Math.max(1, Math.floor(limit)));
  }

  /**
   * Updates the composer text and caret position, reconciles tracked mentions
   * against text edits, and updates active `@` trigger state.
   */
  onInputChange(text: string, caretIndex = text.length): void {
    const clampedCaret = Math.max(0, Math.min(caretIndex, text.length));
    const reconciled = reconcileDraftMentions(text, this.mentionsState());
    this.draftTextState.set(text);
    this.mentionsState.set(reconciled);
    this.caretIndexState.set(clampedCaret);
    this.highlightedIndexState.set(0);

    const trigger = findMentionTrigger(text, clampedCaret, reconciled);
    if (!trigger || this.dismissedTriggerStartState() !== trigger.start) {
      this.dismissedTriggerStartState.set(null);
    }
  }

  /**
   * Synchronizes the composer text and caret position on click, focus, or keyup
   * without discarding existing mention tokens.
   */
  syncCaret(text: string, caretIndex = text.length): void {
    const clampedCaret = Math.max(0, Math.min(caretIndex, text.length));
    this.draftTextState.set(text);
    this.caretIndexState.set(clampedCaret);
    if (!findMentionTrigger(text, clampedCaret, this.mentionsState())) {
      this.dismissedTriggerStartState.set(null);
    }
  }

  restoreDraft(text: string, mentions: readonly CommentMention[]): void {
    this.draftTextState.set(text);
    this.mentionsState.set(mentions);
    this.caretIndexState.set(text.length);
    this.highlightedIndexState.set(0);
    this.dismissedTriggerStartState.set(null);
  }

  moveHighlight(delta: 1 | -1): void {
    const count = this.filteredCandidates().length;
    if (count === 0) return;
    this.highlightedIndexState.update((idx) => (idx + delta + count) % count);
  }

  dismiss(): void {
    this.dismissedTriggerStartState.set(this.activeTrigger()?.start ?? null);
  }

  /**
   * Selects a candidate for the active `@` trigger and returns the updated draft
   * text, caret index, and structured mention list.
   */
  selectCandidate(
    candidate: RoomMentionCandidate,
    currentText = this.draftTextState(),
  ): MentionSelectionResult | null {
    const trigger =
      findMentionTrigger(currentText, this.caretIndexState(), this.mentionsState()) ??
      this.activeTrigger();
    if (!trigger) return null;

    const applied = applyMentionCandidate(currentText, trigger, candidate, this.mentionsState());
    this.draftTextState.set(applied.nextText);
    this.mentionsState.set(applied.nextMentions);
    this.caretIndexState.set(applied.nextCaret);
    this.highlightedIndexState.set(0);
    this.dismissedTriggerStartState.set(null);
    return applied;
  }

  selectHighlighted(currentText = this.draftTextState()): MentionSelectionResult | null {
    const candidate = this.highlightedCandidate();
    if (!candidate) return null;
    return this.selectCandidate(candidate, currentText);
  }

  /**
   * Auto-prepends `@Display Name ` when replying to a reply without duplicating
   * an existing leading mention for that participant.
   */
  prependReplyMention(
    currentText: string,
    candidate: Pick<RoomMentionCandidate, 'userId' | 'handle'> & {
      readonly displayName?: string | null;
      readonly username?: string | null;
    },
  ): ReplyMentionResult {
    const applied = prependMentionToDraft(currentText, this.mentionsState(), candidate);
    this.draftTextState.set(applied.nextText);
    this.mentionsState.set(applied.nextMentions);
    this.caretIndexState.set(applied.nextText.length);
    this.highlightedIndexState.set(0);
    this.dismissedTriggerStartState.set(null);
    return applied;
  }

  /**
   * Generates finalized structured mention DTOs (`userId`, `offset`, `length`,
   * `username`, `displayName`) for the submitted comment text.
   */
  generateMentionTokens(
    sentText: string,
    fallbackParticipants: readonly RoomMentionCandidate[] = [],
  ): readonly CommentMentionDto[] {
    const tracked = this.participants();
    const roster = tracked.length > 0 ? tracked : fallbackParticipants;
    return finalizeCommentMentions(sentText, this.mentionsState(), roster);
  }

  /**
   * Splits a comment body into plain text and clickable `@mention` segments.
   */
  buildSegments(
    text: string,
    structuredMentions?: readonly CommentMention[],
    fallbackParticipants: readonly RoomMentionCandidate[] = [],
  ): readonly CommentTextSegment[] {
    const tracked = this.participants();
    const roster = tracked.length > 0 ? tracked : fallbackParticipants;
    return buildCommentSegments(text, structuredMentions, roster);
  }

  resetComposer(): void {
    this.draftTextState.set('');
    this.mentionsState.set([]);
    this.caretIndexState.set(0);
    this.highlightedIndexState.set(0);
    this.dismissedTriggerStartState.set(null);
  }

  private mergeUpserted(base: readonly RoomMentionCandidate[]): readonly RoomMentionCandidate[] {
    const extra = this.upsertedParticipantsState();
    if (extra.size === 0) return base;
    const byId = new Map<string, RoomMentionCandidate>();
    for (const p of base) {
      byId.set(p.userId, p);
    }
    for (const [id, p] of extra) {
      byId.set(id, p);
    }
    return [...byId.values()];
  }

  private buildRosterFromSnapshot(
    snapshot: RoomParticipantSnapshotInput,
    includeRecentAuthors: boolean,
  ): readonly RoomMentionCandidate[] {
    const directory = snapshot.userDirectory ?? new Map<string, UserSummaryResponse>();
    const myProfile = snapshot.myProfile ?? null;
    const myId = snapshot.currentUserId ?? '';
    const seen = new Set<string>();
    const list: RoomMentionCandidate[] = [];

    const addCandidate = (
      userId: string,
      fallbackName: string,
      roleLabel: string,
      avatarUrlOverride?: string | null,
    ): void => {
      if (!userId || seen.has(userId)) return;
      seen.add(userId);
      const summary = directory.get(userId);
      const isSelf = Boolean(myId && userId === myId);
      const displayName =
        summary?.displayName?.trim() ||
        (isSelf ? myProfile?.displayName?.trim() : undefined) ||
        fallbackName;
      const username =
        summary?.username?.trim() || (isSelf ? myProfile?.username?.trim() : undefined) || '';
      const handle = formatMentionHandle(username, displayName);
      const avatarUrl =
        summary?.avatarUrl ?? avatarUrlOverride ?? (isSelf ? (myProfile?.avatarUrl ?? null) : null);

      list.push({
        userId,
        displayName,
        username,
        handle,
        avatarUrl,
        avatarText: (displayName.trim()[0] ?? 'U').toUpperCase(),
        avatarClass: avatarChipClassFor(userId),
        roleLabel,
      });
    };

    for (const speaker of snapshot.speakers) {
      addCandidate(
        speaker.id,
        speaker.name,
        speaker.role === 'host' ? 'Host' : 'Speaker',
        speaker.avatarUrl ?? null,
      );
    }
    for (const listener of snapshot.listeners) {
      addCandidate(listener.id, listener.name, 'Listener', listener.avatarUrl ?? null);
    }
    if (includeRecentAuthors) {
      const recentAuthors = snapshot.recentAuthorIds ?? this.recentAuthorIdsState();
      for (const authorId of recentAuthors) {
        addCandidate(authorId, 'Member', 'Member');
      }
      for (const authorId of this.recentAuthorIdsState()) {
        addCandidate(authorId, 'Member', 'Member');
      }
    }
    if (myId && !seen.has(myId)) {
      addCandidate(myId, myProfile?.displayName ?? 'You', 'You', myProfile?.avatarUrl ?? null);
    }

    return list;
  }
}
