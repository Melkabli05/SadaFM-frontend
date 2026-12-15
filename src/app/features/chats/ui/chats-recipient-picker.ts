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
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import { IdentityStore } from '../../../core/auth/identity';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { UsersApi } from '../../../core/auth/users-api';
import { DialogHeader } from '../../../shared/ui/dialog-header/dialog-header';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../shared/ui/search-field/search-field';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';
import { sanitizeUserText } from '../../../shared/utils/form-validators';
import {
  PEOPLE_MIN_SEARCH_LENGTH,
  PEOPLE_SEARCH_DEBOUNCE_MS,
} from '../../people/constants/people.constants';

export type ChatsRecipient = Pick<UserSummaryResponse, 'id' | 'displayName' | 'avatarUrl'>;

export function openChatsRecipientPicker(dialog: MatDialog, breakpoints: BreakpointObserver) {
  const compact = breakpoints.isMatched('(max-width: 47.99rem)');
  return dialog
    .open<ChatsRecipientPicker, undefined, ChatsRecipient>(ChatsRecipientPicker, {
      width: compact ? '100%' : 'min(460px, 92vw)',
      maxWidth: compact ? '100%' : '92vw',
      maxHeight: compact ? '86dvh' : '82dvh',
      autoFocus: compact ? 'dialog' : 'input[type="search"]',
      ...(compact ? { panelClass: 'spd-sheet-panel', position: { bottom: '0px' } } : {}),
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
    SearchField,
    UserAvatar,
  ],
  templateUrl: './chats-recipient-picker.html',
  styleUrl: './chats-recipient-picker.scss',
})
export class ChatsRecipientPicker {
  private readonly dialogRef = inject(MatDialogRef<ChatsRecipientPicker, ChatsRecipient>);
  private readonly identity = inject(IdentityStore);
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly resultButtons = viewChildren('resultButton', { read: ElementRef });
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
  private readonly debouncedTerm = debounced(
    () => (this.canSearch() ? this.term() : ''),
    PEOPLE_SEARCH_DEBOUNCE_MS,
  );
  private readonly queryToRequest = computed(() =>
    this.sameAccount() &&
    this.canSearch() &&
    this.debouncedTerm.hasValue() &&
    this.debouncedTerm.value() === this.term()
      ? this.term()
      : undefined,
  );
  private readonly search = inject(UsersApi).searchResource(this.queryToRequest);
  protected readonly loading = computed(
    () =>
      this.sameAccount() && this.canSearch() && (!this.queryToRequest() || this.search.isLoading()),
  );
  protected readonly failed = computed(() => Boolean(this.queryToRequest() && this.search.error()));
  protected readonly recipients = computed(() =>
    this.queryToRequest() && this.search.hasValue()
      ? this.search
          .value()
          .filter(({ id }) => id !== this.identity.userId() && !this.relationships.isBlocked(id))
      : [],
  );

  constructor() {
    effect(() => {
      if (!this.sameAccount()) this.dialogRef.close();
    });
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
    if (this.sameAccount()) this.dialogRef.close({ id, displayName, avatarUrl });
  }
}
