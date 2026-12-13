import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, computed, DestroyRef, debounced, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import type { DiscoveredUserResponse } from '../../../../core/auth/auth.models';
import { UsersApi } from '../../../../core/auth/users-api';
import { errorMessage } from '../../../../core/http/http-error.interceptor';
import { ToastNotifier } from '../../../../core/services/toast-notifier';
import { countryNameFor, languageNameFor } from '../../../../core/utils/language-codes';
import { UserListItem } from '../../../../shared/ui/user-list-item/user-list-item';
import { VoiceRoomApi } from '../../data-access/voice-room-api';

export interface RoomInviteDialogData {
  readonly roomId: string;
  readonly roomTitle: string;
  readonly practiseLang: string;
  readonly excludedUserIds: ReadonlySet<string>;
  readonly onCopyLink: () => void;
  readonly onShareLink: () => void;
}

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-room-invite-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    UserListItem,
  ],
  templateUrl: './room-invite-dialog.html',
  styleUrl: './room-invite-dialog.scss',
})
export class RoomInviteDialog {
  private readonly destroyRef = inject(DestroyRef);
  private readonly usersApi = inject(UsersApi);
  private readonly roomApi = inject(VoiceRoomApi);
  private readonly toast = inject(ToastNotifier);

  readonly data = inject<RoomInviteDialogData>(MAT_DIALOG_DATA);
  readonly query = signal('');
  readonly pendingUserIds = signal<ReadonlySet<string>>(new Set());
  readonly invitedUserIds = signal<ReadonlySet<string>>(new Set());
  readonly invitationError = signal<string | null>(null);

  private readonly normalizedQuery = computed(() => this.query().trim());
  private readonly debouncedQuery = debounced(() => this.normalizedQuery(), SEARCH_DEBOUNCE_MS);
  private readonly settledQuery = computed(() =>
    this.debouncedQuery.hasValue() ? this.debouncedQuery.value() : '',
  );
  private readonly search = this.usersApi.searchResource(() => {
    const query = this.normalizedQuery();
    const settled = this.settledQuery();
    return query.length >= MIN_SEARCH_LENGTH && query === settled ? settled : undefined;
  });

  readonly queryLength = computed(() => this.normalizedQuery().length);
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
  readonly people = computed<readonly DiscoveredUserResponse[]>(() => {
    if (
      this.queryLength() < MIN_SEARCH_LENGTH ||
      this.normalizedQuery() !== this.settledQuery() ||
      !this.search.hasValue()
    ) {
      return [];
    }
    return this.search.value().filter((person) => !this.data.excludedUserIds.has(person.id));
  });

  onQueryInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.query.set(value);
    this.invitationError.set(null);
  }

  clearSearch(): void {
    this.query.set('');
    this.invitationError.set(null);
  }

  invite(person: DiscoveredUserResponse): void {
    const pending = this.pendingUserIds();
    const invited = this.invitedUserIds();
    if (pending.has(person.id) || invited.has(person.id)) return;

    this.invitationError.set(null);
    this.pendingUserIds.update((ids) => new Set(ids).add(person.id));
    this.roomApi
      .inviteToRoom(this.data.roomId, person.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pendingUserIds.update((ids) => this.withoutId(ids, person.id));
          this.invitedUserIds.update((ids) => new Set(ids).add(person.id));
          this.toast.show(`Invite request sent to ${person.displayName}.`);
        },
        error: (error: unknown) => {
          this.pendingUserIds.update((ids) => this.withoutId(ids, person.id));
          this.invitationError.set(errorMessage(error, "Couldn't send the invite. Try again."));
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

  personInitial(person: DiscoveredUserResponse): string {
    return Array.from(person.displayName.trim())[0]?.toLocaleUpperCase() ?? '?';
  }

  isSending(userId: string): boolean {
    return this.pendingUserIds().has(userId);
  }

  isInvited(userId: string): boolean {
    return this.invitedUserIds().has(userId);
  }

  private withoutId(ids: ReadonlySet<string>, userId: string): ReadonlySet<string> {
    const next = new Set(ids);
    next.delete(userId);
    return next;
  }
}
