import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { DiscoveredUserResponse } from '../../../../core/auth/auth.models';
import { languageNameFor } from '../../../../core/utils/language-codes';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import { FollowButton } from '../../../../shared/ui/follow-button/follow-button';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import { INTEREST_OPTIONS } from '../../../profile/constants/profile-details.constants';
import { UserListItem } from '../../../../shared/ui/user-list-item/user-list-item';

@Component({
  selector: 'app-person-row',
  imports: [AppButton, NgTemplateOutlet, UserAvatar, FollowButton, UserListItem],
  host: {
    role: 'listitem',
    '[attr.data-layout]': 'layout()',
  },
  templateUrl: './person-row.html',
  styleUrl: './person-row.scss',
})
export class PersonRow {
  readonly person = input.required<DiscoveredUserResponse>();
  readonly layout = input<'card' | 'row'>('card');
  readonly busy = input(false);
  readonly showSharedInterest = input(false);
  readonly sharedInterest = computed(() => {
    if (!this.showSharedInterest()) return null;
    const codes = this.person().matchExplanation?.reasons.find(
      (reason) => reason.code === 'SHARED_INTERESTS',
    )?.values;
    return INTEREST_OPTIONS.find(({ code }) => codes?.includes(code))?.label.toLowerCase() ?? null;
  });
  readonly showMessage = input(false);
  readonly chatInfo = computed(() => {
    const { id, displayName, avatarUrl, nativeLanguage } = this.person();
    return { chatRecipient: { id, displayName, avatarUrl, nativeLanguage } };
  });
  readonly followToggle = output<DiscoveredUserResponse>();
  readonly openProfile = output<DiscoveredUserResponse>();

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly messageLink = viewChild('messageLink', { read: ElementRef<HTMLElement> });
  private restoreKeyboardFocus = false;

  constructor() {
    afterRenderEffect({
      write: () => {
        const link = this.messageLink()?.nativeElement;
        if (!this.person().followedByMe || !this.restoreKeyboardFocus) return;
        this.restoreKeyboardFocus = false;
        if (this.document.activeElement === this.document.body) {
          const target =
            link?.querySelector('a') ??
            this.host.nativeElement.querySelector<HTMLElement>(
              '.person-identity-button, .user-identity',
            );
          target?.focus({ preventScroll: true });
        }
      },
    });
  }

  requestFollow(event: MouseEvent): void {
    this.restoreKeyboardFocus = event.detail === 0;
    this.followToggle.emit(this.person());
  }

  readonly languages = computed(() => {
    const person = this.person();
    const reasons = person.matchExplanation?.reasons ?? [];
    const spoken =
      reasons.find((reason) => reason.code === 'NATIVE_TARGET_MATCH')?.values[0] ||
      person.nativeLanguage;
    const learning = reasons.find((reason) => reason.code === 'TARGET_NATIVE_MATCH')?.values[0];
    return {
      spoken: spoken ? languageNameFor(spoken) : null,
      learning: learning ? languageNameFor(learning) : null,
    };
  });
  readonly languageSummary = computed(() => {
    const { spoken, learning } = this.languages();
    return [spoken ? `Speaks ${spoken}` : null, learning ? `Learning ${learning}` : null]
      .filter(Boolean)
      .join(' · ');
  });

  readonly initial = computed(() => {
    const p = this.person();
    return (p.displayName.trim()[0] ?? p.username[0] ?? 'U').toUpperCase();
  });
  readonly chipClass = computed(() => avatarChipClassFor(this.person().id));
  readonly identityLabel = computed(() => `Open ${this.person().displayName}'s quick profile`);
}
