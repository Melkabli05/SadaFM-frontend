import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AppButton } from '../app-button/app-button';

export type FollowButtonState = 'follow' | 'following' | 'follow-back';
export type FollowButtonSize = 'compact' | 'regular';

/**
 * The one shared follow action for SadaFM.
 *
 * Minimal API: `state`, `busy`, `name` (for the aria label) and `size`,
 * emitting `clicked` with the native event so consumers can stop
 * propagation. `disabled` covers blocks unrelated to the follow request
 * itself (e.g. a live-alerts update in flight); `busyLabel` and
 * `buttonId` preserve surface-specific copy and ids where they exist.
 *
 * Composes AppButton: filled primary Follow / Follow back with
 * `person_add`; low-emphasis tonal Following with `check`. Compact is the 36px row height from
 * DESIGN.md section 7.8; regular keeps the 48px touch target used by
 * profile surfaces. The button is never nested inside another control:
 * consumers place it beside their identity action.
 */
@Component({
  selector: 'app-follow-button',
  imports: [AppButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-followed]': "state() === 'following'",
    '[class.is-compact]': "size() === 'compact'",
    '[class.is-regular]': "size() === 'regular'",
  },
  templateUrl: './follow-button.html',
  styleUrl: './follow-button.scss',
})
export class FollowButton {
  readonly state = input<FollowButtonState>('follow');
  readonly busy = input(false);
  readonly disabled = input(false);
  readonly quiet = input(false);
  /** Display name announced in the aria label, e.g. "Follow Amira". */
  readonly name = input('');
  readonly size = input<FollowButtonSize>('compact');
  /** Label shown while busy; defaults to the state label. */
  readonly busyLabel = input<string | null>(null);
  readonly buttonId = input<string | null>(null);

  readonly clicked = output<MouseEvent>();

  readonly label = computed(() => {
    if (this.busy() && this.busyLabel()) return this.busyLabel() as string;
    switch (this.state()) {
      case 'following':
        return 'Following';
      case 'follow-back':
        return 'Follow back';
      default:
        return 'Follow';
    }
  });

  readonly icon = computed(() => (this.state() === 'following' ? 'check' : 'person_add'));

  readonly ariaLabel = computed(() => {
    const name = this.name().trim();
    if (!name) return null;
    switch (this.state()) {
      case 'following':
        return `Unfollow ${name}`;
      case 'follow-back':
        return `Follow back ${name}`;
      default:
        return `Follow ${name}`;
    }
  });
}
