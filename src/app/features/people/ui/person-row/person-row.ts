import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { MatchReasons } from '../../../../shared/ui/match-reasons/match-reasons';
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
import { countryNameFor, languageNameFor } from '../../../../core/utils/language-codes';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';
import { FollowButton } from '../../../../shared/ui/follow-button/follow-button';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import { UserListItem } from '../../../../shared/ui/user-list-item/user-list-item';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-person-row',
  imports: [
    AppButton,
    NgTemplateOutlet,
    MatchReasons,
    UserAvatar,
    FollowButton,
    UserListItem,
    MatIconModule,
  ],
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
  readonly showMessage = input(false);
  readonly chatInfo = computed(() => {
    const { id, displayName, avatarUrl, nativeLanguage } = this.person();
    return { chatRecipient: { id, displayName, avatarUrl, nativeLanguage } };
  });
  readonly followToggle = output<DiscoveredUserResponse>();
  readonly openProfile = output<DiscoveredUserResponse>();

  private readonly document = inject(DOCUMENT);
  private readonly messageLink = viewChild('messageLink', { read: ElementRef<HTMLElement> });
  private restoreKeyboardFocus = false;

  constructor() {
    afterRenderEffect({
      write: () => {
        const link = this.messageLink()?.nativeElement;
        if (!link || !this.restoreKeyboardFocus) return;
        this.restoreKeyboardFocus = false;
        if (this.document.activeElement === this.document.body) {
          link.querySelector('a')?.focus({ preventScroll: true });
        }
      },
    });
  }

  requestFollow(event: MouseEvent): void {
    this.restoreKeyboardFocus = event.detail === 0 && this.showMessage();
    this.followToggle.emit(this.person());
  }

  private readonly partnerLanguages = computed(() => {
    const person = this.person();
    const reasons = person.matchExplanation?.reasons ?? [];
    const spoken = reasons.find((reason) => reason.code === 'NATIVE_TARGET_MATCH')?.values ?? [
      person.nativeLanguage,
    ];
    const learning = reasons.find((reason) => reason.code === 'TARGET_NATIVE_MATCH')?.values ?? [];
    return {
      spoken: this.languageGroup(spoken),
      learning: this.languageGroup(learning),
    };
  });

  readonly initial = computed(() => {
    const p = this.person();
    return (p.displayName.trim()[0] ?? p.username[0] ?? 'U').toUpperCase();
  });
  readonly chipClass = computed(() => avatarChipClassFor(this.person().id));
  readonly country = computed(() => {
    const countryCode = this.person().countryCode;
    return countryCode ? countryNameFor(countryCode) : null;
  });
  readonly languages = this.partnerLanguages;
  /** Visible identity first (label-in-name), then the action. */
  readonly identityLabel = computed(() => {
    const p = this.person();
    return `${p.displayName} (@${p.username}): open quick profile`;
  });
  /** Spoken/learning/country context for the identity action's description. */
  readonly identityDescription = computed(() => {
    const parts: string[] = [];
    const country = this.country();
    if (country) parts.push(`From ${country}`);
    const spoken = [...this.languages().spoken.visible, ...this.languages().spoken.more];
    if (spoken.length) parts.push(`Speaks ${spoken.join(', ')}`);
    const learning = [...this.languages().learning.visible, ...this.languages().learning.more];
    if (learning.length) parts.push(`Learning ${learning.join(', ')}`);
    if (this.person().followedByMe) parts.push('You follow them');
    return parts.join('. ');
  });
  /** Compact spoken-language summary for the segmented search row. */
  readonly languageSummary = computed(() => {
    const spoken = this.partnerLanguages().spoken;
    const names = [...spoken.visible, ...spoken.more];
    return names.length ? names.join(', ') : null;
  });

  private languageGroup(codes: readonly string[]): {
    visible: readonly string[];
    more: readonly string[];
  } {
    const names = [...new Set(codes)].map(languageNameFor);
    return { visible: names.slice(0, 2), more: names.slice(2) };
  }
}
