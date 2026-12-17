import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChildren,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { keepPeoplePickerAboveKeyboard } from '../../../../shared/utils/people-picker-sheet';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import type { PickerRecipient } from '../../data-access/chat-recipient-suggestions';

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
  readonly query = input.required<string>();
  readonly term = input.required<string>();
  readonly canSearch = input.required<boolean>();
  readonly recent = input.required<readonly PickerRecipient[]>();
  readonly followed = input.required<readonly PickerRecipient[]>();
  readonly loadingSuggestions = input.required<boolean>();
  readonly suggestionsFailed = input.required<boolean>();
  readonly loading = input.required<boolean>();
  readonly failed = input.required<boolean>();
  readonly recipients = input.required<readonly PickerRecipient[]>();

  readonly queryChange = output<string>();
  readonly recipientSelected = output<PickerRecipient>();
  readonly closed = output<void>();
  readonly retrySearch = output<void>();
  readonly retrySuggestions = output<void>();

  private readonly resultButtons = viewChildren('resultButton', { read: ElementRef });
  protected readonly repeatedRecipients = computed(() => {
    const seen = new Map<string, string>();
    const repeated = new Set<string>();
    for (const group of [this.recent(), this.followed()]) {
      for (const { displayName, id } of group) {
        const key = displayName.trim().toLowerCase();
        const previous = seen.get(key);
        if (previous === undefined) {
          seen.set(key, id);
        } else {
          repeated.add(previous);
          repeated.add(id);
        }
      }
    }
    return repeated;
  });

  constructor() {
    keepPeoplePickerAboveKeyboard();
  }

  protected focusResults(event: Event): void {
    const first = this.resultButtons()[0]?.nativeElement;
    if (!first) return;
    event.preventDefault();
    first.focus();
  }
}
