import { computed, Injectable, signal } from '@angular/core';
import type {
  DiscussionMessage,
  RoomSessionRecap,
  SessionCorrectionNote,
} from '../models/live-room.model';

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
}

@Injectable({ providedIn: 'root' })
export class RoomRecapService {
  private readonly activeDraft = signal<ActiveSessionDraft | null>(null);
  private readonly completedRecapState = signal<RoomSessionRecap | null>(null);

  readonly completedRecap = this.completedRecapState.asReadonly();

  readonly liveRecap = computed<RoomSessionRecap | null>(() => {
    const draft = this.activeDraft();
    if (!draft) return null;
    return this.buildRecap(draft);
  });

  readonly liveHighlightCount = computed(() => {
    const recap = this.liveRecap();
    if (!recap) return 0;
    return (
      recap.correctionsReceived.length +
      recap.pollsVoted +
      recap.activitiesPlayed +
      recap.storyLinesAdded
    );
  });

  startSession(roomId: string, roomTitle: string, practiseLang: string): void {
    const existing = this.activeDraft();
    if (existing && existing.roomId === roomId) {
      this.activeDraft.set({
        ...existing,
        roomTitle: roomTitle || existing.roomTitle,
        practiseLang: practiseLang || existing.practiseLang,
      });
      return;
    }
    this.completedRecapState.set(null);
    this.activeDraft.set({
      roomId,
      roomTitle: roomTitle || 'Live room',
      practiseLang: practiseLang || 'Language practice',
      startedAtMs: Date.now(),
      pollsVotedIds: new Set<string>(),
      activitiesPlayedIds: new Set<string>(),
      reactionsSentCount: 0,
      storyLinesAddedCount: 0,
      corrections: new Map<string, SessionCorrectionNote>(),
    });
  }

  updateRoomMeta(roomTitle: string, practiseLang: string): void {
    this.activeDraft.update((draft) =>
      draft
        ? {
            ...draft,
            roomTitle: roomTitle || draft.roomTitle,
            practiseLang: practiseLang || draft.practiseLang,
          }
        : null,
    );
  }

  syncMessages(messages: readonly DiscussionMessage[], currentUserId = ''): void {
    const draft = this.activeDraft();
    if (!draft) return;

    let changed = false;
    const nextCorrections = new Map(draft.corrections);
    for (const msg of messages) {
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
      changed = true;
    }

    if (changed) {
      this.activeDraft.set({ ...draft, corrections: nextCorrections });
    }
  }

  recordPollVote(pollId: string): void {
    this.activeDraft.update((draft) => {
      if (!draft || draft.pollsVotedIds.has(pollId)) return draft;
      const next = new Set(draft.pollsVotedIds);
      next.add(pollId);
      return { ...draft, pollsVotedIds: next };
    });
  }

  recordActivityPlay(activityId: string): void {
    this.activeDraft.update((draft) => {
      if (!draft || draft.activitiesPlayedIds.has(activityId)) return draft;
      const next = new Set(draft.activitiesPlayedIds);
      next.add(activityId);
      return { ...draft, activitiesPlayedIds: next };
    });
  }

  recordReaction(): void {
    this.activeDraft.update((draft) =>
      draft ? { ...draft, reactionsSentCount: draft.reactionsSentCount + 1 } : draft,
    );
  }

  recordStoryLine(): void {
    this.activeDraft.update((draft) =>
      draft ? { ...draft, storyLinesAddedCount: draft.storyLinesAddedCount + 1 } : draft,
    );
  }

  finalizeSessionIfMeaningful(): RoomSessionRecap | null {
    const draft = this.activeDraft();
    this.activeDraft.set(null);
    if (!draft) return null;
    const recap = this.buildRecap(draft);
    const hasActivity =
      recap.correctionsReceived.length > 0 ||
      recap.pollsVoted > 0 ||
      recap.activitiesPlayed > 0 ||
      recap.reactionsSent > 0 ||
      recap.storyLinesAdded > 0 ||
      recap.durationSeconds >= 30;
    if (!hasActivity) {
      this.completedRecapState.set(null);
      return null;
    }
    this.completedRecapState.set(recap);
    return recap;
  }

  dismissCompletedRecap(): void {
    this.completedRecapState.set(null);
  }

  private buildRecap(draft: ActiveSessionDraft): RoomSessionRecap {
    return {
      roomId: draft.roomId,
      roomTitle: draft.roomTitle,
      practiseLang: draft.practiseLang,
      durationSeconds: Math.max(1, Math.round((Date.now() - draft.startedAtMs) / 1000)),
      correctionsReceived: Array.from(draft.corrections.values()),
      pollsVoted: draft.pollsVotedIds.size,
      activitiesPlayed: draft.activitiesPlayedIds.size,
      reactionsSent: draft.reactionsSentCount,
      storyLinesAdded: draft.storyLinesAddedCount,
    };
  }
}

export function buildRecapCopyText(recap: RoomSessionRecap): string {
  const lines: string[] = [
    `${recap.roomTitle} (${recap.practiseLang}) — Session notes`,
  ];
  if (recap.correctionsReceived.length > 0) {
    lines.push('', 'Phrases & corrections:');
    for (const note of recap.correctionsReceived) {
      const base = note.original ? `${note.original} -> ${note.corrected}` : note.corrected;
      lines.push(note.tip ? `- ${base} (${note.tip})` : `- ${base}`);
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
