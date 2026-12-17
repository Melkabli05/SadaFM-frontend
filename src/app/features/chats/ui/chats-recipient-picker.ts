import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  debounced,
  effect,
  ElementRef,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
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
  breakpoints: BreakpointObserver,
  recent: readonly PickerRecipient[] = [],
) {
  const compact = breakpoints.isMatched('(max-width: 47.99rem)');
  return dialog
    .open<ChatsRecipientPicker, readonly PickerRecipient[], ChatsRecipient>(ChatsRecipientPicker, {
      data: recent,
      width: compact ? '100%' : 'min(460px, 92vw)',
      maxWidth: compact ? '100%' : '92vw',
      maxHeight: compact ? '90dvh' : '82dvh',
      autoFocus: compact ? 'dialog' : 'input[type="search"]',
      ...(compact
        ? { panelClass: ['spd-sheet-panel', 'chat-recipient-sheet'], position: { bottom: '0px' } }
        : {}),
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
  private readonly dialogRef = inject(MatDialogRef<ChatsRecipientPicker, ChatsRecipient>);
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
  private readonly prepassedRecent = inject<readonly PickerRecipient[]>(MAT_DIALOG_DATA, {
    optional: true,
  });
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
      if (!this.sameAccount()) this.dialogRef.close();
    });

    const document = inject(DOCUMENT);
    const viewport = document.defaultView?.visualViewport;
    if (!viewport) return;

    const destroy = inject(DestroyRef);
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      const pane = host.closest<HTMLElement>('.chat-recipient-sheet');
      if (!pane) return;
      const resize = () => {
        // On some mobile browsers the keyboard shrinks only the visual viewport.
        // Leave pinch zoom to the browser.
        if (viewport.scale !== 1) {
          pane.style.removeProperty('--recipient-visible-height');
          pane.style.removeProperty('--recipient-keyboard-inset');
          return;
        }
        const bottom = Math.max(
          0,
          Math.round(document.documentElement.clientHeight - viewport.height - viewport.offsetTop),
        );
        pane.style.setProperty('--recipient-visible-height', `${Math.round(viewport.height)}px`);
        pane.style.setProperty('--recipient-keyboard-inset', `${bottom}px`);
      };
      resize();
      viewport.addEventListener('resize', resize, { passive: true });
      viewport.addEventListener('scroll', resize, { passive: true });
      destroy.onDestroy(() => {
        viewport.removeEventListener('resize', resize);
        viewport.removeEventListener('scroll', resize);
      });
    });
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
      this.dialogRef.close({ id, displayName, avatarUrl });
    }
  }
}
