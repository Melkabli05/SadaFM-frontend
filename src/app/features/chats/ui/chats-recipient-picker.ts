import { NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  debounced,
  effect,
  ElementRef,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { DialogHeader } from '../../../shared/ui/dialog-header/dialog-header';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../shared/ui/search-field/search-field';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import {
  keepPeoplePickerAboveKeyboard,
  PEOPLE_PICKER_SHEET,
} from '../../../shared/utils/people-picker-sheet';
import { sanitizeUserText } from '../../../shared/utils/form-validators';
import {
  PEOPLE_MIN_SEARCH_LENGTH,
  PEOPLE_SEARCH_DEBOUNCE_MS,
} from '../../people/constants/people.constants';

import {
  ChatRecipientSuggestions,
  RECIPIENT_FOLLOWING_LIMIT,
} from '../data-access/chat-recipient-suggestions';

export type ChatsRecipient = Pick<UserSummaryResponse, 'id' | 'displayName' | 'avatarUrl'>;
type PickerRecipient = ChatsRecipient & { readonly username?: string | null };

const RECENT_LIMIT = 6;

export function openChatsRecipientPicker(
  dialog: MatDialog,
  bottomSheet: MatBottomSheet,
  breakpoints: BreakpointObserver,
  recent: readonly PickerRecipient[] = [],
) {
  if (breakpoints.isMatched('(max-width: 47.99rem)')) {
    return bottomSheet
      .open<ChatsRecipientPicker, readonly PickerRecipient[], ChatsRecipient>(
        ChatsRecipientPicker,
        {
          ...PEOPLE_PICKER_SHEET,
          ariaLabel: 'New message',
          data: recent,
        },
      )
      .afterDismissed();
  }
  return dialog
    .open<ChatsRecipientPicker, readonly PickerRecipient[], ChatsRecipient>(ChatsRecipientPicker, {
      data: recent,
      width: 'min(460px, 92vw)',
      maxWidth: '92vw',
      maxHeight: '82dvh',
      autoFocus: 'input[type="search"]',
    })
    .afterClosed();
}

@Component({
  selector: 'app-chats-recipient-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogHeader,
    EmptyState,
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    NgTemplateOutlet,
    SearchField,
    UserAvatar,
  ],
  templateUrl: './chats-recipient-picker.html',
  styleUrl: './chats-recipient-picker.scss',
})
export class ChatsRecipientPicker {
  private readonly sheetRef = inject(MatBottomSheetRef<ChatsRecipientPicker, ChatsRecipient>, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<ChatsRecipientPicker, ChatsRecipient>, {
    optional: true,
  });
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly resultButtons = viewChildren('resultButton', {
    read: ElementRef,
  });
  private readonly accountId = this.identity.userId();
  private readonly sameAccount = computed(
    () =>
      this.identity.isAuthenticated() &&
      !!this.accountId &&
      this.identity.userId() === this.accountId,
  );

  readonly query = signal('');
  protected readonly term = computed(() => sanitizeUserText(this.query()));
  protected readonly canSearch = computed(() => this.term().length >= PEOPLE_MIN_SEARCH_LENGTH);
  private readonly debouncedTerm = debounced(this.term, PEOPLE_SEARCH_DEBOUNCE_MS);
  private readonly queryToRequest = computed(() => {
    const term = this.term();
    return this.sameAccount() && this.canSearch() && term === this.debouncedTerm.value()
      ? term
      : undefined;
  });
  private readonly usersApi = inject(UsersApi);
  private readonly prepassedRecent =
    inject<readonly PickerRecipient[] | null>(MAT_BOTTOM_SHEET_DATA, { optional: true }) ??
    inject<readonly PickerRecipient[] | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly following = inject(ChatRecipientSuggestions);
  protected readonly recent = computed(() =>
    this.sameAccount()
      ? this.visibleRecipients(this.prepassedRecent ?? []).slice(0, RECENT_LIMIT)
      : [],
  );
  protected readonly followed = computed(() => {
    if (!this.sameAccount()) return [];
    return this.visibleRecipients(
      this.following.people(),
      this.recent().map(({ id }) => id),
    ).slice(0, RECIPIENT_FOLLOWING_LIMIT);
  });
  protected readonly repeatedNames = computed(() => {
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const { displayName } of [...this.recent(), ...this.followed()]) {
      const key = this.nameKey(displayName);
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
    }
    return repeated;
  });
  protected readonly loadingSuggestions = computed(() => this.following.loading());
  protected readonly suggestionsFailed = computed(() => Boolean(this.following.error()));
  private readonly search = this.usersApi.searchResource(this.queryToRequest);
  protected readonly loading = computed(
    () =>
      this.sameAccount() && this.canSearch() && (!this.queryToRequest() || this.search.isLoading()),
  );
  protected readonly failed = computed(() => Boolean(this.queryToRequest() && this.search.error()));
  protected readonly recipients = computed(() =>
    this.queryToRequest() && this.search.hasValue()
      ? this.visibleRecipients(this.search.value())
      : [],
  );

  constructor() {
    if (this.accountId && this.sameAccount()) this.following.open(this.accountId);
    effect(() => {
      if (!this.sameAccount()) this.close();
    });
    keepPeoplePickerAboveKeyboard();
  }

  protected close(recipient?: ChatsRecipient): void {
    if (this.sheetRef) this.sheetRef.dismiss(recipient);
    else if (recipient) this.dialogRef?.close(recipient);
    else this.dialogRef?.close();
  }

  private visibleRecipients(results: readonly PickerRecipient[], excluded: readonly string[] = []) {
    const seen = new Set(excluded);
    return results.filter(({ id }) => {
      if (!id || id === this.accountId || seen.has(id) || this.relationships.isBlocked(id))
        return false;
      seen.add(id);
      return true;
    });
  }

  protected nameKey(displayName: string): string {
    return displayName.trim().toLowerCase();
  }

  protected retrySuggestions(): void {
    this.following.refresh();
  }

  protected retry(): void {
    this.search.reload();
  }

  protected focusResults(event: Event): void {
    const first = this.resultButtons()[0]?.nativeElement;
    if (!first) return;
    event.preventDefault();
    first.focus();
  }

  protected select({ id, displayName, avatarUrl }: ChatsRecipient): void {
    if (this.sameAccount() && id !== this.accountId && !this.relationships.isBlocked(id)) {
      this.close({ id, displayName, avatarUrl });
    }
  }
}
