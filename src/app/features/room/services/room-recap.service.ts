import { computed, inject, Injectable, signal } from '@angular/core';
import { BrowserStorage } from '../../../core/services/browser-storage';
import type { PollChoice, RoomActivity, RoomPoll } from '../../../shared/models/voice-room.model';
import type {
  DiscussionMessage,
  RoomSessionRecap,
  SessionCorrectionNote,
  SessionGameHighlight,
  SessionPersonalNote,
  SessionPollHighlight,
  SessionStoryLine,
} from '../models/live-room.model';

const COMPLETED_RECAP_STORAGE_KEY = 'sadafm:session_recap:completed:v1';
const ACTIVE_DRAFT_STORAGE_KEY = 'sadafm:session_recap:active:v1';
const COMPLETED_RECAP_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PERSONAL_NOTES = 50;
const MAX_PERSONAL_NOTE_LENGTH = 280;

interface ActiveSessionDraft {
  readonly roomId: string;
  readonly roomTitle: string;
  readonly practiseLang: string;
  readonly startedAtMs: number;
  readonly pollsVotedIds: Set<string>;
  readonly activitiesPlayedIds: Set<string>;
  readonly reactionsSentCount: number;
  readonly storyLinesAddedCount: number;
  readonly corrections: Map<string, SessionCorrectionNote>;
  readonly personalNotes: SessionPersonalNote[];
  readonly pollHighlights: Map<string, SessionPollHighlight>;
  readonly gameHighlights: Map<string, SessionGameHighlight>;
  readonly storyLines: Map<string, SessionStoryLine>;
}

interface PersistedActiveDraft {
  readonly roomId: string;
  readonly roomTitle: string;
  readonly practiseLang: string;
  readonly startedAtMs: number;
  readonly pollsVotedIds: readonly string[];
  readonly activitiesPlayedIds: readonly string[];
  readonly reactionsSentCount: number;
  readonly storyLinesAddedCount: number;
  readonly corrections: readonly SessionCorrectionNote[];
  readonly personalNotes: readonly SessionPersonalNote[];
  readonly pollHighlights: readonly SessionPollHighlight[];
  readonly gameHighlights: readonly SessionGameHighlight[];
  readonly storyLines: readonly SessionStoryLine[];
}

interface PersistedCompletedRecap {
  readonly savedAtMs: number;
  readonly recap: RoomSessionRecap;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPersistedCompletedRecap(value: unknown): value is PersistedCompletedRecap {
  if (!isObjectRecord(value)) return false;
  if (typeof value['savedAtMs'] !== 'number') return false;
  const recap = value['recap'];
  if (!isObjectRecord(recap)) return false;
  return (
    typeof recap['roomId'] === 'string' &&
    typeof recap['roomTitle'] === 'string' &&
    typeof recap['practiseLang'] === 'string' &&
    typeof recap['durationSeconds'] === 'number' &&
    Array.isArray(recap['correctionsReceived'])
  );
}

function isPersistedActiveDraft(value: unknown): value is PersistedActiveDraft {
  if (!isObjectRecord(value)) return false;
  return (
    typeof value['roomId'] === 'string' &&
    typeof value['roomTitle'] === 'string' &&
    typeof value['startedAtMs'] === 'number' &&
    Array.isArray(value['pollsVotedIds']) &&
    Array.isArray(value['activitiesPlayedIds']) &&
    Array.isArray(value['corrections'])
  );
}

function normalizeCompletedRecap(raw: RoomSessionRecap): RoomSessionRecap {
  return {
    roomId: raw.roomId,
    roomTitle: raw.roomTitle || 'Live room',
    practiseLang: raw.practiseLang || 'Language practice',
    startedAtMs: typeof raw.startedAtMs === 'number' ? raw.startedAtMs : Date.now(),
    durationSeconds: Math.max(1, raw.durationSeconds),
    correctionsReceived: Array.isArray(raw.correctionsReceived) ? raw.correctionsReceived : [],
    personalNotes: Array.isArray(raw.personalNotes) ? raw.personalNotes : [],
    pollHighlights: Array.isArray(raw.pollHighlights) ? raw.pollHighlights : [],
    gameHighlights: Array.isArray(raw.gameHighlights) ? raw.gameHighlights : [],
    storyLines: Array.isArray(raw.storyLines) ? raw.storyLines : [],
    pollsVoted: typeof raw.pollsVoted === 'number' ? raw.pollsVoted : 0,
    activitiesPlayed: typeof raw.activitiesPlayed === 'number' ? raw.activitiesPlayed : 0,
    reactionsSent: typeof raw.reactionsSent === 'number' ? raw.reactionsSent : 0,
    storyLinesAdded: typeof raw.storyLinesAdded === 'number' ? raw.storyLinesAdded : 0,
  };
}

@Injectable({ providedIn: 'root' })
export class RoomRecapService {
  private readonly storage = inject(BrowserStorage, { optional: true });
  private readonly activeDraft = signal<ActiveSessionDraft | null>(null);
  private readonly completedRecapState = signal<RoomSessionRecap | null>(
    this.restoreCompletedRecap(),
  );
  private noteSeq = 0;

  readonly completedRecap = this.completedRecapState.asReadonly();

  readonly liveRecap = computed<RoomSessionRecap | null>(() => {
    const draft = this.activeDraft();
    if (!draft) return null;
    return this.buildRecap(draft);
  });

  readonly savedCorrectionIds = computed<ReadonlySet<string>>(() => {
    const draft = this.activeDraft();
    if (!draft) return new Set();
    return new Set(draft.corrections.keys());
  });

  readonly liveHighlightCount = computed(() => {
    const recap = this.liveRecap();
    if (!recap) return 0;
    const pollCount = Math.max(
      recap.pollsVoted,
      recap.pollHighlights.filter((poll) => poll.closed).length,
    );
    const activityCount = Math.max(recap.activitiesPlayed, recap.gameHighlights.length);
    const storyCount = Math.max(recap.storyLinesAdded, recap.storyLines.length);
    return (
      recap.correctionsReceived.length +
      recap.personalNotes.length +
      pollCount +
      activityCount +
      storyCount
    );
  });

  getLiveSnapshot(): RoomSessionRecap | null {
    const draft = this.activeDraft();
    if (!draft) return null;
    return this.buildRecap(draft, Date.now());
  }

  startSession(roomId: string, roomTitle: string, practiseLang: string): void {
    const existing = this.activeDraft();
    if (existing && existing.roomId === roomId) {
      const nextTitle = roomTitle || existing.roomTitle;
      const nextLang = practiseLang || existing.practiseLang;
      if (nextTitle !== existing.roomTitle || nextLang !== existing.practiseLang) {
        const updated: ActiveSessionDraft = {
          ...existing,
          roomTitle: nextTitle,
          practiseLang: nextLang,
        };
        this.activeDraft.set(updated);
        this.persistActiveDraft(updated);
      }
      return;
    }

    const restored = this.restoreActiveDraft(roomId);
    this.clearCompletedRecap();
    if (restored) {
      const merged: ActiveSessionDraft = {
        ...restored,
        roomTitle: roomTitle || restored.roomTitle,
        practiseLang: practiseLang || restored.practiseLang,
      };
      this.activeDraft.set(merged);
      this.persistActiveDraft(merged);
      return;
    }

    const fresh: ActiveSessionDraft = {
      roomId,
      roomTitle: roomTitle || 'Live room',
      practiseLang: practiseLang || 'Language practice',
      startedAtMs: Date.now(),
      pollsVotedIds: new Set<string>(),
      activitiesPlayedIds: new Set<string>(),
      reactionsSentCount: 0,
      storyLinesAddedCount: 0,
      corrections: new Map<string, SessionCorrectionNote>(),
      personalNotes: [],
      pollHighlights: new Map<string, SessionPollHighlight>(),
      gameHighlights: new Map<string, SessionGameHighlight>(),
      storyLines: new Map<string, SessionStoryLine>(),
    };
    this.activeDraft.set(fresh);
    this.persistActiveDraft(fresh);
  }

  updateRoomMeta(roomTitle: string, practiseLang: string): void {
    this.activeDraft.update((draft) => {
      if (!draft) return null;
      const updated = {
        ...draft,
        roomTitle: roomTitle || draft.roomTitle,
        practiseLang: practiseLang || draft.practiseLang,
      };
      this.persistActiveDraft(updated);
      return updated;
    });
  }

  syncMessages(messages: readonly DiscussionMessage[], currentUserId = ''): void {
    const draft = this.activeDraft();
    if (!draft) return;

    let correctionsChanged = false;
    let storyChanged = false;
    const nextCorrections = new Map(draft.corrections);
    const nextStoryLines = new Map(draft.storyLines);

    for (const msg of messages) {
      if (!msg.gifUrl && !msg.correction && msg.text) {
        const storyMatch = msg.text.match(/^\s*story:\s*(.+)$/i);
        if (storyMatch?.[1] && !nextStoryLines.has(msg.id)) {
          nextStoryLines.set(msg.id, {
            id: msg.id,
            author: msg.author,
            text: storyMatch[1].trim(),
          });
          storyChanged = true;
        }
      }

      if (!msg.correction || msg.isYou) continue;
      const isForYou = Boolean(
        msg.isDirectedToYou || (currentUserId && msg.replyToAuthorId === currentUserId),
      );
      if (!isForYou) continue;
      const original = msg.correction.originalParts.map((p) => p.text).join('').trim();
      const corrected = msg.correction.correctedParts.map((p) => p.text).join('').trim();
      if (!corrected || nextCorrections.has(msg.id)) continue;
      nextCorrections.set(msg.id, {
        id: msg.id,
        author: msg.author,
        original,
        corrected,
        ...(msg.correction.tip ? { tip: msg.correction.tip } : {}),
      });
      correctionsChanged = true;
    }

    if (correctionsChanged || storyChanged) {
      const updated: ActiveSessionDraft = {
        ...draft,
        corrections: nextCorrections,
        storyLines: nextStoryLines,
      };
      this.activeDraft.set(updated);
      this.persistActiveDraft(updated);
    }
  }

  toggleSavedMessage(msg: DiscussionMessage): boolean {
    const draft = this.activeDraft();
    if (!draft || msg.gifUrl) return false;

    const nextCorrections = new Map(draft.corrections);
    if (nextCorrections.has(msg.id)) {
      nextCorrections.delete(msg.id);
      const updated = { ...draft, corrections: nextCorrections };
      this.activeDraft.set(updated);
      this.persistActiveDraft(updated);
      return false;
    }

    const note = this.messageToCorrectionNote(msg);
    if (!note) return false;

    nextCorrections.set(msg.id, note);
    const updated = { ...draft, corrections: nextCorrections };
    this.activeDraft.set(updated);
    this.persistActiveDraft(updated);
    return true;
  }

  addPersonalNote(rawText: string): SessionPersonalNote | null {
    const text = rawText.trim().replace(/\s+/g, ' ').slice(0, MAX_PERSONAL_NOTE_LENGTH);
    if (!text) return null;

    const note: SessionPersonalNote = {
      id: `note-${Date.now()}-${++this.noteSeq}`,
      text,
      createdAtMs: Date.now(),
    };

    const draft = this.activeDraft();
    if (draft) {
      const nextNotes = [note, ...draft.personalNotes].slice(0, MAX_PERSONAL_NOTES);
      const updated: ActiveSessionDraft = { ...draft, personalNotes: nextNotes };
      this.activeDraft.set(updated);
      this.persistActiveDraft(updated);
      return note;
    }

    const completed = this.completedRecapState();
    if (completed) {
      const nextNotes = [note, ...completed.personalNotes].slice(0, MAX_PERSONAL_NOTES);
      const updated = { ...completed, personalNotes: nextNotes };
      this.completedRecapState.set(updated);
      this.persistCompletedRecap(updated);
      return note;
    }

    return null;
  }

  removePersonalNote(noteId: string): void {
    const draft = this.activeDraft();
    if (draft) {
      const nextNotes = draft.personalNotes.filter((n) => n.id !== noteId);
      if (nextNotes.length === draft.personalNotes.length) return;
      const updated = { ...draft, personalNotes: nextNotes };
      this.activeDraft.set(updated);
      this.persistActiveDraft(updated);
      return;
    }

    const completed = this.completedRecapState();
    if (completed) {
      const nextNotes = completed.personalNotes.filter((n) => n.id !== noteId);
      if (nextNotes.length === completed.personalNotes.length) return;
      const updated = { ...completed, personalNotes: nextNotes };
      this.completedRecapState.set(updated);
      this.persistCompletedRecap(updated);
    }
  }

  removeCorrectionNote(noteId: string): void {
    const draft = this.activeDraft();
    if (draft) {
      if (!draft.corrections.has(noteId)) return;
      const nextCorrections = new Map(draft.corrections);
      nextCorrections.delete(noteId);
      const updated = { ...draft, corrections: nextCorrections };
      this.activeDraft.set(updated);
      this.persistActiveDraft(updated);
      return;
    }

    const completed = this.completedRecapState();
    if (completed) {
      const nextCorrections = completed.correctionsReceived.filter((n) => n.id !== noteId);
      if (nextCorrections.length === completed.correctionsReceived.length) return;
      const updated = { ...completed, correctionsReceived: nextCorrections };
      this.completedRecapState.set(updated);
      this.persistCompletedRecap(updated);
    }
  }

  recordPollVote(pollId: string): void {
    this.activeDraft.update((draft) => {
      if (!draft || draft.pollsVotedIds.has(pollId)) return draft;
      const next = new Set(draft.pollsVotedIds);
      next.add(pollId);
      const updated = { ...draft, pollsVotedIds: next };
      this.persistActiveDraft(updated);
      return updated;
    });
  }

  recordPollSnapshot(poll: RoomPoll, myVote?: PollChoice | null): void {
    const draft = this.activeDraft();
    if (!draft) return;

    const existing = draft.pollHighlights.get(poll.id);
    const closed = poll.status === 'CLOSED';
    if (!closed && !existing && myVote == null) return;
    // Hidden-results polls send masked zero counts while open; recording
    // them would persist a fake 0-0 split. The closed snapshot carries the
    // real counts.
    if (poll.resultsHidden && !closed) return;

    const nextHighlight: SessionPollHighlight = {
      id: poll.id,
      question: poll.question,
      optionA: poll.optionA,
      optionB: poll.optionB,
      countA: poll.countA,
      countB: poll.countB,
      closed,
      ...(myVote !== undefined
        ? { myVote }
        : existing?.myVote !== undefined
          ? { myVote: existing.myVote }
          : {}),
    };

    if (
      existing &&
      existing.question === nextHighlight.question &&
      existing.countA === nextHighlight.countA &&
      existing.countB === nextHighlight.countB &&
      existing.closed === nextHighlight.closed &&
      existing.myVote === nextHighlight.myVote
    ) {
      return;
    }

    const nextHighlights = new Map(draft.pollHighlights);
    nextHighlights.set(poll.id, nextHighlight);
    const updated = { ...draft, pollHighlights: nextHighlights };
    this.activeDraft.set(updated);
    this.persistActiveDraft(updated);
  }

  recordActivityPlay(activityId: string): void {
    this.activeDraft.update((draft) => {
      if (!draft || draft.activitiesPlayedIds.has(activityId)) return draft;
      const next = new Set(draft.activitiesPlayedIds);
      next.add(activityId);
      const updated = { ...draft, activitiesPlayedIds: next };
      this.persistActiveDraft(updated);
      return updated;
    });
  }

  recordActivitySnapshot(activity: RoomActivity, explanation?: string | null): void {
    let draft = this.activeDraft();
    if (!draft) return;
    if (activity.type === 'FINISH_SENTENCE') {
      this.captureStoryLines(draft, activity);
      // capture may have replaced the draft; highlight logic must use the fresh one
      draft = this.activeDraft();
      if (!draft) return;
    }

    const highlight = this.activityToHighlight(activity, explanation);
    if (!highlight) return;

    const existing = draft.gameHighlights.get(highlight.id);
    if (
      existing &&
      existing.prompt === highlight.prompt &&
      existing.answer === highlight.answer &&
      existing.explanation === highlight.explanation
    ) {
      return;
    }

    const nextHighlights = new Map(draft.gameHighlights);
    nextHighlights.set(highlight.id, highlight);
    const updated = { ...draft, gameHighlights: nextHighlights };
    this.activeDraft.set(updated);
    this.persistActiveDraft(updated);
  }

  /**
   * Personal-copy capture of the full story: starter + every activity line seen,
   * deduped by line id, consent refreshed from the latest snapshot. The live
   * payload only carries a recent window while ACTIVE (full list is inlined on
   * completion), so capturing on every snapshot is what preserves long stories.
   * This is a personal copy of in-room-visible text, not consent to share:
   * export drops lines whose consent is EXCLUDE or unset.
   */
  private captureStoryLines(draft: ActiveSessionDraft, activity: RoomActivity): void {
    const consents = activity.storyConsents ?? {};
    const next = new Map(draft.storyLines);
    let changed = false;
    const upsert = (line: SessionStoryLine): void => {
      const existing = next.get(line.id);
      if (
        !existing ||
        existing.text !== line.text ||
        existing.consent !== line.consent ||
        existing.author !== line.author
      ) {
        next.set(line.id, line);
        changed = true;
      }
    };
    if (activity.prompt) {
      upsert({
        id: `${activity.id}:starter`,
        author: 'Story starter',
        text: activity.prompt,
        authorId: activity.authorId,
        activityId: activity.id,
        createdAt: activity.startedAt,
        isStarter: true,
        consent: consents[activity.authorId],
      });
    }
    for (const line of activity.storyLines ?? []) {
      upsert({
        id: line.id,
        author: line.author,
        text: line.text,
        authorId: line.userId,
        activityId: activity.id,
        createdAt: line.createdAt,
        consent: consents[line.userId],
      });
    }
    if (!changed) return;
    const ordered = new Map(
      [...next.entries()].sort(
        (a, b) => (a[1].createdAt ?? 0) - (b[1].createdAt ?? 0),
      ),
    );
    const updated = { ...draft, storyLines: ordered };
    this.activeDraft.set(updated);
    this.persistActiveDraft(updated);
  }

  recordReaction(): void {
    this.activeDraft.update((draft) => {
      if (!draft) return draft;
      const updated = { ...draft, reactionsSentCount: draft.reactionsSentCount + 1 };
      this.persistActiveDraft(updated);
      return updated;
    });
  }

  recordStoryLine(): void {
    this.activeDraft.update((draft) => {
      if (!draft) return draft;
      const updated = { ...draft, storyLinesAddedCount: draft.storyLinesAddedCount + 1 };
      this.persistActiveDraft(updated);
      return updated;
    });
  }

  finalizeSessionIfMeaningful(): RoomSessionRecap | null {
    const draft = this.activeDraft();
    if (!draft) return null;
    this.activeDraft.set(null);
    this.storage?.remove('session', ACTIVE_DRAFT_STORAGE_KEY);

    const recap = this.buildRecap(draft, Date.now());
    const hasActivity =
      recap.correctionsReceived.length > 0 ||
      recap.personalNotes.length > 0 ||
      recap.pollHighlights.some((poll) => poll.closed) ||
      recap.gameHighlights.length > 0 ||
      recap.storyLines.length > 0 ||
      recap.pollsVoted > 0 ||
      recap.activitiesPlayed > 0 ||
      recap.reactionsSent > 0 ||
      recap.storyLinesAdded > 0 ||
      recap.durationSeconds >= 30;
    if (!hasActivity) {
      this.clearCompletedRecap();
      return null;
    }
    this.completedRecapState.set(recap);
    this.persistCompletedRecap(recap);
    return recap;
  }

  dismissCompletedRecap(): void {
    this.clearCompletedRecap();
  }

  private clearCompletedRecap(): void {
    this.completedRecapState.set(null);
    this.storage?.remove('local', COMPLETED_RECAP_STORAGE_KEY);
  }

  private buildRecap(draft: ActiveSessionDraft, nowMs = Date.now()): RoomSessionRecap {
    return {
      roomId: draft.roomId,
      roomTitle: draft.roomTitle,
      practiseLang: draft.practiseLang,
      startedAtMs: draft.startedAtMs,
      durationSeconds: Math.max(1, Math.round((nowMs - draft.startedAtMs) / 1000)),
      correctionsReceived: Array.from(draft.corrections.values()),
      personalNotes: draft.personalNotes,
      pollHighlights: Array.from(draft.pollHighlights.values()),
      gameHighlights: Array.from(draft.gameHighlights.values()),
      storyLines: Array.from(draft.storyLines.values()),
      pollsVoted: draft.pollsVotedIds.size,
      activitiesPlayed: draft.activitiesPlayedIds.size,
      reactionsSent: draft.reactionsSentCount,
      storyLinesAdded: draft.storyLinesAddedCount,
    };
  }

  private messageToCorrectionNote(msg: DiscussionMessage): SessionCorrectionNote | null {
    if (msg.correction) {
      const original = msg.correction.originalParts.map((p) => p.text).join('').trim();
      const corrected = msg.correction.correctedParts.map((p) => p.text).join('').trim();
      if (!corrected) return null;
      return {
        id: msg.id,
        author: msg.author,
        original,
        corrected,
        ...(msg.correction.tip ? { tip: msg.correction.tip } : {}),
        savedManually: true,
      };
    }

    const cleaned = msg.text.trim();
    if (!cleaned) return null;
    return {
      id: msg.id,
      author: msg.author,
      original: '',
      corrected: cleaned,
      savedManually: true,
    };
  }

  private activityToHighlight(
    activity: RoomActivity,
    explanation?: string | null,
  ): SessionGameHighlight | null {
    switch (activity.type) {
      case 'QUIZ_ROUND': {
        if (activity.answerIndex === null || activity.answerIndex === undefined) return null;
        const answer = activity.options?.[activity.answerIndex];
        if (!answer || !activity.prompt) return null;
        return {
          id: activity.id,
          type: activity.type,
          prompt: activity.prompt,
          answer,
        };
      }
      case 'TWO_TRUTHS': {
        if (activity.oddIndex === null || activity.oddIndex === undefined) return null;
        const oddStatement = activity.statements?.[activity.oddIndex];
        if (!oddStatement) return null;
        const cleanNote = explanation?.trim();
        return {
          id: activity.id,
          type: activity.type,
          prompt: 'Two Truths & One Lie',
          answer: oddStatement,
          ...(cleanNote ? { explanation: cleanNote } : {}),
        };
      }
      case 'WORD_CHALLENGE': {
        if (!activity.answerText) return null;
        return {
          id: activity.id,
          type: activity.type,
          prompt: activity.prompt || 'Word Challenge',
          answer: activity.answerText,
        };
      }
      case 'HOT_SEAT': {
        const prompt = activity.prompt?.trim();
        if (!prompt) return null;
        return {
          id: activity.id,
          type: activity.type,
          prompt,
        };
      }
      case 'FINISH_SENTENCE': {
        const prompt = activity.prompt?.trim();
        if (!prompt) return null;
        return {
          id: activity.id,
          type: activity.type,
          prompt,
        };
      }
      default:
        return null;
    }
  }

  private restoreCompletedRecap(): RoomSessionRecap | null {
    const persisted = this.storage?.getJson<PersistedCompletedRecap | null>(
      'local',
      COMPLETED_RECAP_STORAGE_KEY,
      isPersistedCompletedRecap,
      null,
    );
    if (!persisted) return null;
    if (Date.now() - persisted.savedAtMs > COMPLETED_RECAP_TTL_MS) {
      this.storage?.remove('local', COMPLETED_RECAP_STORAGE_KEY);
      return null;
    }
    return normalizeCompletedRecap(persisted.recap);
  }

  private persistCompletedRecap(recap: RoomSessionRecap): void {
    this.storage?.setJson('local', COMPLETED_RECAP_STORAGE_KEY, {
      savedAtMs: Date.now(),
      recap,
    } satisfies PersistedCompletedRecap);
  }

  private restoreActiveDraft(roomId: string): ActiveSessionDraft | null {
    const persisted = this.storage?.getJson<PersistedActiveDraft | null>(
      'session',
      ACTIVE_DRAFT_STORAGE_KEY,
      isPersistedActiveDraft,
      null,
    );
    if (!persisted || persisted.roomId !== roomId) return null;
    return {
      roomId: persisted.roomId,
      roomTitle: persisted.roomTitle || 'Live room',
      practiseLang: persisted.practiseLang || 'Language practice',
      startedAtMs: persisted.startedAtMs,
      pollsVotedIds: new Set(persisted.pollsVotedIds),
      activitiesPlayedIds: new Set(persisted.activitiesPlayedIds),
      reactionsSentCount: persisted.reactionsSentCount ?? 0,
      storyLinesAddedCount: persisted.storyLinesAddedCount ?? 0,
      corrections: new Map(
        (persisted.corrections ?? []).map((note) => [note.id, note] as const),
      ),
      personalNotes: Array.isArray(persisted.personalNotes) ? persisted.personalNotes : [],
      pollHighlights: new Map(
        (Array.isArray(persisted.pollHighlights) ? persisted.pollHighlights : []).map(
          (poll) => [poll.id, poll] as const,
        ),
      ),
      gameHighlights: new Map(
        (Array.isArray(persisted.gameHighlights) ? persisted.gameHighlights : []).map(
          (game) => [game.id, game] as const,
        ),
      ),
      storyLines: new Map(
        (Array.isArray(persisted.storyLines) ? persisted.storyLines : []).map(
          (line) => [line.id, line] as const,
        ),
      ),
    };
  }

  private persistActiveDraft(draft: ActiveSessionDraft): void {
    this.storage?.setJson('session', ACTIVE_DRAFT_STORAGE_KEY, {
      roomId: draft.roomId,
      roomTitle: draft.roomTitle,
      practiseLang: draft.practiseLang,
      startedAtMs: draft.startedAtMs,
      pollsVotedIds: Array.from(draft.pollsVotedIds),
      activitiesPlayedIds: Array.from(draft.activitiesPlayedIds),
      reactionsSentCount: draft.reactionsSentCount,
      storyLinesAddedCount: draft.storyLinesAddedCount,
      corrections: Array.from(draft.corrections.values()),
      personalNotes: draft.personalNotes,
      pollHighlights: Array.from(draft.pollHighlights.values()),
      gameHighlights: Array.from(draft.gameHighlights.values()),
      storyLines: Array.from(draft.storyLines.values()),
    } satisfies PersistedActiveDraft);
  }
}

export function formatRecapDuration(totalSeconds: number): string {
  const safe = Math.max(1, Math.round(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function buildRecapCopyText(recap: RoomSessionRecap): string {
  const lines: string[] = [
    `${recap.roomTitle} (${recap.practiseLang}) — Session notes (${formatRecapDuration(recap.durationSeconds)})`,
  ];

  const personalNotes = recap.personalNotes ?? [];
  if (personalNotes.length > 0) {
    lines.push('', 'Your notes:');
    for (const note of personalNotes) {
      lines.push(`- ${note.text}`);
    }
  }

  if (recap.correctionsReceived.length > 0) {
    lines.push('', 'Phrases & corrections:');
    for (const note of recap.correctionsReceived) {
      const base = note.original ? `${note.original} -> ${note.corrected}` : note.corrected;
      lines.push(note.tip ? `- ${base} (${note.tip})` : `- ${base}`);
    }
  }

  const closedPolls = (recap.pollHighlights ?? []).filter((poll) => poll.closed);
  const gameHighlights = recap.gameHighlights ?? [];
  if (closedPolls.length > 0 || gameHighlights.length > 0) {
    lines.push('', 'Polls & warm-ups:');
    for (const poll of closedPolls) {
      const total = poll.countA + poll.countB;
      const split =
        total > 0
          ? `${poll.optionA} (${poll.countA}) vs ${poll.optionB} (${poll.countB})`
          : `${poll.optionA} vs ${poll.optionB}`;
      lines.push(`- Poll: ${poll.question} — ${split}`);
    }
    for (const game of gameHighlights) {
      if (game.answer) {
        const suffix = game.explanation ? ` (${game.explanation})` : '';
        lines.push(`- ${game.prompt} -> ${game.answer}${suffix}`);
      } else {
        lines.push(`- ${game.prompt}`);
      }
    }
  }

  // Shared/export copy: only consented lines leave the room. EXCLUDE and
  // never-asked (unset) lines are dropped; ANONYMOUS keeps text, hides name.
  const storyLines = (recap.storyLines ?? []).filter(
    (line) => line.consent === 'INCLUDE_NAME' || line.consent === 'ANONYMOUS',
  );
  if (storyLines.length > 0) {
    lines.push('', 'Story chain (shared with contributors’ consent):');
    for (const line of storyLines) {
      lines.push(
        line.consent === 'INCLUDE_NAME' ? `- ${line.author}: ${line.text}` : `- ${line.text}`,
      );
    }
  }

  const stats: string[] = [];
  if (recap.activitiesPlayed > 0) stats.push(`${recap.activitiesPlayed} activities`);
  if (recap.pollsVoted > 0) stats.push(`${recap.pollsVoted} polls`);
  if (recap.storyLinesAdded > 0) stats.push(`${recap.storyLinesAdded} story lines`);
  if (stats.length > 0) {
    lines.push('', `Highlights: ${stats.join(' · ')}`);
  }
  return lines.join('\n');
}
