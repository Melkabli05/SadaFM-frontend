import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { AppButton } from '../app-button/app-button';
import { FollowButton, type FollowButtonState } from '../follow-button/follow-button';
import { LanguageChip } from '../language-chip/language-chip';
import { UserAvatar } from '../user-avatar/user-avatar';

export type UserListItemAction =
  'follow' | 'following' | 'follow-back' | 'unblock' | 'invite' | 'invited' | 'none';

/**
 * Compact Material 3 Expressive social row for scanning people:
 * Followers, Following, Connections and general people search.
 * Detailed partner/matchmaking presentation stays in its own card.
 */
@Component({
  selector: 'app-user-list-item',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    AppButton,
    FollowButton,
    LanguageChip,
    UserAvatar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-selected]': 'selected()',
  },
  templateUrl: './user-list-item.html',
  styleUrl: './user-list-item.scss',
})
export class UserListItem {
  readonly displayName = input.required<string>();
  readonly username = input.required<string>();
  readonly avatarUrl = input<string | null | undefined>(null);
  readonly fallbackText = input('');
  readonly avatarClass = input('');
  readonly country = input<string | null>(null);
  /** Compact spoken-language summary, e.g. "Spanish" or "Spanish, French". */
  readonly language = input<string | null>(null);
  /** Replaces visible handle and metadata where a single detail is more useful. */
  readonly identityDetail = input<string | null>(null);
  /** Optional small badge next to the name, e.g. "New". */
  readonly badge = input<string | null>(null);
  /** Optional relationship line, e.g. "You follow each other". */
  readonly relationship = input<string | null>(null);
  readonly relationshipIcon = input('person');
  readonly action = input<UserListItemAction>('none');
  readonly busy = input(false);
  readonly actionDisabled = input(false);
  /** False renders identity as plain content (e.g. invite search results). */
  readonly interactive = input(true);
  readonly selected = input(false);
  readonly showMenu = input(true);
  readonly showBlock = input(false);
  readonly openLabel = input<string | null>(null);

  readonly openProfile = output<void>();
  readonly actionSelected = output<void>();
  readonly blockSelected = output<void>();

  /** Follow states render through the shared FollowButton; null otherwise. */
  readonly followState = computed<FollowButtonState | null>(() => {
    const action = this.action();
    return action === 'follow' || action === 'following' || action === 'follow-back'
      ? action
      : null;
  });

  readonly actionLabel = computed(() => {
    switch (this.action()) {
      case 'following':
        return 'Following';
      case 'follow-back':
        return 'Follow back';
      case 'unblock':
        return this.busy() ? 'Unblocking…' : 'Unblock';
      case 'invite':
        return this.busy() ? 'Sending' : 'Invite';
      case 'invited':
        return 'Invited';
      default:
        return 'Follow';
    }
  });

  readonly actionIcon = computed(() => {
    switch (this.action()) {
      case 'following':
        return 'check';
      case 'unblock':
        return 'person_remove';
      case 'invite':
        return this.busy() ? 'hourglass_top' : 'person_add';
      case 'invited':
        return 'check';
      default:
        return 'person_add';
    }
  });

  readonly actionAriaLabel = computed(() => {
    switch (this.action()) {
      case 'following':
        return `Unfollow ${this.displayName()}`;
      case 'follow-back':
        return `Follow back ${this.displayName()}`;
      case 'unblock':
        return `Unblock ${this.displayName()}`;
      case 'invite':
        return `Invite ${this.displayName()} to the room`;
      case 'invited':
        return `Invited ${this.displayName()}`;
      default:
        return `Follow ${this.displayName()}`;
    }
  });

  /** Spoken-language/country context announced with the identity action. */
  readonly identityDescription = computed(() => {
    const parts: string[] = [`@${this.username()}`];
    const detail = this.identityDetail();
    if (detail !== null) return [...parts, detail].filter(Boolean).join(', ');
    if (this.language()) parts.push(`speaks ${this.language()}`);
    if (this.country()) parts.push(this.country() as string);
    if (this.relationship()) parts.push(this.relationship() as string);
    return parts.join(', ');
  });

  readonly resolvedOpenLabel = computed(() => {
    const label = this.openLabel() ?? `View ${this.displayName()} profile`;
    return `${label}, ${this.identityDescription()}`;
  });
}
