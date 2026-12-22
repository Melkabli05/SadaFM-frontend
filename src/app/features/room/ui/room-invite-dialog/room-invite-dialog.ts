import { HttpErrorResponse } from '@angular/common/http';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Component,
  computed,
  DestroyRef,
  debounced,
  effect,
  inject,
  signal,
  type WritableSignal,
} from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { LoadingIndicator } from '../../../../shared/ui/loading-indicator/loading-indicator';
import type { UserSummaryResponse } from '../../../../core/auth/auth.models';
import { UsersApi } from '../../../../core/auth/users-api';
import { errorMessage } from '../../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { countryNameFor, languageNameFor } from '../../../../core/utils/language-codes';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { CountBadge } from '../../../../shared/ui/count-badge/count-badge';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import { UserListItem } from '../../../../shared/ui/user-list-item/user-list-item';
import { keepPeoplePickerAboveKeyboard } from '../../../../shared/utils/people-picker-sheet';
import { VoiceRoomApi } from '../../data-access/voice-room-api';
import type { RoomInviteSuggestions } from '../../services/room-invite-suggestions';

export interface RoomInviteDialogData {
  readonly roomId: string;
  readonly roomTitle: string;
  readonly practiseLang: string;
  /** Signed-in user, used to load the people they follow as suggestions. */
  readonly currentUserId: string;
  /** Everyone already in the room (speakers, listeners and the inviter). */
  readonly excludedUserIds: ReadonlySet<string>;
  /** Confirmed sends owned by this room page, not by an individual picker instance. */
  readonly confirmedInvites: WritableSignal<ReadonlyMap<string, UserSummaryResponse>>;
  readonly suggestions: RoomInviteSuggestions;
  readonly onCopyLink: () => void;
  readonly onShareLink: () => void;
}

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Invite people into the live room: copy/share the room link, or send a
 * direct SadaFM invitation. With an empty search the list suggests people
 * the inviter follows; typing switches to name/username search. People
 * already in the room, blocked people and duplicate rows never appear.
 * Sending an invite keeps the dialog open and preserves the search text,
 * so several people can be invited in one visit; each row reports its own
 * Sending / Sent / Failed state (the shared row's Invite action labels,
 * plus a per-person failure line with retry).
 */
@Component({
  selector: 'app-room-invite-dialog',
  imports: [
    AppButton,
    MatDialogModule,
    MatIconModule,
    LoadingIndicator,
    CountBadge,
    SearchField,
    UserListItem,
    DialogHeader,
    SectionHeader,
  ],
  templateUrl: './room-invite-dialog.html',
  styleUrl: './room-invite-dialog.scss',
  host: { '(window:focus)': 'refreshOnFocus()' },
})
export class RoomInviteDialog {
  private readonly destroyRef = inject(DestroyRef);
  private readonly usersApi = inject(UsersApi);
  private readonly roomApi = inject(VoiceRoomApi);
  private readonly toast = inject(ToastNotifier);

  private readonly sheetRef = inject(MatBottomSheetRef<RoomInviteDialog>, { optional: true });
  readonly data =
    inject<RoomInviteDialogData | null>(MAT_BOTTOM_SHEET_DATA, { optional: true }) ??
    inject<RoomInviteDialogData>(MAT_DIALOG_DATA);
  private readonly inScope = computed(() =>
    this.data.suggestions.matches(this.data.roomId, this.data.currentUserId),
  );
  readonly query = signal('');
  readonly pendingUserIds = signal<ReadonlySet<string>>(new Set());
  private readonly confirmedInvites = this.data.confirmedInvites;
  private readonly refusedUserIds = signal<ReadonlySet<string>>(new Set());
  /** Per-person failure message; the row stays invitable so it can retry. */
  readonly failedInvites = signal<ReadonlyMap<string, string>>(new Map());
  /** Latest per-person outcome, announced to assistive technology. */
  readonly statusAnnouncement = signal('');

  private readonly normalizedQuery = computed(() => this.query().trim());
  private readonly debouncedQuery = debounced(() => this.normalizedQuery(), SEARCH_DEBOUNCE_MS);
  private readonly settledQuery = computed(() =>
    this.debouncedQuery.hasValue() ? this.debouncedQuery.value() : '',
  );
  private readonly search = this.usersApi.searchResource(() => {
    if (!this.inScope()) return undefined;
    const query = this.normalizedQuery();
    const settled = this.settledQuery();
    return query.length >= MIN_SEARCH_LENGTH && query === settled ? settled : undefined;
  });
  readonly queryLength = computed(() => this.normalizedQuery().length);
  /** Empty search shows suggestions; 1 character asks for more; 2+ searches. */
  readonly showingSuggestions = computed(() => this.queryLength() === 0);

  readonly searchLoading = computed(() => {
    if (this.queryLength() < MIN_SEARCH_LENGTH) return false;
    return (
      this.normalizedQuery() !== this.settledQuery() ||
      this.search.status() === 'loading' ||
      this.search.status() === 'reloading'
    );
  });
  readonly searchError = computed(() => {
    if (
      this.queryLength() < MIN_SEARCH_LENGTH ||
      this.normalizedQuery() !== this.settledQuery() ||
      !this.search.error()
    ) {
      return null;
    }
    return errorMessage(this.search.error(), "Couldn't search people. Try again.");
  });
  readonly cachedSuggestions = computed(() =>
    this.inScope() ? this.data.suggestions.people() : undefined,
  );
  readonly checkingSuggestions = computed(() => this.inScope() && this.data.suggestions.loading());
  readonly suggestionsError = computed(() =>
    this.inScope() && this.data.suggestions.error()
      ? "Couldn't check suggestions. Try again."
      : null,
  );

  /** Search results, minus in-room, blocked and duplicate rows. */
  readonly people = computed<readonly UserSummaryResponse[]>(() => {
    if (
      this.queryLength() < MIN_SEARCH_LENGTH ||
      this.normalizedQuery() !== this.settledQuery() ||
      !this.search.hasValue()
    ) {
      return [];
    }
    return this.inviteable(this.search.value());
  });

  private readonly eligibility = rxResource({
    params: () => {
      if (!this.inScope() || this.showingSuggestions()) return undefined;
      const people = this.people();
      return people.length ? people.map(({ id }) => id) : undefined;
    },
    stream: ({ params }) => this.roomApi.roomInviteCandidates(this.data.roomId, params),
  });
  readonly eligibilityError = computed(
    () => !this.showingSuggestions() && !!this.eligibility.error(),
  );
  readonly visiblePeople = computed(() => {
    if (!this.inScope()) return [];
    const invited = this.confirmedInvites();
    const pinned = [...invited.values()].reverse();
    let candidates: readonly UserSummaryResponse[];
    if (this.showingSuggestions()) {
      candidates = this.inviteable(this.cachedSuggestions() ?? []);
    } else {
      if (this.eligibility.isLoading() || !this.eligibility.hasValue()) return pinned;
      const eligible = new Set(this.eligibility.value());
      candidates = this.people().filter(({ id }) => eligible.has(id));
    }
    const refused = this.refusedUserIds();
    return [...pinned, ...candidates.filter(({ id }) => !refused.has(id) && !invited.has(id))];
  });
  readonly listLoading = computed(() =>
    this.showingSuggestions()
      ? this.checkingSuggestions()
      : this.eligibility.isLoading() || this.searchLoading(),
  );

  constructor() {
    keepPeoplePickerAboveKeyboard();
    if (this.sheetRef) {
      effect(() => {
        if (!this.inScope()) this.closeSheet();
      });
    }
  }

  protected closeSheet(): void {
    this.sheetRef?.dismiss();
  }

  refreshOnFocus(): void {
    if (!this.inScope()) return;
    if (this.showingSuggestions()) this.data.suggestions.refresh();
    else this.eligibility.reload();
  }

  refreshEligibility(): void {
    if (!this.inScope()) return;
    if (this.showingSuggestions()) this.data.suggestions.refresh(true);
    else this.eligibility.reload();
  }

  onQueryChange(value: string): void {
    this.query.set(value);
  }

  invite(person: UserSummaryResponse): void {
    if (
      !this.inScope() ||
      (this.showingSuggestions() && this.checkingSuggestions()) ||
      this.pendingUserIds().has(person.id) ||
      this.confirmedInvites().has(person.id) ||
      !this.visiblePeople().some(({ id }) => id === person.id)
    )
      return;

    // Keep the dialog open and the search text untouched: the row itself
    // moves through Sending -> Sent (or Failed, ready to retry).
    this.failedInvites.update((failed) => this.withoutFailure(failed, person.id));
    this.pendingUserIds.update((ids) => new Set(ids).add(person.id));
    this.statusAnnouncement.set(`Sending invite to ${person.displayName}…`);
    this.roomApi
      .inviteToRoom(this.data.roomId, person.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pendingUserIds.update((ids) => this.withoutId(ids, person.id));
          this.confirmedInvites.update((invited) => new Map(invited).set(person.id, person));
          this.statusAnnouncement.set(`Invite sent to ${person.displayName}.`);
          this.toast.show(`Invited ${person.displayName}.`);
        },
        error: (error: unknown) => {
          this.pendingUserIds.update((ids) => this.withoutId(ids, person.id));
          if (
            error instanceof HttpErrorResponse &&
            error.status === 429 &&
            error.error?.type === 'urn:SadaFM:live-communication:problem:room-invitation-already-sent'
          ) {
            this.confirmedInvites.update((invited) => new Map(invited).set(person.id, person));
            const message = `${person.displayName} is already invited.`;
            this.statusAnnouncement.set(message);
            this.toast.show(message);
            return;
          }
          if (error instanceof HttpErrorResponse && error.status === 403) {
            this.refusedUserIds.update((ids) => new Set(ids).add(person.id));
            if (this.inScope()) this.data.suggestions.removeIneligible(person.id);
            const message = 'Can’t invite this person.';
            this.statusAnnouncement.set(message);
            this.toast.show(message);
            return;
          }
          const message = errorMessage(error, "Couldn't send the invite. Try again.");
          this.failedInvites.update((failed) => new Map(failed).set(person.id, message));
          this.statusAnnouncement.set(`Invite to ${person.displayName} failed. ${message}`);
        },
      });
  }

  copyLink(): void {
    this.data.onCopyLink();
  }

  shareLink(): void {
    this.data.onShareLink();
  }

  languageLabel(code: string): string | null {
    return languageNameFor(code) || null;
  }

  countryLabel(code: string): string {
    return countryNameFor(code);
  }

  personInitial(person: UserSummaryResponse): string {
    return Array.from(person.displayName.trim())[0]?.toLocaleUpperCase() ?? '?';
  }

  isSending(userId: string): boolean {
    return this.pendingUserIds().has(userId);
  }

  isInvited(userId: string): boolean {
    return this.confirmedInvites().has(userId);
  }

  /** Clear per-person failure line, or null when the last attempt did not fail. */
  failureLabel(userId: string): string | null {
    const message = this.failedInvites().get(userId);
    return message ? `Failed — ${message}` : null;
  }

  private inviteable(people: readonly UserSummaryResponse[]): readonly UserSummaryResponse[] {
    const seen = new Set<string>();
    return people.filter((person) => {
      if (
        seen.has(person.id) ||
        person.id === this.data.currentUserId ||
        this.data.excludedUserIds.has(person.id)
      ) {
        return false;
      }
      seen.add(person.id);
      return true;
    });
  }

  private withoutId(ids: ReadonlySet<string>, userId: string): ReadonlySet<string> {
    const next = new Set(ids);
    next.delete(userId);
    return next;
  }

  private withoutFailure(
    failed: ReadonlyMap<string, string>,
    userId: string,
  ): ReadonlyMap<string, string> {
    if (!failed.has(userId)) return failed;
    const next = new Map(failed);
    next.delete(userId);
    return next;
  }
}

