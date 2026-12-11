import type { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import type { ToastNotifier } from '../../../../core/services/toast-notifier';
import type { RoomSessionRecap, SessionGameHighlight } from '../../models/live-room.model';
import {
  buildRecapCopyText,
  formatRecapDuration,
  RoomRecapService,
} from '../../services/room-recap.service';

export interface RoomRecapDialogData {
  readonly recap: RoomSessionRecap;
  readonly isLive?: boolean;
  readonly onCopySuccess: () => void;
  readonly onCopyError: () => void;
}

export function openRoomRecapDialog(
  dialog: MatDialog,
  breakpoints: BreakpointObserver,
  recap: RoomSessionRecap,
  toast: ToastNotifier,
  options?: { readonly isLive?: boolean },
): void {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  dialog.open<RoomRecapDialog, RoomRecapDialogData, void>(RoomRecapDialog, {
    data: {
      recap,
      isLive: options?.isLive ?? false,
      onCopySuccess: () => toast.show('Session notes copied.'),
      onCopyError: () => toast.show("Couldn't copy session notes."),
    },
    autoFocus: 'first-tabbable',
    maxWidth: isMobile ? '100vw' : '500px',
    width: isMobile ? '100vw' : '500px',
    ...(isMobile ? { panelClass: 'spd-sheet-panel' } : {}),
  });
}

@Component({
  selector: 'app-room-recap-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  styleUrl: './room-recap-dialog.scss',
  template: `
    @let r = recap();
    <div class="recap-head">
      <div class="recap-title-stack">
        <h2 mat-dialog-title>Session notes</h2>
        <p class="recap-subtitle" dir="auto">
          {{ r.roomTitle }} · {{ r.practiseLang }} · {{ formattedDuration() }}
        </p>
      </div>
      <button
        matIconButton
        type="button"
        class="recap-close-btn"
        mat-dialog-close
        aria-label="Close session notes"
      >
        <mat-icon>close</mat-icon>
      </button>
    </div>

    <mat-dialog-content class="recap-content">
      <div class="recap-summary-strip" role="list" aria-label="Session summary">
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ r.correctionsReceived.length }}</strong>
          <span class="recap-stat-label">Phrases</span>
        </div>
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ r.personalNotes.length }}</strong>
          <span class="recap-stat-label">Your notes</span>
        </div>
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ pollStatCount() }}</strong>
          <span class="recap-stat-label">Polls</span>
        </div>
        <div class="recap-stat-cell" role="listitem">
          <strong class="recap-stat-value">{{ activityStatCount() }}</strong>
          <span class="recap-stat-label">Warm-ups</span>
        </div>
      </div>

      <form class="recap-quick-note" (submit)="submitNote($event)">
        <input
          type="text"
          id="recapQuickNoteInput"
          class="recap-quick-input"
          maxlength="280"
          [value]="draftNote()"
          (input)="onDraftInput($event)"
          placeholder="Jot a word, idiom, or takeaway…"
          aria-label="Add a personal session note"
          autocomplete="off"
        />
        <button
          matButton="tonal"
          type="submit"
          id="addRecapNoteBtn"
          class="recap-quick-add-btn"
          [disabled]="!draftNote().trim()"
        >
          <mat-icon aria-hidden="true">add</mat-icon>
          <span>Add</span>
        </button>
      </form>

      @if (r.personalNotes.length > 0) {
        <section class="recap-section" aria-label="Your notes">
          <h3 class="recap-section-heading">Your notes</h3>
          <ul class="recap-clean-list">
            @for (note of r.personalNotes; track note.id) {
              <li class="recap-clean-row recap-personal-row">
                <p class="recap-personal-text" dir="auto">{{ note.text }}</p>
                <div class="recap-row-actions">
                  <button
                    matIconButton
                    type="button"
                    class="recap-row-icon-btn"
                    aria-label="Copy note"
                    (click)="copySingleLine(note.text)"
                  >
                    <mat-icon>content_copy</mat-icon>
                  </button>
                  <button
                    matIconButton
                    type="button"
                    class="recap-row-icon-btn"
                    aria-label="Delete note"
                    (click)="removePersonalNote(note.id)"
                  >
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
              </li>
            }
          </ul>
        </section>
      }

      @if (r.correctionsReceived.length > 0) {
        <section class="recap-section" aria-label="Phrases and corrections">
          <h3 class="recap-section-heading">Phrases &amp; corrections</h3>
          <ul class="recap-clean-list">
            @for (note of r.correctionsReceived; track note.id) {
              <li class="recap-clean-row recap-phrase-row">
                <div class="recap-phrase-main">
                  <p class="recap-note-diff" dir="auto">
                    @if (note.original) {
                      <span class="recap-note-orig">{{ note.original }}</span>
                      <span class="recap-note-arrow" aria-hidden="true">→</span>
                    }
                    <strong class="recap-note-fixed">{{ note.corrected }}</strong>
                  </p>
                  @if (note.tip) {
                    <p class="recap-note-tip" dir="auto">{{ note.tip }}</p>
                  }
                  <span class="recap-note-author">
                    {{ note.savedManually ? 'Saved from ' + note.author : 'By ' + note.author }}
                  </span>
                </div>
                <div class="recap-row-actions">
                  <button
                    matIconButton
                    type="button"
                    class="recap-row-icon-btn"
                    aria-label="Copy phrase"
                    (click)="copySingleLine(note.corrected)"
                  >
                    <mat-icon>content_copy</mat-icon>
                  </button>
                  @if (note.savedManually) {
                    <button
                      matIconButton
                      type="button"
                      class="recap-row-icon-btn"
                      aria-label="Remove saved phrase"
                      (click)="removeCorrectionNote(note.id)"
                    >
                      <mat-icon>bookmark_remove</mat-icon>
                    </button>
                  }
                </div>
              </li>
            }
          </ul>
        </section>
      }

      @if (closedPolls().length > 0 || r.gameHighlights.length > 0 || r.storyLines.length > 0) {
        <section class="recap-section" aria-label="Room highlights">
          <h3 class="recap-section-heading">Room highlights</h3>
          <ul class="recap-clean-list">
            @for (poll of closedPolls(); track poll.id) {
              @let total = poll.countA + poll.countB;
              @let pctA = total > 0 ? Math.round((poll.countA / total) * 100) : 0;
              @let pctB = total > 0 ? Math.round((poll.countB / total) * 100) : 0;
              <li class="recap-clean-row recap-highlight-row">
                <span class="recap-highlight-kicker">Poll · {{ total }} {{ total === 1 ? 'vote' : 'votes' }}</span>
                <p class="recap-highlight-title">{{ poll.question }}</p>
                <div class="recap-poll-bars">
                  <div class="recap-poll-option" [class.is-winner]="total > 0 && poll.countA > poll.countB">
                    <span>{{ poll.optionA }}</span>
                    <span class="recap-poll-stat">{{ poll.countA }} ({{ pctA }}%)</span>
                  </div>
                  <div class="recap-poll-option" [class.is-winner]="total > 0 && poll.countB > poll.countA">
                    <span>{{ poll.optionB }}</span>
                    <span class="recap-poll-stat">{{ poll.countB }} ({{ pctB }}%)</span>
                  </div>
                </div>
                <p class="recap-note-tip">
                  @if (total === 0) {
                    No votes were cast.
                  } @else if (poll.countA === poll.countB) {
                    Tie — {{ poll.countA }} {{ poll.countA === 1 ? 'vote' : 'votes' }} each.
                  } @else {
                    Winner: {{ poll.countA > poll.countB ? poll.optionA : poll.optionB }} by
                    {{ Math.abs(poll.countA - poll.countB) }}
                    {{ Math.abs(poll.countA - poll.countB) === 1 ? 'vote' : 'votes' }}.
                  }
                </p>
              </li>
            }

            @for (game of r.gameHighlights; track game.id) {
              <li class="recap-clean-row recap-highlight-row">
                <span class="recap-highlight-kicker">{{ gameTypeLabel(game.type) }}</span>
                <p class="recap-highlight-title">{{ game.prompt }}</p>
                @if (game.answer) {
                  <p class="recap-highlight-answer">Answer: {{ game.answer }}</p>
                }
                @if (game.explanation) {
                  <p class="recap-note-tip">{{ game.explanation }}</p>
                }
              </li>
            }

            @if (r.storyLines.length > 0) {
              <li class="recap-clean-row recap-highlight-row">
                <span class="recap-highlight-kicker">Story chain · your personal copy</span>
                <ol class="recap-story-list">
                  @for (line of r.storyLines; track line.id) {
                    <li>
                      <strong>{{ line.author }}:</strong> {{ line.text }}
                      @if (line.consent === 'ANONYMOUS') {
                        <span class="recap-note-tip">(shared anonymously)</span>
                      } @else if (line.consent !== 'INCLUDE_NAME') {
                        <span class="recap-note-tip">(not in shared copy)</span>
                      }
                    </li>
                  }
                </ol>
                <p class="recap-note-tip">
                  Copy notes only includes story lines whose authors agreed to share them.
                </p>
              </li>
            }
          </ul>
        </section>
      }

      @if (!hasAnyStudyItems()) {
        <p class="recap-empty-copy">
          Corrections shared with you, saved chat phrases, closed polls, and your quick notes will show up here.
        </p>
      }
    </mat-dialog-content>

    <mat-dialog-actions class="recap-actions" align="end">
      <button matButton="text" type="button" class="recap-action-btn" mat-dialog-close>
        Done
      </button>
      <button
        matButton="tonal"
        type="button"
        id="copyRecapNotesBtn"
        class="recap-action-btn"
        (click)="copyNotes()"
      >
        <mat-icon aria-hidden="true">{{ copiedAll() ? 'check' : 'content_copy' }}</mat-icon>
        <span>{{ copiedAll() ? 'Copied' : 'Copy notes' }}</span>
      </button>
    </mat-dialog-actions>
  `,
})
export class RoomRecapDialog {
  protected readonly Math = Math;
  readonly data = inject<RoomRecapDialogData>(MAT_DIALOG_DATA);
  private readonly recapService = inject(RoomRecapService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  private readonly localRecap = signal<RoomSessionRecap>(this.data.recap);
  private readonly nowMs = signal(Date.now());
  readonly draftNote = signal('');
  readonly copiedAll = signal(false);
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private localNoteSeq = 0;

  readonly recap = computed<RoomSessionRecap>(() => {
    const fallback = this.localRecap();
    if (!this.recapService) return fallback;
    const liveOrDone = this.data.isLive
      ? this.recapService.liveRecap()
      : this.recapService.completedRecap();
    if (liveOrDone && liveOrDone.roomId === fallback.roomId) {
      return liveOrDone;
    }
    return fallback;
  });

  readonly formattedDuration = computed(() => {
    const r = this.recap();
    if (this.data.isLive && r.startedAtMs > 0) {
      const elapsed = Math.max(1, Math.round((this.nowMs() - r.startedAtMs) / 1000));
      return formatRecapDuration(elapsed);
    }
    return formatRecapDuration(r.durationSeconds);
  });

  readonly closedPolls = computed(() =>
    this.recap().pollHighlights.filter((poll) => poll.closed),
  );

  readonly pollStatCount = computed(() =>
    Math.max(this.recap().pollsVoted, this.closedPolls().length),
  );

  readonly activityStatCount = computed(() =>
    Math.max(this.recap().activitiesPlayed, this.recap().gameHighlights.length),
  );

  readonly hasAnyStudyItems = computed(() => {
    const r = this.recap();
    return (
      r.personalNotes.length > 0 ||
      r.correctionsReceived.length > 0 ||
      this.closedPolls().length > 0 ||
      r.gameHighlights.length > 0 ||
      r.storyLines.length > 0
    );
  });

  constructor() {
    afterNextRender(() => {
      if (!this.data.isLive) return;
      const timer = setInterval(() => this.nowMs.set(Date.now()), 1000);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    });
    this.destroyRef.onDestroy(() => {
      if (this.copyTimer) clearTimeout(this.copyTimer);
    });
  }

  gameTypeLabel(type: SessionGameHighlight['type']): string {
    switch (type) {
      case 'QUIZ_ROUND':
        return 'Quiz round';
      case 'TWO_TRUTHS':
        return 'Two Truths & One Lie';
      case 'WORD_CHALLENGE':
        return 'Word challenge';
      case 'HOT_SEAT':
        return 'Hot Seat prompt';
      case 'FINISH_SENTENCE':
        return 'Story prompt';
    }
  }

  onDraftInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.draftNote.set(value);
  }

  submitNote(event: Event): void {
    event.preventDefault();
    const cleaned = this.draftNote().trim().replace(/\s+/g, ' ').slice(0, 280);
    if (!cleaned) return;

    const added = this.recapService?.addPersonalNote(cleaned);
    if (!added) {
      this.localRecap.update((r) => ({
        ...r,
        personalNotes: [
          { id: `local-${++this.localNoteSeq}`, text: cleaned, createdAtMs: Date.now() },
          ...r.personalNotes,
        ],
      }));
    }
    this.draftNote.set('');
  }

  removePersonalNote(noteId: string): void {
    if (this.recapService) {
      this.recapService.removePersonalNote(noteId);
    }
    this.localRecap.update((r) => ({
      ...r,
      personalNotes: r.personalNotes.filter((n) => n.id !== noteId),
    }));
  }

  removeCorrectionNote(noteId: string): void {
    if (this.recapService) {
      this.recapService.removeCorrectionNote(noteId);
    }
    this.localRecap.update((r) => ({
      ...r,
      correctionsReceived: r.correctionsReceived.filter((n) => n.id !== noteId),
    }));
  }

  copySingleLine(text: string): void {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      this.data.onCopyError();
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => this.data.onCopySuccess(),
      () => this.data.onCopyError(),
    );
  }

  copyNotes(): void {
    const r = this.recap();
    const snapshot =
      this.data.isLive && r.startedAtMs > 0
        ? {
            ...r,
            durationSeconds: Math.max(1, Math.round((this.nowMs() - r.startedAtMs) / 1000)),
          }
        : r;
    const text = buildRecapCopyText(snapshot);
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      this.data.onCopyError();
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => {
        this.copiedAll.set(true);
        if (this.copyTimer) clearTimeout(this.copyTimer);
        this.copyTimer = setTimeout(() => this.copiedAll.set(false), 2000);
        this.data.onCopySuccess();
      },
      () => this.data.onCopyError(),
    );
  }
}
